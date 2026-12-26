import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {DATA, settings} from './store.js';
const FILE = path.join(DATA, 'speed.json');
const speeds = () => { try { const s = JSON.parse(fs.readFileSync(FILE, 'utf8')); return s.host === os.hostname() ? s : {}; } catch { return {}; } };

export function profile(cpus = os.cpus().length, ram = os.totalmem() / 1e9, quality = settings().quality) {
  const auto = ram >= 7 && cpus >= 4 ? '1080' : '720', q = quality === 'auto' ? auto : quality;
  // একটা করে কোর খালি থাকে, যাতে রেন্ডারের সময়ও পিসি চালানো যায়
  return {quality: q, scale: {1080: 1, 720: 2 / 3, 540: 0.5}[q], concurrency: Math.max(1, Math.min(8, Math.floor(cpus / 2), Math.floor(ram / 1.5))), cache: Math.round(Math.min(5e8, ram * 0.04e9)), cpus, ram: Math.round(ram)};
}
export function saveSpeed(q, frames, sec) { fs.writeFileSync(FILE, JSON.stringify({...speeds(), host: os.hostname(), [q]: +(frames / sec).toFixed(2)})); }
export const machine = () => { const p = profile(), fps = speeds()[p.quality]; return {...p, minutes: fps ? Math.max(1, Math.round(1800 / fps / 60)) : null}; };
// রেন্ডার যেন অন্য কাজ আটকে না দেয়; ব্রাউজারও এই অগ্রাধিকার পায়
export const beNice = () => { try { os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* জরুরি নয় */ } };
