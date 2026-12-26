import test from 'node:test';
import assert from 'node:assert/strict';
import {scoreHook, lintTitle, deadAir, retention} from '../lint.js';
import {cleanScenes, ruleCheck} from '../agents.js';
import {splitScenes, timeline, phrases, wav, fromWav, compose, RATE} from '../audio.js';
import {parseJson} from '../llm.js';

test('বাংলা হুক: ভালোটা দুর্বলটার চেয়ে বেশি পায়', () => {
  const good = scoreHook('আপনি কি জানেন রোজ সকালের পরোটার সঙ্গে কী ক্ষতি ডেকে আনছেন?');
  const bad = scoreHook('হ্যালো বন্ধুরা স্বাগতম আজকের ভিডিওতে');
  assert.ok(good.score > bad.score + 20, `${good.score} vs ${bad.score}`);
});
test('থাম্বনেইল টাইটেলের বাংলা কথা আবার বললে ধরে', () => {
  assert.ok(lintTitle('পরোটা মোড়ানো কাগজ', 'পরোটা কাগজ').issues.some((x) => x.includes('পরোটা')));
  assert.ok(!lintTitle('পরোটা মোড়ানো কাগজ', 'কালি খাচ্ছেন?').issues.length);
});
test('SRT থেকে নীরবতা ও পুনরাবৃত্তি', () => {
  const k = deadAir('1\n00:00:00,000 --> 00:00:02,000\nআমরা আজ তেল নিয়ে বলব\n\n2\n00:00:04,000 --> 00:00:06,000\nআমরা আজ তেল নিয়ে বলব ঠিক\n').map((c) => c.kind);
  assert.deepEqual(k.sort(), ['নীরবতা', 'পুনরাবৃত্তি'].sort());
});
test('retention CSV', () => {
  const r = retention('pos,ret\n' + [100, 90, 60, 58, 57, 56, 55, 54, 53, 52].map((y, i) => `${i * 5},${y}`).join('\n'), 60);
  assert.equal(r.drops[0].lost, 30); assert.equal(r.verdict, 'খুব দুর্বল');
});
test('AI-এর এলোমেলো উত্তর নিরাপদ হয়', () => {
  const s = cleanScenes([{narration: 'ক', type: 'xx', icon: '<script>', sourceIds: ['S9']}, {narration: 'খ', type: 'list', items: []}, {narration: 'গ', type: 'compare'}], [{id: 'S1'}]);
  assert.deepEqual(s.map((x) => x.type), ['hook', 'explain', 'outro']);
  assert.deepEqual(s[0].sourceIds, []); assert.equal(s[0].icon, 'light-bulb');
  assert.throws(() => cleanScenes('না', []));
});
test('প্রমাণহীন দাবি ও সংখ্যা আটকায়', () => {
  const src = [{id: 'S1', title: 't', year: '2020', text: 'found in 45 samples'}], mk = (narration, sourceIds = []) => [{id: 's1', narration, sourceIds}];
  assert.ok(ruleCheck(mk('এটা ক্যান্সারের অন্যতম কারণ'), src).length >= 2);
  assert.equal(ruleCheck(mk('৪৫টি নমুনায় পাওয়া গেছে', ['S1']), src).length, 0);
  assert.equal(ruleCheck(mk('৯০টি নমুনায় পাওয়া গেছে', ['S1']), src).length, 1);
});
const tone = (plan) => { const a = []; for (const [sec, on] of plan) for (let i = 0; i < sec * RATE; i++) a.push(on ? Math.sin(i / 8) * 9000 : 0); return Int16Array.from(a); };
test('এক অডিওকে আসল বিরতিতে দৃশ্যে ভাগ করে', () => {
  // ছোট বিরতি (০.২) বাক্যের ভেতরে, বড় বিরতি (০.৮) দৃশ্যের মাঝে
  const pcm = tone([[2, 1], [0.2, 0], [1.6, 1], [0.8, 0], [3, 1], [0.8, 0], [2, 1]]);
  const c = splitScenes(pcm, ['x'.repeat(40), 'x'.repeat(28), 'x'.repeat(24)]);
  assert.ok(Math.abs(c[1] - 4.2) < 0.1 && Math.abs(c[2] - 8) < 0.1, c.join());
  const t = timeline(['x'.repeat(40), 'x'.repeat(28), 'x'.repeat(24)].map((narration, i) => ({id: `s${i}`, narration})), pcm);
  t.forEach((s, i) => { assert.ok(s.captions[0].from >= 0 && s.captions.at(-1).to <= s.frames + 1); if (i) assert.equal(s.from, t[i - 1].from + t[i - 1].frames); });
});
test('সাবটাইটেলে কোনো শব্দ হারায় না', () => {
  const s = 'দোকান থেকে পরোটা কিনলে, অনেক সময় পুরোনো খবরের কাগজেই মুড়িয়ে দেয়। আমরা নিই!';
  assert.equal(phrases(s).join(' '), s);
});
test('WAV আর মিউজিক', () => {
  const m = compose(5, [0, 2], 3); assert.equal(m.length, 5 * RATE); assert.deepEqual(fromWav(wav(m)), m);
  assert.ok(m.reduce((a, b) => Math.max(a, Math.abs(b)), 0) > 15000);
});
test('JSON উদ্ধার', () => assert.deepEqual(parseJson('এই নিন:\n```json\n[{"a":1}]\n```'), [{a: 1}]));
import {score, summarize, importCsv} from '../keywords.js';
import {profile} from '../machine.js';
test('কিওয়ার্ড: আসল চাহিদা বেশি হলে স্কোর বেশি, ভিড় বেশি হলে কম', () => {
  const y = (perDay, fresh) => ({text: 'পোড়া তেল', yt: {perDay, fresh}});
  assert.ok(score(y(1000, 3)) > score(y(20, 3))); assert.ok(score(y(1000, 3)) > score(y(1000, 15)));
  assert.ok(score({text: 'পোড়া তেল', volume: 50000}) > score({text: 'পোড়া তেল', volume: 50}));
  const s = summarize([{snippet: {title: 'a', publishedAt: '2026-01-01'}, statistics: {viewCount: '1000'}}], Date.parse('2026-01-11'));
  assert.equal(s.perDay, 100);
});
test('ভুল CSV ধরা পড়ে', () => assert.throws(() => importCsv(Buffer.from('a,b\n1,2'))));
test('পুরোনো পিসিতে হালকা, ভালো পিসিতে ভারী রেন্ডার', () => {
  assert.deepEqual([profile(2, 4, 'auto').quality, profile(2, 4, 'auto').concurrency], ['720', 1]);
  assert.deepEqual([profile(4, 8.5, 'auto').quality, profile(4, 8.5, 'auto').concurrency], ['1080', 2]);
  assert.equal(profile(16, 32, 'auto').concurrency, 8);
});
import fs from 'node:fs';
import path from 'node:path';
import {DATA} from '../store.js';
test('Keyword Planner-এর UTF-16 CSV থেকে ভলিউম', () => {
  const f = path.join(DATA, 'volumes.json'), old = fs.existsSync(f) ? fs.readFileSync(f) : null;
  try {
    const t = 'Keyword Stats\nDec 2026\nKeyword\tCurrency\tAvg. monthly searches\nপোড়া তেল\tBDT\t1,300\n"নিরাপদ খাদ্য"\tBDT\t1K – 10K\nফাঁকা\tBDT\t\n';
    assert.equal(importCsv(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(t, 'utf16le')])), 2);
    const v = JSON.parse(fs.readFileSync(f, 'utf8'));
    assert.equal(v['পোড়া তেল'.normalize('NFC')], 1300); assert.equal(v['নিরাপদ খাদ্য'.normalize('NFC')], 3162);
  } finally { old ? fs.writeFileSync(f, old) : fs.rmSync(f, {force: true}); }
});

import {arrange, preview} from '../pipeline.js';
import {addSample} from '../sample.js';
import {dir} from '../store.js';
test('এডিটর: দৃশ্য সরানো, সময় বদল, আর অন্য ফোল্ডারের ফাইল আটকানো', () => {
  const p = addSample();
  try {
    const s = structuredClone(p.scenes); [s[1], s[2]] = [s[2], s[1]]; s[1].sec = 9; s[3].media = {kind: 'image', file: '../../.env'};
    const n = arrange(p.id, {scenes: s, musicVolume: 7}), v = preview(n);
    assert.equal(n.scenes[1].type, 'flow'); assert.equal(v.scenes[1].frames, 270); assert.equal(n.scenes[3].media, undefined); assert.equal(n.musicVolume, 1); assert.equal(n.dirty, true);
    assert.equal(v.frames, v.scenes.at(-1).from + v.scenes.at(-1).frames);
  } finally { fs.rmSync(dir(p.id), {recursive: true, force: true}); }
});
