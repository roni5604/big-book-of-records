(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const app = $('#app');
const CATS = window.CATS, RECS = [], BYN = {};
CATS.forEach(c => c.recs.forEach(r => { r.cat = c; RECS.push(r); BYN[r.n] = r; }));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = n => Number(n).toLocaleString('en-US');
const img = r => `img/${r.n}.jpg`;

/* ---------- storage ---------- */
const S = {
  get(k, d) { try { const v = localStorage.getItem('sh_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('sh_' + k, JSON.stringify(v)); } catch (e) {} },
  inc(k, by = 1) { const v = this.get(k, 0) + by; this.set(k, v); return v; },
  max(k, v) { if (v > this.get(k, 0)) { this.set(k, v); return true; } return false; }
};

/* ---------- sound + haptics ---------- */
let AC = null, muted = S.get('mute', false);
function tone(f, d = .12, type = 'sine', vol = .12, when = 0) {
  if (muted) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === 'suspended') AC.resume();
    const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + when;
    o.type = type; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .015); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + d + .02);
  } catch (e) {}
}
const SFX = {
  tap() { tone(520, .06, 'triangle', .08); },
  ok() { [523, 659, 784, 1047].forEach((f, i) => tone(f, .16, 'triangle', .13, i * .08)); },
  bad() { tone(220, .25, 'sawtooth', .09); tone(160, .35, 'sawtooth', .09, .15); },
  sus() { for (let i = 0; i < 6; i++) tone(180 + i * 12, .18, 'sine', .08, i * .22); },
  win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, .22, 'square', .07, i * .13)); },
  life() { tone(880, .1, 'sine', .1); tone(1320, .2, 'sine', .1, .1); }
};
const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };

/* ---------- rng ---------- */
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const shuffle = (a, rnd = Math.random) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const newSeed = () => Math.floor(Math.random() * 9e8) + 1e8;

/* ---------- question generator ---------- */
const NOHOLD = new Set([151, 138, 82, 166, 167, 114, 131, 137, 168, 164, 163]);
const NOSTAT = new Set([14, 125, 168, 166, 123]);
const holder = r => r.sub.split(' · ')[0].trim();
function fmtLike(orig, val) {
  const dec = (orig.split('.')[1] || '').length;
  let s = val.toFixed(dec);
  if (orig.includes(',') || val >= 10000) { let [a, b] = s.split('.'); a = a.replace(/\B(?=(\d{3})+(?!\d))/g, ','); s = b ? a + '.' + b : a; }
  return s;
}
function statOpts(r, rnd) {
  const st = r.st; let m = st.match(/^(\d+):(\d\d)(?::(\d\d))?(\.\d+)?$/);
  const out = new Set();
  if (m) {
    const three = m[3] != null, dec = m[4] ? m[4].length - 1 : 0;
    const tot = three ? +m[1] * 3600 + +m[2] * 60 + +m[3] : +m[1] * 60 + +m[2] + (m[4] ? +m[4] : 0);
    const f = shuffle([.88, .92, .95, 1.05, 1.09, 1.14], rnd);
    for (const k of f) {
      if (out.size >= 3) break;
      let v = tot * k + (dec ? rnd() : 0), s;
      if (three) { v = Math.round(v); s = Math.floor(v / 3600) + ':' + String(Math.floor(v % 3600 / 60)).padStart(2, '0') + ':' + String(v % 60).padStart(2, '0'); }
      else { const mm = Math.floor(v / 60), ss = v - mm * 60; s = mm + ':' + (dec ? ss.toFixed(dec).padStart(3 + dec, '0') : String(Math.floor(ss)).padStart(2, '0')); }
      if (s !== st) out.add(s);
    }
    return out.size === 3 ? [...out] : null;
  }
  m = st.match(/\d[\d,]*(?:\.\d+)?/); if (!m) return null;
  const orig = m[0], v = parseFloat(orig.replace(/,/g, '')), isInt = !orig.includes('.');
  if (isInt && v <= 20) {
    const c = []; for (let x = Math.max(2, v - 3); x <= v + 4; x++) if (x !== v) c.push(x);
    shuffle(c, rnd).slice(0, 3).forEach(x => out.add(st.replace(orig, String(x))));
  } else {
    const tz = isInt ? (orig.replace(/,/g, '').match(/0*$/)[0].length) : 0, step = Math.pow(10, tz);
    const f = shuffle([.45, .6, .72, .85, 1.18, 1.35, 1.6, 2.1], rnd);
    for (const k of f) {
      if (out.size >= 3) break;
      let x = v * k; x = isInt ? Math.max(step, Math.round(x / step) * step) : x + rnd() * .09;
      const s = fmtLike(orig, x); if (s !== orig) out.add(st.replace(orig, s));
    }
  }
  return out.size === 3 ? [...out] : null;
}
function makeQ(r, type, rnd) {
  const sib = shuffle(r.cat.recs.filter(x => x.n !== r.n), rnd);
  let q, ans, wrong, k, pic = null;
  if (type === 'stat') {
    if (NOSTAT.has(r.n)) return null; wrong = statOpts(r, rnd); if (!wrong) return null;
    k = 'מה השיא?'; q = r.t; ans = r.st;
  } else if (type === 'holder') {
    if (NOHOLD.has(r.n)) return null; ans = holder(r);
    wrong = [...new Set(sib.filter(x => !NOHOLD.has(x.n)).map(holder))].filter(x => x !== ans).slice(0, 3);
    k = 'מי או מה מחזיק בשיא?'; q = r.t;
  } else if (type === 'reverse') {
    if (NOHOLD.has(r.n)) return null; const h = holder(r);
    if (r.cat.recs.filter(x => holder(x) === h).length > 1) return null;
    ans = r.t; wrong = sib.map(x => x.t).slice(0, 3); k = 'לאיזה שיא זה שייך?'; q = h;
  } else if (type === 'photo') {
    if (!r.img) return null; ans = r.t; wrong = sib.map(x => x.t).slice(0, 3); k = 'איזה שיא בתמונה?'; q = 'זהו את השיא'; pic = img(r);
  }
  if (!wrong || wrong.length < 3) return null;
  const opts = shuffle([ans, ...wrong], rnd);
  return { k, q, pic, opts, a: opts.indexOf(ans), r, type };
}
function buildQuiz(n, { cat = 0, rnd = Math.random, types = ['holder', 'reverse', 'photo', 'stat'], pool = null, skip = new Set() } = {}) {
  const src = shuffle((pool || (cat ? CATS.find(c => c.id == cat).recs : RECS)).filter(r => !skip.has(r.n)), rnd), out = [];
  for (const r of src) {
    if (out.length >= n) break;
    for (const t of shuffle(types, rnd)) { const q = makeQ(r, t, rnd); if (q) { out.push(q); skip.add(r.n); break; } }
  }
  return out;
}

