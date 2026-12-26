// ভিডিও এডিটর: মাঝে লাইভ প্রিভিউ, নিচে টাইমলাইন, বাঁয়ে টুল, ডানে বাছাই করা দৃশ্য
let E = null;
const I = Object.fromEntries(Object.entries({
  back: 'M15 5l-7 7 7 7', undo: 'M9 7L4 12l5 5M4 12h10a5 5 0 010 10', redo: 'M15 7l5 5-5 5M20 12H10a5 5 0 000 10', play: 'M7 4.500v15l12-7.500z', pause: 'M8 5v14M16 5v14', start: 'M6 5v14M18 5l-9 7 9 7z',
  add: 'M12 5v14M5 12h14', copy: 'M9 9h11v11H9zM15 9V4H4v11h5', del: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5', left: 'M20 12H5M11 6l-6 6 6 6', right: 'M4 12h15M13 6l6 6-6 6',
  media: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01', voice: 'M12 3a3 3 0 013 3v5a3 3 0 01-6 0V6a3 3 0 013-3zM5 11a7 7 0 0014 0M12 18v3', music: 'M9 18V5l11-2v13M9 18a3 3 0 11-3-3 3 3 0 013 3zM20 16a3 3 0 11-3-3 3 3 0 013 3z',
  wm: 'M12 3s6 6.500 6 11a6 6 0 01-12 0c0-4.500 6-11 6-11z', thumb: 'M3 6h18v12H3zM10 9.500v5l4-2.500z', post: 'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5', agents: 'M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM18 16l1 2 2 1-2 1-1 2-1-2-2-1 2-1z', out: 'M12 15V4M8 8l4-4 4 4M5 14v6h14v-6',
}).map(([k, d]) => [k, `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`]));
const TOOLS = {media: 'ছবি', voice: 'কণ্ঠ', music: 'মিউজিক', wm: 'ওয়াটারমার্ক', thumb: 'থাম্বনেইল', post: 'পোস্ট', agents: 'এজেন্ট', out: 'ভিডিও'};
const LOOK = {explain: 'একটা ছবি ও লেখা', flow: 'ধাপে ধাপে (৩টা)', list: 'তালিকা', compare: 'তুলনা', myth: 'ভুল ধারণা / আসল কথা'};
const SKIN = {chili: ['#CF3A24', 'লাল'], green: ['#0E4A36', 'সবুজ'], cream: ['#FFF4DC', 'ক্রিম'], turmeric: ['#F4B02A', 'হলুদ']};
const clock = (f) => { const s = Math.max(0, f) / 30; return bn(`${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s * 10) % 10)}`); };
const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'range';

function closeEditor() { if (!E) return; clearTimeout(E.t); if (E.dirty) save(); E.play?.close(); E.th?.close(); E = null; document.body.classList.remove('ed'); }

async function project(id, p) {
  clearTimeout(timer);
  try { p ??= await api('projects/' + id); } catch (e) { closeEditor(); app.innerHTML = `<p>${esc(e.message)}</p>`; return; }
  if (location.hash !== '#v/' + id) return;
  if (E?.id !== id) shell(id);
  const was = E.busy; E.busy = Boolean(p.live) || !p.scenes.length;
  E.p = p;
  if (E.busy) { if (!was) { E.play?.close(); E.play = null; } working(); if (p.live) timer = setTimeout(() => project(id), 1500); return; }
  E.scenes = structuredClone(p.scenes); E.pv = p.preview; E.sel = Math.min(E.sel, E.scenes.length - 1);
  if (was) { E.undo = []; E.redo = []; E.fit = true; if (p.status === 'done') E.tool = 'out'; }
  all();
}

function shell(id) {
  closeEditor();
  E = {id, sel: 0, tool: 'media', slot: '', frame: 0, z: 1, fit: true, undo: [], redo: [], ver: 0, chain: Promise.resolve()};
  document.body.classList.add('ed');
  app.innerHTML = `<div class="top"><button class="ic" data-go="make" title="সব ভিডিও" aria-label="সব ভিডিও">${I.back}</button><input type="text" id="ttl" aria-label="ভিডিওর নাম"><span id="sv" role="status"></span><span class="sp"></span><button class="ic" data-ed="undo" title="আগের অবস্থায় (Ctrl+Z)" aria-label="আগের অবস্থায়">${I.undo}</button><button class="ic" data-ed="redo" title="আবার করো (Ctrl+Y)" aria-label="আবার করো">${I.redo}</button><span id="main"></span></div>
  <div id="bar"></div>
  <div class="rail" role="tablist">${Object.entries(TOOLS).map(([k, t]) => `<button role="tab" data-tool="${k}">${I[k]}<span>${t}</span></button>`).join('')}</div>
  <section class="panel" id="panel"></section>
  <section class="stage" id="stage"><div id="screen"></div></section>
  <section class="insp" id="insp"></section>
  <section class="tl"><div class="tools"><span class="g"><button class="ic" data-ed="add" title="নতুন দৃশ্য" aria-label="নতুন দৃশ্য">${I.add}</button><button class="ic" data-ed="copy" title="দৃশ্যের কপি" aria-label="দৃশ্যের কপি">${I.copy}</button><button class="ic" data-ed="left" title="আগে সরাও" aria-label="আগে সরাও">${I.left}</button><button class="ic" data-ed="right" title="পরে সরাও" aria-label="পরে সরাও">${I.right}</button><button class="ic" data-ed="del" title="দৃশ্য মুছুন (Delete)" aria-label="দৃশ্য মুছুন">${I.del}</button></span>
    <span class="g mid"><button class="ic" data-ed="start" title="শুরুতে" aria-label="শুরুতে">${I.start}</button><button class="ic big" id="pp" data-ed="play" title="চালাও (Space)" aria-label="চালাও">${I.play}</button><span id="clk"></span></span>
    <label class="g zoom">জুম <input type="range" id="zoom" min="0.4" max="5" step="0.05" aria-label="টাইমলাইনের জুম"></label></div>
    <div class="tlb" id="tlb"><div id="tracks"></div></div></section>`;
}

