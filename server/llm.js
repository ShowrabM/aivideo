import {spawn} from 'node:child_process';
import os from 'node:os';
import {env, settings} from './store.js';
import {overCap, record} from './cost.js';

const BASE = () => process.env.GEMINI_BASE || 'https://generativelanguage.googleapis.com';
const TEXT_MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];

export class UserError extends Error {}

export async function interactions(body) {
  const key = env('GEMINI_API_KEY');
  if (!key) throw new UserError('Gemini key বসানো নেই। "সেটিংস" থেকে ফ্রি key বসান।');
  if (overCap()) throw new UserError(`এ মাসের খরচের সীমা ($${settings().monthlyCap}) ছুঁয়ে গেছে। চাইলে সেটিংসে সীমা বাড়ান।`);
  let res;
  try {
    res = await fetch(`${BASE()}/v1beta/interactions`, {
      method: 'POST', headers: {'x-goog-api-key': key, 'Content-Type': 'application/json'},
      body: JSON.stringify(body), signal: AbortSignal.timeout(240000),
    });
  } catch (e) { throw new UserError(`Gemini-তে সংযোগ হয়নি। ইন্টারনেট দেখুন। (${e.cause?.code || e.name})`); }
  const data = await res.json().catch(() => ({}));
  if (res.ok) { record(body.model, data.usage); return data; }
  const e0 = (Array.isArray(data) ? data[0] : data) || {}, why = String(e0.error?.message || e0.message || JSON.stringify(e0));
  const err = new UserError(
    res.status === 429 ? 'আজকের ফ্রি কোটা শেষ, অথবা খুব দ্রুত অনুরোধ গেছে। কিছুক্ষণ পর "আবার চেষ্টা" দিন।'
    : /api.?key/i.test(why) || res.status === 401 || res.status === 403 ? 'Gemini key কাজ করছে না। সেটিংসে key-টা আবার দেখুন।'
    : `Gemini ত্রুটি ${res.status}: ${why.slice(0, 200)}`);
  err.status = res.status;
  throw err;
}
// উত্তরের ধাপগুলো থেকে নির্দিষ্ট ধরনের অংশ তোলা
export const parts = (data, type) => (data.steps || data.outputs || []).flatMap((s) => s.content || [s]).filter((c) => c?.type === type);

// কোটা বা সার্ভারের সাময়িক সমস্যায় নিজে অপেক্ষা করে আবার চেষ্টা
const WAIT = +process.env.RETRY_MS || 60000;
export async function patient(fn, say, stopped = () => false) {
  for (let tries = 0; ; tries++) {
    if (stopped()) throw new UserError('আপনি থামিয়েছেন।');
    try { return await fn(); } catch (e) {
      if (![429, 500, 503].includes(e.status) || tries >= 3) throw e;
      say(`Gemini ব্যস্ত, একটু পর নিজেই আবার চেষ্টা করবে (${tries + 1}/3)`);
      for (let w = 0; w < WAIT * 2 ** tries && !stopped(); w += 1000) await new Promise((r) => setTimeout(r, 1000));
    }
  }
}

export async function withFallback(models, fn) {
  let last;
  for (const m of models) {
    try { return await fn(m); } catch (e) { last = e; if (![404, 429, 500, 503].includes(e.status)) throw e; }
  }
  throw last;
}

function cli(cmd, args, input) {
  return new Promise((ok, no) => {
    const p = spawn(cmd, args, {shell: process.platform === 'win32', cwd: os.tmpdir(), windowsHide: true});
    let out = '', err = '';
    const t = setTimeout(() => p.kill(), 300000);
    p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (err += d));
    p.stdin.on('error', () => {});
    p.on('error', () => no(new UserError(`"${cmd}" এই কম্পিউটারে নেই। সেটিংসে Gemini বেছে নিন।`)));
    p.on('close', (c) => { clearTimeout(t); c === 0 && out.trim() ? ok(out) : no(new UserError(`${cmd} চলেনি। ইনস্টল ও লগইন আছে কি না দেখুন। ${err.slice(0, 200)}`)); });
    p.stdin.end(input);
  });
}

export async function ask(system, user, cheap = false) {
  const full = `${system}\n\n=====\n\n${user}`;
  const brain = settings().brain;
  if (brain === 'claude') return cli('claude', ['-p'], full);
  if (brain === 'codex') return cli('codex', ['exec', '--skip-git-repo-check', '-s', 'read-only', '-'], full);
  return withFallback(cheap ? TEXT_MODELS.slice(1) : TEXT_MODELS, async (model) => {
    const text = parts(await interactions({model, input: full}), 'text').map((c) => c.text).join('');
    if (!text.trim()) throw new UserError('AI খালি উত্তর দিয়েছে। আবার চেষ্টা দিন।');
    return text;
  });
}

export function parseJson(text) {
  const t = text.replace(/```(?:json)?/g, '');
  const a = t.search(/[[{]/), b = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
  if (a < 0 || b < a) throw new Error('JSON পাওয়া যায়নি');
  return JSON.parse(t.slice(a, b + 1));
}
export async function askJson(system, user, cheap = false) {
  let note = '';
  for (let i = 0; ; i++) {
    const text = await ask(system, `${user}\n\nশুধু বৈধ JSON দাও, আর কিছু নয়।${note}`, cheap);
    try { return parseJson(text); } catch (e) {
      if (i >= 1) throw new UserError('AI ঠিক ফরম্যাটে উত্তর দেয়নি। আবার চেষ্টা দিন।');
      note = `\nআগের উত্তরের JSON ভাঙা ছিল (${e.message})।`;
    }
  }
}
