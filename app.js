(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const app = $('#app');
const CATS = window.CATS, RECS = [], BYN = {};
CATS.forEach(c => c.recs.forEach(r => { r.cat = c; RECS.push(r); BYN[r.n] = r; }));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = n => Number(n).toLocaleString('en-US');
const img = r => r.img === 1 ? `img/${r.n}.jpg` : `th/cat-${r.cat.id}.jpg`;
const bgs = r => `background-image:url(${img(r)})`;
/* תמונה שהועלתה לתיקיית img בשם של מספר השיא נקלטת אוטומטית */
RECS.forEach(r => { if (r.img !== 1) { const im = new Image(); im.onload = () => { r.img = 1; }; im.src = `img/${r.n}.jpg`; } });

/* ---------- storage ---------- */
const S = {
  get(k, d) { try { const v = localStorage.getItem('sh_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('sh_' + k, JSON.stringify(v)); } catch (e) {} },
  inc(k, by = 1) { const v = this.get(k, 0) + by; this.set(k, v); if (k === 'games') { track('games', 1); track('modes', gameMood, 'set'); } return v; },
  max(k, v) { if (v > this.get(k, 0)) { this.set(k, v); return true; } return false; }
};

const CFG = Object.assign({ theme: 'gold', vib: true, big: false, secs: 15, n: 10 }, S.get('cfg', {}));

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
const buzz = p => { try { CFG.vib && navigator.vibrate && navigator.vibrate(p); } catch (e) {} };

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
const CTRY = ['ארה״ב', 'סין', 'הודו', 'יפן', 'בריטניה', 'צרפת', 'רוסיה', 'קנדה', 'אוסטרליה', 'ברזיל', 'טורקיה', 'נפאל', 'קניה', 'אתיופיה', 'גרמניה', 'שווייץ', 'שוודיה', 'קובה', 'ג׳מייקה', 'פורטוגל', 'נורווגיה', 'מצרים', 'הולנד', 'לבנון', 'ניגריה', 'מלטה', 'ונצואלה', 'סלובניה', 'אוסטריה', 'הונגריה', 'וייטנאם', 'ויאטנם'];
const UNIT = r => { const m = r.st.match(/^(?:כ-|יותר מ-|מעל )?(\d[\d,]*(?:\.\d+)?) (מטר|ס״מ|ק״מ|ק״ג|קמ״ש|שנה|טון)$/); return m ? { v: parseFloat(m[1].replace(/,/g, '')), u: m[2] } : null; };
function makeQ(r, type, rnd) {
  const sib = shuffle(r.cat.recs.filter(x => x.n !== r.n), rnd);
  let q, ans, wrong, k, pic = null, er = null;
  if (type === 'stat') {
    if (NOSTAT.has(r.n)) return null; wrong = statOpts(r, rnd); if (!wrong) return null;
    k = 'מה השיא?'; q = r.t; ans = r.st;
  } else if (type === 'holder') {
    if (NOHOLD.has(r.n)) return null; ans = holder(r);
    wrong = [...new Set(sib.filter(x => !NOHOLD.has(x.n)).map(holder))].filter(x => x !== ans).sort((a, b) => (/\(/.test(b) === /\(/.test(ans)) - (/\(/.test(a) === /\(/.test(ans))).slice(0, 3);
    k = 'מי או מה מחזיק בשיא?'; q = r.t;
  } else if (type === 'reverse') {
    if (NOHOLD.has(r.n)) return null; const h = holder(r);
    if (r.cat.recs.filter(x => holder(x) === h).length > 1) return null;
    ans = r.t; wrong = sib.map(x => x.t).slice(0, 3); k = 'לאיזה שיא זה שייך?'; q = h;
  } else if (type === 'photo') {
    if (r.img !== 1) return null; ans = r.t; wrong = sib.map(x => x.t).slice(0, 3); k = 'איזה שיא בתמונה?'; q = 'זהו את השיא'; pic = img(r);
  }
  else if (type === 'fact') {
    if (!r.fact || r.fact.length < 25) return null; ans = r.t; wrong = sib.map(x => x.t).slice(0, 3); k = 'על איזה שיא מדובר?'; q = r.fact;
  } else if (type === 'year') {
    const ys = r.sub.match(/\b(1[5-9]\d\d|20[0-2]\d)\b/g); if (!ys || ys.length !== 1 || /–|מאז|נכון/.test(r.sub) || r.t.includes(ys[0]) || r.cat.id === 13) return null;
    const y = +ys[0], c = [-12, -7, -4, -2, 2, 3, 5, 9].map(d => y + d).filter(v => v <= 2026).map(String);
    ans = String(y); wrong = shuffle(c, rnd).slice(0, 3); k = 'באיזו שנה?'; q = r.t + ' · ' + holder(r);
  } else if (type === 'odd') {
    if ([9, 12, 13].includes(r.cat.id)) return null;
    er = shuffle(RECS.filter(x => x.cat.id !== r.cat.id && ![9, 12, 13].includes(x.cat.id)), rnd)[0];
    ans = er.t; wrong = [r.t, ...sib.slice(0, 2).map(x => x.t)]; k = 'מי לא שייך?'; q = 'איזה שיא לא שייך לקטגוריה "' + r.cat.name + '"?';
  } else if (type === 'big') {
    const u = UNIT(r); if (!u) return null;
    const o = []; for (const x of shuffle(RECS, rnd)) { const ux = UNIT(x); if (x.n !== r.n && ux && ux.u === u.u && ux.v !== u.v && !o.some(z => UNIT(z).v === ux.v)) o.push(x); if (o.length === 3) break; }
    if (o.length < 3) return null; const all = [r, ...o].sort((a, b) => UNIT(b).v - UNIT(a).v);
    er = all[0]; ans = er.t; wrong = all.slice(1).map(x => x.t); k = 'מי הכי גדול?'; q = 'לאיזה מהשיאים המספר הגבוה ביותר, ב' + u.u + '?';
  }
  if (type === 'cat') { if ([12, 13].includes(r.cat.id)) return null; ans = r.cat.name; wrong = shuffle(CATS.filter(c => c.id !== r.cat.id && c.id !== 13), rnd).slice(0, 3).map(c => c.name); k = 'לאיזו קטגוריה?'; q = r.t; }
  if (type === 'country') { const f = CTRY.filter(c => r.sub.includes(c)); if (f.length !== 1 || r.t.includes(f[0])) return null; ans = f[0]; wrong = shuffle(CTRY.filter(c => c !== ans && !(/וי.טנ/.test(c) && /וי.טנ/.test(ans))), rnd).slice(0, 3); k = 'מאיזו מדינה?'; const h = holder(r); q = r.t + (h.includes(ans) ? '' : ' · ' + h); }
  if (!wrong || wrong.length < 3) return null;
  const opts = shuffle([ans, ...wrong], rnd);
  if (new Set(opts).size < 4) return null;
  return { k, q, pic, opts, a: opts.indexOf(ans), r: er || r, type };
}
function buildQuiz(n, { cat = 0, rnd = Math.random, types = ['holder', 'reverse', 'photo', 'stat', 'fact', 'year', 'odd', 'big', 'cat', 'country'], pool = null, skip = new Set() } = {}) {
  const ids = [].concat(cat || []).map(Number).filter(Boolean);
  const src = shuffle((pool || (ids.length ? RECS.filter(r => ids.includes(r.cat.id)) : RECS)).filter(r => !skip.has(r.n)), rnd), out = [];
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

/* ---------- settings, themes, living background ---------- */
const THEMES = {
  gold: { n: 'לילה זהוב', bg: '#0b1430', c: ['#2b44b0', '#6a2aa0', '#0f6a7a'] },
  aurora: { n: 'זוהר צפוני', bg: '#06141f', c: ['#0f9a8a', '#6d28d9', '#0369a1'] },
  sunset: { n: 'שקיעה', bg: '#1a0b1e', c: ['#d2500c', '#be185d', '#6d28d9'] },
  forest: { n: 'יער קסום', bg: '#07170f', c: ['#15903d', '#0e7490', '#a17207'] }
};
const MOODS = { solo: ['#1d4ed8', '#06b6d4', '#4338ca'], duel: ['#be185d', '#f97316', '#6b21a8'], million: ['#5b21b6', '#1e40af', '#a16207'], tf: ['#047857', '#b91c1c', '#1e40af'], mem: ['#7c3aed', '#0891b2', '#be185d'], daily: ['#b45309', '#be185d', '#1e40af'] };
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const bgc = $('#bgc'), bctx = bgc.getContext('2d');
const blobs = [0, 1, 2].map(i => ({ c: [40, 60, 160], t: [40, 60, 160], ph: i * 2.1, sp: .00012 + i * .00005 }));
let gameMood = 'solo', bgLast = 0;
function setMood(m) {
  const cols = Array.isArray(m) ? m : (MOODS[m] || THEMES[CFG.theme].c);
  blobs.forEach((b, i) => b.t = hex(cols[i % cols.length]));
  document.body.dataset.mood = Array.isArray(m) ? 'cat' : m;
}
function applyCfg() {
  const t = THEMES[CFG.theme] || THEMES.gold;
  document.documentElement.style.setProperty('--bg', t.bg); document.documentElement.dataset.theme = CFG.theme;
  document.body.classList.toggle('big', !!CFG.big); document.documentElement.style.setProperty('--bgim', `url(th/bg-${CFG.theme}.jpg)`);
  const mt = $('meta[name=theme-color]'); if (mt) mt.content = t.bg;
}
function bgFrame(ts) {
  requestAnimationFrame(bgFrame);
  if (ts - bgLast < 40 || document.hidden) return; bgLast = ts;
  const w = bgc.width = 64, h = bgc.height = 112;
  bctx.fillStyle = THEMES[CFG.theme].bg; bctx.fillRect(0, 0, w, h); bctx.globalCompositeOperation = 'lighter';
  blobs.forEach((b, i) => {
    for (let k = 0; k < 3; k++) b.c[k] += (b.t[k] - b.c[k]) * .05;
    const x = w * (.5 + .42 * Math.sin(ts * b.sp + b.ph)), y = h * (.5 + .42 * Math.cos(ts * b.sp * 1.3 + b.ph * 2)), r = 58 + i * 8;
    const g = bctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${b.c.map(Math.round)},.62)`); g.addColorStop(1, 'rgba(0,0,0,0)');
    bctx.fillStyle = g; bctx.fillRect(0, 0, w, h);
  });
  bctx.globalCompositeOperation = 'source-over';
}
applyCfg(); requestAnimationFrame(bgFrame);
document.addEventListener('pointerdown', e => {
  const el = e.target.closest('.btn,.opt,.li,.tile,.cat,.chip,.life'); if (!el) return;
  const b = el.getBoundingClientRect(), d = Math.max(b.width, b.height) * 2, s = document.createElement('span');
  s.className = 'rip'; s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - b.left - d / 2}px;top:${e.clientY - b.top - d / 2}px`; el.appendChild(s); setTimeout(() => s.remove(), 600);
}, true);

/* ---------- xp, levels, achievements ---------- */
const LV = ['מתחילים', 'סקרנים', 'חוקרים', 'מומחים', 'אלופים', 'שיאנים', 'אגדות'];
function xpInfo() { const xp = S.get('xp', 0), l = Math.floor(Math.sqrt(xp / 60)), cur = l * l * 60, nx = (l + 1) * (l + 1) * 60; return { xp, lv: l + 1, name: LV[Math.min(l, LV.length - 1)], p: (xp - cur) / (nx - cur), left: nx - xp }; }
const ACH = [
  ['first', '🎮', 'צעד ראשון', 'סיימתם משחק ראשון', () => S.get('games', 0) >= 1],
  ['r10', '📖', 'תולעת ספרים', 'קראתם 10 שיאים', () => S.get('read', []).length >= 10],
  ['r50', '📚', 'ספרנים', 'קראתם 50 שיאים', () => S.get('read', []).length >= 50],
  ['rall', '🧠', 'יודעי כול', 'קראתם את כל הספר', () => S.get('read', []).length >= RECS.length],
  ['cats', '🧭', 'מגלי ארצות', 'ביקרתם בכל הקטגוריות', () => S.get('catsSeen', []).length >= CATS.length],
  ['fav5', '❤️', 'אספנים', '5 שיאים במועדפים', () => S.get('fav', []).length >= 5],
  ['st5', '🔥', 'על הגל', 'רצף של 5 תשובות נכונות', () => S.get('maxStreak', 0) >= 5],
  ['s1500', '⚡', 'ברק', '1,500 נקודות בטריוויה מהירה', () => S.get('bestSolo', 0) >= 1500],
  ['m1', '🛟', 'נקודת ביטחון', 'הגעתם ל-1,000 במיליון', () => S.get('bestMil', 0) >= 1000],
  ['m2', '💰', 'כיס עמוק', 'הגעתם ל-32,000 במיליון', () => S.get('bestMil', 0) >= 32000],
  ['mil', '👑', 'שיאנים', 'זכיתם במיליון', () => S.get('milWins', 0) >= 1],
  ['d3', '⚔️', 'לוחמים', '3 משחקי דו-קרב', () => S.get('duels', 0) >= 3],
  ['day3', '📅', 'מתמידים', '3 ימים ברצף באתגר היומי', () => S.get('dBest', 0) >= 3],
  ['day7', '🗓️', 'שבוע מושלם', '7 ימים ברצף באתגר היומי', () => S.get('dBest', 0) >= 7],
  ['tf15', '✅', 'גלאי שקר', '15 נכונות בנכון או לא', () => S.get('bestTF', 0) >= 15],
  ['mem', '🧩', 'זיכרון של פיל', 'סיימתם משחק זיכרון', () => S.get('memWins', 0) >= 1],
  ['lv5', '🌟', 'רמה 5', 'הגעתם לרמה 5', () => xpInfo().lv >= 5],
  ['g25', '🏅', 'מכורים', '25 משחקים', () => S.get('games', 0) >= 25]
];
function checkAch() {
  const have = S.get('ach', []); let n = 0;
  ACH.forEach(a => { if (!have.includes(a[0]) && a[4]()) { have.push(a[0]); setTimeout(() => { toast('🏅 הישג חדש: ' + a[2]); SFX.life(); }, 600 + n++ * 2400); } });
  if (n) { S.set('ach', have); confetti(70); }
}
function addXP(n) { const b = xpInfo().lv; S.inc('xp', n); const a = xpInfo(); if (a.lv > b) { toast('⬆️ עליתם לרמה ' + a.lv + ': ' + a.name); confetti(90); } checkAch(); checkTrophies(); }
const lvlCard = () => { const x = xpInfo(); return `<a class="card lvl" href="#/me"><div class="ring">${x.lv}</div><div class="in"><b>רמה ${x.lv} · ${x.name}</b><small>עוד ${x.left} נק׳ ניסיון</small><div class="bar"><i style="width:${Math.max(4, x.p * 100)}%"></i></div></div></a>`; };
const today = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
const tile = (href, em, t, s, cols, bd = '', cls = '', im = '') => `<a class="tile ${cls}" href="${href}" style="--t1:${cols[0]};--t2:${cols[1]};--t3:${cols[2]}${im ? `;--im:url(th/${im}.jpg)` : ''}">${bd ? `<span class="bd">${bd}</span>` : ''}${cupOf(href)}<span class="em">${em}</span><b>${t}</b><small>${s}</small></a>`;
const TC = { mil: ['#ffd96b', '#d99a1a', '#8a5c00'], duel: ['#ff7ab8', '#c2337a', '#74123f'], solo: ['#6b8cff', '#3048d0', '#17267a'], tf: ['#4fd98c', '#178a4e', '#0c4d2b'], mem: ['#b79cff', '#6d3fe0', '#33177a'], daily: ['#ffb86b', '#e06a10', '#8a3a00'], book: ['#5fd4e0', '#0e8aa0', '#07505e'] };
function gameTiles(compact) {
  const dd = S.get('daily', {}), done = dd.date === today(), s = t => compact ? '' : t;
  return tile('#/million', '💎', 'מי רוצה להיות שיאן?', '15 שאלות בדרך למיליון', TC.mil, S.get('bestMil', 0) ? 'שיא ' + fmt(S.get('bestMil', 0)) : '', 'wide', 'game-million') +
    tile('#/daily', '📅', 'האתגר היומי', s(done ? 'הושלם, חוזרים מחר' : '5 שאלות חדשות כל יום'), TC.daily, S.get('dStreak', 0) ? '🔥 ' + S.get('dStreak', 0) : (done ? '✓' : 'חדש'), '', 'game-daily') +
    tile('#/duel', '⚔️', 'דו-קרב', s('2 עד 4 שחקנים'), TC.duel, '', '', 'game-duel') +
    tile('#/solo', '⚡', 'טריוויה מהירה', s('נגד השעון'), TC.solo, S.get('bestSolo', 0) ? fmt(S.get('bestSolo', 0)) : '', '', 'game-solo') +
    tile('#/tf', '✅', 'נכון או לא?', s('60 שניות של בליץ'), TC.tf, S.get('bestTF', 0) ? 'שיא ' + S.get('bestTF', 0) : '', '', 'game-tf') +
    tile('#/mem', '🧩', 'זיכרון', s('לבד או בזוג'), TC.mem, '', '', 'game-memory') +
    tile('#/book', '📖', 'הספר המלא', s(S.get('read', []).length + '/' + RECS.length + ' נקראו'), TC.book, '', '', 'cat-3');
}

/* ---------- recorded sounds (Kenney, CC0) + richer synth ---------- */
const BUF = {}; let sndLoaded = false;
function loadSnd() { if (sndLoaded) return; sndLoaded = true; try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); ['tap', 'ok', 'bad', 'life', 'tick', 'flip', 'coin', 'open'].forEach(n => fetch('snd/' + n + '.mp3').then(r => r.arrayBuffer()).then(b => AC.decodeAudioData(b, d => { BUF[n] = d; }, () => {})).catch(() => {})); } catch (e) {} }
function play(n, vol = .6, rate = 1) { if (muted) return true; const b = BUF[n]; if (!b || !AC) return false; try { if (AC.state === 'suspended') AC.resume(); const s = AC.createBufferSource(), g = AC.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g); g.connect(AC.destination); s.start(); } catch (e) { return false; } return true; }
function noise(d = .6, vol = .05, when = 0) { if (muted || !AC) return; try { const n = Math.floor(AC.sampleRate * d), b = AC.createBuffer(1, n, AC.sampleRate), a = b.getChannelData(0); for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 1.5) * (.6 + .4 * Math.sin(i / 900)); const s = AC.createBufferSource(), g = AC.createGain(), f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400; s.buffer = b; g.gain.value = vol; s.connect(f); f.connect(g); g.connect(AC.destination); s.start(AC.currentTime + when); } catch (e) {} }
document.addEventListener('pointerdown', loadSnd, { once: true, capture: true });
{ const o = Object.assign({}, SFX);
  SFX.tap = () => { play('tap', .45) || o.tap(); };
  SFX.ok = () => { play('ok', .7); o.ok(); };
  SFX.bad = () => { play('bad', .7) || o.bad(); };
  SFX.life = () => { play('life', .7) || o.life(); };
  SFX.flip = () => { play('flip', .6) || o.tap(); };
  SFX.tick = () => { play('tick', .6) || tone(880, .05, 'square', .05); };
  SFX.win = () => { [[523, 659, 784], [587, 740, 880], [659, 784, 988], [784, 988, 1175], [1047, 1319, 1568]].forEach((ch, i) => ch.forEach(f => tone(f, i === 4 ? .7 : .2, 'triangle', .06, i * .16))); [1568, 2093, 2637, 3136].forEach((f, i) => tone(f, .12, 'sine', .04, .8 + i * .07)); noise(1.6, .07, .15); noise(1.2, .05, .9); };
  SFX.sus = () => { for (let i = 0; i < 12; i++) { tone(70, .09, 'sine', .16, i * .125); if (i % 2) tone(140 + i * 6, .1, 'triangle', .04, i * .125); } }; }


/* ---------- juice: celebrations, trophies, missions ---------- */
SFX.lose = () => { [392, 370, 349, 294].forEach((f, i) => tone(f, .32, 'sawtooth', .07, i * .28)); };
SFX.coin = lv => { play('coin', .6, 1 + lv * .03); for (let i = 0; i < 3; i++) tone(520 + lv * 40 + i * 180, .12, 'triangle', .11, i * .07); };
function burst(x, y, n = 20, sp = 6) {
  const dpr = Math.min(2, window.devicePixelRatio || 1); if (fx.width !== Math.round(innerWidth * dpr)) { fx.width = innerWidth * dpr; fx.height = innerHeight * dpr; } fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cols = ['#f1d27a', '#ff7ab8', '#5b7cff', '#4fd98c', '#fff', '#ff9f1c'];
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = sp * (.4 + Math.random()); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, s: 4 + Math.random() * 5, c: cols[i % cols.length], r: Math.random() * 6, vr: (Math.random() - .5) * .5, life: 55 + Math.random() * 35 }); }
  if (!fxOn) { fxOn = true; requestAnimationFrame(step); }
}
function fireworks(n = 5) { for (let i = 0; i < n; i++) setTimeout(() => { burst(innerWidth * (.15 + Math.random() * .7), innerHeight * (.12 + Math.random() * .35), 46, 8); tone(160 + Math.random() * 220, .25, 'sine', .05); }, 200 + i * 330); }
function burstAt(el) { if (!el) return; const b = el.getBoundingClientRect(); burst(b.left + b.width / 2, b.top + b.height / 2, 24, 6); }
function flash(c) { const d = document.createElement('div'); d.className = 'flash'; d.style.background = c; document.body.appendChild(d); setTimeout(() => d.remove(), 450); }
const PR = ['מעולה!', 'בול!', 'יפה!', 'אלופים!', 'נכון מאוד!', 'וואו!', 'בדיוק!'];
function praise(t) { const d = document.createElement('div'); d.className = 'praise'; d.textContent = t || PR[Math.floor(Math.random() * PR.length)]; document.body.appendChild(d); setTimeout(() => d.remove(), 950); }
function countdown(cb) { const o = document.createElement('div'); o.className = 'cdn'; document.body.appendChild(o); let n = 3; const t = () => { if (!n) { o.remove(); cb(); return; } o.innerHTML = `<b>${n}</b>`; tone(n === 1 ? 880 : 520, .15, 'square', .09); buzz(30); n--; setTimeout(t, 620); }; t(); }
function countUp(el) { const txt = el.textContent.trim(), v = parseInt(txt.replace(/,/g, ''), 10); if (!/^[\d,]+$/.test(txt) || v < 10) return; const t0 = performance.now(); (function f(t) { const p = Math.min(1, (t - t0) / 1100), e = 1 - Math.pow(1 - p, 3); el.textContent = fmt(Math.round(v * e)); if (p < 1 && document.contains(el)) requestAnimationFrame(f); })(t0); }
const stars = n => `<div class="stars">${[1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}" style="animation-delay:${.2 + i * .25}s">★</i>`).join('')}</div>`;
function levelUp(lv) { SFX.coin(lv); buzz([40, 30, 40, 30, 90]); praise('✓ ' + fmt(LAD[lv - 1])); }
const TRO = {
  mil: { n: 'מי רוצה להיות שיאן?', em: '💎', v: () => S.get('bestMil', 0), t: [1000, 32000, 1000000], d: x => `זכייה של ${fmt(x)} נקודות` },
  solo: { n: 'טריוויה מהירה', em: '⚡', v: () => S.get('bestSolo', 0), t: [800, 1500, 2200], d: x => `${fmt(x)} נקודות במשחק אחד` },
  tf: { n: 'נכון או לא?', em: '✅', v: () => S.get('bestTF', 0), t: [8, 14, 20], d: x => `${x} תשובות נכונות ב-60 שניות` },
  daily: { n: 'האתגר היומי', em: '📅', v: () => S.get('dBest', 0), t: [2, 5, 10], d: x => `רצף של ${x} ימים` },
  duel: { n: 'דו-קרב', em: '⚔️', v: () => S.get('duels', 0), t: [1, 5, 15], d: x => `${x} משחקי דו-קרב` },
  mem: { n: 'זיכרון', em: '🧩', v: () => S.get('memWins', 0), t: [1, 5, 15], d: x => `${x} משחקי זיכרון` },
  book: { n: 'הספר המלא', em: '📖', v: () => S.get('read', []).length, t: [25, 80, 169], d: x => `${x} שיאים נקראו` }
};
const TROK = { million: 'mil', daily: 'daily', duel: 'duel', solo: 'solo', tf: 'tf', mem: 'mem', book: 'book' };
const CUP = ['', '🥉', '🥈', '🥇'], CUPN = ['', 'ארד', 'כסף', 'זהב'];
const tier = k => TRO[k].t.filter(x => TRO[k].v() >= x).length;
const cupOf = href => { const k = TROK[href.slice(2)], t = k ? tier(k) : 0; return t ? `<span class="cu">${CUP[t]}</span>` : ''; };
const cupCount = () => Object.keys(TRO).reduce((a, k) => a + tier(k), 0);
function trophyPop(k, t) { modal(`<div class="tpop"><div class="trophy"><div class="coin"><div>${CUP[t]}</div><div>${TRO[k].em}</div></div></div><span class="tag">גביע חדש!</span><h3>גביע ${CUPN[t]}: ${TRO[k].n}</h3><p>${TRO[k].d(TRO[k].t[t - 1])}</p><button class="btn sm" data-close>יש! 🎉</button></div>`); SFX.win(); fireworks(6); confetti(160); buzz([60, 40, 60, 40, 60, 40, 200]); }
function checkTrophies() { const had = S.get('tro', {}); let d = 0; Object.keys(TRO).forEach(k => { const t = tier(k); if (t > (had[k] || 0)) { had[k] = t; setTimeout(() => trophyPop(k, t), 1200 + d++ * 3400); } }); if (d) S.set('tro', had); }
function vCups() {
  render(`<div class="fit"><div class="bh"><h2 class="t">🏆 ארון הגביעים</h2><span>${cupCount()}/21</span></div>${Object.keys(TRO).map(k => { const T = TRO[k], t = tier(k), v = T.v(), nx = T.t[Math.min(t, 2)]; return `<div class="cuprow"><i>${T.em}</i><div class="in"><b>${T.n}</b><small>${t === 3 ? 'כל הגביעים הושגו!' : 'הגביע הבא: ' + T.d(nx)}</small><div class="bar"><i style="width:${Math.min(100, v / nx * 100)}%"></i></div></div><div class="cups">${[1, 2, 3].map(i => `<span class="${i <= t ? 'on' : ''}">${CUP[i]}</span>`).join('')}</div></div>`; }).join('')}<span class="grow"></span><button class="btn sm ghost" id="mb">🎯 משימות היום ${misDone()}/3</button></div>`, { tab: 'me' });
  $('#mb').onclick = misModal;
}
const MIS = { right: ['ענו נכון על {n} שאלות', 12], games: ['סיימו {n} משחקים', 3], read: ['קראו {n} שיאים בספר', 4], streak: ['הגיעו לרצף של {n} תשובות נכונות', 4], modes: ['שחקו ב-{n} משחקים שונים', 3], mil: ['הגיעו לשאלה {n} במיליון', 6], tf: ['השיגו {n} ב"נכון או לא?"', 8] };
function misState() { let m = S.get('mis', {}); const t = today(); if (m.date !== t) { m = { date: t, ids: shuffle(Object.keys(MIS), rng(t)).slice(0, 3), p: {}, done: [], modes: [] }; S.set('mis', m); } return m; }
function track(id, v, mode = 'add') {
  const m = misState(); if (!m.ids.includes(id) || m.done.includes(id)) return;
  if (mode === 'set') { if (!m.modes.includes(v)) m.modes.push(v); m.p[id] = m.modes.length; } else m.p[id] = mode === 'max' ? Math.max(m.p[id] || 0, v) : (m.p[id] || 0) + v;
  const fin = m.p[id] >= MIS[id][1]; if (fin) m.done.push(id); S.set('mis', m);
  if (fin) setTimeout(() => { toast('🎯 משימה הושלמה! +40 נק׳'); SFX.coin(4); confetti(60); buzz([40, 40, 120]); addXP(m.done.length === 3 ? 140 : 40); if (m.done.length === 3) setTimeout(() => { toast('🏅 כל משימות היום הושלמו! +100'); fireworks(4); }, 2500); }, 700);
}
const misDone = () => misState().done.length;
function misModal() { const m = misState(); modal(`<h3>🎯 משימות היום</h3>${m.ids.map(id => { const [t, n] = MIS[id], p = Math.min(n, m.p[id] || 0), ok = m.done.includes(id); return `<div class="mrow ${ok ? 'ok' : ''}"><span>${ok ? '✅' : '⬜'} ${t.replace('{n}', n)}</span><b>${p}/${n}</b><div class="bar"><i style="width:${p / n * 100}%"></i></div></div>`; }).join('')}<p style="font-size:13px;margin:10px 0">כל משימה שווה 40 נקודות ניסיון, ושלוש יחד עוד 100. המשימות מתחלפות בחצות.</p><button class="btn sm" data-close>סגור</button>`); }


/* ---------- router ---------- */
let cleanup = [];
/* סרגל תחתון: בועה שמחליקה בין הלשוניות, אפשר גם לגרור אותה */
const tabsEl = $('#tabs'), bub = document.createElement('div'); bub.className = 'bub'; tabsEl.prepend(bub);
const TABS = $$('#tabs a'); let lastTi = 0, dragX = null, dragged = false, dragK = -1;
function moveBub(i) { const a = TABS[i]; if (!a) return; bub.style.width = a.offsetWidth + 'px'; bub.style.transform = `translateX(${a.offsetLeft}px)`; }
const nearTab = x => { let b = 0, d = 1e9; TABS.forEach((a, i) => { const r = a.getBoundingClientRect(), dd = Math.abs(x - (r.left + r.width / 2)); if (dd < d) { d = dd; b = i; } }); return b; };
tabsEl.addEventListener('pointerdown', e => { dragX = e.clientX; dragged = false; dragK = -1; });
addEventListener('pointermove', e => {
  if (dragX == null) return; if (!dragged && Math.abs(e.clientX - dragX) > 10) { dragged = true; tabsEl.classList.add('drag'); }
  if (!dragged) return; const r = tabsEl.getBoundingClientRect(), w = bub.offsetWidth; bub.style.transform = `translateX(${Math.max(4, Math.min(r.width - w - 4, e.clientX - r.left - w / 2))}px) scale(1.1)`;
  const k = nearTab(e.clientX); if (k !== dragK) { dragK = k; TABS.forEach((a, i) => a.classList.toggle('on', i === k)); SFX.tick(); buzz(8); }
});
addEventListener('pointerup', e => { if (dragX == null) return; dragX = null; if (!dragged) return; tabsEl.classList.remove('drag'); const k = nearTab(e.clientX), h = TABS[k].getAttribute('href'); buzz(14); if (h === (location.hash || '#/')) moveBub(k); else location.hash = h; setTimeout(() => { dragged = false; }, 60); });
tabsEl.addEventListener('click', e => { if (dragged) { e.preventDefault(); e.stopPropagation(); } }, true);
addEventListener('resize', () => moveBub(lastTi));
const later = (fn, ms) => { const t = setTimeout(fn, ms); cleanup.push(() => clearTimeout(t)); return t; };
function render(html, { game = false, tab = '', mood = null } = {}) {
  setMood(mood || (game ? gameMood : 'base'));
  app.innerHTML = `<div class="view">${html}</div>`; app.scrollTop = 0; app.classList.toggle('fitv', !!$('.fit,.story', app));
  const ti = TABS.findIndex(a => a.dataset.t === tab); if (ti >= 0) { if (ti !== lastTi) app.firstChild.classList.add(ti > lastTi ? 'vl' : 'vr'); lastTi = ti; moveBub(ti); }
  const rs = $('.res', app); if (rs) rs.style.setProperty('--ri', `url(th/${/😅|💪|⏱️/.test(html.slice(0, 400)) ? 'lose' : 'win'}.jpg)`);
  const bgn = $('.res .big', app); if (bgn) countUp(bgn);
  document.body.classList.toggle('ingame', game);
  $$('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.t === tab));
  $('#backBtn').classList.toggle('hide', location.hash === '' || location.hash === '#/');
}
function route() {
  cleanup.forEach(f => { try { f(); } catch (e) {} }); cleanup = []; parts = [];
  const p = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/');
  const R = { '': vHome, book: vBook, cat: vCat, rec: vRec, play: vPlay, solo: vSolo, duel: vDuel, million: vMillion, me: vMe, c: vChallenge, fav: vFav, cred: vCred, cups: vCups, story: vStory, flash: vFlash, set: vSet, daily: vDaily, tf: vTF, mem: vMem };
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
  const day = RECS[Math.floor(Date.now() / 864e5) % RECS.length];
  render(`<div class="fit home">${lvlCard()}
  <div class="hero"><h1>ספר השיאים הגדול</h1>
    <div class="scene" id="scene"><div class="glow"></div><div class="ringo"></div><div class="ringo b"></div><div class="cube">${cube.map(r => `<div style="background-image:url(${img(r)})"></div>`).join('')}</div></div>
  </div>
  <div class="strips"><a class="strip" href="#/rec/${day.n}"><span>⭐</span><b>${esc(day.t)}</b></a><button class="strip m" id="mis"><span>🎯 משימות</span><b>${misDone()}/3</b></button></div>
  <div class="tiles c3">${gameTiles(true)}</div></div>`, { tab: 'home' });
  $('#mis').onclick = misModal;
  window.__hero = { el: $('#scene'), imgs: cube.map(img) }; if (window.hero3d) window.hero3d(window.__hero.el, window.__hero.imgs);
}

/* ---------- book ---------- */
const isRead = n => S.get('read', []).includes(+n);
function liRec(r) { return `<a class="li" href="#/rec/${r.n}">${isRead(r.n) ? '<span class="ck">✓</span>' : ''}<div class="th" style="${bgs(r)}"></div><div class="tt"><b>${esc(r.t)}</b><span>${esc(r.st)}</span></div><em>‹</em></a>`; }
function vBook(mode) {
  if (mode) S.set('bview', mode); mode = mode || S.get('bview', 'cats'); if (!['cats', 'gal', 'time'].includes(mode)) mode = 'cats';
  const rd = S.get('read', []), last = BYN[S.get('last', 0)];
  const cats = () => `<div class="grid3" id="grid">${CATS.map(c => { const k = c.recs.filter(r => rd.includes(r.n)).length; return `<a class="cat" href="#/cat/${c.id}" style="--cd:${c.d};background:linear-gradient(135deg,${c.c},${c.d})"><div class="bg" style="background-image:url(th/cat-${c.id}.jpg)"></div><div class="em">${c.em}</div><h3>${esc(c.name.split(':')[0])}</h3><small>${k}/${c.recs.length}</small><div class="pg"><i style="width:${k / c.recs.length * 100}%"></i></div></a>`; }).join('')}
  <a class="cat" href="#/fav" style="--cd:#74123f;background:linear-gradient(135deg,#ff7ab8,#74123f)"><div class="em">❤️</div><h3>המועדפים</h3><small>${S.get('fav', []).length}</small></a>
  <a class="cat" href="#/solo" style="--cd:#17267a;background:linear-gradient(135deg,#6b8cff,#17267a)"><div class="em">⚡</div><h3>בחנו אותי</h3><small>חידון</small></a></div>`;
  const gal = () => `<div class="scr" id="grid"><div class="gal">${RECS.map(r => `<a href="#/rec/${r.n}" style="${bgs(r)}" aria-label="${esc(r.t)}">${rd.includes(r.n) ? '<i>✓</i>' : ''}</a>`).join('')}</div></div>`;
  const time = () => { let dec = 0; return `<div class="scr" id="grid">${RECS.filter(yearOf).sort((a, b) => yearOf(a) - yearOf(b)).map(r => { const y = yearOf(r), d = y < 1900 ? Math.floor(y / 100) * 100 : Math.floor(y / 10) * 10, h = d !== dec ? `<div class="tlh">${y < 1900 ? 'המאה ה-' + (Math.floor(y / 100) + 1) : 'שנות ה-' + d}</div>` : ''; dec = d; return h + `<a class="tl" href="#/rec/${r.n}"><b>${y}</b><div class="th" style="${bgs(r)}"></div><span>${esc(r.t)}<small>${esc(r.st)}</small></span></a>`; }).join('')}</div>`; };
  render(`<div class="fit book"><div class="bh"><h2 class="t">📖 הספר המלא</h2><span>${rd.length}/${RECS.length} נקראו</span></div>
  <div class="bar"><i style="width:${Math.max(2, rd.length / RECS.length * 100)}%"></i></div>
  <div class="srow"><input class="search" id="q" type="search" placeholder="🔍 חיפוש שיא…" autocomplete="off"><button class="ib" id="rnd" aria-label="שיא אקראי">🎲</button>${last ? `<a class="ib" href="#/rec/${last.n}" aria-label="המשך קריאה">📍</a>` : ''}</div>
  <div class="chips x vw"><a class="chip ${mode === 'cats' ? 'on' : ''}" href="#/book/cats">🗂️ קטגוריות</a><a class="chip" href="#/story">📱 סיפורים</a><a class="chip ${mode === 'gal' ? 'on' : ''}" href="#/book/gal">🖼️ גלריה</a><a class="chip ${mode === 'time' ? 'on' : ''}" href="#/book/time">🕰️ ציר זמן</a><a class="chip" href="#/flash">🃏 כרטיסיות</a></div>
  <div id="res"></div>${mode === 'gal' ? gal() : mode === 'time' ? time() : cats()}</div>`, { tab: 'book' });
  const q = $('#q');
  q.oninput = () => { const v = q.value.trim(); $('#grid').style.display = v ? 'none' : ''; $('#res').innerHTML = v ? (RECS.filter(r => (r.t + ' ' + r.sub + ' ' + r.st + ' ' + r.body).includes(v)).slice(0, 40).map(liRec).join('') || '<p class="s">לא נמצאו שיאים. נסו מילה אחרת.</p>') : ''; };
  $('#rnd').onclick = () => go('#/rec/' + RECS[Math.floor(Math.random() * RECS.length)].n);
}

/* ---------- more ways to read the book ---------- */
function markRead(r) { const rd = S.get('read', []); S.set('last', r.n); if (!rd.includes(r.n)) { rd.push(r.n); S.set('read', rd); addXP(2); track('read', 1); } }
const yearOf = r => { const m = r.sub.match(/\b(1[5-9]\d\d|20[0-2]\d)\b/g); return m ? +m[m.length - 1] : 0; };
function vStory(n) {
  const start = Math.max(0, RECS.findIndex(r => r.n == (n || S.get('last', 1))));
  render(`<div class="sth"><div class="bar"><i id="sp" style="animation:none"></i></div><span id="sn"></span><a class="ib" href="#/book" aria-label="סגור">✕</a></div>
  <div class="story" id="st">${RECS.map(r => `<section data-n="${r.n}"><div class="sph" style="${bgs(r)}"><span class="tag">${r.cat.em} ${esc(r.cat.name.split(':')[0])}</span></div><div class="sst">${esc(r.st)}</div><h2>${esc(r.t)}</h2><div class="sub">${esc(r.sub)}</div><p>${esc(r.body)}</p>${r.fact ? `<div class="sf">💡 ${esc(r.fact)}</div>` : ''}</section>`).join('')}</div>
  <div class="row snav"><button class="btn sm ghost" id="pv">› הקודם</button><button class="btn sm" id="nx">הבא ‹</button></div>`, { game: true, mood: [RECS[start].cat.c, RECS[start].cat.d, '#1e3a8a'] });
  const st = $('#st'), sl = $$('section', st); let cur = -1;
  const upd = () => { const w = st.clientWidth, i = Math.min(RECS.length - 1, Math.round(Math.abs(st.scrollLeft) / w)); if (i === cur) return; cur = i; const r = RECS[i]; $('#sn').textContent = (i + 1) + '/' + RECS.length; $('#sp').style.width = ((i + 1) / RECS.length * 100) + '%'; markRead(r); setMood([r.cat.c, r.cat.d, '#1e3a8a']); };
  const goTo = (i, sm) => { i = Math.max(0, Math.min(RECS.length - 1, i)); sl[i].scrollIntoView({ behavior: sm ? 'smooth' : 'auto', inline: 'start', block: 'nearest' }); };
  st.addEventListener('scroll', () => requestAnimationFrame(upd)); goTo(start); later(upd, 80);
  $('#nx').onclick = () => { goTo(cur + 1, true); SFX.flip(); }; $('#pv').onclick = () => { goTo(cur - 1, true); SFX.flip(); };
}
function vFlash() {
  let known = 0, seen = 0; const deck = shuffle(RECS);
  const next = () => {
    const r = deck[seen % deck.length];
    render(`<div class="fit"><div class="bh"><h2 class="t">🃏 כרטיסיות</h2><span>ידעתי ${known} מתוך ${seen}</span></div>
     <div class="fc" id="fc"><div class="in"><div class="f"><div class="sph" style="${bgs(r)}"></div><span class="tag">${r.cat.em} ${esc(r.cat.name.split(':')[0])}</span><h2>${esc(r.t)}</h2><small>מה השיא? הקישו כדי לגלות</small></div>
     <div class="b"><div class="sst">${esc(r.st)}</div><b>${esc(r.sub)}</b><p>${esc(r.fact || r.body)}</p></div></div></div>
     <div class="row" id="fb" style="visibility:hidden"><button class="btn sm pink" id="no">✗ לא ידעתי</button><button class="btn sm green" id="yes">✓ ידעתי</button></div></div>`, { tab: 'book', mood: [r.cat.c, r.cat.d, '#1e3a8a'] });
    $('#fc').onclick = () => { $('#fc').classList.toggle('on'); $('#fb').style.visibility = 'visible'; SFX.flip(); buzz(12); markRead(r); };
    $('#yes').onclick = () => { known++; seen++; burstAt($('#yes')); next(); }; $('#no').onclick = () => { seen++; next(); };
  };
  next();
}

function vCat(id) {
  const c = CATS.find(x => x.id == id); if (!c) return vBook();
  const seen = S.get('catsSeen', []); if (!seen.includes(c.id)) { seen.push(c.id); S.set('catsSeen', seen); checkAch(); }
  let f = 'all';
  render(`<div class="fit book"><div class="ban" style="background-image:linear-gradient(180deg,#0006 0%,${c.d}),url(th/cat-${c.id}.jpg)"><span class="tag">${c.em} קטגוריה ${c.id} מתוך ${CATS.length}</span><h2 class="t">${esc(c.name)}</h2><p>${esc(c.intro)}</p></div>
  <div class="srow"><div class="chips x" id="ff" style="flex:1"><button class="chip on" data-f="all">הכול</button><button class="chip" data-f="new">לא קראתי</button><button class="chip" data-f="pic">צילומים</button></div><a class="btn sm blue" href="#/solo/${c.id}" style="width:auto;min-height:40px;padding:6px 14px">⚡ חידון</a></div>
  <div class="scr" id="lst"></div></div>`, { tab: 'book', mood: [c.c, c.d, '#1e3a8a'] });
  const draw = () => { const a = c.recs.filter(r => f === 'all' || (f === 'new' ? !isRead(r.n) : r.img === 1)); $('#lst').innerHTML = `<div class="cg ${a.length > 18 ? 'many' : ''}">${a.map(r => `<a href="#/rec/${r.n}" style="${bgs(r)}">${isRead(r.n) ? '<i>✓</i>' : ''}<b>${esc(r.t)}</b></a>`).join('') || '<p class="s">אין כאן שיאים כרגע.</p>'}</div>`; };
  bindChips('ff', d => { f = d.f; draw(); }); draw();
}
function vRec(n) {
  const r = BYN[n]; if (!r) return vBook();
  const i = RECS.indexOf(r), prev = RECS[i - 1], next = RECS[i + 1], favs = S.get('fav', []);
  const rd = S.get('read', []); S.set('last', r.n); if (!rd.includes(r.n)) { rd.push(r.n); S.set('read', rd); addXP(2); track('read', 1); }
  render(`<div class="fit rec rec2">
   <div class="ph" style="background:linear-gradient(135deg,${r.cat.c},${r.cat.d})">${r.img ? `<div class="bl" style="background-image:url(${img(r)})"></div><img src="${img(r)}" alt="${esc(r.t)}">` : `<div class="noimg">${r.cat.em}</div>`}
     <div class="nn">#${r.n}</div><button class="fav ${favs.includes(r.n) ? 'on' : ''}" id="fav">${favs.includes(r.n) ? '❤️' : '🤍'}</button></div>
   <div class="st">${esc(r.st)}</div><h2>${esc(r.t)}</h2><div class="sub">${esc(r.sub)}</div>
   <div class="flip" id="flip"><div class="in"><div class="f"><p>${esc(r.body)}</p>${r.fact ? '<small>💡 הקישו כדי לגלות את "הידעת?"</small>' : ''}</div><div class="b">${esc(r.fact || r.body)}</div></div></div>
   <div class="nv">${prev ? `<a class="btn ghost sm" href="#/rec/${prev.n}" aria-label="הקודם">›</a>` : '<span></span>'}<a class="btn ghost sm" href="#/cat/${r.cat.id}" aria-label="לקטגוריה">${r.cat.em}</a><a class="btn ghost sm" href="#/story/${r.n}" aria-label="סיפורים">📱</a><button class="btn ghost sm" id="shr" aria-label="שיתוף">📤</button>${next ? `<a class="btn sm nxt" href="#/rec/${next.n}">הבא ‹</a>` : '<span></span>'}</div></div>`, { tab: 'book', mood: [r.cat.c, r.cat.d, '#1e3a8a'] });
  const f = $('#flip'); if (f) f.onclick = () => { f.classList.toggle('on'); SFX.life(); buzz(10); };
  $('#fav').onclick = e => { let a = S.get('fav', []); const on = a.includes(r.n); a = on ? a.filter(x => x !== r.n) : [...a, r.n]; S.set('fav', a); e.currentTarget.textContent = on ? '🤍' : '❤️'; e.currentTarget.classList.toggle('on', !on); if (!on) { SFX.ok(); toast('נוסף למועדפים'); checkAch(); } };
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
  render(`<div class="fit"><div class="bh"><h2 class="t">🎮 המשחקים</h2><span>לבד, בזוג או עם חברים</span></div><div class="tiles">${gameTiles()}</div></div>`, { tab: 'play' });
}

/* ---------- shared question UI ---------- */
function showQ(box, q, { secs = 0, suspense = false, onAnswer }) {
  const L = ['א', 'ב', 'ג', 'ד'];
  box.classList.remove('answered'); document.body.classList.remove('answered');
  box.innerHTML = `${secs ? '<div class="timer"><i></i></div>' : ''}<div class="q"><div class="k">${esc(q.k)}</div><h3 class="${q.q.length > 60 ? 'long' : ''}">${esc(q.q)}</h3>${q.pic ? `<img class="qi${/svg$/.test(q.pic) ? ' il' : ''}" src="${q.pic}" alt="">` : ''}</div>
   <div class="opts">${q.opts.map((o, i) => `<button class="opt" data-i="${i}"><span class="l">${L[i]}</span><span>${esc(o)}</span></button>`).join('')}</div><div id="after"></div>`;
  const opts = $('.opts', box), t0 = Date.now(); let done = false, to = null;
  const finish = (i) => {
    if (done) return; done = true; clearTimeout(to); opts.classList.add('lock'); document.body.classList.remove('hurry');
    const bar = $('.timer i', box); if (bar) { const w = bar.getBoundingClientRect().width / bar.parentNode.getBoundingClientRect().width; bar.style.transition = 'none'; bar.style.transform = `scaleX(${w})`; }
    const left = secs ? Math.max(0, secs - (Date.now() - t0) / 1000) : 0, correct = i === q.a;
    const reveal = () => {
      $$('.opt', box).forEach((b, k) => { b.classList.remove('sel'); if (k === q.a) b.classList.add('ok'); else if (k === i) b.classList.add('bad'); });
      if (correct) { SFX.ok(); buzz([30, 40, 30, 40, 70]); praise(); burstAt($$('.opt', box)[q.a]); track('right', 1); } else { SFX.bad(); buzz([200, 60, 200]); flash('#e5484d'); }
      box.classList.add('answered'); document.body.classList.add('answered'); cleanup.push(() => document.body.classList.remove('answered'));
      $('#after', box).innerHTML = `<div class="expl"><b>${esc(q.r.t)}:</b> ${esc(q.r.st)}. ${esc(q.r.fact || '')}</div>`;
      onAnswer({ correct, left, i, el: $$('.opt', box)[q.a] });
    };
    if (suspense && i >= 0) { $$('.opt', box)[i].classList.add('sel'); SFX.sus(); later(reveal, 1500); } else reveal();
  };
  $$('.opt', box).forEach(b => b.onclick = () => finish(+b.dataset.i));
  if (secs) { const bar = $('.timer i', box); requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.transition = `transform ${secs}s linear`; bar.style.transform = 'scaleX(0)'; })); to = later(() => finish(-1), secs * 1000);
    const hv = setInterval(() => { const l = secs - (Date.now() - t0) / 1000; if (done || l <= 0) { clearInterval(hv); document.body.classList.remove('hurry'); return; } if (l <= 5.2) { document.body.classList.add('hurry'); SFX.tick(); buzz(15); } }, 1000); cleanup.push(() => { clearInterval(hv); document.body.classList.remove('hurry'); }); }
  return { opts, finish };
}
const SHORT = { 1: 'גוף האדם', 2: 'ספורט', 3: 'כדור הארץ', 4: 'חיות', 5: 'מבנים', 6: 'חלל ומדע', 7: 'תרבות', 8: 'אוכל', 9: 'ישראל', 10: 'הרפתקאות', 11: 'כסף', 12: 'מוזר וכיפי', 13: 'שיאי 2026' };
const catChips = sel => { const s = [].concat(sel || []).filter(Boolean); return `<div class="cpick" id="cc"><button class="chip ${s.length ? '' : 'on'}" data-c="0">🌟 הכול</button>${CATS.map(c => `<button class="chip ${s.includes(c.id) ? 'on' : ''}" data-c="${c.id}">${c.em} ${SHORT[c.id]}</button>`).join('')}</div>`; };
function bindCats(cb) { const bs = $$('#cc .chip'), all = bs[0]; bs.forEach(b => b.onclick = () => { if (b === all) bs.forEach(x => x.classList.toggle('on', x === all)); else { b.classList.toggle('on'); all.classList.toggle('on', !bs.some(x => x !== all && x.classList.contains('on'))); } cb(bs.filter(x => x !== all && x.classList.contains('on')).map(x => +x.dataset.c)); }); }
function bindChips(id, cb) { $$('#' + id + ' .chip').forEach(b => b.onclick = () => { $$('#' + id + ' .chip').forEach(x => x.classList.remove('on')); b.classList.add('on'); cb(b.dataset); }); }

/* ---------- solo ---------- */
const QT = { all: ['holder', 'reverse', 'photo', 'stat', 'fact', 'year', 'odd', 'big', 'cat', 'country'], pic: ['photo'], num: ['stat', 'year', 'big'], who: ['holder', 'reverse', 'country'], brain: ['fact', 'odd', 'big', 'year', 'cat'] };
function vSolo(cat) {
  let c = +cat ? [+cat] : [], ty = 'all', n = CFG.n, secs = CFG.secs;
  const ch = (id, arr, cur) => `<div class="chips x" id="${id}">${arr.map(([v, l]) => `<button class="chip ${v === cur ? 'on' : ''}" data-v="${v}">${l}</button>`).join('')}</div>`;
  render(`<div class="fit"><div class="bh"><h2 class="t">⚡ טריוויה מהירה</h2><span>שיא: ${fmt(S.get('bestSolo', 0))}</span></div>
   <label class="lb">נושאים <small>אפשר לבחור כמה</small></label>${catChips(c)}
   <label class="lb">סוג השאלות</label>${ch('ty', [['all', '🌟 הכול'], ['pic', '📷 תמונות'], ['num', '🔢 מספרים'], ['who', '🙋 מי ומה'], ['brain', '🧠 עובדות והשוואות']], ty)}
   <label class="lb">כמה שאלות?</label>${ch('nn', [[5, '5'], [10, '10'], [15, '15'], [20, '20']], n)}
   <label class="lb">זמן לשאלה</label>${ch('ss', [[10, '10 שנ׳'], [15, '15 שנ׳'], [20, '20 שנ׳'], [0, 'בלי שעון']], secs)}
   <span class="grow"></span>
   <button class="btn blue" id="go"><span class="e">🚀</span>יאללה, מתחילים</button></div>`, { tab: 'play', mood: 'solo' });
  bindCats(v => c = v); bindChips('ty', d => ty = d.v); bindChips('nn', d => n = +d.v); bindChips('ss', d => secs = +d.v);
  $('#go').onclick = () => countdown(() => playSolo(newSeed(), c, null, { n, secs, ty }));
}

function playSolo(seed, cat, rival, o = { n: 10, secs: 15, ty: 'all' }) {
  gameMood = 'solo';
  const std = o.n === 10 && o.secs === 15 && o.ty === 'all';
  let qs = buildQuiz(o.n, { cat, rnd: rng(seed), types: QT[o.ty] });
  if (qs.length < o.n) qs = qs.concat(buildQuiz(o.n - qs.length, { rnd: rng(seed + 1), types: QT[o.ty], skip: new Set(qs.map(q => q.r.n)) }));
  let i = 0, score = 0, streak = 0, right = 0;
  render(`<div class="hud"><span class="pill">שאלה <b id="qi">1</b>/${qs.length}</span><span class="pill">🔥 <b id="sk">0</b></span><span class="pill">⭐ <b id="sc">0</b></span></div><div id="box"></div>`, { game: true });
  const next = () => {
    if (i >= qs.length) return endSolo();
    $('#qi').textContent = i + 1;
    showQ($('#box'), qs[i], { secs: o.secs, onAnswer: ({ correct, left, el }) => {
      if (correct) { streak++; right++; S.max('maxStreak', streak); track('streak', streak, 'max'); const pts = 100 + Math.round(left * 10) + (streak > 1 ? streak * 20 : 0); score += pts; floatPts('+' + pts, el); if (streak === 3) toast('🔥 רצף של 3!'); if (streak === 5) { toast('🔥🔥 רצף של 5!'); confetti(50); } } else streak = 0;
      $('#sc').textContent = fmt(score); $('#sk').textContent = streak; i++;
      const b = document.createElement('button'); b.className = 'btn sm'; b.style.marginTop = '12px'; b.textContent = i >= qs.length ? 'לתוצאות 🏁' : 'לשאלה הבאה ‹'; b.onclick = next; $('#after').appendChild(b); b.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } });
  };
  const endSolo = () => {
    const best = std && S.max('bestSolo', score); S.inc('games'); S.inc('right', right); addXP(20 + right * 10);
    const name = S.get('name', ''), good = right >= qs.length * .5;
    let head = right >= qs.length * .8 ? 'אלופים!' : good ? 'יפה מאוד!' : 'לא נורא, עוד סיבוב?', riv = '';
    if (rival) { head = score > rival.s ? 'ניצחת! 🎉' : score === rival.s ? 'תיקו!' : 'הפעם לא…'; riv = `<div class="podium">${[[name || 'אתם', score], [rival.n, rival.s]].sort((a, b) => b[1] - a[1]).map((p, k) => `<div>${k ? '🥈' : '🥇'}<span>${esc(p[0])}</span>${fmt(p[1])}</div>`).join('')}</div>`; }
    render(`<div class="res"><div class="trophy"><div class="coin"><div>${good ? '🏆' : '💪'}</div><div>⭐</div></div></div><h2>${head}</h2>${stars(right / qs.length >= .8 ? 3 : right / qs.length >= .5 ? 2 : right ? 1 : 0)}<div class="big">${fmt(score)}</div>
     <p>${right} תשובות נכונות מתוך ${qs.length}${best ? ' · שיא אישי חדש! 🎉' : ''}</p>${riv}
     <div class="col">${std ? `<label class="lb" style="text-align:right">השם שלך לאתגר</label><input class="inp" id="nm" maxlength="14" placeholder="למשל: רוני" value="${esc(name)}">
     <button class="btn pink" id="ch"><span class="e">🔗</span>אתגרו חבר באותן שאלות</button>` : ''}
     <button class="btn blue" id="again"><span class="e">🔁</span>משחק חדש</button><a class="btn ghost" href="#/play">🎮 לכל המשחקים</a></div></div>`, { game: true });
    if (good || (rival && score > rival.s)) { confetti(); SFX.win(); fireworks(); }
    $('#again').onclick = () => playSolo(newSeed(), cat, null, o);
    if (std) $('#ch').onclick = () => { const nm = ($('#nm').value.trim() || 'חבר').replace(/\//g, ''); S.set('name', nm); share(`${nm} השיג/ה ${fmt(score)} נקודות בטריוויית השיאים. נראה אותך מנצח/ת!`, baseUrl() + '#/c/' + seed + '/' + ([].concat(cat).join('-') || 0) + '/' + score + '/' + encodeURIComponent(nm)); };
  };
  next();
}
function vChallenge(seed, cat, s, n) {
  seed = +seed; s = +s || 0; n = (n || 'חבר').slice(0, 14);
  if (!seed) return vHome();
  render(`<div class="handoff"><div class="av">🥊</div><h2>קיבלת אתגר!</h2><p class="s" style="font-size:17px"><b style="color:#fff">${esc(n)}</b> השיג/ה <b style="color:var(--gold)">${fmt(s)}</b> נקודות.<br>אותן 10 שאלות מחכות לך. אפשר לנצח?</p><button class="btn pink" id="go"><span class="e">⚔️</span>מקבלים את האתגר</button></div>`, { game: true, mood: 'duel' });
  $('#go').onclick = () => countdown(() => playSolo(seed, String(cat || '').split('-').map(Number).filter(Boolean), { n, s }));
}

/* ---------- daily challenge ---------- */
function vDaily() {
  const d = S.get('daily', {}), t = today();
  if (d.date === t) {
    render(`<div class="res"><div class="trophy"><div class="coin"><div>📅</div><div>🔥</div></div></div><h2>האתגר היומי הושלם</h2><div class="dots">${d.marks.map(m => `<i>${m ? '🟩' : '🟥'}</i>`).join('')}</div>
     ${stars(d.right >= 5 ? 3 : d.right >= 3 ? 2 : d.right ? 1 : 0)}<div class="big">${d.right}/5</div><p>רצף נוכחי: ${S.get('dStreak', 0)} ימים · הרצף הארוך: ${S.get('dBest', 0)}</p><p>האתגר הבא בעוד</p><div class="cd" id="cd"></div>
     <div class="col" style="margin-top:16px"><button class="btn orange" id="sh"><span class="e">📤</span>שתפו את התוצאה</button><a class="btn ghost" href="#/play">🎮 לכל המשחקים</a></div></div>`, { tab: 'play', mood: 'daily' });
    const tick = () => { const n = new Date(), m = new Date(n); m.setHours(24, 0, 0, 0); const s = Math.floor((m - n) / 1000); const el = $('#cd'); if (el) el.textContent = [s / 3600, s % 3600 / 60, s % 60].map(x => String(Math.floor(x)).padStart(2, '0')).join(':'); };
    tick(); const iv = setInterval(tick, 1000); cleanup.push(() => clearInterval(iv));
    $('#sh').onclick = () => share(`האתגר היומי בספר השיאים: ${d.marks.map(m => m ? '🟩' : '🟥').join('')} ${d.right}/5`, baseUrl() + '#/daily');
    return;
  }
  render(`<div class="handoff"><div class="av">📅</div><h2>האתגר היומי</h2><p class="s" style="font-size:16px">5 שאלות, זהות לכולם, פעם אחת ביום.<br>שחקו כל יום כדי לשמור על הרצף 🔥 ${S.get('dStreak', 0)}</p><button class="btn orange" id="go"><span class="e">🚀</span>מתחילים</button></div>`, { tab: 'play', mood: 'daily' });
  $('#go').onclick = () => {
    gameMood = 'daily'; const qs = buildQuiz(5, { rnd: rng(t) }), marks = []; let i = 0;
    render(`<div class="hud"><span class="pill">📅 האתגר היומי</span><span class="pill">שאלה <b id="qi">1</b>/5</span></div><div class="dots" id="dm"></div><div id="box"></div>`, { game: true });
    const next = () => {
      if (i >= 5) {
        const right = marks.filter(Boolean).length, y = new Date(Date.now() - 864e5), yk = y.getFullYear() * 10000 + (y.getMonth() + 1) * 100 + y.getDate();
        const st = S.get('dLast', 0) === yk ? S.get('dStreak', 0) + 1 : 1; S.set('dStreak', st); S.max('dBest', st); S.set('dLast', t); S.set('daily', { date: t, right, marks }); S.inc('games'); addXP(30 + right * 10);
        if (right >= 3) { confetti(); SFX.win(); fireworks(); } return vDaily();
      }
      $('#qi').textContent = i + 1;
      showQ($('#box'), qs[i], { secs: 20, onAnswer: ({ correct }) => { marks.push(correct ? 1 : 0); $('#dm').innerHTML = marks.map(m => `<i>${m ? '🟩' : '🟥'}</i>`).join(''); i++; const b = document.createElement('button'); b.className = 'btn sm orange'; b.style.marginTop = '12px'; b.textContent = i >= 5 ? 'לתוצאה 🏁' : 'הבאה ‹'; b.onclick = next; $('#after').appendChild(b); b.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } });
    };
    next();
  };
}

/* ---------- true / false blitz ---------- */
function vTF() {
  render(`<div class="handoff"><div class="av">✅</div><h2>נכון או לא?</h2><p class="s" style="font-size:16px">60 שניות. על המסך שיא ומספר. המספר אמיתי או מומצא?<br>טעות עולה 3 שניות.</p><button class="btn green" id="go"><span class="e">⏱️</span>מתחילים</button><div class="kv" style="margin-top:18px"><span>השיא שלך</span><b>${S.get('bestTF', 0)}</b></div></div>`, { tab: 'play', mood: 'tf' });
  $('#go').onclick = () => {
    gameMood = 'tf'; let left = 60, score = 0, lock = false, cur = null; const pool = shuffle(RECS.filter(r => !NOSTAT.has(r.n) && statOpts(r, Math.random))); let pi = 0;
    render(`<div class="hud"><span class="pill">⏱️ <b id="tl">60</b></span><span class="pill">✅ <b id="sc">0</b></span></div><div class="timer"><i id="tb" style="transition:transform 1s linear"></i></div>
     <div class="tfc" id="tfc"></div><div class="tfb"><button class="btn green" id="yes">✅<span>נכון</span></button><button class="btn pink" id="no">❌<span>לא נכון</span></button></div>`, { game: true });
    const card = $('#tfc');
    const nextQ = () => { const r = pool[pi++ % pool.length], tr = Math.random() < .5; cur = { r, tr, v: tr ? r.st : statOpts(r, Math.random)[0], lab: 'השיא', truth: r.st };
      if (Math.random() < .4 && !NOHOLD.has(r.n)) { const o = shuffle(r.cat.recs.filter(x => x.n !== r.n && !NOHOLD.has(x.n) && holder(x) !== holder(r)))[0]; if (o) cur = { r, tr, v: tr ? holder(r) : holder(o), lab: 'מחזיק השיא', truth: holder(r) }; } card.className = 'tfc'; void card.offsetWidth; card.className = 'tfc in'; card.innerHTML = `<span class="tag">${r.cat.em} ${esc(r.cat.name)}</span><h3>${esc(r.t)}</h3><small style="color:var(--mut)">${cur.lab}:</small><div class="v ${cur.v.length > 16 ? 'sm' : ''}">${esc(cur.v)}</div><div class="tr"></div>`; lock = false; };
    const ans = a => { if (lock || left <= 0) return; lock = true; const ok = a === cur.tr;
      if (ok) { score++; $('#sc').textContent = score; card.classList.add('ok'); SFX.ok(); buzz(15); later(nextQ, 320); }
      else { left = Math.max(0, left - 3); card.classList.add('bad'); $('.tr', card).textContent = cur.tr ? 'דווקא נכון!' : 'האמת: ' + cur.truth; SFX.bad(); buzz(150); later(nextQ, 1100); } };
    $('#yes').onclick = () => ans(true); $('#no').onclick = () => ans(false);
    const iv = setInterval(() => { left--; if ($('#tl')) { $('#tl').textContent = Math.max(0, left); $('#tb').style.transform = `scaleX(${Math.max(0, left) / 60})`; } if (left <= 0) { clearInterval(iv); end(); } }, 1000); cleanup.push(() => clearInterval(iv));
    const end = () => { track('tf', score, 'max'); const best = S.max('bestTF', score); S.inc('games'); addXP(15 + score * 5);
      render(`<div class="res"><div class="trophy"><div class="coin"><div>${score >= 10 ? '🏆' : '⏱️'}</div><div>✅</div></div></div><h2>${score >= 15 ? 'גלאי שקר אנושי!' : score >= 8 ? 'יפה מאוד!' : 'נגמר הזמן'}</h2>${stars(score >= 14 ? 3 : score >= 8 ? 2 : score >= 3 ? 1 : 0)}<div class="big">${score}</div><p>תשובות נכונות ב-60 שניות${best ? ' · שיא אישי חדש! 🎉' : ''}</p>
       <div class="col"><button class="btn green" id="re"><span class="e">🔁</span>שוב</button><a class="btn ghost" href="#/play">🎮 לכל המשחקים</a></div></div>`, { game: true });
      if (score >= 8) { confetti(); SFX.win(); fireworks(); } $('#re').onclick = () => { vTF(); $('#go').click(); }; };
    nextQ();
  };
}

/* ---------- memory ---------- */
function vMem() {
  let pairs = 6, two = false, txt = false;
  render(`<div class="fit"><div class="bh"><h2 class="t">🧩 זיכרון</h2><span>כל זוג חושף שיא</span></div>
   <label class="lb">גודל הלוח</label><div class="chips x" id="sz"><button class="chip on" data-p="6">קל · 12</button><button class="chip" data-p="8">בינוני · 16</button><button class="chip" data-p="10">קשה · 20</button></div>
   <label class="lb">מה מתאימים?</label><div class="chips x" id="md"><button class="chip on" data-t="0">🖼️ תמונה לתמונה</button><button class="chip" data-t="1">🔤 תמונה לשם השיא</button></div>
   <label class="lb">מי משחק?</label><div class="chips x" id="pl"><button class="chip on" data-t="0">🧍 לבד</button><button class="chip" data-t="1">👫 שניים, בתורות</button></div>
   <div class="kv"><span>הכי מעט מהלכים (קל / בינוני / קשה)</span><b>${[6, 8, 10].map(p => S.get('mem' + p, 0) || '–').join(' / ')}</b></div>
   <span class="grow"></span><button class="btn purple" id="go"><span class="e">🧩</span>מתחילים</button></div>`, { tab: 'play', mood: 'mem' });
  bindChips('sz', d => pairs = +d.p); bindChips('pl', d => two = d.t === '1'); bindChips('md', d => txt = d.t === '1');
  $('#go').onclick = () => playMem(pairs, two, txt);
}

function playMem(pairs, two, txt) {
  gameMood = 'mem'; const pick = shuffle(RECS.filter(r => r.img === 1)).slice(0, pairs), cards = shuffle([...pick.map(r => ({ r, x: 0 })), ...pick.map(r => ({ r, x: txt ? 1 : 0 }))]);
  let open = [], lock = false, moves = 0, found = 0, turn = 0; const sc = [0, 0], nm = S.get('duelNames', []), P = [nm[0] || 'שחקן 1', nm[1] || 'שחקן 2'];
  const hud = () => two ? `<div class="pl">${P.map((p, k) => `<div class="${k === turn ? 'on' : ''}">${AV[k]} ${esc(p)}<b>${sc[k]}</b></div>`).join('')}</div>` : `<div class="hud"><span class="pill">מהלכים <b>${moves}</b></span><span class="pill">זוגות <b>${found}/${pairs}</b></span></div>`;
  render(`<div id="mh">${hud()}</div><div class="mg">${cards.map((r, k) => `<button class="mc" data-k="${k}"><div class="bk">🏆</div>${r.x ? `<div class="fr tx">${esc(r.r.t)}</div>` : `<div class="fr" style="${bgs(r.r)}"></div>`}</button>`).join('')}</div><div id="mi" class="expl" style="display:none"></div>`, { game: true });
  $$('.mc').forEach(b => b.onclick = () => {
    const k = +b.dataset.k; if (lock || b.classList.contains('on') || b.classList.contains('done')) return;
    b.classList.add('on'); SFX.flip(); open.push(k); if (open.length < 2) return;
    moves++; lock = true; const [a, c] = open, els = [$$('.mc')[a], $$('.mc')[c]];
    if (cards[a].r === cards[c].r) { later(() => { els.forEach(e => { e.classList.remove('on'); e.classList.add('done'); }); found++; sc[turn]++; SFX.ok(); buzz([15, 30, 15]); const r = cards[a].r, mi = $('#mi'); mi.style.display = ''; mi.innerHTML = `<b>${esc(r.t)}:</b> ${esc(r.st)}`; open = []; lock = false; $('#mh').innerHTML = hud(); if (found === pairs) later(end, 900); }, 450); }
    else later(() => { els.forEach(e => e.classList.remove('on')); open = []; lock = false; if (two) turn = 1 - turn; $('#mh').innerHTML = hud(); }, 950);
  });
  const end = () => { S.inc('games'); S.inc('memWins'); addXP(25); let head, sub, best = false;
    if (two) { head = sc[0] === sc[1] ? 'תיקו!' : esc(P[sc[0] > sc[1] ? 0 : 1]) + ' ניצח/ה!'; sub = `${esc(P[0])} ${sc[0]} · ${esc(P[1])} ${sc[1]}`; }
    else { const b = S.get('mem' + pairs, 0); if (!b || moves < b) { S.set('mem' + pairs, moves); best = true; } head = 'כל הזוגות נמצאו!'; sub = `${moves} מהלכים${best ? ' · שיא אישי חדש! 🎉' : ''}`; }
    render(`<div class="res"><div class="trophy"><div class="coin"><div>🧩</div><div>🏆</div></div></div><h2>${head}</h2><p style="font-size:18px">${sub}</p><div class="col"><button class="btn purple" id="re"><span class="e">🔁</span>שוב</button><a class="btn ghost" href="#/play">🎮 לכל המשחקים</a></div></div>`, { game: true });
    confetti(); SFX.win(); fireworks(); $('#re').onclick = () => playMem(pairs, two, txt); };
}

/* ---------- duel ---------- */
const AV = ['🦁', '🦊', '🐼', '🦄'];
function vDuel() {
  let n = S.get('duelN', 2), rounds = 5, cat = []; const names = S.get('duelNames', ['', '', '', '']);
  const draw = () => {
    render(`<div class="fit"><div class="bh"><h2 class="t">⚔️ דו-קרב</h2><span>מעבירים את הטלפון מיד ליד</span></div>
     <label class="lb">כמה שחקנים?</label><div class="chips x" id="np">${[2, 3, 4].map(k => `<button class="chip ${k === n ? 'on' : ''}" data-n="${k}">${k} שחקנים</button>`).join('')}</div>
     <label class="lb">שמות</label><div class="names">${Array.from({ length: n }, (_, k) => `<input class="inp nm" maxlength="12" placeholder="${AV[k]} שחקן ${k + 1}" value="${esc(names[k] || '')}">`).join('')}</div>
     <label class="lb">כמה סיבובים?</label><div class="chips x" id="rd">${[3, 5, 8, 12].map(k => `<button class="chip ${k === rounds ? 'on' : ''}" data-r="${k}">${k} סיבובים</button>`).join('')}</div>
     <label class="lb">נושאים <small>אפשר לבחור כמה</small></label>${catChips(cat)}
     <span class="grow"></span><button class="btn pink" id="go"><span class="e">⚔️</span>לקרב!</button></div>`, { tab: 'play', mood: 'duel' });
    const save = () => $$('.nm').forEach((x, k) => names[k] = x.value.trim());
    bindChips('np', d => { save(); n = +d.n; draw(); }); bindChips('rd', d => rounds = +d.r); bindCats(v => cat = v);
    $('#go').onclick = () => { save(); S.set('duelNames', names); S.set('duelN', n); playDuel(Array.from({ length: n }, (_, k) => ({ name: names[k] || 'שחקן ' + (k + 1), av: AV[k], score: 0, right: 0 })), rounds, cat); };
  };
  draw();
}

function playDuel(P, rounds, cat) {
  gameMood = 'duel';
  const need = rounds * P.length; let qs = buildQuiz(need, { cat }); if (qs.length < need) qs = qs.concat(buildQuiz(need - qs.length, { cat: 0, skip: new Set(qs.map(q => q.r.n)) }));
  let t = 0;
  const board = cur => `<div class="pl">${P.map((p, k) => `<div class="${k === cur ? 'on' : ''}">${p.av} ${esc(p.name)}<b>${fmt(p.score)}</b></div>`).join('')}</div>`;
  const turn = () => {
    if (t >= qs.length) return end();
    const k = t % P.length, p = P[k], rd = Math.floor(t / P.length) + 1;
    render(`${board(k)}<div class="handoff"><span class="tag">סיבוב ${rd} מתוך ${rounds}</span><div class="av">${p.av}</div><h2>התור של ${esc(p.name)}</h2><p class="s">העבירו את הטלפון, ורק אז הקישו.</p><button class="btn pink" id="rdy"><span class="e">👉</span>מוכנים!</button></div>`, { game: true });
    $('#rdy').onclick = () => {
      render(`${board(k)}<div id="box"></div>`, { game: true });
      showQ($('#box'), qs[t], { secs: CFG.secs || 15, onAnswer: ({ correct, left, el }) => {
        if (correct) { const pts = 100 + Math.round(left * 10); p.score += pts; p.right++; floatPts('+' + pts, el); }
        $('.pl').outerHTML = board(k); t++;
        const b = document.createElement('button'); b.className = 'btn sm pink'; b.style.marginTop = '12px'; b.textContent = t >= qs.length ? 'מי ניצח? 🏁' : 'הבא בתור ‹'; b.onclick = turn; $('#after').appendChild(b); b.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } });
    };
  };
  const end = () => {
    const o = P.slice().sort((a, b) => b.score - a.score), tie = o[0].score === o[1].score; S.inc('duels'); S.inc('games'); addXP(25); const md = ['🥇', '🥈', '🥉', '🎗️'];
    render(`<div class="res"><div class="trophy"><div class="coin"><div>${tie ? '🤝' : o[0].av}</div><div>🏆</div></div></div><h2>${tie ? 'תיקו!' : esc(o[0].name) + ' ניצח/ה!'}</h2>
     <div class="podium">${o.map((p, k) => `<div>${md[k]} ${p.av}<span>${esc(p.name)} · ${p.right}/${rounds}</span>${fmt(p.score)}</div>`).join('')}</div>
     <div class="col"><button class="btn pink" id="re"><span class="e">🔁</span>נקמה! עוד סיבוב</button><a class="btn ghost" href="#/">🏠 לדף הבית</a></div></div>`, { game: true });
    confetti(180); SFX.win(); fireworks(); $('#re').onclick = () => playDuel(P.map(p => ({ ...p, score: 0, right: 0 })), rounds, cat);
  };
  turn();
}

/* ---------- millionaire ---------- */
const LAD = [100, 200, 300, 500, 1000, 2000, 4000, 8000, 16000, 32000, 64000, 125000, 250000, 500000, 1000000];
function vMillion() {
  render(`<div class="res"><div class="trophy"><div class="coin"><div>💎</div><div>🏆</div></div></div><h2>מי רוצה להיות שיאן?</h2>
   <p>15 שאלות שהולכות ונעשות קשות. ארבעה גלגלי הצלה: 50:50, שאלת הקהל, חבר טלפוני והחלפת שאלה. טעות מחזירה אתכם לנקודת הביטחון האחרונה (1,000 או 32,000). אפשר גם לפרוש עם מה שצברתם.</p>
   <div class="col"><button class="btn" id="go"><span class="e">🎬</span>מתחילים לשחק</button><button class="btn ghost" id="ld">📊 סולם הפרסים</button></div>
   <div class="kv" style="margin-top:16px"><span>הזכייה הגבוהה שלך</span><b>${fmt(S.get('bestMil', 0))}</b></div><div class="kv"><span>פעמים שהגעת למיליון</span><b>${S.get('milWins', 0)}</b></div></div>`, { tab: 'play', mood: 'million' });
  $('#go').onclick = () => countdown(playMillion); $('#ld').onclick = () => ladder(-1);
}
function ladder(cur) { modal(`<h3>סולם הפרסים</h3><div class="lad">${LAD.map((v, k) => `<div class="${k === cur ? 'cur' : k < cur ? 'done' : ''} ${k === 4 || k === 9 || k === 14 ? 'safe' : ''}"><span>${k + 1}${k === 4 || k === 9 ? ' 🛟' : k === 14 ? ' 👑' : ''}</span><span>${fmt(v)}</span></div>`).join('')}</div><button class="btn sm" data-close style="margin-top:12px">סגור</button>`); }
function playMillion() {
  gameMood = 'million';
  const skip = new Set(), main = RECS.filter(r => r.cat.id !== 13);
  const T1 = ['holder', 'photo', 'odd', 'cat'], T2 = ['reverse', 'photo', 'fact', 'holder', 'year', 'country'], T3 = ['stat', 'big', 'year', 'fact'];
  const qs = [...buildQuiz(5, { pool: main, types: T1, skip }), ...buildQuiz(5, { pool: main, types: T2, skip }), ...buildQuiz(5, { types: T3, skip })];
  let lv = 0; const used = { f: false, a: false, p: false, w: false };
  const spare = [buildQuiz(1, { pool: main, types: T1, skip })[0], buildQuiz(1, { pool: main, types: T2, skip })[0], buildQuiz(1, { types: T3, skip })[0]]; let ctl = null, busy = false;
  const safe = () => lv >= 10 ? LAD[9] : lv >= 5 ? LAD[4] : 0;
  const draw = () => {
    busy = false;
    render(`<div class="mil-top"><button class="life ${used.f ? 'used' : ''}" id="lf"><i>✂️</i>50:50</button><button class="life ${used.a ? 'used' : ''}" id="la"><i>👥</i>הקהל</button><button class="life ${used.p ? 'used' : ''}" id="lp"><i>📞</i>חבר</button><button class="life ${used.w ? 'used' : ''}" id="lw"><i>🔄</i>החלפה</button></div>
     <div class="prize" id="pz"><small>שאלה ${lv + 1} מתוך 15 · משחקים על</small><b>${fmt(LAD[lv])}</b></div>
     <div class="ladder">${LAD.map((_, k) => `<i class="${k < lv ? 'done' : k === lv ? 'cur' : ''} ${k === 4 || k === 9 ? 'safe' : ''}"></i>`).join('')}</div>
     <div id="box"></div><button class="btn ghost sm" id="quit" style="margin-top:14px">🚪 לפרוש עם ${fmt(lv ? LAD[lv - 1] : 0)}</button>`, { game: true });
    const q = qs[lv];
    ctl = showQ($('#box'), q, { suspense: true, onAnswer: ({ correct }) => {
      busy = true; $('#quit').style.display = 'none';
      if (correct) { lv++; track('mil', lv, 'max'); levelUp(lv); if (lv === 15) return later(() => end(LAD[14], true), 1400); if (lv === 5 || lv === 10) { toast('🛟 הגעתם לנקודת ביטחון: ' + fmt(LAD[lv - 1])); confetti(60); }
        const b = document.createElement('button'); b.className = 'btn sm'; b.style.marginTop = '12px'; b.innerHTML = `ממשיכים ל-${fmt(LAD[lv])} ‹`; b.onclick = draw; $('#after').appendChild(b); b.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } else later(() => end(safe(), false), 2600);
    } });
    $('#pz').onclick = () => ladder(lv);
    $('#lw').onclick = () => { if (used.w || busy) return; used.w = true; SFX.life(); qs[lv] = spare[Math.floor(lv / 5)]; toast('🔄 השאלה הוחלפה'); draw(); };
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
    S.max('bestMil', won); S.inc('games'); addXP(20 + lv * 10); if (million) S.inc('milWins');
    render(`<div class="res"><div class="trophy"><div class="coin"><div>${million ? '👑' : won ? '💰' : '😅'}</div><div>💎</div></div></div>
     <h2>${million ? 'מיליון! אתם שיאנים!' : quit ? 'פרישה חכמה' : won ? 'כל הכבוד!' : 'אוי, כמעט…'}</h2>${stars(million ? 3 : lv >= 10 ? 2 : lv >= 5 ? 1 : 0)}<div class="big">${fmt(won)}</div>
     <p>${million ? 'עניתם נכון על כל 15 השאלות. שיא של ממש.' : `הגעתם לשאלה ${Math.min(15, lv + 1)} מתוך 15.`}</p>
     <div class="col"><button class="btn" id="re"><span class="e">🔁</span>משחק נוסף</button><button class="btn ghost" id="sh">📤 שתפו את התוצאה</button><a class="btn ghost" href="#/play">🎮 לכל המשחקים</a></div></div>`, { game: true });
    if (!won) SFX.lose(); if (won) { confetti(million ? 320 : 150); SFX.win(); fireworks(); if (million) { later(() => confetti(260), 900); later(() => confetti(260), 1800); } }
    $('#re').onclick = playMillion; $('#sh').onclick = () => share(`זכיתי ב-${fmt(won)} נקודות ב"מי רוצה להיות שיאן?". כמה תשיגו אתם?`, baseUrl() + '#/million');
  };
  draw();
}

/* ---------- me + settings ---------- */
function vMe() {
  const have = S.get('ach', []);
  render(`<div class="fit"><div class="bh"><h2 class="t">🏆 ההישגים שלי</h2><span>${have.length}/${ACH.length} תגים</span></div>${lvlCard()}
   <div class="sgrid"><div><b>${fmt(S.get('bestMil', 0))}</b>שיא במיליון</div><div><b>${fmt(S.get('bestSolo', 0))}</b>שיא בטריוויה</div><div><b>${S.get('bestTF', 0)}</b>נכון או לא</div>
   <div><b>${S.get('dBest', 0)}</b>רצף יומי</div><div><b>${S.get('read', []).length}</b>שיאים נקראו</div><div><b>${S.get('games', 0)}</b>משחקים</div></div>
   <div class="sec">🏅 תגי הישג <small>הקישו על תג</small></div>
   <div class="achs">${ACH.map((a, i) => `<button class="ach ${have.includes(a[0]) ? '' : 'off'}" data-i="${i}"><i>${a[1]}</i></button>`).join('')}</div>
   <div class="card" id="ai" style="padding:9px 12px;font-size:13.5px;min-height:42px;text-align:center">הקישו על תג כדי לראות איך משיגים אותו</div>
   <span class="grow"></span><div class="row"><a class="btn sm" href="#/cups" style="flex:2">🏆 גביעים ${cupCount()}/21</a><a class="btn sm pink" href="#/fav">❤️ ${S.get('fav', []).length}</a><button class="btn sm ghost" id="sh">📤</button></div></div>`, { tab: 'me' });
  $$('.ach').forEach(b => b.onclick = () => { const a = ACH[+b.dataset.i]; $('#ai').innerHTML = `${a[1]} <b>${a[2]}</b> · ${a[3]} ${have.includes(a[0]) ? '✅' : '🔒'}`; SFX.tap(); });
  $('#sh').onclick = () => share('ספר השיאים הגדול: טריוויה, דו-קרב ומשחק המיליון', baseUrl()); checkAch();
}
function vSet() {
  const tg = (k, l, on) => `<div class="tg"><span>${l}</span><button data-k="${k}" class="${on ? 'on' : ''}" aria-label="${l}"></button></div>`;
  render(`<div class="fit"><div class="bh"><h2 class="t">⚙️ הגדרות</h2></div>
   <label class="lb">🎨 ערכת עיצוב</label><div class="sw">${Object.entries(THEMES).map(([k, t]) => `<button data-th="${k}" class="${CFG.theme === k ? 'on' : ''}" style="background:radial-gradient(circle at 30% 30%,${t.c[0]},transparent 60%),radial-gradient(circle at 75% 70%,${t.c[1]},transparent 60%),${t.bg}">${t.n}</button>`).join('')}</div>
   <div class="card" style="padding:2px 12px">${tg('snd', '🔊 צלילים', !muted)}${tg('vib', '📳 רטט', CFG.vib)}${tg('big', '🔠 טקסט גדול', CFG.big)}</div>
   <label class="lb">⏱️ זמן לשאלה בטריוויה ובדו-קרב</label><div class="chips x" id="ss">${[[10, '10 שנ׳'], [15, '15 שנ׳'], [20, '20 שנ׳'], [0, 'בלי שעון']].map(([v, l]) => `<button class="chip ${CFG.secs === v ? 'on' : ''}" data-v="${v}">${l}</button>`).join('')}</div>
   <label class="lb">❓ מספר שאלות בטריוויה</label><div class="chips x" id="nn">${[5, 10, 15, 20].map(v => `<button class="chip ${CFG.n === v ? 'on' : ''}" data-v="${v}">${v}</button>`).join('')}</div>
   <span class="grow"></span><div class="row"><button class="btn sm ghost" id="ab">ℹ️ על האתר</button><button class="btn sm ghost" id="rs">🗑️ איפוס</button></div></div>`, { tab: 'set' });
  const save = () => { S.set('cfg', CFG); applyCfg(); setMood('base'); };
  $$('.sw button').forEach(b => b.onclick = () => { CFG.theme = b.dataset.th; save(); $$('.sw button').forEach(x => x.classList.toggle('on', x === b)); SFX.life(); });
  $$('.tg button').forEach(b => b.onclick = () => { const k = b.dataset.k, on = !b.classList.contains('on'); b.classList.toggle('on', on); if (k === 'snd') { muted = !on; S.set('mute', muted); snd.textContent = muted ? '🔇' : '🔊'; } else { CFG[k] = on; save(); } SFX.tap(); buzz(20); });
  bindChips('ss', d => { CFG.secs = +d.v; save(); }); bindChips('nn', d => { CFG.n = +d.v; save(); });
  $('#ab').onclick = () => modal(`<h3>על האתר</h3><p style="font-size:13.5px;text-align:right">פרויקט אישי, בהשראת שיאי עולם מתועדים. אינו אתר רשמי של Guinness World Records ואינו קשור אליהם. הנתונים נכונים לדצמבר 2026, ושיאים משתנים: לפני שמצטטים שיא כדאי לבדוק אותו ב-<a href="https://www.guinnessworldrecords.com" target="_blank" rel="noopener" style="text-decoration:underline">אתר הרשמי</a>.<br><br>התמונות ברישיון חופשי (Creative Commons או נחלת הכלל). ההישגים וההגדרות נשמרים רק במכשיר הזה.</p><div class="row"><a class="btn sm ghost" href="#/cred" data-close>📷 קרדיטים לתמונות</a><button class="btn sm" data-close>סגור</button></div>`);
  $('#rs').onclick = () => { const m = modal(`<h3>לאפס הכול?</h3><p>כל ההישגים, הרמה והמועדפים במכשיר הזה יימחקו.</p><div class="row"><button class="btn sm ghost" data-close>ביטול</button><button class="btn sm" id="y">איפוס</button></div>`); $('#y', m).onclick = () => { try { Object.keys(localStorage).filter(k => k.startsWith('sh_') && k !== 'sh_cfg' && k !== 'sh_mute').forEach(k => localStorage.removeItem(k)); } catch (e) {} m.remove(); vSet(); toast('ההישגים אופסו'); }; };
}

function vCred() {
  const nm = { cat: 'שער קטגוריה', game: 'משחק', hero: 'דף הבית', bg: 'רקע', win: 'מסך ניצחון', lose: 'מסך סיום' };
  render(`<h2 class="t">📷 קרדיטים לתמונות</h2><p class="s">כל התמונות באתר ברישיון חופשי. הקשה על שורה פותחת את מקור התמונה.</p>${Object.entries(window.TH || {}).map(([k, v]) => `<a class="li" href="${esc(v.lk)}" target="_blank" rel="noopener"><div class="th" style="background-image:url(th/${k}.jpg)"></div><div class="tt"><b>${nm[k.split('-')[0]] || k} <small style="color:var(--mut);font-weight:400">${k}</small></b><span style="direction:ltr;display:block;text-align:right;font-size:12px">${esc(v.cr)}</span></div><em>‹</em></a>`).join('')}<div class="sec">תמונות השיאים</div>${RECS.filter(r => r.img === 1 && r.lk).map(r => `<a class="li" href="${esc(r.lk)}" target="_blank" rel="noopener"><div class="th" style="background-image:url(${img(r)})"></div><div class="tt"><b>${esc(r.t)}</b><span style="direction:ltr;display:block;text-align:right;font-size:12px">${esc(r.cr || 'Wikimedia Commons')}</span></div><em>‹</em></a>`).join('')}`, { tab: 'set' });
}
window.__t = { CFG, S, buildQuiz, makeQ, statOpts, RECS, rng };
route();
})();