// ---------- কাজ চলার সময়
function working() {
  const p = E.p, at = st.stages.indexOf(p.next), l = p.live;
  head();
  $('#panel').innerHTML = logHtml(); $('#insp').innerHTML = '<p class="mut">এজেন্টরা কাজ শেষ করলে এখানে প্রতিটা দৃশ্য বদলাতে পারবেন।</p>'; $('#tracks').innerHTML = '';
  app.querySelectorAll('[data-tool]').forEach((b) => { b.disabled = true; b.setAttribute('aria-selected', b.dataset.tool === 'agents'); });
  $('#screen').className = 'work';
  $('#screen').innerHTML = `<h2>${l ? esc(l.text) : p.status === 'error' ? 'কাজ থেমে গেছে' : 'লাইনে আছে'}</h2><div class="bar"><i style="width:${Math.round(l?.stage === 'render' ? 40 + l.progress * 60 : Math.max(0, at) * 5.7)}%"></i></div>
    <ol>${st.stages.map((s, i) => `<li class="${i < at ? 'ok' : i === at ? 'on' : ''}">${STEP[s]}</li>`).join('')}</ol>${l ? '<button class="btn alt" data-ed="stop">থামাও</button>' : ''}`;
}
const logHtml = () => `<h2>এজেন্টদের কাজ</h2>${E.p.log?.length ? `<ul class="log">${E.p.log.map((l) => `<li><b>${esc(l.who)}</b><span>${esc(l.what)}</span></li>`).join('')}</ul>` : '<p class="mut">এখনো কিছু হয়নি।</p>'}`;

// ---------- আঁকা
function all() { head(); app.querySelectorAll('[data-tool]').forEach((b) => (b.disabled = false)); draw(); panel(); inspector(); tracks(); }
function head() {
  const p = E.p, v = p.files['video.mp4'], ready = v && p.status === 'done' && !p.dirty, t = $('#ttl');
  if (document.activeElement !== t) t.value = p.title; t.disabled = E.busy;
  $('#main').innerHTML = E.busy ? '' : ready ? `<a class="btn" href="/file/${E.id}/video.mp4/save">ভিডিও নামান</a>` : `<button class="btn" data-ed="build">${p.status === 'review' ? 'ঠিক আছে, ভিডিও বানাও' : v ? 'বদলসহ ভিডিও বানাও' : 'ভিডিও বানাও'}</button>`;
  app.querySelector('[data-ed=undo]').disabled = E.busy || !E.undo.length; app.querySelector('[data-ed=redo]').disabled = E.busy || !E.redo.length;
  const w = E.busy ? [] : p.warnings;
  $('#bar').innerHTML = p.status === 'error' && !p.live ? `<div class="note bad"><span><b>কাজ থেমে গেছে।</b> ${esc(p.error)}</span><button class="btn s" data-ed="retry">আবার চেষ্টা</button></div>`
    : w.length ? `<div class="note"><span><b>দেখে নিন:</b> ${w.map((x) => `<button class="lk" data-sc="${E.scenes.findIndex((s) => s.id === x.scene)}">দৃশ্য ${bn(x.scene.slice(1))}</button> ${esc(x.why)}`).join('। ')}</span></div>`
    : p.status === 'review' && !E.busy ? '<div class="note"><span><b>স্ক্রিপ্ট তৈরি।</b> প্রিভিউ দেখে নিন, দরকার হলে বদলান, তারপর ভিডিও বানান।</span></div>' : '';
}
const KEEP = ['type', 'heading', 'sub', 'items', 'myth', 'fact', 'bad', 'good', 'icon', 'skin'];
function draw() {
  if (!E || E.busy) return;
  if (!E.play) {
    $('#screen').className = 'on'; $('#screen').innerHTML = '';
    E.play = Studio.player($('#screen'), (e, d) => { if (!E) return; if (e === 'frameupdate') { E.frame = d.frame; head2(); } else { const on = e === 'play'; $('#pp').innerHTML = on ? I.pause : I.play; $('#pp').setAttribute('aria-label', on ? 'থামাও' : 'চালাও'); } });
  }
  // লেখা বা রং সাথে সাথে দেখায়; সময়ের হিসাব সার্ভার থেকে আসে
  const same = E.pv.scenes.length === E.scenes.length;
  E.play.set({...E.pv, scenes: E.pv.scenes.map((s, i) => (same ? {...s, ...Object.fromEntries(KEEP.map((k) => [k, E.scenes[i][k]]))} : s))});
  if (!E.seeked) { E.seeked = true; seek(peek(0)); }
}
function head2() {
  $('#clk').textContent = `${clock(E.frame)} / ${clock(E.pv.frames)}`;
  const h = $('#ph'); if (!h) return; h.style.transform = `translateX(${E.frame * E.z}px)`;
  const b = $('#tlb'), x = E.frame * E.z; if (E.play.ref.current?.isPlaying() && (x > b.scrollLeft + b.clientWidth - 150 || x < b.scrollLeft)) b.scrollLeft = x - 40;
}
const peek = (i) => { const s = E.pv.scenes[i]; return s.from + Math.min(50, Math.floor(s.frames * 0.6)); };
const seek = (f) => { E.frame = Math.max(0, Math.min(E.pv.frames - 1, Math.round(f))); E.play.ref.current.seekTo(E.frame); head2(); };
const inside = (i) => { const s = E.pv.scenes[i]; return s && E.frame >= s.from + 20 && E.frame < s.from + s.frames; };
function select(i, move = true) { if (i < 0 || i >= E.scenes.length) return; E.sel = i; E.slot = ''; if (move && !inside(i)) seek(peek(i)); inspector(); tracks(); if (E.tool === 'media') panel(); }

