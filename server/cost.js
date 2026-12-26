import fs from 'node:fs';
import path from 'node:path';
import {DATA, settings} from './store.js';

// প্রতি ১০ লাখ টোকেনে ডলার [ইনপুট, আউটপুট]; Google-এর দামের পাতা থেকে, ডিসেম্বর ২০২৬
const from2027 = () => Date.now() >= Date.UTC(2027, 0, 1);
const PRICE = {
  'gemini-3.8-flash': () => (from2027() ? [1.5, 7.5] : [0.75, 3.75]), 'gemini-3.5-flash-lite': () => [0.3, 2.5], 'gemini-3.1-flash-lite': () => [0.25, 1.5],
  'gemini-3.8-flash-tts': () => (from2027() ? [1, 18] : [0.5, 9]), 'gemini-3.8-flash-lite-tts': () => (from2027() ? [1, 18] : [0.5, 9]),
};
const FILE = path.join(DATA, 'usage.json');
const month = () => new Date().toISOString().slice(0, 7);
const read = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return {}; } };
export const spent = () => read()[month()] || {usd: 0, calls: 0};
export const overCap = () => spent().usd >= settings().monthlyCap;
export function record(model, usage = {}) {
  const [i, o] = (PRICE[model] || (() => [1.5, 18]))(), input = usage.total_input_tokens || 0;
  const output = Math.max((usage.total_output_tokens || 0) + (usage.total_thought_tokens || 0), (usage.total_tokens || 0) - input);
  const all = read(), m = (all[month()] ??= {usd: 0, calls: 0});
  m.usd = +(m.usd + (input * i + output * o) / 1e6).toFixed(6); m.calls++;
  fs.writeFileSync(FILE, JSON.stringify(all));
}
