import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {ASSETS, dir, load, save, settings} from './store.js';
import {planVideo, writeScript, checkFacts, repairScenes, packageVideo, cleanScenes, ruleCheck} from './agents.js';
import {findPapers} from './research.js';
import {explore} from './keywords.js';
import {speak, wav, readWav, timeline, compose, levels, FPS} from './audio.js';
import {renderProject, videoProps} from './render.js';
import {UserError, patient} from './llm.js';

export const STAGES = ['plan', 'keywords', 'research', 'script', 'facts', 'package', 'voice', 'render'];
const NAMES = {plan: 'হুক ভাবছে', keywords: 'মানুষ কী খোঁজে দেখছে', research: 'গবেষণা খুঁজছে', script: 'স্ক্রিপ্ট লিখছে', facts: 'তথ্য যাচাই করছে', package: 'টাইটেল ও থাম্বনেইল ভাবছে', voice: 'ভয়েস ও মিউজিক বানাচ্ছে', render: 'ভিডিও বানাচ্ছে'};
export const live = new Map(); // চলমান কাজের অগ্রগতি

const lane = (n) => { let free = n; const q = []; return async (fn) => { if (free > 0) free--; else await new Promise((r) => q.push(r)); try { return await fn(); } finally { q.length ? q.shift()() : free++; } }; };
const think = lane(2), heavy = lane(1); // ভাবার কাজ দুটো একসাথে, রেন্ডার একটা একটা

const note = (p, who, what) => { p.log = [...(p.log || []), {t: Date.now(), who, what}].slice(-60); };
export function stop(id) { const j = live.get(id); if (!j) return; j.stop = true; j.text = 'থামছে'; j.cancel?.(); }
export const view = (id) => { const j = live.get(id); return j ? {text: j.text, progress: j.progress, stage: j.stage} : null; };