function tracks() {
  const v = E.pv, body = $('#tlb');
  if (E.fit) E.z = Math.max(0.4, (body.clientWidth - 112) / v.frames);
  const z = E.z, W = v.frames * z, sec = z * 30 > 60 ? 1 : z * 30 > 26 ? 2 : 5, pos = (a, n) => `left:${a * z}px;width:${Math.max(4, n * z - 2)}px`;
  $('#zoom').value = z; body.style.setProperty('--w', W + 'px');
  const warn = new Set(E.p.warnings.map((w) => w.scene)), silent = v.voiceState === 'none';
  $('#tracks').innerHTML = `<div class="tr ruler"><b></b><div data-seek>${Array.from({length: Math.floor(v.frames / 30 / sec) + 1}, (_, i) => `<i style="left:${i * sec * 30 * z}px">${bn(i * sec)}s</i>`).join('')}</div></div>
    <div class="tr clips"><b>দৃশ্য</b><div>${v.scenes.map((s, i) => { const x = E.scenes[i] || s, k = Studio.skin(x, i); return `<button class="clip" data-clip="${i}" aria-pressed="${i === E.sel}" style="${pos(s.from, s.frames)};background:${k.bg};color:${k.fg}">${x.media ? I.media : Studio.icon(['flow', 'list'].includes(x.type) ? x.items[0]?.icon : x.type === 'compare' ? x.good.icon : x.icon)}<span>${esc(x.heading || x.fact)}</span>${warn.has(s.id) ? '<em title="দেখা দরকার">!</em>' : ''}${silent ? `<u data-grip="${i}" title="টেনে সময় বদলান"></u>` : ''}</button>`; }).join('')}</div></div>
    <div class="tr caps"><b>সাবটাইটেল</b><div>${v.scenes.flatMap((s) => s.captions.map((c) => `<span style="${pos(s.from + c.from, c.to - c.from)}" title="${esc(c.text)}">${esc(c.text)}</span>`)).join('')}</div></div>
    <div class="tr voice"><b>কণ্ঠ</b><div>${v.voice ? '<canvas id="wave" height="36"></canvas>' : `<button data-tool2="voice">${v.voiceState === 'todo' ? 'ভিডিও বানানোর সময় AI কণ্ঠ বসবে' : 'কণ্ঠ নেই। যোগ করতে চাপুন'}</button>`}</div></div>
    <div class="tr mus"><b>মিউজিক</b><div><button data-tool2="music">${v.music ? 'ব্যাকগ্রাউন্ড মিউজিক' : 'মিউজিক নেই'}</button></div></div><div id="ph"><i></i></div>`;
  const c = $('#wave'); if (c) { c.width = Math.min(8000, W); c.style.width = W + 'px'; const g = c.getContext('2d'), m = Math.max(...v.wave, 0.01); g.fillStyle = '#6FD3A2'; v.wave.forEach((x, i) => { const h = Math.max(2, (x / m) * 34), w = c.width / v.wave.length; g.fillRect(i * w, 18 - h / 2, Math.max(1, w - 1), h); }); }
  head2();
}

// ---------- বদল, সেভ, আগের অবস্থা
function mark(key = '') { const n = Date.now(); if (key && key === E.lk && n - E.lt < 1500) { E.lt = n; return; } E.lk = key; E.lt = n; E.undo.push(JSON.stringify(E.scenes)); if (E.undo.length > 60) E.undo.shift(); E.redo = []; head(); }
const empty = () => E.scenes.findIndex((s) => !s.narration.trim() || (['hook', 'explain', 'outro', 'flow', 'list', 'compare'].includes(s.type) && !s.heading.trim()) || (['flow', 'list'].includes(s.type) && s.items.some((x) => !x.label.trim())) || (s.type === 'compare' && !(s.bad.label.trim() && s.good.label.trim())) || (s.type === 'myth' && !(s.myth.trim() && s.fact.trim())));
function changed(now) { E.ver++; E.dirty = true; $('#sv').textContent = 'সেভ হচ্ছে'; clearTimeout(E.t); if (now) return save(); E.t = setTimeout(save, 500); }
function save(extra) {
  const e = E; clearTimeout(e.t);
  return (e.chain = e.chain.then(async () => {
    const bad = E === e ? empty() : -1; if (bad >= 0) { $('#sv').textContent = `দৃশ্য ${bn(bad + 1)}-এর একটা ঘর খালি, তাই সেভ হয়নি`; return false; }
    const ver = e.ver;
    try {
      const p = await api(`projects/${e.id}/arrange`, {scenes: e.scenes, ...extra});
      if (E !== e) return true;
      e.p = p; e.pv = p.preview;
      if (e.scenes.length === p.scenes.length) { const t = JSON.stringify(e.scenes.map((s) => s.type)); e.scenes.forEach((s, i) => { s.id = p.scenes[i].id; if (ver === e.ver) s.type = p.scenes[i].type; }); if (t !== JSON.stringify(e.scenes.map((s) => s.type))) { e.scenes = structuredClone(p.scenes); inspector(); } }
      if (ver === e.ver) { e.dirty = false; $('#sv').textContent = 'সেভ হয়েছে'; }
      draw(); tracks(); head(); return true;
    } catch (x) { if (E === e) $('#sv').textContent = ''; say(x.message); return false; }
  }));
}
async function reorder(fn, sel) { mark(); fn(E.scenes); E.sel = Math.max(0, Math.min(E.scenes.length - 1, sel)); E.slot = ''; await changed(true); if (!E) return; inspector(); tracks(); if (E.tool === 'media') panel(); if (!inside(E.sel)) seek(peek(E.sel)); }
async function step(from, to) { if (!E[from].length) return; E[to].push(JSON.stringify(E.scenes)); E.scenes = JSON.parse(E[from].pop()); E.sel = Math.min(E.sel, E.scenes.length - 1); E.lk = ''; await changed(true); if (E) { inspector(); if (E.tool === 'media') panel(); head(); } }

