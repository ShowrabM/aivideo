import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {spawn} from 'node:child_process';
import * as store from './store.js';
import {create, advance, edit, rebuild, publishText, live, stop, preview, arrange, view as jobView, STAGES} from './pipeline.js';
import {ideas, runSkill, SKILLS, customSkills, addCustom, removeCustom} from './agents.js';
import {explore, importCsv, tracked, track, refreshTracked} from './keywords.js';
import {autopilot, daily, team} from './autopilot.js';
import {spent} from './cost.js';
import {machine, beNice} from './machine.js';
import {UserError} from './llm.js';
import {fromWav, wav} from './audio.js';
import {sendFile, findBrowser, getBundle, getPlayer} from './render.js';
import {addSample} from './sample.js';

const PORT = +(process.env.PORT || 4321), HOST = process.env.HOST || '127.0.0.1', PASS = store.env('STUDIO_PASSWORD');
const local = HOST === '127.0.0.1';
if (!local && PASS.length < 10) { console.error('VPS-এ চালাতে .env ফাইলে অন্তত ১০ অক্ষরের STUDIO_PASSWORD দিন।'); process.exit(1); }

const same = (a, b) => { const h = (x) => crypto.createHash('sha256').update(x).digest(); return crypto.timingSafeEqual(h(a), h(b)); };
function allowed(req) {
  // অন্য ওয়েবসাইট যেন চুপিচুপি এই ড্যাশবোর্ডে অনুরোধ পাঠাতে না পারে
  if (local && !['127.0.0.1', 'localhost'].includes((req.headers.host || '').split(':')[0])) return 403;
  if (req.method !== 'GET' && req.method !== 'HEAD') { const o = req.headers.origin; if (o && new URL(o).host !== req.headers.host) return 403; if (req.headers['x-studio'] !== '1') return 403; }
  if (PASS) { const m = (req.headers.authorization || '').match(/^Basic (.+)$/); if (!m || !same(Buffer.from(m[1], 'base64').toString().replace(/^[^:]*:/, ''), PASS)) return 401; }
  return 200;
}
async function body(req, max) {
  const b = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > max) throw new UserError('ফাইলটা খুব বড়।'); b.push(c); }
  return Buffer.concat(b);
}
const view = (p) => ({...p, live: jobView(p.id), publish: publishText(p), preview: live.has(p.id) ? null : preview(p), files: Object.fromEntries(['video.mp4', 'thumbnail.png'].map((f) => { const x = path.join(store.dir(p.id), f); return [f, fs.existsSync(x) ? Math.round(fs.statSync(x).mtimeMs) : 0]; }))});
const status = () => ({settings: store.settings(), keys: Object.fromEntries(store.KEYS.map((k) => [k, Boolean(store.env(k))])), logo: store.logoFile(), browser: Boolean(findBrowser()), stages: STAGES, skills: {...SKILLS, ...Object.fromEntries(customSkills().map((c) => [c.id, [c.name, c.about, 'কাজটা লিখুন']]))}, machine: machine(), spent: spent(),
  tracks: fs.readdirSync(path.join(store.ASSETS, 'music')).filter((f) => /\.(mp3|wav|m4a)$/i.test(f))});
