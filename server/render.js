import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {ROOT, ASSETS, dir, logoFile, settings} from './store.js';
import {profile, saveSpeed} from './machine.js';
import {UserError} from './llm.js';

const VIDEO = path.join(ROOT, 'video'), CACHE = path.join(ROOT, '.cache');
const TYPES = {'.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.html': 'text/html; charset=utf-8', '.txt': 'text/plain; charset=utf-8'};

export function sendFile(req, res, file, headers = {}) {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
  const size = fs.statSync(file).size, m = (req.headers.range || '').match(/^bytes=(\d*)-(\d*)$/);
  const h = {'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff', ...headers};
  let a = 0, b = size - 1;
  if (m && (m[1] || m[2])) { a = m[1] ? +m[1] : Math.max(0, size - +m[2]); b = m[1] && m[2] ? Math.min(+m[2], b) : b; if (a > b) { res.writeHead(416, {'Content-Range': `bytes */${size}`}); return res.end(); } h['Content-Range'] = `bytes ${a}-${b}/${size}`; }
  res.writeHead(m ? 206 : 200, {...h, 'Content-Length': b - a + 1});
  if (req.method === 'HEAD' || !size) return res.end();
  fs.createReadStream(file, {start: a, end: b}).on('error', () => res.destroy()).pipe(res);
}

export function findBrowser() {
  const c = process.platform === 'win32'
    ? [process.env['ProgramFiles'], process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean).flatMap((p) => [`${p}\\Google\\Chrome\\Application\\chrome.exe`, `${p}\\Microsoft\\Edge\\Application\\msedge.exe`])
    : process.platform === 'darwin' ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge']
    : ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable'];
  return c.find((f) => fs.existsSync(f));
}
const browser = () => { const e = findBrowser(); return e ? {browserExecutable: e, chromeMode: 'chrome-for-testing'} : {}; };

let bundling;
export function getBundle() {
  const v = createRequire(import.meta.url)('remotion/package.json').version;
  const h = crypto.createHash('sha1').update(v);
  for (const f of fs.readdirSync(VIDEO).sort()) h.update(f).update(fs.readFileSync(path.join(VIDEO, f)));
  const out = path.join(CACHE, `bundle-${h.digest('hex').slice(0, 12)}`);
  if (fs.existsSync(path.join(out, 'ok'))) return Promise.resolve(out);
  return (bundling ??= (async () => {
    for (const d of fs.existsSync(CACHE) ? fs.readdirSync(CACHE) : []) if (d.startsWith('bundle-')) fs.rmSync(path.join(CACHE, d), {recursive: true, force: true});
    fs.mkdirSync(CACHE, {recursive: true});
    const {bundle} = await import('@remotion/bundler');
    await bundle({entryPoint: path.join(VIDEO, 'index.jsx'), outDir: out});
    fs.writeFileSync(path.join(out, 'ok'), '');
    return out;
  })().finally(() => { bundling = null; }));
}

// রেন্ডারের ব্রাউজার যেন ছবি-অডিও পায়, তার জন্য কেবল এই কম্পিউটারে খোলা অস্থায়ী সার্ভার
async function mediaServer(id) {
  const token = crypto.randomBytes(12).toString('hex');
  const s = http.createServer((req, res) => {
    const m = decodeURIComponent(new URL(req.url, 'http://x').pathname).match(/^\/([0-9a-f]+)\/(p|a)\/(.+)$/);
    const base = m && (m[2] === 'p' ? dir(id) : ASSETS), f = m && path.resolve(base, m[3]);
    if (!m || m[1] !== token || !f.startsWith(base + path.sep)) { res.writeHead(404); return res.end(); }
    sendFile(req, res, f, {'Access-Control-Allow-Origin': '*'});
  });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const u = `http://127.0.0.1:${s.address().port}/${token}`;
  return {project: (f) => `${u}/p/${f.split('/').map(encodeURIComponent).join('/')}`, asset: (f) => `${u}/a/${f.split('/').map(encodeURIComponent).join('/')}`, close: () => { s.closeAllConnections(); s.close(); }};
}

// এডিটরের লাইভ প্রিভিউ আর আসল রেন্ডার একই জিনিস থেকে তৈরি হয়
export function videoProps(p, line, url) {
  const st = settings(), src = Object.fromEntries(p.sources.map((s) => [s.id, s])), brand = {name: st.channel, logo: logoFile() ? url.logo() : ''};
  const scenes = line.map((s) => ({...s, media: s.media && {kind: s.media.kind, src: url.project(s.media.file)}, sourceLabel: s.sourceIds.map((i) => src[i]).filter(Boolean).slice(0, 1).map((x) => `${x.journal || x.title}, ${x.year}`)[0] || ''}));
  const watermark = st.wmOn ? {text: st.wmText || (st.wmLogo ? '' : st.channel), logo: st.wmLogo ? brand.logo : '', pos: st.wmPos, size: st.wmSize, opacity: st.wmOpacity} : null;
  return {scenes, brand, frames: scenes.length ? scenes.at(-1).from + scenes.at(-1).frames : 1, watermark, musicVolume: p.musicVolume ?? 0.16,
    voice: p.voice ? url.project(p.voice) : null, music: p.music ? (p.music.startsWith('music/') ? url.asset(p.music) : url.project(p.music)) : null};
}