const DO = {
  undo: () => step('undo', 'redo'), redo: () => step('redo', 'undo'),
  play: () => E.play?.ref.current?.toggle(), start: () => seek(0),
  add: () => { if (E.scenes.length >= 10) return say('একটা ভিডিওতে সর্বোচ্চ ১০টা দৃশ্য।'); const at = Math.min(E.sel + 1, E.scenes.length - 1); reorder((a) => a.splice(at, 0, {id: 'new', type: 'explain', narration: 'এখানে নতুন কথা লিখুন।', heading: 'নতুন দৃশ্য', sub: '', icon: 'light-bulb', items: [], sourceIds: [], style: 'warm, clear'}), at); },
  copy: () => { if (E.scenes.length >= 10) return say('একটা ভিডিওতে সর্বোচ্চ ১০টা দৃশ্য।'); reorder((a) => a.splice(E.sel + 1, 0, {...structuredClone(a[E.sel]), id: 'new'}), E.sel + 1); },
  del: () => { if (E.scenes.length <= 3) return say('অন্তত ৩টা দৃশ্য লাগবে।'); reorder((a) => a.splice(E.sel, 1), E.sel - (E.sel === E.scenes.length - 1)); },
  left: () => E.sel && move(E.sel, E.sel - 1), right: () => E.sel < E.scenes.length - 1 && move(E.sel, E.sel + 1),
  stop: (b) => busy(b, 'থামছে', () => api(`projects/${E.id}/stop`, {})),
  retry: (b) => busy(b, 'শুরু হচ্ছে', async () => project(E.id, await api(`projects/${E.id}/retry`, {}))),
  build: (b) => busy(b, 'শুরু হচ্ছে', async () => { E.play?.ref.current?.pause(); if (await save() === false) return say($('#sv').textContent || 'আগে লেখাগুলো ঠিক করুন।'); await project(E.id, await api(`projects/${E.id}/build`, {})); }),
  fresh: (b) => { if (confirm('এখনকার স্ক্রিপ্ট মুছে নতুন লেখা হবে। করব?')) busy(b, 'শুরু হচ্ছে', async () => project(E.id, await api(`projects/${E.id}/rescript`, {}))); },
};
const move = (a, b) => reorder((l) => l.splice(b, 0, l.splice(a, 1)[0]), b);