/* ---------- fx ---------- */
const fx = $('#fx'), fctx = fx.getContext('2d'); let parts = [], fxOn = false;
function confetti(n = 140) {
  const dpr = Math.min(2, window.devicePixelRatio || 1); fx.width = innerWidth * dpr; fx.height = innerHeight * dpr; fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cols = ['#f1d27a', '#ff7ab8', '#5b7cff', '#4fd98c', '#fff', '#ff9f1c'];
  for (let i = 0; i < n; i++) parts.push({ x: innerWidth / 2 + (Math.random() - .5) * 120, y: innerHeight * .35, vx: (Math.random() - .5) * 14, vy: -Math.random() * 15 - 4, s: 5 + Math.random() * 7, c: cols[i % cols.length], r: Math.random() * 6, vr: (Math.random() - .5) * .4, life: 150 + Math.random() * 60 });
  if (!fxOn) { fxOn = true; requestAnimationFrame(step); }
}
function step() {
  fctx.clearRect(0, 0, innerWidth, innerHeight);
  parts = parts.filter(p => p.life > 0 && p.y < innerHeight + 30);
  for (const p of parts) { p.vy += .32; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr; p.life--; fctx.save(); fctx.translate(p.x, p.y); fctx.rotate(p.r); fctx.scale(1, Math.cos(p.r * 2)); fctx.fillStyle = p.c; fctx.globalAlpha = Math.min(1, p.life / 40); fctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * .6); fctx.restore(); }
  if (parts.length) requestAnimationFrame(step); else { fxOn = false; fctx.clearRect(0, 0, innerWidth, innerHeight); }
}
function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2300); }
function floatPts(t, el) { const b = el.getBoundingClientRect(), d = document.createElement('div'); d.className = 'float-pts'; d.textContent = t; d.style.left = (b.left + b.width / 2 - 30) + 'px'; d.style.top = b.top + 'px'; document.body.appendChild(d); setTimeout(() => d.remove(), 1000); }
function modal(html) {
  const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<div class="box">${html}</div>`; document.body.appendChild(m);
  const close = () => m.remove(); m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) close(); }); cleanup.push(close); return m;
}
async function share(text, url) {
  try { if (navigator.share) { await navigator.share({ title: 'ספר השיאים הגדול', text, url }); return; } } catch (e) { return; }
  try { await navigator.clipboard.writeText(text + ' ' + url); toast('הקישור הועתק, אפשר להדביק בוואטסאפ'); }
  catch (e) { modal(`<h3>📤 שיתוף</h3><p style="user-select:text;-webkit-user-select:text;word-break:break-all;font-size:14px">${esc(text)}<br><br>${esc(url)}</p><div class="col"><a class="btn sm green" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text + ' ' + url)}">שליחה בוואטסאפ</a><button class="btn sm ghost" data-close>סגור</button></div>`); }
}
const baseUrl = () => location.href.split('#')[0];

