// Claude Code বা Codex থেকে সরাসরি: npm run make -- script.json   অথবা   npm run make -- "বিষয়"
import fs from 'node:fs';
import path from 'node:path';
import {create, advance, live} from './pipeline.js';
import {cleanScenes, ruleCheck} from './agents.js';
import {load, dir} from './store.js';
import {beNice} from './machine.js';
import {addSample} from './sample.js';

beNice();
const arg = process.argv.slice(2).join(' ');
if (!arg) { console.log('npm run make -- script.json | "বিষয়" | sample'); process.exit(1); }
let p;
if (arg === 'sample') p = addSample();
else if (arg.endsWith('.json')) {
  const s = JSON.parse(fs.readFileSync(arg, 'utf8')), sources = s.sources || [], scenes = cleanScenes(s.scenes, sources);
  p = create(s.topic, {title: s.title || s.topic, sources, scenes, warnings: ruleCheck(scenes, sources), package: s.package || null, next: s.package ? 'voice' : 'package', silent: Boolean(s.silent)});
} else p = create(arg);
let last = '';
const t = setInterval(() => { const x = live.get(p.id)?.text; if (x && x !== last) console.log((last = x)); }, 1000);
await advance(p.id); clearInterval(t);
p = load(p.id);
console.log(p.status, p.error || '', p.warnings.map((w) => `${w.scene}: ${w.why}`).join('\n'), JSON.stringify(p.qa || {}), path.join(dir(p.id), 'video.mp4'));
process.exit(p.status === 'done' ? 0 : 1);