const run = {
  async plan(p) { const r = await planVideo(p.topic); p.queries = r.queries; p.seeds = r.seeds; p.hooks = r.hooks; note(p, 'হুক লেখক', `${r.hooks.length}টা হুক লিখে সেরাটা নিয়েছে (${r.hooks[0].score}): ${r.hooks[0].text}`); },
  async keywords(p) {
    try { const r = await explore([p.focus, ...(p.seeds || [])].filter(Boolean), {deep: 3, limit: 15}); p.keywords = r.keywords; note(p, 'কিওয়ার্ড', `${r.keywords.length}টা সার্চের কথা পেয়েছে${r.keywords[0] ? `, সেরা: ${r.keywords[0].text}` : ''}`); }
    catch (e) { p.keywords = []; note(p, 'কিওয়ার্ড', 'সার্চের তথ্য পায়নি, এটা ছাড়াই কাজ চলছে'); }
  },
  async research(p) { p.sources = await findPapers(p.queries); note(p, 'গবেষক', `${p.sources.length}টা গবেষণাপত্র পড়েছে`); },
  async script(p) { const r = await writeScript(p.topic, p.hooks[0].text, p.sources); p.title = String(r.title || p.topic).slice(0, 120); p.scenes = cleanScenes(r.scenes, p.sources); note(p, 'স্ক্রিপ্ট লেখক', `${p.scenes.length}টা দৃশ্য লিখেছে`); },
  async facts(p) {
    const r = await checkFacts(p.scenes, p.sources), by = Object.fromEntries((Array.isArray(r) ? r : []).map((x) => [x.id, x]));
    p.notes = []; p.warnings = [];
    p.scenes.forEach((s) => {
      const c = by[s.id];
      if (!c) { p.warnings.push({scene: s.id, why: 'তথ্য যাচাই হয়নি'}); return; }
      if (Array.isArray(c.sourceIds)) s.sourceIds = c.sourceIds.filter((i) => p.sources.some((x) => x.id === i));
      if (c.verdict === 'fixed' && c.narration) { p.notes.push({scene: s.id, why: String(c.reason || ''), before: s.narration}); s.narration = String(c.narration); if (c.heading) s.heading = String(c.heading); }
      if (c.verdict === 'unsupported') p.warnings.push({scene: s.id, why: String(c.reason || 'প্রমাণ নেই')});
    });
    p.warnings.push(...ruleCheck(p.scenes, p.sources));
    note(p, 'ফ্যাক্ট-চেকার', `${p.notes.length}টা কথা বদলেছে, ${p.warnings.length}টা সমস্যা ধরেছে`);
    // সম্পাদক এজেন্ট: সমস্যা মানুষের কাছে পাঠানোর আগে নিজেরা সারানোর চেষ্টা
    for (let i = 0; i < 2 && p.warnings.length; i++) {
      let fix; try { fix = await repairScenes(p.scenes, p.warnings, p.sources); } catch (e) { if (e.status) throw e; break; }
      const bad = new Set(p.warnings.map((w) => w.scene)), by2 = Object.fromEntries((Array.isArray(fix) ? fix : []).map((x) => [x.id, x]));
      const merged = p.scenes.map((s) => (bad.has(s.id) && by2[s.id]?.narration ? {...s, ...Object.fromEntries(Object.entries(by2[s.id]).filter(([k, v]) => v != null && ['narration', 'heading', 'sub', 'myth', 'fact', 'items', 'sourceIds'].includes(k)))} : s));
      const next = cleanScenes(merged, p.sources);
      for (const s of next) if (bad.has(s.id)) { const o = p.scenes.find((x) => x.id === s.id); if (o.narration !== s.narration) p.notes.push({scene: s.id, why: p.warnings.find((w) => w.scene === s.id).why, before: o.narration}); }
      p.scenes = next;
      // সারানো কথাও আবার যাচাই হয়; AI আর নিয়ম দুটোই পাস না করলে সতর্কতা থাকে
      const again = await checkFacts(p.scenes.filter((s) => bad.has(s.id)), p.sources), ok = Object.fromEntries((Array.isArray(again) ? again : []).map((x) => [x.id, x]));
      p.warnings = p.scenes.filter((s) => bad.has(s.id) && ok[s.id]?.verdict !== 'ok').map((s) => ({scene: s.id, why: String(ok[s.id]?.reason || 'তথ্য যাচাই হয়নি')}));
      for (const s of p.scenes) if (Array.isArray(ok[s.id]?.sourceIds)) s.sourceIds = ok[s.id].sourceIds.filter((x) => p.sources.some((y) => y.id === x));
      p.warnings.push(...ruleCheck(p.scenes, p.sources));
      note(p, 'সম্পাদক', p.warnings.length ? `সারানোর চেষ্টা ${i + 1}: ${p.warnings.length}টা বাকি` : 'সব সমস্যা সারিয়েছে');
    }
  },
  async package(p) { const photo = p.package?.thumb?.photo; p.package = await packageVideo(p); if (photo) p.package.thumb.photo = photo; p.title = p.package.titles[0].title; note(p, 'টাইটেল ও থাম্বনেইল', `${p.package.titles.length}টা টাইটেল থেকে বেছেছে: ${p.title}`); },
  async voice(p) {
    const d = dir(p.id), st = settings();
    let pcm = null;
    p.voice = '';
    if (p.ownVoice) pcm = readWav(path.join(d, p.ownVoice));
    else if (p.silent || st.voice === 'none') pcm = null;
    // কথা আর কণ্ঠ একই থাকলে আগের ভয়েসই চলে, তাই শুধু ছবি বা রং বদলালে API খরচ হয় না
    else if (p.voiceKey === voiceKey(p) && fs.existsSync(path.join(d, 'voice.wav'))) pcm = readWav(path.join(d, 'voice.wav'));
    else { pcm = await speak(p.scenes); fs.writeFileSync(path.join(d, 'voice.wav'), wav(pcm)); p.voiceKey = voiceKey(p); }
    if (p.ownVoice) p.voiceKey = voiceKey(p);
    if (pcm) {
      if (pcm.length < 24000 * 3 || Math.max(...levels(pcm)) < 0.01) throw new UserError('ভয়েসটা খালি বা খুব আস্তে এসেছে। আবার চেষ্টা দিন।');
      p.voice = p.ownVoice || 'voice.wav';
    }
    p.timeline = timeline(p.scenes, pcm);
    note(p, 'কণ্ঠ', p.ownVoice ? 'আপনার কণ্ঠ দৃশ্যে ভাগ করেছে' : pcm ? 'কণ্ঠ দিয়েছে, সাবটাইটেল মিলিয়েছে' : 'কণ্ঠ ছাড়া সময় মিলিয়েছে');
    const last = p.timeline.at(-1), sec = (last.from + last.frames) / FPS;
    const own = st.music !== 'auto' && st.music !== 'none' && path.basename(st.music) === st.music && fs.existsSync(path.join(ASSETS, 'music', st.music));
    if (st.music === 'none') p.music = '';
    else if (own) p.music = `music/${st.music}`;
    else { const seed = [...p.id].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0, 7); fs.writeFileSync(path.join(d, 'music.wav'), wav(compose(sec, p.timeline.map((s) => s.from / FPS), seed))); p.music = 'music.wav'; }
  },
  async render(p, step, job) { p.qa = await renderProject(p, step, job); p.dirty = false; note(p, 'QA ও এডিটর', `${p.qa.quality}p ভিডিও, ${p.qa.renderMinutes} মিনিটে। ${p.qa.problems.length ? `${p.qa.problems.length}টা সমস্যা বাকি` : p.qa.fixes.length ? `${p.qa.fixes.length}টা ভুল নিজে ঠিক করেছে` : 'কোনো ভুল পায়নি'}`); },
};

