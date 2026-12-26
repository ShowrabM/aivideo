import fs from 'node:fs';
import {env, settings} from './store.js';
import {interactions, parts, withFallback, UserError} from './llm.js';

export const RATE = 24000;
export const FPS = 30;

export function wav(pcm) {
  const h = Buffer.alloc(44), n = pcm.length * 2;
  h.write('RIFF', 0); h.writeUInt32LE(36 + n, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(n, 40);
  return Buffer.concat([h, Buffer.from(pcm.buffer, pcm.byteOffset, n)]);
}
export function fromWav(buf) {
  if (buf.length < 44 || buf.toString('latin1', 0, 4) !== 'RIFF') throw new UserError('অডিও WAV নয়');
  let o = 12, fmt = null;
  while (o + 8 <= buf.length) {
    const id = buf.toString('latin1', o, o + 4), n = buf.readUInt32LE(o + 4);
    if (id === 'fmt ') fmt = {ch: buf.readUInt16LE(o + 10), rate: buf.readUInt32LE(o + 12), bits: buf.readUInt16LE(o + 22)};
    if (id === 'data') {
      if (!fmt || fmt.ch !== 1 || fmt.rate !== RATE || fmt.bits !== 16) throw new UserError('অডিওর ফরম্যাট মেলেনি');
      return raw(buf.subarray(o + 8, Math.min(buf.length, o + 8 + n)));
    }
    o += 8 + n + (n & 1);
  }
  throw new UserError('অডিও ফাইল ভাঙা');
}
const raw = (b) => { const n = b.length >> 1, a = new Int16Array(n); for (let i = 0; i < n; i++) a[i] = b.readInt16LE(i * 2); return a; };

export async function speak(scenes) {
  const s = settings();
  if (s.voice === 'elevenlabs') {
    if (!env('ELEVENLABS_API_KEY') || !s.elevenVoiceId) throw new UserError('ElevenLabs-এর key আর Voice ID সেটিংসে দিন।');
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(s.elevenVoiceId)}?output_format=pcm_24000`, {
      method: 'POST', headers: {'xi-api-key': env('ELEVENLABS_API_KEY'), 'Content-Type': 'application/json'},
      body: JSON.stringify({model_id: 'eleven_v3', text: scenes.map((x) => x.narration).join('\n\n')}), signal: AbortSignal.timeout(240000),
    });
    if (!r.ok) throw new UserError(`ElevenLabs ত্রুটি ${r.status}। key, Voice ID বা কোটা দেখুন।`);
    return raw(Buffer.from(await r.arrayBuffer()));
  }
  // পুরো ভিডিওর জন্য একটাই অনুরোধ, যাতে ফ্রি কোটা বাঁচে
  return withFallback(['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'], async (model) => {
    const d = await interactions({
      model, response_format: {type: 'audio'}, generation_config: {speech_config: [{voice: s.voiceName}]},
      input: [{type: 'user_input', content: scenes.map((x, i) => ({type: 'text', text: x.narration + (i < scenes.length - 1 ? ' <long pause>' : ''), annotations: [{type: 'speech_metadata', style: x.style}]}))}],
    });
    const a = parts(d, 'audio');
    if (!a.length) throw new UserError('Gemini কোনো অডিও দেয়নি। আবার চেষ্টা দিন।');
    const all = a.map((x) => { const b = Buffer.from(x.data, 'base64'); return b.toString('latin1', 0, 4) === 'RIFF' ? fromWav(b) : raw(b); });
    const out = new Int16Array(all.reduce((n, x) => n + x.length, 0)); let o = 0;
    for (const x of all) { out.set(x, o); o += x.length; }
    return out;
  });
}

const WIN = RATE / 50; // ২০ মিলিসেকেন্ড
export function levels(pcm) {
  const out = [];
  for (let i = 0; i + WIN <= pcm.length; i += WIN) { let s = 0; for (let j = 0; j < WIN; j++) s += (pcm[i + j] / 32768) ** 2; out.push(Math.sqrt(s / WIN)); }
  return out;
}
export function silences(pcm, min = 0.18) {
  const l = levels(pcm), peak = [...l].sort((a, b) => b - a)[Math.floor(l.length * 0.05)] || 0, floor = Math.max(0.003, peak * 0.07), out = [];
  let a = -1;
  for (let i = 0; i <= l.length; i++) {
    if (i < l.length && l[i] < floor) { if (a < 0) a = i; } else if (a >= 0) { if ((i - a) * 0.02 >= min) out.push({from: a * 0.02, to: i * 0.02}); a = -1; }
  }
  return out;
}
// লেখার দৈর্ঘ্য থেকে আন্দাজ, তারপর কাছের আসল বিরতিতে বসানো
export function splitScenes(pcm, texts) {
  const total = pcm.length / RATE, gaps = silences(pcm).filter((g) => g.from > 0.3 && g.to < total - 0.3);
  const sum = texts.reduce((n, t) => n + t.length, 0), n = texts.length - 1;
  let acc = 0;
  const want = texts.slice(0, -1).map((t) => ((acc += t.length) / sum) * total);
  if (gaps.length < n) return [0, ...want, total];
  // কোন বিরতি কোন সীমানা: মোট খরচ সবচেয়ে কম হয় এমন ক্রম
  const cost = (i, j) => Math.abs((gaps[j].from + gaps[j].to) / 2 - want[i]) - Math.min(1.2, gaps[j].to - gaps[j].from) * 3;
  const best = Array.from({length: n}, () => []), back = Array.from({length: n}, () => []);
  for (let i = 0; i < n; i++) {
    let m = Infinity, mj = -1;
    for (let j = 0; j < gaps.length; j++) {
      if (i && j && best[i - 1][j - 1] < m) { m = best[i - 1][j - 1]; mj = j - 1; }
      best[i][j] = i ? m + cost(i, j) : cost(i, j); back[i][j] = mj;
    }
  }
  let j = n ? best[n - 1].indexOf(Math.min(...best[n - 1])) : -1;
  const cuts = [];
  for (let i = n - 1; i >= 0; i--) { cuts.unshift((gaps[j].from + gaps[j].to) / 2); j = back[i][j]; }
  return [0, ...cuts, total];
}

export function phrases(text, max = 34) {
  const out = [];
  for (const sentence of text.match(/[^।?!,;]+[।?!,;]*/gu) || [text]) {
    let line = '';
    for (const w of sentence.trim().split(/\s+/)) { if (line && (line + ' ' + w).length > max) { out.push(line); line = w; } else line = line ? `${line} ${w}` : w; }
    if (line) out.push(line);
  }
  // একা পড়ে থাকা ছোট শব্দ আগের লাইনে
  return out.reduce((a, p) => { if (a.length && (p.length < 9 || a.at(-1).length < 9) && a.at(-1).length + p.length < max + 10) a[a.length - 1] += ` ${p}`; else a.push(p); return a; }, []);
}

export function timeline(scenes, pcm) {
  const cuts = pcm ? splitScenes(pcm, scenes.map((s) => s.narration)) : scenes.reduce((a, s) => [...a, a.at(-1) + (s.sec || Math.max(2.8, s.narration.length / 13 + 0.5))], [0]);
  const gaps = pcm ? silences(pcm, 0.12) : [];
  const tail = 1.2;
  return scenes.map((s, i) => {
    const from = Math.round(cuts[i] * FPS), end = Math.round((cuts[i + 1] + (i === scenes.length - 1 ? tail : 0)) * FPS), frames = Math.max(15, end - from);
    let a = 0.1, b = cuts[i + 1] - cuts[i] - 0.1;
    for (const g of gaps) { if (g.from <= cuts[i] + 0.1 && g.to > cuts[i]) a = g.to - cuts[i]; if (g.to >= cuts[i + 1] - 0.1 && g.from < cuts[i + 1] && g.from > cuts[i]) b = g.from - cuts[i] + 0.1; }
    const ph = phrases(s.narration), len = ph.reduce((n, p) => n + p.length + 2, 0);
    let t = a;
    const captions = ph.map((text) => { const d = ((text.length + 2) / len) * (b - a), c = {text, from: Math.round(t * FPS), to: Math.round((t + d) * FPS)}; t += d; return c; });
    return {...s, from, frames, captions};
  });
}

// কোডে তৈরি মিউজিক: কারও কপিরাইট নেই, প্রতি ভিডিওতে আলাদা
export function compose(seconds, sceneStarts, seed) {
  const n = Math.ceil(seconds * RATE), out = new Float32Array(n);
  let x = seed >>> 0 || 1;
  const rnd = () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  const root = 196 * 2 ** (Math.floor(rnd() * 5) / 12), scale = [0, 2, 4, 7, 9, 12, 14, 16], beat = 60 / (84 + Math.floor(rnd() * 16));
  const pluck = (at, f, v, len = 1.6) => { const s = Math.floor(at * RATE); for (let i = 0; i < len * RATE && s + i < n; i++) { const t = i / RATE; out[s + i] += v * Math.exp(-t * 3.6) * Math.min(1, t * 300) * (Math.sin(6.2832 * f * t) + 0.35 * Math.sin(6.2832 * f * 2 * t) * Math.exp(-t * 5) + 0.12 * Math.sin(6.2832 * f * 5.4 * t) * Math.exp(-t * 14)); } };
  const pad = (at, len, f, v) => { const s = Math.floor(at * RATE); for (let i = 0; i < len * RATE && s + i < n; i++) { const t = i / RATE, e = Math.min(1, t / 0.8, (len - t) / 0.8); out[s + i] += v * Math.max(0, e) * (Math.sin(6.2832 * f * t) + Math.sin(6.2832 * f * 1.003 * t) * 0.7); } };
  const prog = [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]];
  const riff = Array.from({length: 8}, () => (rnd() < 0.72 ? scale[Math.floor(rnd() * scale.length)] : null));
  for (let b = 0, at = 0; at < seconds; b++, at = b * beat) {
    if (b % 4 === 0) for (const s of prog[(b / 4) % 4 | 0]) pad(at, beat * 4 + 0.8, (root / 2) * 2 ** (s / 12), 0.05);
    pluck(at, (root / 2) * 2 ** (prog[(b / 4 | 0) % 4][0] / 12), b % 2 ? 0.05 : 0.12, 0.9);
    for (const h of [0, 1]) { const r = riff[(b * 2 + h) % 8]; if (r !== null) pluck(at + (h * beat) / 2, root * 2 ** (r / 12) * 2, 0.09 + rnd() * 0.03); }
  }
  for (const s of sceneStarts.slice(1)) { const o = Math.floor(Math.max(0, s - 0.12) * RATE), L = 0.4 * RATE; let lp = 0; for (let i = 0; i < L && o + i < n; i++) { const p = i / L; lp += (rnd() * 2 - 1 - lp) * (0.05 + 0.4 * p); out[o + i] += lp * Math.sin(Math.PI * p) * 0.35; } }
  let peak = 0; for (const v of out) peak = Math.max(peak, Math.abs(v));
  const pcm = new Int16Array(n), fade = 1.5 * RATE;
  for (let i = 0; i < n; i++) pcm[i] = (out[i] / (peak || 1)) * 0.8 * 32767 * Math.min(1, i / 3000, (n - i) / fade);
  return pcm;
}
export const readWav = (f) => fromWav(fs.readFileSync(f));