// ---------- ডান পাশ: বাছাই করা দৃশ্য
const slots = (s) => (['flow', 'list'].includes(s.type) ? s.items.map((_, i) => `items.${i}`) : s.type === 'compare' ? ['bad', 'good'] : s.type === 'myth' ? [] : ['icon']);
const icoBtn = (n, slot) => `<button class="pic" data-slot="${slot}" aria-pressed="${E.slot === slot}" title="ছবি বদলান" aria-label="ছবি বদলান">${Studio.icon(n)}</button>`;
function inspector() {
  const i = E.sel, s = E.scenes[i], p = E.p, edge = i === 0 || i === E.scenes.length - 1, sid = p.scenes[i]?.id;
  const f = (k, label, v, area) => `<label for="f-${k}">${label}</label>${area ? `<textarea id="f-${k}" data-f="${k}" rows="4">${esc(v)}</textarea>` : `<input type="text" id="f-${k}" data-f="${k}" value="${esc(v)}">`}`;
  const row = (k, x, label, del) => `<div class="it">${icoBtn(x.icon, k)}<input type="text" data-f="${k}.label" aria-label="${label}" value="${esc(x.label)}">${del ? `<button class="ic" data-rm="${k.split('.')[1]}" aria-label="বাদ দিন">${I.del}</button>` : ''}</div>`;
  const refs = p.sources.filter((x) => s.sourceIds.includes(x.id)), note = p.notes.find((n) => n.scene === sid), warn = p.warnings.filter((w) => w.scene === sid);
  $('#insp').innerHTML = `<h2>দৃশ্য ${bn(i + 1)}</h2>${warn.map((w) => `<div class="note">${esc(w.why)}</div>`).join('')}
    ${f('narration', 'কণ্ঠে যা বলবে', s.narration, true)}
    ${s.type === 'myth' ? f('myth', 'ভুল ধারণা', s.myth) + f('fact', 'আসল কথা', s.fact) : f('heading', 'পর্দার বড় লেখা', s.heading)}
    ${['hook', 'explain', 'outro'].includes(s.type) ? `${f('sub', 'ছোট লেখা (না দিলেও চলবে)', s.sub)}${s.media ? '' : `<label>ছবি</label>${icoBtn(s.icon, 'icon')}`}` : ''}
    ${['flow', 'list'].includes(s.type) ? `<label>${s.type === 'flow' ? 'ধাপ' : 'তালিকা'}</label>${s.items.map((x, n) => row(`items.${n}`, x, `লেখা ${bn(n + 1)}`, s.items.length > 2)).join('')}${s.items.length < (s.type === 'flow' ? 3 : 4) ? '<button class="btn alt s" data-more>আরেকটা যোগ করুন</button>' : ''}` : ''}
    ${s.type === 'compare' ? `<label>এটা নয়</label>${row('bad', s.bad, 'এটা নয়')}<label>এটা করুন</label>${row('good', s.good, 'এটা করুন')}` : ''}
    <label>নিজের ছবি বা ফুটেজ</label><div class="row">${up(sid, s.media, 'ফাইল দিন', 'image/png,image/jpeg,image/webp,video/mp4,video/quicktime,video/webm')}</div>
    ${edge ? '' : `<label for="look">সাজানো</label><select id="look">${Object.entries(LOOK).map(([k, t]) => `<option value="${k}" ${k === s.type ? 'selected' : ''}>${t}</option>`).join('')}</select>`}
    <label>রং</label><div class="sw"><button data-skin="" aria-pressed="${!s.skin}">নিজে</button>${Object.entries(SKIN).map(([k, [c, t]]) => `<button data-skin="${k}" aria-pressed="${s.skin === k}" title="${t}" aria-label="${t}" style="background:${c}"></button>`).join('')}</div>
    ${refs.map((r) => `<p class="small">সূত্র: <a href="${esc(r.url)}" target="_blank" rel="noreferrer">${esc(r.title)}</a> (${esc(r.year)})</p>`).join('')}${note ? `<p class="small">ফ্যাক্ট-চেকার বদলেছে: ${esc(note.why)}</p>` : ''}`;
}
const up = (id, has, text, accept) => `<button class="btn alt s" data-up="${id}">${has ? 'অন্যটা দিন' : text}</button><input type="file" hidden data-file="${id}" accept="${accept}">${has ? `<button class="btn alt s" data-un="${id}">সরান</button>` : ''}`;
function put(path, v) { const a = path.split('.'), k = a.pop(); let o = E.scenes[E.sel]; for (const x of a) o = o[x]; o[k] = v; }
function look(t) {
  const s = E.scenes[E.sel], h = s.heading || s.fact || 'লেখা'; mark(); s.type = t; s.heading ||= h; const it = (n) => ({icon: s.icon || 'light-bulb', label: `লেখা ${bn(n)}`});
  if (t === 'flow' || t === 'list') { while (s.items.length < 3) s.items.push(it(s.items.length + 1)); if (t === 'flow') s.items = s.items.slice(0, 3); }
  if (t === 'compare') { s.bad ||= {icon: 'cross-mark', label: 'ভুলটা'}; s.good ||= {icon: 'check-mark-button', label: 'ঠিকটা'}; }
  if (t === 'myth') { s.myth ||= 'মানুষ যা ভাবে'; s.fact ||= h; }
  s.icon ||= 'light-bulb'; E.slot = ''; draw(); inspector(); changed(true);
}

