// ম্যানেজার এজেন্ট: বিষয় ভাবে, কিওয়ার্ড মেপে সেরাগুলো বাছে, তারপর দলকে কাজ দেয়।
import fs from 'node:fs';
import path from 'node:path';
import {DATA, list, settings, env} from './store.js';
import {ideas} from './agents.js';
import {explore, refreshTracked} from './keywords.js';
import {create, advance} from './pipeline.js';
import {UserError, patient} from './llm.js';

export const team = {busy: false, text: '', picks: [], error: ''};

export async function autopilot(count, hint) {
  if (team.busy) throw new UserError('ম্যানেজার এজেন্ট এখন কাজ করছে।');
  const n = Math.min(5, Math.max(1, Math.round(count) || 1));
  Object.assign(team, {busy: true, text: 'ম্যানেজার নতুন বিষয় ভাবছে', picks: [], error: ''});
  try {
    const old = list().slice(0, 40).map((p) => p.topic);
    const all = (await patient(() => ideas(hint, old), (t) => { team.text = t; })).filter((x) => x?.topic).slice(0, 8);
    if (!all.length) throw new UserError('নতুন বিষয় আসেনি। আবার চেষ্টা দিন।');
    const scored = [];
    for (const [i, x] of all.entries()) {
      team.text = `কিওয়ার্ড এজেন্ট মাপছে ${i + 1}/${all.length}`;
      let k = null;
      // প্রতি বিষয়ে একটাই YouTube সার্চ, যাতে দিনের ১০০ সার্চের কোটা বাঁচে
      try { k = (await explore([x.keyword || x.topic], {deep: 1, limit: 1})).keywords[0]; } catch { /* তথ্য না পেলেও বিষয়টা থাকবে */ }
      scored.push({topic: String(x.topic), why: String(x.why || ''), keyword: k?.text || '', score: k?.score ?? 0});
    }
    scored.sort((a, b) => b.score - a.score);
    team.picks = scored.slice(0, n);
    for (const t of team.picks) advance(create(t.topic, {log: [{t: Date.now(), who: 'ম্যানেজার', what: `${scored.length}টা বিষয় থেকে এটা বেছেছে${t.keyword ? `। কিওয়ার্ড: ${t.keyword} (স্কোর ${t.score})` : ''}`}], focus: t.keyword}).id);
    team.text = `${team.picks.length}টা ভিডিওর কাজ দলকে দেওয়া হয়েছে`;
  } catch (e) { team.error = e.message; team.text = ''; if (!(e instanceof UserError)) console.error(e); } finally { team.busy = false; }
}

const FILE = path.join(DATA, 'daily.txt');
export function daily() {
  const s = settings(), today = new Date().toLocaleDateString('en-CA');
  refreshTracked().catch(() => {});
  if (!s.autoDaily || (s.brain === 'gemini' && !env('GEMINI_API_KEY'))) return;
  if (fs.existsSync(FILE) && fs.readFileSync(FILE, 'utf8') === today) return;
  fs.writeFileSync(FILE, today);
  autopilot(s.autoDaily, s.autoHint).catch(() => {});
}