export function create(topic, extra = {}) {
  const t = String(topic || '').trim();
  if (t.length < 4 || t.length > 500) throw new UserError('বিষয়টা এক-দুই বাক্যে লিখুন।');
  const id = `v-${new Date().toISOString().slice(0, 19).replace(/\D/g, '')}-${Math.random().toString(36).slice(2, 5)}`;
  return save({id, topic: t, title: t, created: new Date().toISOString(), status: 'queued', next: 'plan', sources: [], scenes: [], warnings: [], notes: [], ...extra});
}

export async function advance(id) {
  if (live.has(id)) return;
  const state = {text: 'লাইনে আছে', progress: 0};
  live.set(id, state);
  let p = load(id);
  p.status = 'working'; p.error = ''; save(p);
  try {
    while (p.next) {
      const s = p.next, gate = s === 'render' ? heavy : think;
      if (s === 'voice' && !p.approved) {
        if (p.warnings.length || !settings().autoApprove) { p.status = 'review'; save(p); return; }
        p.approved = true;
      }
      state.stage = s; state.text = s === 'render' ? 'রেন্ডারের লাইনে আছে' : NAMES[s];
      await patient(() => gate(() => {
        if (state.stop) throw new UserError('আপনি থামিয়েছেন।');
        state.text = NAMES[s];
        return run[s](p, (text, progress) => { if (!state.stop) Object.assign(state, {text, progress}); }, state);
      }), (t) => { state.text = t; }, () => state.stop);
      if (state.stop) throw new UserError('আপনি থামিয়েছেন।');
      p.next = STAGES[STAGES.indexOf(s) + 1] || '';
      save(p);
    }
    p.status = 'done'; save(p);
  } catch (e) {
    if (!(e instanceof UserError)) console.error(e);
    p.status = 'error'; p.error = (e instanceof UserError || /[\u0980-\u09FF]/.test(e.message) ? e.message : `ভেতরে একটা সমস্যা হয়েছে। (${e.message})`).slice(0, 400); save(p);
  } finally { live.delete(id); }
}

const voiceKey = (p) => { const s = settings(); return crypto.createHash('sha1').update(JSON.stringify([p.ownVoice || [s.voice, s.voiceName, s.elevenVoiceId], p.scenes.map((x) => x.narration)])).digest('hex'); };

export function preview(p) {
  if (!p.scenes.length) return null;
  const st = settings(), wants = !(p.silent || st.voice === 'none') || p.ownVoice, f = p.ownVoice || p.voice, has = wants && f && fs.existsSync(path.join(dir(p.id), f));
  // আগের সংস্করণের ভিডিওতে voiceKey নেই; তখন টাইমলাইনের কথার সাথে মেলাই
  const same = p.voiceKey ? p.voiceKey === voiceKey(p) : p.timeline?.length === p.scenes.length && p.timeline.every((x, i) => x.narration === p.scenes[i].narration);
  const pcm = has && (p.ownVoice || same) ? readWav(path.join(dir(p.id), f)) : null;
  const text = (s) => JSON.stringify([s.type, s.heading, s.sub, s.items, s.myth, s.fact, s.bad, s.good, s.media]);
  const line = timeline(p.scenes, pcm).map((s, i) => ({...s, k: p.timeline?.[i] && text(p.timeline[i]) === text(s) ? p.timeline[i].k : 1}));
  const l = pcm ? levels(pcm) : [], n = Math.max(1, Math.ceil(l.length / 500));
  const url = (x) => `/file/${p.id}/${encodeURIComponent(x)}?${fs.existsSync(path.join(dir(p.id), x)) ? Math.round(fs.statSync(path.join(dir(p.id), x)).mtimeMs) : 0}`;
  const own = path.basename(st.music) === st.music && fs.existsSync(path.join(ASSETS, 'music', st.music)), music = st.music === 'none' ? '' : own ? `music/${st.music}` : fs.existsSync(path.join(dir(p.id), 'music.wav')) ? 'music.wav' : '';
  return {...videoProps({...p, voice: pcm ? f : '', music}, line, {project: url, asset: (x) => `/${x.split('/').map(encodeURIComponent).join('/')}`, logo: () => '/logo'}),
    wave: Array.from({length: Math.ceil(l.length / n)}, (_, i) => +Math.max(...l.slice(i * n, i * n + n)).toFixed(3)), voiceState: !wants ? 'none' : !pcm ? 'todo' : p.ownVoice ? (same ? 'own' : 'check') : 'ai'};
}

