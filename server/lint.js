// yt-script/hookscore.py, yt-package/title.py ইত্যাদির বাংলা সংস্করণ।
// মূলগুলো শুধু a-z ধরে, তাই বাংলা লেখায় কাজ করে না।
export const words = (t) => (t.toLowerCase().match(/[\p{L}\p{M}\p{N}%$'’\u200c\u200d]+/gu) || []);
export const digits = (t) => t.replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d));
const has = (list) => (w) => list.some((x) => w === x || (x.endsWith('*') && w.startsWith(x.slice(0, -1))));
const FILLER = has(['আসলে', 'মূলত', 'খুব', 'অনেক', 'বন্ধুরা', 'স্বাগতম', 'আজকের', 'ভিডিও*', 'সাবস্ক্রাইব', 'চ্যানেল*', 'হ্যালো', 'guys', 'video']);
const VAGUE = has(['অসাধারণ', 'অবিশ্বাস্য', 'সেরা', 'দারুণ', 'ভয়ংকর', 'ভয়ঙ্কর', 'চমকপ্রদ', 'গোপন', 'আশ্চর্য', 'amazing', 'secret', 'best']);
const YOU = has(['আপনি', 'আপনার*', 'আপনাকে', 'আপনাদের', 'তুমি', 'তোমার', 'you', 'your']);
const STAKE = has(['ক্ষতি*', 'ঝুঁকি*', 'বিষ*', 'রোগ*', 'অসুস্থ*', 'ক্যান্সার*', 'ক্যানসার*', 'বন্ধ', 'ভুল', 'আগে', 'কখনো', 'না', 'নয়', 'মৃত্যু*', 'খরচ', 'stop', 'risk']);
const CURIOUS = has(['কেন', 'কীভাবে', 'কিভাবে', 'কী', 'কি', 'কোন', 'কিন্তু', 'অথচ', 'জানেন', 'কেউ', 'প্রায়', 'আগে', 'why', 'how', 'what']);
const NUM = /[0-9]+|\b(এক|দুই|তিন|চার|পাঁচ|ছয়|সাত|আট|নয়|দশ)(টা|টি|জন|বার)/gu;
const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)));
const count = (w, f) => w.filter(f).length;
const FIX = {
  নির্দিষ্টতা: 'বিশেষণ বাদ দিয়ে নির্দিষ্ট জিনিস, জায়গা বা সংখ্যা দিন', সম্বোধন: 'প্রথম ছয় শব্দে "আপনি" বা "আপনার" আনুন',
  ঝুঁকি: 'না জানলে কী ক্ষতি, সেটা বলুন', কৌতূহল: 'প্রশ্ন খোলা রাখুন, উত্তর এখনই দেবেন না', দৈর্ঘ্য: '৬ থেকে ১৮ শব্দে রাখুন',
};
const CONCRETE = has(['পরোটা*', 'কাগজ*', 'তেল*', 'বাজার*', 'হোটেল*', 'টিফিন*', 'চা*', 'মাছ*', 'দুধ*', 'হলুদ*', 'মুড়ি*', 'ফুচকা*', 'সিঙ্গারা*', 'রাস্তা*', 'দোকান*', 'পলিথিন*', 'প্লাস্টিক*', 'সকাল*', 'বাচ্চা*', 'শিশু*']);

export function scoreHook(t) {
  const w = words(t), n = w.length, nums = (digits(t).match(NUM) || []).length;
  const p = {
    নির্দিষ্টতা: n ? clamp(34 + nums * 22 + Math.min(44, count(w, CONCRETE) * 22) - count(w, VAGUE) * 16 - count(w, FILLER) * 6) : 0,
    সম্বোধন: clamp(26 + count(w, YOU) * 20 + (w.slice(0, 6).some(YOU) ? 30 : 0)),
    ঝুঁকি: clamp(22 + count(w, STAKE) * 26 + (nums ? 14 : 0)),
    কৌতূহল: clamp(24 + count(w, CURIOUS) * 20 + (/[?？]\s*$/.test(t.trim()) ? 18 : 0)),
    দৈর্ঘ্য: !n ? 0 : n >= 6 && n <= 18 ? 100 : n < 6 ? Math.max(30, 100 - (6 - n) * 14) : Math.max(10, 100 - (n - 18) * 7),
  };
  const v = Object.values(p), score = Math.round(0.6 * (v.reduce((a, b) => a + b) / 5) + 0.4 * Math.min(...v));
  const weakest = Object.keys(p).reduce((a, b) => (p[b] < p[a] ? b : a));
  return {text: t, score, band: score >= 62 ? 'শক্তিশালী' : score >= 45 ? 'চলবে' : 'দুর্বল', parts: p, fix: FIX[weakest]};
}

