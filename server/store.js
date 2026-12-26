import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PROJECTS = path.join(ROOT, 'projects');
export const ASSETS = path.join(ROOT, 'assets');
export const DATA = path.join(ROOT, 'data');
export const CUSTOM = path.join(ROOT, 'skills/custom');
const ENV = path.join(ROOT, '.env');
const SETTINGS = path.join(ROOT, 'settings.json');
fs.mkdirSync(PROJECTS, {recursive: true});
fs.mkdirSync(DATA, {recursive: true});
fs.mkdirSync(CUSTOM, {recursive: true});
fs.mkdirSync(path.join(ASSETS, 'music'), {recursive: true});

const readEnv = () => Object.fromEntries((fs.existsSync(ENV) ? fs.readFileSync(ENV, 'utf8') : '').split(/\r?\n/)
  .map((l) => l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/)).filter(Boolean).map((m) => [m[1], m[2]]));
export const env = (k) => process.env[k] || readEnv()[k] || '';
export const KEYS = ['GEMINI_API_KEY', 'YOUTUBE_API_KEY', 'ELEVENLABS_API_KEY'];
export function saveKey(name, value) {
  if (!KEYS.includes(name)) throw new Error('অজানা key');
  if (!/^[\w.-]{10,300}$/.test(value)) throw new Error('key-টা ঠিক মনে হচ্ছে না। আবার কপি করে দিন।');
  const all = {...readEnv(), [name]: value};
  fs.writeFileSync(ENV, Object.entries(all).map(([k, v]) => `${k}=${v}`).join('\n') + '\n', {mode: 0o600});
}

export const DEFAULTS = {
  channel: 'আমার চ্যানেল', profile: '', brain: 'gemini', voice: 'gemini', voiceName: 'Kore', elevenVoiceId: '',
  autoApprove: true, quality: 'auto', music: 'auto', monthlyCap: 5, autoDaily: 0, autoHint: '',
  wmOn: true, wmText: '', wmPos: 'tr', wmSize: 34, wmOpacity: 0.55, wmLogo: false,
};
export const settings = () => ({...DEFAULTS, ...(fs.existsSync(SETTINGS) ? JSON.parse(fs.readFileSync(SETTINGS, 'utf8')) : {})});
export function saveSettings(patch) {
  const next = settings();
  for (const k of Object.keys(DEFAULTS)) if (typeof patch[k] === typeof DEFAULTS[k]) next[k] = patch[k];
  const lim = (k, a, b) => { next[k] = Number.isFinite(next[k]) ? Math.min(b, Math.max(a, next[k])) : DEFAULTS[k]; };
  lim('monthlyCap', 0, 500); lim('autoDaily', 0, 5); lim('wmSize', 20, 72); lim('wmOpacity', 0.1, 1);
  if (!['tr', 'tl', 'br', 'bl', 'move'].includes(next.wmPos)) next.wmPos = 'tr';
  if (!['auto', '1080', '720', '540'].includes(next.quality)) next.quality = 'auto';
  next.wmText = next.wmText.slice(0, 40);
  fs.writeFileSync(SETTINGS, JSON.stringify(next, null, 2));
  return next;
}
export const logoFile = () => ['logo.png', 'logo.jpg', 'logo.webp', 'logo.svg'].find((f) => fs.existsSync(path.join(ASSETS, f))) || '';

export const validId = (id) => /^[a-z0-9-]{3,60}$/.test(id);
export const dir = (id) => { if (!validId(id)) throw new Error('ভুল প্রজেক্ট আইডি'); return path.join(PROJECTS, id); };
export const load = (id) => JSON.parse(fs.readFileSync(path.join(dir(id), 'project.json'), 'utf8'));
export function save(p) {
  fs.mkdirSync(dir(p.id), {recursive: true});
  const f = path.join(dir(p.id), 'project.json');
  fs.writeFileSync(f + '.tmp', JSON.stringify(p, null, 2));
  fs.renameSync(f + '.tmp', f);
  return p;
}
export const list = () => fs.readdirSync(PROJECTS).filter((d) => validId(d) && fs.existsSync(path.join(PROJECTS, d, 'project.json')))
  .map(load).sort((a, b) => b.created.localeCompare(a.created));