const EXT = {'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'video/mp4': '.mp4', 'video/quicktime': '.mov', 'video/webm': '.webm'};
const idle = (id) => { if (live.has(id)) throw new UserError('কাজ চলছে, শেষ হলে বদলান।'); return store.load(id); };

async function api(req, parts) {
  const [a, id, act, arg] = parts, post = req.method === 'POST';
  const json = async () => JSON.parse((await body(req, 1e6)).toString() || '{}');
  if (a === 'status') return status();
  if (a === 'settings' && post) return store.saveSettings(await json()), status();
  if (a === 'key' && post) { const {name, value} = await json(); store.saveKey(name, String(value).trim()); return status(); }
  if (a === 'logo' && post) {
    const ext = EXT[req.headers['content-type']]; if (!['.png', '.jpg', '.webp'].includes(ext)) throw new UserError('লোগো PNG, JPG বা WebP দিন।');
    const b = await body(req, 5e6); for (const f of ['png', 'jpg', 'webp', 'svg']) fs.rmSync(path.join(store.ASSETS, `logo.${f}`), {force: true});
    fs.writeFileSync(path.join(store.ASSETS, `logo${ext}`), b); return status();
  }
  if (a === 'team') { if (post) { const {count, hint} = await json(); if (team.busy) throw new UserError('ম্যানেজার এজেন্ট এখন কাজ করছে।'); autopilot(count, String(hint || '').slice(0, 300)).catch(() => {}); } return team; }
  if (a === 'keywords' && id === 'csv' && post) return {count: importCsv(await body(req, 2e7))};
  if (a === 'keywords' && id === 'track') { if (post) { const {text, on} = await json(); track(text, on); if (on) await refreshTracked(); } return tracked(); }
  if (a === 'keywords' && post) return explore([String((await json()).q || '')], {deep: 6, limit: 30});
  if (a === 'custom' && post) { if (id) removeCustom(id); else addCustom(String((await json()).text || '')); return status(); }
  if (a === 'ideas' && post) return ideas(String((await json()).hint || '').slice(0, 300));
  if (a === 'skill' && post) { const {name, input} = await json(); if (!String(input || '').trim()) throw new UserError('আগে কিছু লিখুন।'); return {text: await runSkill(name, String(input).slice(0, 60000))}; }
  if (a === 'projects' && !id) {
    if (!post) return store.list().map(({id, title, topic, status, created, error, sample}) => ({id, title, sample, topic, status, created, error, live: jobView(id), thumb: fs.existsSync(path.join(store.dir(id), 'thumbnail.png'))}));
    const p = create((await json()).topic); advance(p.id); return view(p);
  }
  if (a === 'sample' && post) { const p = addSample(); advance(p.id); return view(p); }
  if (a === 'projects' && id) {
    if (!post) return view(store.load(id));
    if (act === 'stop') { stop(id); return view(store.load(id)); }
    if (act === 'arrange') return view(arrange(id, await json()));
    if (act === 'edit') return view(edit(id, await json()));
    if (act === 'build') { idle(id); rebuild(id); advance(id); return view(store.load(id)); }
    if (act === 'retry') { idle(id); advance(id); return view(store.load(id)); }
    if (act === 'rescript') { const p = idle(id); p.next = 'plan'; p.log = []; p.approved = false; p.package = null; p.scenes = []; store.save(p); advance(id); return view(p); }
    if (act === 'voice') { const p = idle(id), pcm = fromWav(await body(req, 6e7)); if (pcm.length < 72000) throw new UserError('রেকর্ডিং ৩ সেকেন্ডের কম।'); fs.writeFileSync(path.join(store.dir(id), 'own-voice.wav'), wav(pcm)); p.ownVoice = 'own-voice.wav'; p.voiceKey = ''; p.dirty = true; return view(store.save(p)); }
    if (act === 'ai-voice') { const p = idle(id); p.ownVoice = ''; p.silent = false; p.dirty = true; return view(store.save(p)); }
    if (act === 'media') {
      const p = idle(id), s = arg === 'thumb' ? null : p.scenes.find((x) => x.id === arg), ext = EXT[req.headers['content-type']];
      if (!ext || (arg !== 'thumb' && !s)) throw new UserError('ছবি (PNG, JPG, WebP) বা ভিডিও (MP4, MOV, WebM) দিন।');
      const kind = req.headers['content-type'].split('/')[0]; if (!s && (kind !== 'image' || !p.package)) throw new UserError('থাম্বনেইলে শুধু ছবি দেওয়া যায়।');
      const f = `media-${arg}-${Date.now()}${ext}`; fs.writeFileSync(path.join(store.dir(id), f), await body(req, 3e8));
      if (s) s.media = {kind, file: f}; else p.package.thumb.photo = f; p.dirty = true; return view(store.save(p));
    }
    if (act === 'unmedia') { const p = idle(id); if (arg === 'thumb') delete p.package?.thumb.photo; else delete p.scenes.find((x) => x.id === arg)?.media; p.dirty = true; return view(store.save(p)); }
  }
  throw new UserError('অজানা অনুরোধ');
}

const server = http.createServer(async (req, res) => {
  const reply = (code, data) => { res.writeHead(code, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'}); res.end(JSON.stringify(data)); };
  try {
    const code = allowed(req);
    if (code === 401) { res.writeHead(401, {'WWW-Authenticate': 'Basic realm="studio"'}); return res.end(); }
    if (code !== 200) { res.writeHead(code); return res.end(); }
    const parts = decodeURIComponent(new URL(req.url, 'http://x').pathname).split('/').filter(Boolean);
    if (!parts.length) return sendFile(req, res, path.join(store.ROOT, 'web/index.html'), {'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; media-src 'self' blob: data:; img-src 'self' blob: data:"});
    if (parts[0] === 'font') { const f = path.basename(parts[1] || ''); return sendFile(req, res, path.join(store.ROOT, 'node_modules/@fontsource/hind-siliguri/files', f), {'Content-Type': 'font/woff2'}); }
    if (parts[0] === 'editor.js') return sendFile(req, res, path.join(store.ROOT, 'web/editor.js'), {'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache'});
    if (parts[0] === 'player.js') return sendFile(req, res, await getPlayer(), {'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache'});
    if (parts[0] === 'music') return sendFile(req, res, path.join(store.ASSETS, 'music', path.basename(parts[1] || '')));
    if (parts[0] === 'logo') return sendFile(req, res, path.join(store.ASSETS, store.logoFile() || 'none'));
    if (parts[0] === 'file' && /^(video\.mp4|thumbnail\.png|(own-)?voice\.wav|music\.wav|media-[\w-]+\.\w+)$/.test(parts[2] || '')) return sendFile(req, res, path.join(store.dir(parts[1]), parts[2]), parts[3] === 'save' ? {'Content-Disposition': `attachment; filename="${parts[1]}-${parts[2]}"`} : {});
    if (parts[0] === 'api') return reply(200, await api(req, parts.slice(1)));
    res.writeHead(404); res.end();
  } catch (e) {
    if (res.headersSent) return res.destroy();
    if (!(e instanceof UserError)) console.error(e);
    reply(400, {error: e.code === 'ENOENT' ? 'ভিডিওটা পাওয়া যায়নি।' : e instanceof UserError || /[\u0980-\u09FF]/.test(e.message) ? e.message : 'ভেতরে একটা সমস্যা হয়েছে। আবার চেষ্টা দিন।'});
  }
});

const url = `http://127.0.0.1:${PORT}`;
const open = () => {
  if (process.env.NO_OPEN || !local) return;
  const [c, a] = process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  spawn(c, a, {detached: true, stdio: 'ignore'}).on('error', () => {}).unref();
};
server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') { console.log('Studio is already running. Opening it.'); open(); setTimeout(() => process.exit(0), 1500); } else throw e;
});
server.listen(PORT, HOST, () => {
  // আগেরবার মাঝপথে বন্ধ হয়ে থাকলে আবার চালানো যাবে
  for (const p of store.list()) if (p.status === 'working' || p.status === 'queued') { p.status = 'error'; p.error = 'কাজের মাঝে সফটওয়্যার বন্ধ হয়েছিল। "আবার চেষ্টা" দিন, যেখানে থেমেছিল সেখান থেকে চলবে।'; store.save(p); }
  console.log(`\n  Bangla Video Studio: ${url}\n  Keep this window open while you work. Close it to stop.\n`);
  open();
  beNice(); daily(); setInterval(daily, 30 * 60000).unref();
  getPlayer().catch((e) => console.error('player:', e.message));
  getBundle().catch((e) => console.error('bundle:', e.message));
});