/* ---------- router ---------- */
let cleanup = [];
const later = (fn, ms) => { const t = setTimeout(fn, ms); cleanup.push(() => clearTimeout(t)); return t; };
function render(html, { game = false, tab = '' } = {}) {
  app.innerHTML = `<div class="view">${html}</div>`; window.scrollTo(0, 0);
  document.body.classList.toggle('ingame', game);
  $$('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.t === tab));
  $('#backBtn').classList.toggle('hide', location.hash === '' || location.hash === '#/');
}
function route() {
  cleanup.forEach(f => { try { f(); } catch (e) {} }); cleanup = []; parts = [];
  const p = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/');
  const R = { '': vHome, book: vBook, cat: vCat, rec: vRec, play: vPlay, solo: vSolo, duel: vDuel, million: vMillion, me: vMe, c: vChallenge, fav: vFav };
  (R[p[0]] || vHome)(...p.slice(1));
}
addEventListener('hashchange', route);
$('#backBtn').onclick = () => { SFX.tap(); if (history.length > 1) history.back(); else location.hash = '#/'; };
const snd = $('#sndBtn'); snd.textContent = muted ? '🔇' : '🔊';
snd.onclick = () => { muted = !muted; S.set('mute', muted); snd.textContent = muted ? '🔇' : '🔊'; SFX.tap(); };
document.addEventListener('click', e => { if (e.target.closest('.btn,.cat,.li,.chip,#tabs a')) { SFX.tap(); buzz(8); } }, true);
const go = h => { location.hash = h; };

/* ---------- home ---------- */
function vHome() {
  const cube = [29, 65, 45, 68, 139, 43, 59, 75, 34, 1].map(n => BYN[n]).filter(r => r && r.img).slice(0, 6);
  const d = new Date(), day = BYN[(Math.floor(d / 864e5) % RECS.length) + 1];
  render(`
  <div class="hero"><h1><span>ברוכים הבאים אל</span>ספר השיאים הגדול</h1>
    <div class="scene"><div class="cube">${cube.map(r => `<div style="background-image:url(${img(r)})"></div>`).join('')}</div></div>
  </div>
  <div class="stats3"><div><b>${RECS.length}</b>שיאים</div><div><b>${CATS.length}</b>קטגוריות</div><div><b>3</b>משחקים</div></div>
  <div class="col stag">
    <a class="btn" href="#/million"><span class="e">💎</span><span class="tx">מי רוצה להיות שיאן?<small>15 שאלות בדרך למיליון נקודות</small></span></a>
    <a class="btn pink" href="#/duel"><span class="e">⚔️</span><span class="tx">דו-קרב נגד חברים<small>2 עד 4 שחקנים על אותו טלפון</small></span></a>
    <a class="btn blue" href="#/solo"><span class="e">⚡</span><span class="tx">טריוויה מהירה<small>10 שאלות נגד השעון, ואתגר בקישור</small></span></a>
    <a class="btn green" href="#/book"><span class="e">📖</span><span class="tx">הספר המלא<small>כל השיאים לפי קטגוריות</small></span></a>
    <a class="li" href="#/rec/${day.n}"><div class="th" style="${day.img ? `background-image:url(${img(day)})` : `background:${day.cat.d}`}">${day.img ? '' : day.cat.em}</div><div class="tt"><span>⭐ השיא היומי</span><b>${esc(day.t)}</b><span>${esc(day.st)}</span></div><em>‹</em></a>
    <button class="btn ghost" id="rnd">🎲 הפתיעו אותי בשיא אקראי</button>
  </div>`, { tab: 'home' });
  $('#rnd').onclick = () => go('#/rec/' + RECS[Math.floor(Math.random() * RECS.length)].n);
}

/* ---------- book ---------- */
function liRec(r) { return `<a class="li" href="#/rec/${r.n}"><div class="th" style="${r.img ? `background-image:url(${img(r)})` : `background:linear-gradient(135deg,${r.cat.c},${r.cat.d})`}">${r.img ? '' : r.cat.em}</div><div class="tt"><b>${esc(r.t)}</b><span>${esc(r.st)}</span></div><em>‹</em></a>`; }
function vBook() {
  render(`<h2 class="t">הספר המלא</h2><p class="s">${RECS.length} שיאים ב-${CATS.length} קטגוריות. בחרו קטגוריה או חפשו שיא.</p>
  <input class="search" id="q" type="search" placeholder="🔍 חיפוש: אוורסט, בולט, פיצה…" autocomplete="off">
  <div id="res"></div>
  <div class="grid2 stag" id="grid">${CATS.map(c => { const p = c.recs.find(r => r.img); return `<a class="cat" href="#/cat/${c.id}" style="--cd:${c.d};background:linear-gradient(135deg,${c.c},${c.d})">${p ? `<div class="bg" style="background-image:url(${img(p)})"></div>` : ''}<div class="em">${c.em}</div><h3>${esc(c.name)}</h3><small>${c.recs.length} שיאים</small></a>`; }).join('')}</div>`, { tab: 'book' });
  const q = $('#q'); q.value = S.get('lastq', '');
  const run = () => { const v = q.value.trim(); S.set('lastq', v); $('#grid').style.display = v ? 'none' : ''; $('#res').innerHTML = v ? (RECS.filter(r => (r.t + ' ' + r.sub + ' ' + r.st + ' ' + r.body).includes(v)).slice(0, 40).map(liRec).join('') || '<p class="s">לא נמצאו שיאים. נסו מילה אחרת.</p>') : ''; };
  q.oninput = run; run();
}
function vCat(id) {
  const c = CATS.find(x => x.id == id); if (!c) return vBook();
  render(`<span class="tag">${c.em} קטגוריה ${c.id} מתוך ${CATS.length}</span><h2 class="t">${esc(c.name)}</h2><p class="s">${esc(c.intro)}</p>
  <div class="row" style="margin-bottom:14px"><a class="btn sm blue" href="#/solo/${c.id}">⚡ חידון על הקטגוריה</a></div>
  <div class="stag">${c.recs.map(liRec).join('')}</div>`, { tab: 'book' });
}
function vRec(n) {
  const r = BYN[n]; if (!r) return vBook();
  const i = RECS.indexOf(r), prev = RECS[i - 1], next = RECS[i + 1], favs = S.get('fav', []);
  render(`<div class="rec">
   <div class="ph" style="background:linear-gradient(135deg,${r.cat.c},${r.cat.d})">${r.img ? `<div class="bl" style="background-image:url(${img(r)})"></div><img src="${img(r)}" alt="${esc(r.t)}">` : `<div class="noimg">${r.cat.em}</div>`}
     <div class="nn">#${r.n}</div><button class="fav ${favs.includes(r.n) ? 'on' : ''}" id="fav">${favs.includes(r.n) ? '❤️' : '🤍'}</button></div>
   ${r.img ? `<div class="crd">📷 <a href="${esc(r.lk)}" target="_blank" rel="noopener">${esc(r.cr || 'Wikimedia Commons')}</a></div>` : ''}
   <div class="st">${esc(r.st)}</div><h2>${esc(r.t)}</h2><div class="sub">${esc(r.sub)}</div>
   <div class="card body">${esc(r.body)}</div>
   ${r.fact ? `<div class="flip" id="flip"><div class="in"><div class="f"><div>💡 הידעת?<small>הקישו כדי להפוך את הקלף</small></div></div><div class="b">${esc(r.fact)}</div></div></div>` : ''}
   <div class="navrow">${prev ? `<a class="btn ghost sm" href="#/rec/${prev.n}">› הקודם</a>` : ''}<a class="btn ghost sm" href="#/cat/${r.cat.id}">${r.cat.em} ${esc(r.cat.name)}</a>${next ? `<a class="btn ghost sm" href="#/rec/${next.n}">הבא ‹</a>` : ''}</div>
   <div class="navrow" style="margin-top:12px"><button class="btn sm" id="shr">📤 שתפו את השיא</button></div></div>`, { tab: 'book' });
  const f = $('#flip'); if (f) f.onclick = () => { f.classList.toggle('on'); SFX.life(); buzz(10); };
  $('#fav').onclick = e => { let a = S.get('fav', []); const on = a.includes(r.n); a = on ? a.filter(x => x !== r.n) : [...a, r.n]; S.set('fav', a); e.currentTarget.textContent = on ? '🤍' : '❤️'; e.currentTarget.classList.toggle('on', !on); if (!on) { SFX.ok(); toast('נוסף למועדפים'); } };
  $('#shr').onclick = () => share(`${r.t}: ${r.st}`, baseUrl() + '#/rec/' + r.n);
  let x0 = null; const ph = $('.rec .ph');
  ph.ontouchstart = e => { x0 = e.touches[0].clientX; };
  ph.ontouchend = e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (dx > 60 && next) go('#/rec/' + next.n); else if (dx < -60 && prev) go('#/rec/' + prev.n); x0 = null; };
}
function vFav() {
  const a = S.get('fav', []).map(n => BYN[n]).filter(Boolean);
  render(`<h2 class="t">❤️ המועדפים שלי</h2><p class="s">${a.length ? 'השיאים ששמרתם.' : 'עוד לא שמרתם שיאים. הקישו על הלב בעמוד של שיא.'}</p><div class="stag">${a.map(liRec).join('')}</div>`, { tab: 'me' });
}

