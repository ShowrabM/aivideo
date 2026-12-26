import {create} from './pipeline.js';

// key ছাড়াই চলা নমুনা। সূত্র দুটো আসল; দাবিগুলো সূত্রের সীমার মধ্যে রাখা।
const sources = [
  {id: 'S1', title: 'Migration of mineral oil from packaging materials to foodstuffs', year: '2009', journal: 'BfR, জার্মানি', url: 'https://www.bfr.bund.de/cm/349/migration_of_mineral_oil_from_packaging_materials_to_foodstuffs.pdf', text: 'Mineral oils from newspaper printing inks in recycled board can migrate to foodstuffs; migration should be minimised.'},
  {id: 'S2', title: 'Stopping use of printed papers to serve food', year: '2022', journal: 'BFSA নির্দেশনা, Financial Express', url: 'https://today.thefinancialexpress.com.bd/print/stopping-use-of-printed-papers-to-serve-food-1664808188', text: 'BFSA directive: selling food on printed paper is harmful and a punishable offence under the Food Safety Act 2013; use food-grade containers.'},
];
const scenes = [
  {type: 'hook', narration: 'সকালের গরম পরোটার সঙ্গে আপনি কি ছাপার কালিও খাচ্ছেন?', heading: 'পরোটার সঙ্গে কালিও?', icon: 'paper-parota', style: 'curious, slightly worried'},
  {type: 'explain', narration: 'দোকান থেকে পরোটা কিনলে অনেক সময় পুরোনো খবরের কাগজেই মুড়িয়ে দেয়। আমরাও কিছু না ভেবে নিয়ে নিই।', heading: 'রোজকার চেনা অভ্যাস', icon: 'newspaper', style: 'warm, conversational'},
  {type: 'flow', narration: 'ছাপার কালিতে খনিজ তেল থাকে। কাগজ থেকে সেই তেল খাবারে চলে যেতে পারে।', heading: 'কালি যেভাবে খাবারে যায়', items: [{icon: 'newspaper', label: 'ছাপা কাগজের কালি'}, {icon: 'fire', label: 'গরম ও তেলতেলে খাবার'}, {icon: 'flatbread', label: 'কালির তেল মিশতে পারে'}], sourceIds: ['S1'], style: 'clear, explaining'},
  {type: 'myth', narration: 'অনেকে ভাবেন, একটু কাগজে আর কী হবে। কিন্তু নিরাপদ খাদ্য কর্তৃপক্ষ ছাপা কাগজে খাবার দেওয়াকে ক্ষতিকর বলেছে।', myth: 'একটু কাগজে কিছু হয় না', fact: 'কর্তৃপক্ষ একে ক্ষতিকর বলেছে', heading: 'আসল কথা', icon: 'warning', sourceIds: ['S2'], style: 'serious but calm'},
  {type: 'compare', narration: 'সমাধান কিন্তু সহজ। খবরের কাগজ নয়, নিজের টিফিন বক্সে পরোটা নিন।', heading: 'বদলটা খুব ছোট', bad: {icon: 'paper-parota', label: 'ছাপা কাগজ'}, good: {icon: 'bento-box', label: 'নিজের টিফিন বক্স'}, style: 'hopeful'},
  {type: 'list', narration: 'বক্স না থাকলে দোকানিকে সাদা, ছাপাহীন কাগজ দিতে বলুন। আর বাসায় এনে খাবার সঙ্গে সঙ্গে প্লেটে তুলে রাখুন।', heading: 'আজ থেকেই তিনটা কাজ', items: [{icon: 'bento-box', label: 'বক্স সঙ্গে রাখুন'}, {icon: 'raised-hand', label: 'ছাপা কাগজে না বলুন'}, {icon: 'fork-and-knife-with-plate', label: 'দ্রুত প্লেটে তুলুন'}], style: 'friendly, practical'},
  {type: 'outro', narration: 'যিনি রোজ সকালে পরোটা আনেন, ভিডিওটা আজই তাঁকে পাঠান।', heading: 'আজই তাঁকে পাঠান', icon: 'megaphone', style: 'warm and encouraging'},
].map((s, i) => ({id: `s${i + 1}`, sub: '', sourceIds: [], items: [], ...s}));

export const addSample = () => create('ছাপা কাগজে মোড়ানো গরম পরোটা কতটা নিরাপদ', {
  title: 'খবরের কাগজে পরোটা: যা জানা দরকার', sources, scenes: structuredClone(scenes), next: 'voice', approved: true, silent: true, sample: true,
  package: {titles: [], thumb: {text: 'কালি খাচ্ছেন?', icon: 'paper-parota', badge: 'warning', color: 'chili'}, description: 'সকালের পরোটা খবরের কাগজে মুড়িয়ে আনছেন? ছাপার কালির তেল খাবারে মিশতে পারে।\nসহজ সমাধান: নিজের টিফিন বক্স।', facebook: 'আপনার এলাকার দোকানে পরোটা কীসে মুড়িয়ে দেয়?', tags: ['পরোটা', 'নিরাপদ খাদ্য', 'খাদ্য সচেতনতা'], hashtags: ['#নিরাপদখাদ্য', '#পরোটা', '#সচেতনতা', '#বাংলাদেশ']},
});
