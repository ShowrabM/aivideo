// কিওয়ার্ড এজেন্ট। তিন ধরনের তথ্য, সবচেয়ে ভালোটা আগে:
//  ১) Google Keyword Planner থেকে নামানো CSV: আসল মাসিক সার্চ ভলিউম
//  ২) YouTube Data API (ফ্রি কোটা): ওই কথায় আসা ভিডিওগুলোর আসল ভিউ
//  ৩) সার্চ সাজেশন (key লাগে না): মানুষ কী লেখে, সংখ্যা ছাড়া
import fs from 'node:fs';
import path from 'node:path';
import {DATA, env} from './store.js';
import {UserError} from './llm.js';
import {digits, words} from './lint.js';

const file = (n) => path.join(DATA, n);
const read = (n, d) => { try { return JSON.parse(fs.readFileSync(file(n), 'utf8')); } catch { return d; } };
const write = (n, v) => { fs.writeFileSync(file(n) + '.tmp', JSON.stringify(v)); fs.renameSync(file(n) + '.tmp', file(n)); };
export const norm = (s) => String(s).normalize('NFC').toLowerCase().replace(/[?।,!]/g, ' ').replace(/\s+/g, ' ').trim();
const DAY = 864e5, WEEK = 7 * DAY;

async function cached(key, make) {
  const c = read('kwcache.json', {});
  if (c[key] && Date.now() - c[key].t < WEEK) return c[key].v;
  const v = await make(), now = read('kwcache.json', {});
  for (const k of Object.keys(now)) if (Date.now() - now[k].t > WEEK) delete now[k];
  now[key] = {t: Date.now(), v}; write('kwcache.json', now);
  return v;
}

export const suggest = (q, where) => cached(`s:${where}:${norm(q)}`, async () => {
  const u = new URL('https://suggestqueries.google.com/complete/search');
  u.search = new URLSearchParams({q, client: 'firefox', hl: 'bn', gl: 'bd', ...(where === 'yt' && {ds: 'yt'})});
  const r = await fetch(u, {signal: AbortSignal.timeout(15000)});
  if (!r.ok) throw new Error(`suggest ${r.status}`);
  return JSON.parse(await r.text())[1].map(String);
});

const median = (a) => { const s = [...a].sort((x, y) => x - y), h = s.length >> 1; return s.length ? (s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2) : 0; };
export function summarize(videos, now = Date.now()) {
  const v = videos.map((x) => ({title: x.snippet.title, views: +x.statistics?.viewCount || 0, days: Math.max(1, (now - Date.parse(x.snippet.publishedAt)) / DAY)}));
  return {videos: v.length, views: Math.round(median(v.map((x) => x.views))), perDay: +median(v.map((x) => x.views / x.days)).toFixed(1), fresh: v.filter((x) => x.days < 365).length,
    top: v.sort((a, b) => b.views - a.views).slice(0, 3).map(({title, views}) => ({title, views}))};
}
const YT = () => process.env.YOUTUBE_BASE || 'https://www.googleapis.com';
const youtube = (q) => cached(`y:${norm(q)}`, async () => {
  const get = async (p, args) => {
    const u = new URL(`${YT()}/youtube/v3/${p}`); u.search = new URLSearchParams(args);
    const r = await fetch(u, {headers: {'x-goog-api-key': env('YOUTUBE_API_KEY')}, signal: AbortSignal.timeout(20000)}), d = await r.json().catch(() => ({}));
    if (!r.ok) throw new UserError(/quota/i.test(JSON.stringify(d.error?.errors || '')) ? 'আজকের YouTube কোটা শেষ, কাল আবার হবে।' : 'YouTube key কাজ করছে না। Google Cloud-এ "YouTube Data API v3" চালু আছে কি না দেখুন।');
    return d.items || [];
  };
  const ids = (await get('search', {part: 'snippet', type: 'video', maxResults: '15', q, regionCode: 'BD', relevanceLanguage: 'bn'})).map((x) => x.id?.videoId).filter(Boolean);
  return summarize(ids.length ? await get('videos', {part: 'snippet,statistics', id: ids.join(',')}) : []);
});

// ০-১০০। চাহিদা বেশি হলে বাড়ে, নতুন ভিডিওর ভিড় বেশি হলে কমে।
export function score(k) {
  const log = (x, max) => Math.min(1, Math.log10(1 + x) / Math.log10(1 + max));
  const demand = k.volume != null ? log(k.volume, 100000) : k.yt ? log(k.yt.perDay, 3000) : Math.max(0.15, 0.6 - (k.rank || 0) * 0.04);
  const crowd = k.yt ? k.yt.fresh / 15 : 0.4;
  return Math.round(100 * Math.max(0, demand * 0.8 + (1 - crowd) * 0.2 - (words(k.text).length < 2 ? 0.08 : 0)));
}