// ---------- বাঁ পাশ: টুল
function panel() {
  const k = E.tool, p = E.p, s = st.settings, el = $('#panel'), opt = (o, v) => Object.entries(o).map(([a, t]) => `<option value="${esc(a)}" ${a === v ? 'selected' : ''}>${esc(t)}</option>`).join('');
  app.querySelectorAll('[data-tool]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tool === k));
  E.th?.close(); E.th = null;
  const lib = (cur) => `<div class="lib">${Studio.icons.map((n) => `<button data-pic="${n}" aria-pressed="${n === cur}" title="${n}">${Studio.icon(n)}</button>`).join('')}</div>`;
  if (k === 'media') {
    const sc = E.scenes[E.sel], ok = slots(sc); E.slot = ok.includes(E.slot) ? E.slot : ok[0] || '';
    const cur = E.slot === 'icon' ? sc.icon : E.slot.startsWith('items') ? sc.items[E.slot.split('.')[1]].icon : sc[E.slot]?.icon;
    el.innerHTML = `<h2>ছবি</h2><p class="mut">${sc.media ? 'এই দৃশ্যে আপনার নিজের ফাইল আছে। আঁকা ছবি দেখাতে আগে ডান পাশ থেকে সেটা সরান।' : ok.length ? 'ছবিতে চাপলে বাছাই করা দৃশ্যে বসে যাবে।' : 'এই দৃশ্যের সাজে আঁকা ছবি নেই।'}</p>${ok.length && !sc.media ? lib(cur) : ''}`;
  }
  if (k === 'voice') {
    const v = E.pv.voiceState, own = v === 'own' || v === 'check', need = st.settings.voice !== 'elevenlabs' && !st.keys.GEMINI_API_KEY;
    el.innerHTML = `<h2>কণ্ঠ</h2><div class="pick">${[['ai', 'AI কণ্ঠ', 'Gemini পড়ে দেবে'], ['own', 'নিজের কণ্ঠ', 'রেকর্ড করুন বা ফাইল দিন'], ['none', 'কণ্ঠ ছাড়া', 'শুধু মিউজিক আর লেখা']].map(([a, t, d]) => `<button data-voice="${a}" aria-pressed="${a === (E.vo || (own ? 'own' : v === 'none' ? 'none' : 'ai'))}"><b>${t}</b><small>${d}</small></button>`).join('')}</div>
      ${v === 'check' ? '<div class="note">দৃশ্য বা কথা বদলেছে, তাই আপনার আগের রেকর্ডিং আর মিলবে না। আবার রেকর্ড করুন।</div>' : ''}
      ${v === 'todo' ? need ? '<div class="note">AI কণ্ঠের জন্য Gemini key লাগবে।<div class="row"><button class="btn s" data-go="settings">key বসান</button></div></div>' : '<p class="small">কথা বদলালে "ভিডিও বানাও" চাপার পর নতুন করে কণ্ঠ তৈরি হবে। তার আগে প্রিভিউয়ে সময়টা আন্দাজ।</p>' : ''}
      ${E.vo === 'own' || own ? '<p class="small">দৃশ্যের কথাগুলো পরপর পড়ুন, প্রতি দৃশ্যের পর এক সেকেন্ড থামুন।</p><div class="row"><button class="btn" id="rec">রেকর্ড করুন</button><button class="btn alt" id="upv">অডিও ফাইল</button><input type="file" id="af" accept="audio/*" hidden></div>' : v !== 'none' && s.voice === 'gemini' ? `<label for="vn">কার কণ্ঠ</label><select id="vn" data-set="voiceName">${opt({Kore: 'Kore', Aoede: 'Aoede', Zephyr: 'Zephyr', Puck: 'Puck', Charon: 'Charon'}, s.voiceName)}</select>` : ''}`;
    recorder();
  }
  if (k === 'music') el.innerHTML = `<h2>মিউজিক</h2><label for="ms">কোন মিউজিক</label><select id="ms" data-set="music">${opt({auto: 'নিজে তৈরি (কপিরাইট নেই)', none: 'মিউজিক ছাড়া', ...Object.fromEntries(st.tracks.map((t) => [t, t]))}, s.music)}</select><label for="mv">কণ্ঠের নিচে মিউজিক কতটা জোরে</label><input type="range" id="mv" min="0" max="0.5" step="0.01" value="${E.pv.musicVolume}"><p class="small">নিজের গান দিতে assets/music ফোল্ডারে রাখুন, তারপর পাতাটা রিফ্রেশ করুন। Suno-র ফ্রি গান আয় করা চ্যানেলে চলে না।</p>`;
  if (k === 'wm') el.innerHTML = `<h2>ওয়াটারমার্ক</h2><label class="chk"><input type="checkbox" data-set="wmOn" ${s.wmOn ? 'checked' : ''}> ভিডিওতে দেখাও</label><label for="wt">লেখা</label><input type="text" id="wt" maxlength="40" data-set="wmText" placeholder="${esc(s.channel)}" value="${esc(s.wmText)}">
    ${st.logo ? `<label class="chk"><input type="checkbox" data-set="wmLogo" ${s.wmLogo ? 'checked' : ''}> লোগোও দেখাও</label>` : '<p class="small">লোগো দিতে চাইলে সেটিংসে চ্যানেলের ঘরে দিন।</p>'}
    <label for="wp">কোথায়</label><select id="wp" data-set="wmPos">${opt({tr: 'ওপরে ডানে', tl: 'ওপরে বাঁয়ে', br: 'নিচে ডানে', bl: 'নিচে বাঁয়ে', move: 'জায়গা বদলাবে'}, s.wmPos)}</select><label for="ws">আকার</label><input type="range" id="ws" data-set="wmSize" min="20" max="72" value="${s.wmSize}"><label for="wo">কতটা স্পষ্ট</label><input type="range" id="wo" data-set="wmOpacity" min="0.1" max="1" step="0.05" value="${s.wmOpacity}"><p class="small">সব ভিডিওতে এটাই ব্যবহার হবে।</p>`;
  if (k === 'thumb') {
    const t = p.package?.thumb;
    el.innerHTML = `<h2>থাম্বনেইল</h2>${t ? `<div id="th"></div><label for="tt">লেখা</label><input type="text" id="tt" maxlength="60" value="${esc(t.text)}"><label>নিজের ছবি</label><div class="row">${up('thumb', t.photo, 'ফাইল দিন', 'image/png,image/jpeg,image/webp')}</div>${p.package.titles.length ? `<label>টাইটেল বাছুন</label><div class="pick">${p.package.titles.slice(0, 6).map((x) => `<button data-title="${esc(x.title)}" aria-pressed="${x.title === p.title}"><b>${esc(x.title)}</b><small>স্কোর ${bn(x.score)}${x.issues.length ? '। ' + esc(x.issues[0]) : ''}</small></button>`).join('')}</div>` : ''}${t.photo ? '' : `<label>আঁকা ছবি</label>${lib(t.icon)}`}` : '<p class="mut">"ভিডিও বানাও" চাপলে এজেন্ট থাম্বনেইল বানাবে।</p>'}`;
    if (t) { E.th = Studio.thumb($('#th')); thumb(); }
  }
  if (k === 'post') { const x = p.publish; el.innerHTML = `<h2>পোস্টের লেখা</h2>${x ? [['yt', 'YouTube ডেসক্রিপশন', x.youtube], ['fb', 'Facebook পোস্ট', x.facebook], ['tg', 'ট্যাগ', x.tags]].map(([i, t, v]) => `<div class="head"><b>${t}</b><button class="btn alt s" data-copy="${i}">কপি</button></div><pre id="${i}">${esc(v)}</pre>`).join('') + '<p class="small">বাস্তবের মতো দেখতে AI দৃশ্য থাকলে YouTube-এ "Altered content" ঘরে হ্যাঁ দিন।</p>' : '<p class="mut">ভিডিও বানালে এখানে লেখা আসবে।</p>'}`; }
  if (k === 'agents') el.innerHTML = `${logHtml()}${p.keywords?.length ? `<label>মানুষ যা লিখে খোঁজে</label><p>${p.keywords.slice(0, 8).map((x) => esc(x.text)).join(', ')}</p>` : ''}${p.sample ? '' : '<div class="row"><button class="btn alt" data-ed="fresh">নতুন স্ক্রিপ্ট লেখাও</button></div>'}`;
  if (k === 'out') { const v = p.files['video.mp4'], th = p.files['thumbnail.png']; el.innerHTML = `<h2>তৈরি ভিডিও</h2>${v ? `${p.dirty ? '<div class="note">এরপর আপনি বদল করেছেন। নতুনটা পেতে "বদলসহ ভিডিও বানাও" চাপুন।</div>' : ''}<video controls playsinline preload="metadata" src="/file/${E.id}/video.mp4?${v}#t=1.5"></video><div class="row"><a class="btn" href="/file/${E.id}/video.mp4/save">ভিডিও নামান</a>${th ? `<a class="btn alt" href="/file/${E.id}/thumbnail.png/save">থাম্বনেইল নামান</a>` : ''}</div>${p.qa ? `<p class="small">${bn(p.qa.seconds)} সেকেন্ড, ${bn(p.qa.quality || 1080)}p। ${[...p.qa.fixes, ...p.qa.problems].map(esc).join('। ') || 'QA এজেন্ট কোনো সমস্যা পায়নি।'}</p>` : ''}` : '<p class="mut">এখনো বানানো হয়নি। ওপরে "ভিডিও বানাও" চাপুন।</p>'}`;
    const vid = $('video', el); if (vid) { vid.addEventListener('play', () => { E?.play?.ref.current?.pause(); if (Math.abs(vid.currentTime - 1.5) < 0.2) vid.currentTime = 0; }); } }
}
const thumb = () => { const t = E.p.package.thumb; E.th?.set({thumb: {...t, photo: t.photo && `/file/${E.id}/${encodeURIComponent(t.photo)}`}, brand: E.pv.brand}); };
const send = (extra) => { E.p.dirty = true; clearTimeout(E.t2); E.t2 = setTimeout(() => save(extra), 400); };
let setT; const patch = {};
function setting(k, v) {
  st.settings[k] = v; patch[k] = v;
  const s = st.settings; if (k.startsWith('wm')) { E.pv.watermark = s.wmOn ? {text: s.wmText || (s.wmLogo ? '' : s.channel), logo: s.wmLogo && st.logo ? '/logo' : '', pos: s.wmPos, size: s.wmSize, opacity: s.wmOpacity} : null; draw(); }
  clearTimeout(setT); setT = setTimeout(async () => { const d = {...patch}; for (const x in patch) delete patch[x]; try { st = await api('settings', d); if (E) await save({touch: true}); } catch (e) { say(e.message); } }, 400);
}
async function pickVoice(a) {
  if (a === 'own') { E.vo = 'own'; return panel(); }
  E.vo = ''; if (a === 'ai' && st.settings.voice === 'none') st = await api('settings', {voice: 'gemini'});
  await save({silent: a === 'none'}); if (E) panel();
}
let rec;
function recorder() {
  const b = $('#rec'); if (!b) return;
  const go = async (blob) => { await save(); E.vo = ''; await project(E.id, await api(`projects/${E.id}/voice`, await toWav(blob), 'audio/wav')); say('কণ্ঠ যোগ হয়েছে। প্রিভিউ চালিয়ে শুনুন।'); };
  $('#upv').onclick = () => $('#af').click(); $('#af').onchange = (e) => e.target.files[0] && busy($('#upv'), 'যোগ হচ্ছে', () => go(e.target.files[0]));
  if (rec) b.textContent = 'রেকর্ড শেষ করুন';
  b.onclick = async () => {
    if (rec) return rec.stop();
    try {
      E.play.ref.current.pause(); const s = await navigator.mediaDevices.getUserMedia({audio: true}), d = [];
      rec = new MediaRecorder(s); rec.ondataavailable = (x) => d.push(x.data);
      rec.onstop = () => { s.getTracks().forEach((t) => t.stop()); rec = null; if (E) busy($('#rec'), 'যোগ হচ্ছে', () => go(new Blob(d))); };
      rec.start(); b.textContent = 'রেকর্ড শেষ করুন';
    } catch { say('মাইক্রোফোন পাওয়া যায়নি। ব্রাউজারে অনুমতি দিন, বা অডিও ফাইল দিন।'); }
  };
}

// ---------- ইভেন্ট
app.addEventListener('click', async (e) => {
  if (!E) return; const q = (s) => e.target.closest(s); let b;
  if ((b = q('[data-ed]')) && !b.disabled) return DO[b.dataset.ed]?.(b);
  if ((b = q('[data-tool],[data-tool2]')) && !b.disabled) { E.tool = b.dataset.tool || b.dataset.tool2; return panel(); }
  if ((b = q('[data-sc]'))) return select(+b.dataset.sc);
  if (E.busy) return;
  if ((b = q('[data-clip]')) && e.detail === 0) return select(+b.dataset.clip);
  if ((b = q('[data-slot]'))) { E.slot = b.dataset.slot; E.tool = 'media'; panel(); return inspector(); }
  if ((b = q('[data-pic]'))) {
    app.querySelectorAll('[data-pic][aria-pressed=true]').forEach((x) => x.setAttribute('aria-pressed', false)); b.setAttribute('aria-pressed', true);
    if (E.tool === 'thumb') { E.p.package.thumb.icon = b.dataset.pic; thumb(); return send({thumb: E.p.package.thumb}); }
    mark(); put(E.slot === 'icon' ? 'icon' : `${E.slot}.icon`, b.dataset.pic); if (!inside(E.sel)) seek(peek(E.sel)); draw(); inspector(); tracks(); return changed();
  }
  if ((b = q('[data-skin]'))) { mark(); E.scenes[E.sel].skin = b.dataset.skin || undefined; draw(); inspector(); tracks(); return changed(); }
  if ((b = q('[data-rm]'))) { mark(); E.scenes[E.sel].items.splice(+b.dataset.rm, 1); E.slot = ''; draw(); inspector(); if (E.tool === 'media') panel(); return changed(); }
  if (q('[data-more]')) { mark(); const a = E.scenes[E.sel].items; a.push({icon: 'light-bulb', label: `লেখা ${bn(a.length + 1)}`}); draw(); inspector(); return changed(); }
  if ((b = q('[data-voice]'))) return busy(b, '', () => pickVoice(b.dataset.voice)).then(() => E && panel());
  if ((b = q('[data-title]'))) { E.p.title = $('#ttl').value = b.dataset.title; await save({title: b.dataset.title}); return E && panel(); }
  if ((b = q('[data-up]'))) return b.parentElement.querySelector('[data-file]').click();
  if ((b = q('[data-un]'))) return busy(b, '', async () => { await save(); await project(E.id, await api(`projects/${E.id}/unmedia/${b.dataset.un}`, {})); });
});
app.addEventListener('change', (e) => {
  if (!E || E.busy) return; const t = e.target;
  if (t.dataset.file) { const f = t.files[0], id = t.dataset.file; if (f) busy(t.previousElementSibling, 'যোগ হচ্ছে', async () => { await save(); await project(E.id, await api(`projects/${E.id}/media/${id}`, f, f.type || 'application/octet-stream')); }); return; }
  if (t.id === 'look') return look(t.value);
  if (t.id === 'ttl') { if (t.value.trim()) save({title: t.value}); else t.value = E.p.title; }
});
app.addEventListener('input', (e) => {
  if (!E || E.busy) return; const t = e.target;
  if (t.dataset.f) { mark(`${E.sel}${t.dataset.f}`); put(t.dataset.f, t.value); if (!inside(E.sel)) seek(peek(E.sel)); draw(); return changed(); }
  if (t.dataset.set) return setting(t.dataset.set, t.type === 'checkbox' ? t.checked : t.type === 'range' ? +t.value : t.value);
  if (t.id === 'zoom') { E.fit = false; E.z = +t.value; const b = $('#tlb'); tracks(); b.scrollLeft = E.frame * E.z - b.clientWidth / 2; }
  if (t.id === 'mv') { E.pv.musicVolume = +t.value; draw(); send({musicVolume: +t.value}); }
  if (t.id === 'tt') { E.p.package.thumb.text = t.value; thumb(); if (t.value.trim()) send({thumb: E.p.package.thumb}); }
});
app.addEventListener('pointerdown', (e) => {
  if (!E || E.busy || e.button) return;
  const box = $('#tlb'), grip = e.target.closest('[data-grip]'), clip = e.target.closest('[data-clip]'), ruler = e.target.closest('[data-seek],#ph i');
  const at = (x) => (x - box.getBoundingClientRect().left + box.scrollLeft - 96) / E.z;
  let mv, end;
  if (ruler) { E.play.ref.current.pause(); seek(at(e.clientX)); mv = (x) => seek(at(x)); }
  else if (grip) { const i = +grip.dataset.grip, s = E.pv.scenes[i], w = grip.parentElement; let sec = s.frames / 30; E.fit = false; mv = (x) => { sec = Math.min(20, Math.max(1.5, at(x) / 30 - s.from / 30)); w.style.width = sec * 30 * E.z + 'px'; }; end = (moved) => { if (moved) { mark(); E.scenes[i].sec = +sec.toFixed(1); changed(true); } }; }
  else if (clip) {
    const i = +clip.dataset.clip; let to = i;
    mv = (x) => { const f = at(x); clip.style.transform = `translateX(${x - e.clientX}px)`; clip.classList.add('drag'); to = E.pv.scenes.filter((s, n) => n !== i && f > s.from + s.frames / 2).length; app.querySelectorAll('.clip').forEach((c) => { const n = +c.dataset.clip; c.classList.toggle('mk', n !== i && (n < i ? n === to : n === to)); }); };
    end = (moved, ok) => { if (!moved) return select(i); if (ok && to !== i) move(i, to); else tracks(); };
  } else return;
  let moved = false; const id = e.pointerId;
  const m = (x) => { if (x.pointerId !== id || (!moved && !ruler && Math.abs(x.clientX - e.clientX) < 6)) return; moved = true; mv(x.clientX); };
  const u = (x) => { if (x.pointerId !== id) return; removeEventListener('pointermove', m); removeEventListener('pointerup', u); removeEventListener('pointercancel', u); if (E) end?.(moved, x.type === 'pointerup'); };
  addEventListener('pointermove', m); addEventListener('pointerup', u); addEventListener('pointercancel', u);
  if (!clip || grip) e.preventDefault();
});
addEventListener('keydown', (e) => {
  if (!E || E.busy) return; const z = (e.ctrlKey || e.metaKey) && e.key.toLowerCase();
  if (z === 'z' || z === 'y') { e.preventDefault(); return DO[z === 'y' || e.shiftKey ? 'redo' : 'undo'](); }
  if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === ' ') { if (e.target.closest?.('button,a,summary,video') && !e.target.closest('.clip')) return; e.preventDefault(); DO.play(); }
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); DO.del(); }
  if (e.target.type !== 'range' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); seek(E.frame + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 30 : 3)); }
});
addEventListener('resize', () => { if (E && !E.busy && E.fit) tracks(); });
addEventListener('beforeunload', (e) => { if (E?.dirty) e.preventDefault(); });