// ব্রাউজারে চলা প্রিভিউ ইঞ্জিন
let playing;
export function getPlayer() {
  const src = [path.join(ROOT, 'web/player.jsx'), ...fs.readdirSync(VIDEO).map((f) => path.join(VIDEO, f))], out = path.join(CACHE, 'player.js');
  if (fs.existsSync(out) && src.every((f) => fs.statSync(f).mtimeMs < fs.statSync(out).mtimeMs)) return Promise.resolve(out);
  return (playing ??= import('esbuild').then(({build}) => build({entryPoints: [src[0]], outfile: out, bundle: true, minify: true, format: 'iife', target: 'es2022', loader: {'.css': 'empty'}, define: {'process.env.NODE_ENV': '"production"'}, logLevel: 'error'})).then(() => out).finally(() => { playing = null; }));
}

export async function renderProject(p, step = () => {}, job = {}) {
  step('ভিডিওর ইঞ্জিন প্রস্তুত হচ্ছে (প্রথমবার একটু সময় লাগে)', 0);
  const serveUrl = await getBundle();
  const {renderMedia, renderStill, selectComposition, openBrowser, makeCancelSignal} = await import('@remotion/renderer');
  const m = await mediaServer(p.id), out = dir(p.id), b = browser(), q = {fixes: [], problems: []};
  const chrome = await openBrowser('chrome', b);
  try {
    const inputProps = videoProps(p, p.timeline, {...m, logo: () => m.asset(logoFile())}), {scenes, brand, frames} = inputProps;
    const base = {serveUrl, puppeteerInstance: chrome, ...b, logLevel: 'error'};
    const shoot = async (id, props, frame, output) => {
      const inputProps = {...props, qa: true};
      let bad = true; // QA "ok" না বললে ঠিক ধরা হবে না
      const composition = await selectComposition({...base, id, inputProps});
      await renderStill({...base, composition, inputProps, frame, output, onBrowserLog: (l) => { if (l.text.includes('[QA] ok')) bad = false; }});
      return bad;
    };
    // QA এজেন্ট: প্রতিটা দৃশ্য আলাদা করে দেখা, লেখা না আঁটলে ছোট করে আবার
    fs.mkdirSync(path.join(out, 'frames'), {recursive: true});
    for (const [i, s] of scenes.entries()) {
      if (job.stop) throw new UserError('আপনি থামিয়েছেন।');
      step(`QA দৃশ্য ${i + 1}/${scenes.length} দেখছে`, 0.02 + 0.13 * (i / scenes.length));
      let ok = false;
      for (let t = 0; t < 6 && !ok; t++) {
        s.k = 0.9 ** t;
        ok = !(await shoot('Short', {scenes: [{...s, from: 0}], brand, frames: s.frames}, Math.floor(s.frames * 0.72), path.join(out, 'frames', `${s.id}.png`)));
        if (!ok && t === 0) q.fixes.push(`দৃশ্য ${i + 1}: লেখা বেরিয়ে যাচ্ছিল, আকার ঠিক করা হয়েছে`);
      }
      if (!ok) q.problems.push(`দৃশ্য ${i + 1}-এর লেখা খুব লম্বা, ছোট করুন`);
    }
    if (p.package) {
      step('থাম্বনেইল তৈরি হচ্ছে', 0.16);
      const photo = p.package.thumb.photo && m.project(p.package.thumb.photo);
      for (let t = 0, bad = true; bad && t < 8; t++) bad = await shoot('Thumb', {thumb: {...p.package.thumb, photo, k: 0.88 ** t}, brand}, 0, path.join(out, 'thumbnail.png'));
    }
    p.timeline.forEach((s, i) => { s.k = scenes[i].k; });
    const composition = await selectComposition({...base, id: 'Short', inputProps});
    const {cancelSignal, cancel} = makeCancelSignal(), m0 = profile(), t0 = Date.now();
    job.cancel = cancel; if (job.stop) cancel();
    const tmp = path.join(out, 'rendering.mp4');
    await renderMedia({...base, composition, inputProps, codec: 'h264', crf: 21, x264Preset: 'veryfast', scale: m0.scale, concurrency: m0.concurrency, cancelSignal, outputLocation: tmp, offthreadVideoCacheSizeInBytes: m0.cache,
      onProgress: ({progress}) => { const left = progress > 0.05 ? Math.ceil(((Date.now() - t0) / progress) * (1 - progress) / 60000) : 0; step(`রেন্ডার হচ্ছে ${Math.round(progress * 100)}%${left ? `, আর প্রায় ${left} মিনিট` : ''}`, 0.18 + progress * 0.8); }})
      .catch((e) => { fs.rmSync(tmp, {force: true}); throw job.stop ? new UserError('আপনি থামিয়েছেন।') : e; });
    saveSpeed(m0.quality, frames, (Date.now() - t0) / 1000);
    const {getVideoMetadata} = await import('@remotion/renderer');
    const meta = await getVideoMetadata(tmp);
    if (Math.abs(meta.durationInSeconds - frames / 30) > 0.5) q.problems.push('ভিডিওর দৈর্ঘ্য মেলেনি');
    if (frames / 30 > 180) q.problems.push('ভিডিও ৩ মিনিটের বেশি, YouTube Shorts হবে না');
    fs.renameSync(tmp, path.join(out, 'video.mp4'));
    q.quality = m0.quality; q.renderMinutes = +((Date.now() - t0) / 60000).toFixed(1);
    q.seconds = Math.round(frames / 30);
    return q;
  } finally { await chrome.close({silent: true}).catch(() => {}); m.close(); }
}