export async function explore(seeds, {deep = 6, limit = 30} = {}) {
  const volumes = read('volumes.json', {}), found = new Map(), notes = [];
  const add = (text, rank, src) => { const k = norm(text); if (!k || k.length > 90) return; const o = found.get(k); if (o) { o.rank = Math.min(o.rank, rank); o.src.add(src); } else found.set(k, {text: k, rank, src: new Set([src])}); };
  seeds = [...new Set(seeds.map(norm).filter(Boolean))].slice(0, 4);
  if (!seeds.length) throw new UserError('একটা কিওয়ার্ড লিখুন, যেমন: পোড়া তেল');
  for (const s of seeds) {
    add(s, 5, 'seed');
    for (const w of ['yt', 'web']) try { (await suggest(s, w)).forEach((t, i) => add(t, i, w)); } catch { notes.push('সার্চ সাজেশন পাওয়া যায়নি'); }
    for (const [k] of Object.entries(volumes)) if (words(s).every((x) => k.includes(x))) add(k, 3, 'csv');
  }
  let list = [...found.values()].map((k) => ({...k, src: [...k.src], volume: volumes[k.text] ?? null}));
  list = list.map((k) => ({...k, score: score(k)})).sort((a, b) => b.score - a.score || a.rank - b.rank);
  if (env('YOUTUBE_API_KEY')) for (const k of list.slice(0, deep)) {
    try { k.yt = await youtube(k.text); k.score = score(k); } catch (e) { notes.push(e.message); break; }
  } else notes.push('YouTube key নেই, তাই চাহিদা শুধু সাজেশনের ক্রম দেখে আন্দাজ');
  // মাপা তথ্য থাকা কিওয়ার্ড আন্দাজের আগে
  const tier = (k) => (k.volume != null ? 2 : k.yt ? 1 : 0);
  return {keywords: list.sort((a, b) => tier(b) - tier(a) || b.score - a.score).slice(0, limit), notes: [...new Set(notes)]};
}

export function importCsv(buf) {
  const text = buf[0] === 0xff && buf[1] === 0xfe ? buf.toString('utf16le') : buf.toString('utf8'), rows = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const cells = (l, d) => { const o = []; let c = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === d && !q) { o.push(c); c = ''; } else c += ch; } return [...o, c].map((x) => x.trim()); };
  const h = rows.findIndex((l) => /keyword/i.test(l) && /searches/i.test(l));
  if (h < 0) throw new UserError('এটা Keyword Planner-এর CSV মনে হচ্ছে না ("Keyword" আর "Avg. monthly searches" ঘর নেই)।');
  const d = rows[h].includes('\t') ? '\t' : ',', head = cells(rows[h], d), a = head.findIndex((x) => /^keyword$/i.test(x)), b = head.findIndex((x) => /avg.*searches/i.test(x));
  if (a < 0 || b < 0) throw new UserError('CSV-তে "Keyword" বা "Avg. monthly searches" ঘর নেই।');
  const num = (s) => { const m = digits(s).replace(/,/g, '').match(/[\d.]+\s*[KM]?/gi)?.map((x) => parseFloat(x) * (/k/i.test(x) ? 1e3 : /m/i.test(x) ? 1e6 : 1)); return m ? Math.round(m.length > 1 ? Math.sqrt(m[0] * m[1]) : m[0]) : null; };
  const all = read('volumes.json', {}); let n = 0;
  for (const l of rows.slice(h + 1)) { const c = cells(l, d), v = num(c[b] || ''); if (c[a] && v != null) { all[norm(c[a])] = v; n++; } }
  if (!n) throw new UserError('CSV-তে কোনো ভলিউম পাওয়া যায়নি।');
  write('volumes.json', all);
  return n;
}

export const tracked = () => read('tracked.json', []);
export function track(text, on) {
  const k = norm(text); let l = tracked().filter((x) => x.text !== k);
  if (on) { if (l.length >= 30) throw new UserError('একসাথে ৩০টা পর্যন্ত ট্র্যাক করা যায়।'); l = [...l, tracked().find((x) => x.text === k) || {text: k, history: []}]; }
  write('tracked.json', l); return l;
}
// সপ্তাহে একবার মেপে ইতিহাস রাখে
export async function refreshTracked() {
  if (!env('YOUTUBE_API_KEY')) return;
  for (const t of tracked()) {
    if (t.history.length && Date.now() - t.history.at(-1).t < WEEK) continue;
    let y; try { y = await youtube(t.text); } catch { return; }
    const l = tracked(), x = l.find((z) => z.text === t.text); if (!x) continue;
    x.history = [...x.history, {t: Date.now(), perDay: y.perDay, views: y.views, fresh: y.fresh}].slice(-60); write('tracked.json', l);
  }
}