/* ---------- play hub ---------- */
function vPlay() {
  render(`<h2 class="t">🎮 המשחקים</h2><p class="s">שחקו לבד, בזוג או עם חברים.</p><div class="col stag">
   <a class="btn" href="#/million"><span class="e">💎</span><span class="tx">מי רוצה להיות שיאן?<small>15 שאלות, 3 גלגלי הצלה, מיליון נקודות</small></span></a>
   <a class="btn pink" href="#/duel"><span class="e">⚔️</span><span class="tx">דו-קרב נגד חברים<small>מעבירים את הטלפון מיד ליד</small></span></a>
   <a class="btn blue" href="#/solo"><span class="e">⚡</span><span class="tx">טריוויה מהירה<small>10 שאלות נגד השעון</small></span></a>
   <div class="card"><b>🔗 אתגר בקישור</b><p class="s" style="margin:6px 0 0">בסוף טריוויה מהירה אפשר לשלוח קישור בוואטסאפ. מי שפותח אותו מקבל בדיוק את אותן שאלות, ורואה מי ניצח.</p></div></div>`, { tab: 'play' });
}

/* ---------- shared question UI ---------- */
function showQ(box, q, { secs = 0, suspense = false, onAnswer }) {
  const L = ['א', 'ב', 'ג', 'ד'];
  box.innerHTML = `${secs ? '<div class="timer"><i></i></div>' : ''}<div class="q"><div class="k">${esc(q.k)}</div><h3>${esc(q.q)}</h3>${q.pic ? `<img class="qi" src="${q.pic}" alt="">` : ''}</div>
   <div class="opts">${q.opts.map((o, i) => `<button class="opt" data-i="${i}"><span class="l">${L[i]}</span><span>${esc(o)}</span></button>`).join('')}</div><div id="after"></div>`;
  const opts = $('.opts', box), t0 = Date.now(); let done = false, to = null;
  const finish = (i) => {
    if (done) return; done = true; clearTimeout(to); opts.classList.add('lock');
    const bar = $('.timer i', box); if (bar) { const w = bar.getBoundingClientRect().width / bar.parentNode.getBoundingClientRect().width; bar.style.transition = 'none'; bar.style.transform = `scaleX(${w})`; }
    const left = secs ? Math.max(0, secs - (Date.now() - t0) / 1000) : 0, correct = i === q.a;
    const reveal = () => {
      $$('.opt', box).forEach((b, k) => { b.classList.remove('sel'); if (k === q.a) b.classList.add('ok'); else if (k === i) b.classList.add('bad'); });
      if (correct) { SFX.ok(); buzz([20, 40, 20]); } else { SFX.bad(); buzz(200); }
      $('#after', box).innerHTML = `<div class="expl"><b>${esc(q.r.t)}:</b> ${esc(q.r.st)}. ${esc(q.r.fact || '')}</div>`;
      onAnswer({ correct, left, i, el: $$('.opt', box)[q.a] });
    };
    if (suspense && i >= 0) { $$('.opt', box)[i].classList.add('sel'); SFX.sus(); later(reveal, 1500); } else reveal();
  };
  $$('.opt', box).forEach(b => b.onclick = () => finish(+b.dataset.i));
  if (secs) { const bar = $('.timer i', box); requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.transition = `transform ${secs}s linear`; bar.style.transform = 'scaleX(0)'; })); to = later(() => finish(-1), secs * 1000); }
  return { opts, finish };
}
const catChips = (sel) => `<div class="chips" id="cc"><button class="chip ${!sel ? 'on' : ''}" data-c="0">🌟 הכול</button>${CATS.map(c => `<button class="chip ${sel == c.id ? 'on' : ''}" data-c="${c.id}">${c.em} ${esc(c.name.split(':')[0])}</button>`).join('')}</div>`;
function bindChips(id, cb) { $$('#' + id + ' .chip').forEach(b => b.onclick = () => { $$('#' + id + ' .chip').forEach(x => x.classList.remove('on')); b.classList.add('on'); cb(b.dataset); }); }