const STOP = has(['এই', 'ও', 'এবং', 'কি', 'কী', 'না', 'যে', 'এর', 'করে', 'থেকে', 'the', 'a']);
export const glyphs = (t) => [...new Intl.Segmenter('bn', {granularity: 'grapheme'}).segment(t)].length;
export function lintTitle(title, thumb = '') {
  const w = words(title), n = glyphs(title.trim()), issues = [];
  if (title.length > 100) issues.push('YouTube-এর সীমা ১০০ অক্ষর, এটা তার বেশি');
  else if (n > 60) issues.push('৬০ অক্ষরের বেশি, সার্চে শেষটা কেটে যাবে');
  else if (n > 40) issues.push('মোবাইলে শেষের অংশ কেটে যেতে পারে, আসল কথা শুরুতে রাখুন');
  if (w.some(VAGUE)) issues.push('অস্পষ্ট বিশেষণ আছে, নির্দিষ্ট কিছু লিখুন');
  if (w.slice(0, 3).every(STOP)) issues.push('প্রথম তিন শব্দে মূল বিষয় নেই');
  if (thumb) {
    const same = [...new Set(words(thumb).filter((x) => !STOP(x) && w.includes(x)))];
    if (same.length) issues.push(`থাম্বনেইলে টাইটেলের কথাই আছে: ${same.join(', ')}`);
    if (words(thumb).length > 4) issues.push('থাম্বনেইলে ৩-৪ শব্দের বেশি পড়া যায় না');
  }
  return {title, chars: n, score: clamp(100 - issues.length * 16), issues};
}

const ts = (s) => s.replace(',', '.').split(':').reduce((a, b) => a * 60 + parseFloat(b), 0);
export function parseCues(raw) {
  const cues = [];
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/(\d[\d:.,]+)\s*-->\s*(\d[\d:.,]+)/);
    if (m) cues.push({from: ts(m[1]), to: ts(m[2]), text: ''});
    else if (cues.length && line.trim() && !/^\d+$/.test(line.trim())) cues.at(-1).text += (cues.at(-1).text ? ' ' : '') + line.trim();
  }
  return cues.filter((c) => c.text);
}
const FILL = /^[\s,.।-]*((উম+|আ+|মানে|তো|আচ্ছা|ঠিক আছে|আসলে|হ্যাঁ|um+|uh+|so|okay)[\s,.।-]*)+$/iu;
export function deadAir(raw, floor = 0.45) {
  const cues = parseCues(raw), cuts = [];
  let prev = null;
  cues.forEach((c, i) => {
    if (FILL.test(c.text)) cuts.push({kind: 'ফাঁকা কথা', from: c.from, to: c.to, why: c.text});
    const gap = i ? c.from - cues[i - 1].to : 0;
    if (gap > floor) cuts.push({kind: 'নীরবতা', from: +(cues[i - 1].to + floor / 2).toFixed(2), to: +(c.from - floor / 2).toFixed(2), why: `${gap.toFixed(2)} সেকেন্ড ফাঁকা`});
    if (!FILL.test(c.text)) {
      const a = prev && words(prev.text).slice(0, 5).join(' '), b = words(c.text).slice(0, 5).join(' ');
      if (a && a === b && words(c.text).length >= 3) cuts.push({kind: 'পুনরাবৃত্তি', from: prev.from, to: prev.to, why: a});
      prev = c;
    }
  });
  return cuts;
}
export function retention(csv, duration) {
  const rows = digits(csv).split(/\r?\n/).map((l) => l.split(/[,\t;]/).map((x) => x.replace(/["%\s]/g, '')).filter((x) => x && !isNaN(x)).map(Number)).filter((r) => r.length > 1);
  if (rows.length < 8) return null;
  const pct = Math.max(...rows.map((r) => r[0])) <= 100.5, at = (x) => (pct && duration ? (x / 100) * duration : x);
  const cut = pct ? (duration ? 3000 / duration : 10) : 30;
  const drops = rows.slice(1).map((r, i) => ({from: rows[i][0], at: at(rows[i][0]), lost: +(rows[i][1] - r[1]).toFixed(2)})).filter((d) => d.lost > 0.8).sort((a, b) => b.lost - a.lost).slice(0, 5);
  const leak = rows[0][1] - Math.min(...rows.filter((r) => r[0] <= cut).map((r) => r[1]));
  return {hookLeak: +leak.toFixed(1), verdict: leak < 25 ? 'ভালো' : leak < 40 ? 'দুর্বল' : 'খুব দুর্বল', unit: pct && !duration ? '%' : 'সেকেন্ড', drops};
}