// এডিটর থেকে পুরো দৃশ্যের তালিকা আসে (ক্রম, নতুন, মোছা সহ)
export function arrange(id, body) {
  if (live.has(id)) throw new UserError('কাজ চলছে, শেষ হলে বদলান।');
  const p = load(id), old = JSON.stringify([p.scenes, p.title, p.package?.thumb, p.musicVolume]);
  if (Array.isArray(body.scenes)) {
    const own = (m) => m && ['image', 'video'].includes(m.kind) && /^media-[\w-]+\.\w+$/.test(m.file) && fs.existsSync(path.join(dir(id), m.file)) ? {kind: m.kind, file: m.file} : undefined;
    const next = cleanScenes(body.scenes.map((s) => ({...s, media: own(s?.media)})), p.sources);
    if (next.length !== p.scenes.length || next.some((s, i) => body.scenes[i].id !== s.id)) p.notes = [];
    p.scenes = next; p.warnings = ruleCheck(p.scenes, p.sources);
  }
  if (typeof body.title === 'string' && body.title.trim()) p.title = body.title.trim().slice(0, 200);
  if (typeof body.silent === 'boolean') { p.silent = body.silent; p.ownVoice = ''; p.dirty = true; }
  if (Number.isFinite(body.musicVolume)) p.musicVolume = Math.min(1, Math.max(0, body.musicVolume));
  if (p.package && body.thumb) { if (String(body.thumb.text || '').trim()) p.package.thumb.text = String(body.thumb.text).trim().slice(0, 60); if (typeof body.thumb.icon === 'string') p.package.thumb.icon = body.thumb.icon.slice(0, 60); }
  if (body.touch || old !== JSON.stringify([p.scenes, p.title, p.package?.thumb, p.musicVolume])) p.dirty = true;
  return save(p);
}

export function edit(id, body) {
  if (live.has(id)) throw new UserError('কাজ চলছে, শেষ হলে বদলান।');
  const p = load(id);
  if (Array.isArray(body.scenes)) for (const e of body.scenes) {
    const s = p.scenes.find((x) => x.id === e.id); if (!s) continue;
    for (const k of ['narration', 'heading', 'sub', 'myth', 'fact']) if (typeof e[k] === 'string' && (e[k].trim() || k === 'sub')) s[k] = e[k].trim();
  }
  if (typeof body.title === 'string' && body.title.trim()) p.title = body.title.trim();
  if (typeof body.thumbText === 'string' && body.thumbText.trim() && p.package) p.package.thumb.text = body.thumbText.trim();
  p.warnings = ruleCheck(p.scenes, p.sources);
  return save(p);
}
// মানুষ দেখে অনুমোদন দিলে, বা বদলের পর আবার বানাতে
export function rebuild(id) {
  const p = load(id);
  if (!p.scenes.length) return p;
  p.approved = true; p.next = p.package ? 'voice' : 'package';
  return save(p);
}
export function publishText(p) {
  const k = p.package; if (!k) return null;
  const used = new Set(p.scenes.flatMap((s) => s.sourceIds)), refs = p.sources.filter((s) => used.has(s.id)).map((s) => `- ${s.title} (${s.year}) ${s.url}`).join('\n');
  const note = 'এই ভিডিও সচেতনতার জন্য, চিকিৎসকের পরামর্শের বিকল্প নয়। তৈরিতে AI-এর সাহায্য নেওয়া হয়েছে।', tags = (k.hashtags || []).join(' ');
  return {title: p.title, youtube: [k.description, refs && `সূত্র:\n${refs}`, note, tags].filter(Boolean).join('\n\n'), facebook: [k.facebook, refs && `সূত্র:\n${refs}`, note, tags].filter(Boolean).join('\n\n'), tags: (k.tags || []).join(', ')};
}