/* ---------- solo ---------- */
function vSolo(cat) {
  let c = +cat || 0;
  render(`<h2 class="t">⚡ טריוויה מהירה</h2><p class="s">10 שאלות, 15 שניות לכל אחת. תשובה מהירה שווה יותר נקודות, ורצף תשובות נכונות נותן בונוס.</p>
   <label class="lb">על מה משחקים?</label>${catChips(c)}
   <button class="btn blue" id="go"><span class="e">🚀</span>יאללה, מתחילים</button>
   <div class="kv" style="margin-top:18px"><span>השיא האישי שלך</span><b>${fmt(S.get('bestSolo', 0))}</b></div>`, { tab: 'play' });
  bindChips('cc', d => c = +d.c);
  $('#go').onclick = () => playSolo(newSeed(), c, null);
}
function playSolo(seed, cat, rival) {
  const qs = buildQuiz(10, { cat, rnd: rng(seed) }); let i = 0, score = 0, streak = 0, right = 0;
  render(`<div class="hud"><span class="pill">שאלה <b id="qi">1</b>/${qs.length}</span><span class="pill">🔥 <b id="sk">0</b></span><span class="pill">⭐ <b id="sc">0</b></span></div><div id="box"></div>`, { game: true });
  const next = () => {
    if (i >= qs.length) return endSolo();
    $('#qi').textContent = i + 1;
    showQ($('#box'), qs[i], { secs: 15, onAnswer: ({ correct, left, el }) => {
      if (correct) { streak++; right++; const pts = 100 + Math.round(left * 10) + (streak > 1 ? streak * 20 : 0); score += pts; floatPts('+' + pts, el); if (streak === 3) toast('🔥 רצף של 3!'); if (streak === 5) { toast('🔥🔥 רצף של 5!'); confetti(50); } } else streak = 0;
      $('#sc').textContent = fmt(score); $('#sk').textContent = streak; i++;
      const b = document.createElement('button'); b.className = 'btn sm'; b.style.marginTop = '12px'; b.textContent = i >= qs.length ? 'לתוצאות 🏁' : 'לשאלה הבאה ‹'; b.onclick = next; $('#after').appendChild(b); b.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } });
  };
  const endSolo = () => {
    const best = S.max('bestSolo', score); S.inc('games'); S.inc('right', right);
    const name = S.get('name', '');
    let head = right >= 8 ? 'אלופים!' : right >= 5 ? 'יפה מאוד!' : 'לא נורא, עוד סיבוב?', riv = '';
    if (rival) { const w = score > rival.s ? 'ניצחת! 🎉' : score === rival.s ? 'תיקו!' : 'הפעם לא…'; head = w; riv = `<div class="podium">${[[name || 'אתם', score], [rival.n, rival.s]].sort((a, b) => b[1] - a[1]).map((p, k) => `<div>${k ? '🥈' : '🥇'}<span>${esc(p[0])}</span>${fmt(p[1])}</div>`).join('')}</div>`; }
    render(`<div class="res"><div class="trophy"><div class="coin"><div>${right >= 5 ? '🏆' : '💪'}</div><div>⭐</div></div></div><h2>${head}</h2><div class="big">${fmt(score)}</div>
     <p>${right} תשובות נכונות מתוך ${qs.length}${best ? ' · שיא אישי חדש! 🎉' : ''}</p>${riv}
     <div class="col"><label class="lb" style="text-align:right">השם שלך לאתגר</label><input class="inp" id="nm" maxlength="14" placeholder="למשל: רוני" value="${esc(name)}">
     <button class="btn pink" id="ch"><span class="e">🔗</span>אתגרו חבר באותן שאלות</button>
     <button class="btn blue" id="again">🔁 משחק חדש</button><a class="btn ghost" href="#/">🏠 לדף הבית</a></div></div>`, { game: true });
    if (right >= 5 || (rival && score > rival.s)) { confetti(); SFX.win(); }
    $('#again').onclick = () => playSolo(newSeed(), cat, null);
    $('#ch').onclick = () => { const n = ($('#nm').value.trim() || 'חבר').replace(/\//g, ''); S.set('name', n); share(`${n} השיג/ה ${fmt(score)} נקודות בטריוויית השיאים. נראה אותך מנצח/ת!`, baseUrl() + '#/c/' + seed + '/' + cat + '/' + score + '/' + encodeURIComponent(n)); };
  };
  next();
}
function vChallenge(seed, cat, s, n) {
  seed = +seed; s = +s || 0; n = (n || 'חבר').slice(0, 14);
  if (!seed) return vHome();
  render(`<div class="handoff"><div class="av">🥊</div><h2>קיבלת אתגר!</h2><p class="s" style="font-size:17px"><b style="color:#fff">${esc(n)}</b> השיג/ה <b style="color:var(--gold)">${fmt(s)}</b> נקודות.<br>אותן 10 שאלות מחכות לך. אפשר לנצח?</p><button class="btn pink" id="go"><span class="e">⚔️</span>מקבלים את האתגר</button></div>`, { game: true });
  $('#go').onclick = () => playSolo(seed, +cat || 0, { n, s });
}

/* ---------- duel ---------- */
const AV = ['🦁', '🦊', '🐼', '🦄'];
function vDuel() {
  let n = S.get('duelN', 2), rounds = 5, cat = 0; const names = S.get('duelNames', ['', '', '', '']);
  const draw = () => {
    render(`<h2 class="t">⚔️ דו-קרב נגד חברים</h2><p class="s">כל אחד עונה בתורו על שאלה משלו, ומעבירים את הטלפון. מי שצובר הכי הרבה נקודות מנצח.</p>
     <label class="lb">כמה שחקנים?</label><div class="chips" id="np">${[2, 3, 4].map(k => `<button class="chip ${k === n ? 'on' : ''}" data-n="${k}">${k} שחקנים</button>`).join('')}</div>
     <label class="lb">שמות</label><div class="col" style="gap:8px">${Array.from({ length: n }, (_, k) => `<input class="inp nm" maxlength="12" placeholder="${AV[k]} שחקן ${k + 1}" value="${esc(names[k] || '')}">`).join('')}</div>
     <label class="lb">כמה סיבובים?</label><div class="chips" id="rd">${[3, 5, 8].map(k => `<button class="chip ${k === rounds ? 'on' : ''}" data-r="${k}">${k} סיבובים</button>`).join('')}</div>
     <label class="lb">נושא</label>${catChips(cat)}
     <button class="btn pink" id="go"><span class="e">⚔️</span>לקרב!</button>
     <div class="kv" style="margin-top:16px"><span>משחקי דו-קרב ששוחקו</span><b>${S.get('duels', 0)}</b></div>`, { tab: 'play' });
    const save = () => $$('.nm').forEach((x, k) => names[k] = x.value.trim());
    bindChips('np', d => { save(); n = +d.n; draw(); }); bindChips('rd', d => rounds = +d.r); bindChips('cc', d => cat = +d.c);
    $('#go').onclick = () => { save(); S.set('duelNames', names); S.set('duelN', n); playDuel(Array.from({ length: n }, (_, k) => ({ name: names[k] || 'שחקן ' + (k + 1), av: AV[k], score: 0, right: 0 })), rounds, cat); };
  };
  draw();
}
function playDuel(P, rounds, cat) {
  const need = rounds * P.length; let qs = buildQuiz(need, { cat }); if (qs.length < need) qs = qs.concat(buildQuiz(need - qs.length, { cat: 0, skip: new Set(qs.map(q => q.r.n)) }));
  let t = 0;
  const board = cur => `<div class="pl">${P.map((p, k) => `<div class="${k === cur ? 'on' : ''}">${p.av} ${esc(p.name)}<b>${fmt(p.score)}</b></div>`).join('')}</div>`;
  const turn = () => {
    if (t >= qs.length) return end();
    const k = t % P.length, p = P[k], rd = Math.floor(t / P.length) + 1;
    render(`${board(k)}<div class="handoff"><span class="tag">סיבוב ${rd} מתוך ${rounds}</span><div class="av">${p.av}</div><h2>התור של ${esc(p.name)}</h2><p class="s">העבירו את הטלפון, ורק אז הקישו.</p><button class="btn pink" id="rdy"><span class="e">👉</span>מוכנים!</button></div>`, { game: true });
    $('#rdy').onclick = () => {
      render(`${board(k)}<div id="box"></div>`, { game: true });
      showQ($('#box'), qs[t], { secs: 15, onAnswer: ({ correct, left, el }) => {
        if (correct) { const pts = 100 + Math.round(left * 10); p.score += pts; p.right++; floatPts('+' + pts, el); }
        $('.pl').outerHTML = board(k); t++;
        const b = document.createElement('button'); b.className = 'btn sm pink'; b.style.marginTop = '12px'; b.textContent = t >= qs.length ? 'מי ניצח? 🏁' : 'הבא בתור ‹'; b.onclick = turn; $('#after').appendChild(b); b.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } });
    };
  };
  const end = () => {
    const o = P.slice().sort((a, b) => b.score - a.score), tie = o[0].score === o[1].score; S.inc('duels'); const md = ['🥇', '🥈', '🥉', '🎗️'];
    render(`<div class="res"><div class="trophy"><div class="coin"><div>${tie ? '🤝' : o[0].av}</div><div>🏆</div></div></div><h2>${tie ? 'תיקו!' : esc(o[0].name) + ' ניצח/ה!'}</h2>
     <div class="podium">${o.map((p, k) => `<div>${md[k]} ${p.av}<span>${esc(p.name)} · ${p.right}/${rounds}</span>${fmt(p.score)}</div>`).join('')}</div>
     <div class="col"><button class="btn pink" id="re"><span class="e">🔁</span>נקמה! עוד סיבוב</button><a class="btn ghost" href="#/">🏠 לדף הבית</a></div></div>`, { game: true });
    confetti(180); SFX.win(); $('#re').onclick = () => playDuel(P.map(p => ({ ...p, score: 0, right: 0 })), rounds, cat);
  };
  turn();
}

/* ---------- millionaire ---------- */
const LAD = [100, 200, 300, 500, 1000, 2000, 4000, 8000, 16000, 32000, 64000, 125000, 250000, 500000, 1000000];
function vMillion() {
  render(`<div class="res"><div class="trophy"><div class="coin"><div>💎</div><div>🏆</div></div></div><h2>מי רוצה להיות שיאן?</h2>
   <p>15 שאלות שהולכות ונעשות קשות. שלושה גלגלי הצלה: 50:50, שאלת הקהל וחבר טלפוני. טעות מחזירה אתכם לנקודת הביטחון האחרונה (1,000 או 32,000). אפשר גם לפרוש עם מה שצברתם.</p>
   <div class="col"><button class="btn" id="go"><span class="e">🎬</span>מתחילים לשחק</button><button class="btn ghost" id="ld">📊 סולם הפרסים</button></div>
   <div class="kv" style="margin-top:16px"><span>הזכייה הגבוהה שלך</span><b>${fmt(S.get('bestMil', 0))}</b></div><div class="kv"><span>פעמים שהגעת למיליון</span><b>${S.get('milWins', 0)}</b></div></div>`, { tab: 'million' });
  $('#go').onclick = playMillion; $('#ld').onclick = () => ladder(-1);
}
function ladder(cur) { modal(`<h3>סולם הפרסים</h3><div class="lad">${LAD.map((v, k) => `<div class="${k === cur ? 'cur' : k < cur ? 'done' : ''} ${k === 4 || k === 9 || k === 14 ? 'safe' : ''}"><span>${k + 1}${k === 4 || k === 9 ? ' 🛟' : k === 14 ? ' 👑' : ''}</span><span>${fmt(v)}</span></div>`).join('')}</div><button class="btn sm" data-close style="margin-top:12px">סגור</button>`); }
function playMillion() {
  const skip = new Set(), main = RECS.filter(r => r.cat.id !== 13);
  const qs = [...buildQuiz(5, { pool: main, types: ['holder', 'photo'], skip }), ...buildQuiz(5, { pool: main, types: ['reverse', 'photo', 'holder'], skip }), ...buildQuiz(5, { types: ['stat'], skip })];
  let lv = 0; const used = { f: false, a: false, p: false }; let ctl = null, busy = false;
  const safe = () => lv >= 10 ? LAD[9] : lv >= 5 ? LAD[4] : 0;
  const draw = () => {
    busy = false;
    render(`<div class="mil-top"><button class="life ${used.f ? 'used' : ''}" id="lf"><i>✂️</i>50:50</button><button class="life ${used.a ? 'used' : ''}" id="la"><i>👥</i>הקהל</button><button class="life ${used.p ? 'used' : ''}" id="lp"><i>📞</i>חבר</button></div>
     <div class="prize" id="pz"><small>שאלה ${lv + 1} מתוך 15 · משחקים על</small><b>${fmt(LAD[lv])}</b></div>
     <div class="ladder">${LAD.map((_, k) => `<i class="${k < lv ? 'done' : k === lv ? 'cur' : ''} ${k === 4 || k === 9 ? 'safe' : ''}"></i>`).join('')}</div>
     <div id="box"></div><button class="btn ghost sm" id="quit" style="margin-top:14px">🚪 לפרוש עם ${fmt(lv ? LAD[lv - 1] : 0)}</button>`, { game: true });
    const q = qs[lv];
    ctl = showQ($('#box'), q, { suspense: true, onAnswer: ({ correct }) => {
      busy = true; $('#quit').style.display = 'none';
      if (correct) { lv++; if (lv === 15) return later(() => end(LAD[14], true), 1400); if (lv === 5 || lv === 10) { toast('🛟 הגעתם לנקודת ביטחון: ' + fmt(LAD[lv - 1])); confetti(60); }
        const b = document.createElement('button'); b.className = 'btn sm'; b.style.marginTop = '12px'; b.innerHTML = `ממשיכים ל-${fmt(LAD[lv])} ‹`; b.onclick = draw; $('#after').appendChild(b); b.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } else later(() => end(safe(), false), 2600);
    } });
    $('#pz').onclick = () => ladder(lv);
    $('#quit').onclick = () => { if (busy) return; const m = modal(`<h3>לפרוש?</h3><p>תצאו עם <b>${fmt(lv ? LAD[lv - 1] : 0)}</b> נקודות.</p><div class="row"><button class="btn sm ghost" data-close>ממשיכים לשחק</button><button class="btn sm" id="yq">פורשים</button></div>`); $('#yq', m).onclick = () => { m.remove(); end(lv ? LAD[lv - 1] : 0, false, true); }; };
    const wrongIdx = () => q.opts.map((_, k) => k).filter(k => k !== q.a && !$$('.opt')[k].classList.contains('gone'));
    $('#lf').onclick = e => { if (used.f || busy) return; used.f = true; e.currentTarget.classList.add('used'); SFX.life(); shuffle(wrongIdx()).slice(0, 2).forEach(k => $$('.opt')[k].classList.add('gone')); };
    $('#la').onclick = e => { if (used.a || busy) return; used.a = true; e.currentTarget.classList.add('used'); SFX.life();
      const alive = [q.a, ...wrongIdx()], main_ = Math.round(72 - lv * 2.2 + Math.random() * 10), pc = [0, 0, 0, 0]; let rest = 100 - main_; const w = wrongIdx();
      w.forEach((k, j) => { const v = j === w.length - 1 ? rest : Math.round(rest * (.25 + Math.random() * .5)); pc[k] = v; rest -= v; }); pc[q.a] = main_ + (w.length ? 0 : rest);
      modal(`<h3>👥 הקהל הצביע</h3><div class="aud">${pc.map((v, k) => `<div>${alive.includes(k) ? v + '%' : ''}<i style="height:${Math.max(3, v)}%"></i>${['א', 'ב', 'ג', 'ד'][k]}</div>`).join('')}</div><button class="btn sm" data-close style="margin-top:14px">תודה לקהל</button>`); };
    $('#lp').onclick = e => { if (used.p || busy) return; used.p = true; e.currentTarget.classList.add('used'); SFX.life();
      const sure = Math.random() < (.92 - lv * .025), w = wrongIdx(), k = sure || !w.length ? q.a : w[Math.floor(Math.random() * w.length)];
      const lines = lv < 5 ? 'בטוח לגמרי, זה' : lv < 10 ? 'אני די בטוח שזה' : 'וואו, קשה… הייתי הולך על';
      modal(`<h3>📞 חבר טלפוני</h3><p>"${lines} <b style="color:var(--gold)">${['א', 'ב', 'ג', 'ד'][k]}: ${esc(q.opts[k])}</b>"</p><button class="btn sm" data-close>תודה, חבר</button>`); };
  };
  const end = (won, million, quit) => {
    S.max('bestMil', won); S.inc('games'); if (million) S.inc('milWins');
    render(`<div class="res"><div class="trophy"><div class="coin"><div>${million ? '👑' : won ? '💰' : '😅'}</div><div>💎</div></div></div>
     <h2>${million ? 'מיליון! אתם שיאנים!' : quit ? 'פרישה חכמה' : won ? 'כל הכבוד!' : 'אוי, כמעט…'}</h2><div class="big">${fmt(won)}</div>
     <p>${million ? 'עניתם נכון על כל 15 השאלות. שיא של ממש.' : `הגעתם לשאלה ${Math.min(15, lv + 1)} מתוך 15.`}</p>
     <div class="col"><button class="btn" id="re"><span class="e">🔁</span>משחק נוסף</button><button class="btn ghost" id="sh">📤 שתפו את התוצאה</button><a class="btn ghost" href="#/">🏠 לדף הבית</a></div></div>`, { game: true });
    if (won) { confetti(million ? 320 : 150); SFX.win(); if (million) { later(() => confetti(260), 900); later(() => confetti(260), 1800); } }
    $('#re').onclick = playMillion; $('#sh').onclick = () => share(`זכיתי ב-${fmt(won)} נקודות ב"מי רוצה להיות שיאן?". כמה תשיגו אתם?`, baseUrl() + '#/million');
  };
  draw();
}

/* ---------- me ---------- */
function vMe() {
  const favs = S.get('fav', []).length;
  render(`<h2 class="t">🏆 ההישגים שלי</h2><p class="s">הנתונים נשמרים רק במכשיר הזה.</p><div class="card">
   <div class="kv"><span>💎 הזכייה הגבוהה במיליון</span><b>${fmt(S.get('bestMil', 0))}</b></div>
   <div class="kv"><span>👑 פעמים במיליון</span><b>${S.get('milWins', 0)}</b></div>
   <div class="kv"><span>⚡ שיא בטריוויה מהירה</span><b>${fmt(S.get('bestSolo', 0))}</b></div>
   <div class="kv"><span>✅ תשובות נכונות בטריוויה</span><b>${fmt(S.get('right', 0))}</b></div>
   <div class="kv"><span>⚔️ משחקי דו-קרב</span><b>${S.get('duels', 0)}</b></div>
   <div class="kv" style="border:0"><span>🎮 משחקים ששוחקו</span><b>${S.get('games', 0)}</b></div></div>
   <div class="col" style="margin-top:14px"><a class="btn pink" href="#/fav">❤️ המועדפים שלי (${favs})</a><button class="btn ghost" id="sh">📤 שתפו את האתר</button><button class="btn ghost" id="rs">🗑️ איפוס ההישגים</button></div>
   <div class="note"><b>על האתר.</b> זהו פרויקט אישי, בהשראת שיאי עולם מתועדים. הוא אינו אתר רשמי של Guinness World Records ואינו קשור אליהם. שיאים משתנים, והנתונים נכונים לדצמבר 2026. לפני שמצטטים שיא, כדאי לבדוק אותו ב-<a href="https://www.guinnessworldrecords.com" target="_blank" rel="noopener">אתר הרשמי</a>.<br><br><b>תמונות.</b> באתר מוצגות רק תמונות ברישיון חופשי (Creative Commons או נחלת הכלל), רובן מוויקימדיה קומונס. הקרדיט והקישור למקור מופיעים מתחת לכל תמונה בעמוד השיא.</div>`, { tab: 'me' });
  $('#sh').onclick = () => share('ספר השיאים הגדול: טריוויה, דו-קרב ומשחק המיליון', baseUrl());
  $('#rs').onclick = () => { const m = modal(`<h3>לאפס הכול?</h3><p>כל ההישגים והמועדפים במכשיר הזה יימחקו.</p><div class="row"><button class="btn sm ghost" data-close>ביטול</button><button class="btn sm" id="y">איפוס</button></div>`); $('#y', m).onclick = () => { ['bestMil', 'milWins', 'bestSolo', 'right', 'duels', 'games', 'fav'].forEach(k => { try { localStorage.removeItem('sh_' + k); } catch (e) {} }); m.remove(); vMe(); toast('ההישגים אופסו'); }; };
}

window.__t = { buildQuiz, makeQ, statOpts, RECS, rng };
route();
})();
