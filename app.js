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
const UNIT = r => { const m = r.st.match(/^(?:כ-|יותר מ-|מעל )?(\d[\d,]*(?:\.\d+)?) (מטר|ס״מ|ק״מ|ק״ג|קמ״ש|שנה|טון)$/); return m ? { v: parseFloat(m[1].replace(/,/g, '')), u: m[2] } : null; };
function makeQ(r, type, rnd) {
  const sib = shuffle(r.cat.recs.filter(x => x.n !== r.n), rnd);
  let q, ans, wrong, k, pic = null, er = null;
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
  if (!wrong || wrong.length < 3) return null;
  const opts = shuffle([ans, ...wrong], rnd);
  if (new Set(opts).size < 4) return null;
  return { k, q, pic, opts, a: opts.indexOf(ans), r: er || r, type };
}
function buildQuiz(n, { cat = 0, rnd = Math.random, types = ['holder', 'reverse', 'photo', 'stat', 'fact', 'year', 'odd', 'big'], pool = null, skip = new Set() } = {}) {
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
function addXP(n) { const b = xpInfo().lv; S.inc('xp', n); const a = xpInfo(); if (a.lv > b) { toast('⬆️ עליתם לרמה ' + a.lv + ': ' + a.name); confetti(90); } checkAch(); }
const lvlCard = () => { const x = xpInfo(); return `<a class="card lvl" href="#/me"><div class="ring">${x.lv}</div><div class="in"><b>רמה ${x.lv} · ${x.name}</b><small>עוד ${x.left} נק׳ ניסיון</small><div class="bar"><i style="width:${Math.max(4, x.p * 100)}%"></i></div></div></a>`; };
const today = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
const tile = (href, em, t, s, cols, bd = '', cls = '', im = '') => `<a class="tile ${cls}" href="${href}" style="--t1:${cols[0]};--t2:${cols[1]};--t3:${cols[2]}${im ? `;--im:url(th/${im}.jpg)` : ''}">${bd ? `<span class="bd">${bd}</span>` : ''}<span class="em">${em}</span><b>${t}</b><small>${s}</small></a>`;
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

/* ---------- router ---------- */
let cleanup = [];
const later = (fn, ms) => { const t = setTimeout(fn, ms); cleanup.push(() => clearTimeout(t)); return t; };
function render(html, { game = false, tab = '', mood = null } = {}) {
  setMood(mood || (game ? gameMood : 'base'));
  app.innerHTML = `<div class="view">${html}</div>`; window.scrollTo(0, 0);
  const rs = $('.res', app); if (rs) rs.style.setProperty('--ri', `url(th/${/😅|💪|⏱️/.test(html.slice(0, 400)) ? 'lose' : 'win'}.jpg)`);
  document.body.classList.toggle('ingame', game);
  $$('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.t === tab));
  $('#backBtn').classList.toggle('hide', location.hash === '' || location.hash === '#/');
}
function route() {
  cleanup.forEach(f => { try { f(); } catch (e) {} }); cleanup = []; parts = [];
  const p = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/');
  const R = { '': vHome, book: vBook, cat: vCat, rec: vRec, play: vPlay, solo: vSolo, duel: vDuel, million: vMillion, me: vMe, c: vChallenge, fav: vFav, cred: vCred, set: vSet, daily: vDaily, tf: vTF, mem: vMem };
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
  <a class="strip" href="#/rec/${day.n}"><span>⭐ השיא היומי</span><b>${esc(day.t)}</b><em>‹</em></a>
  <div class="tiles c3">${gameTiles(true)}</div></div>`, { tab: 'home' });
  window.__hero = { el: $('#scene'), imgs: cube.map(img) }; if (window.hero3d) window.hero3d(window.__hero.el, window.__hero.imgs);
}

/* ---------- book ---------- */
const isRead = n => S.get('read', []).includes(+n);
function liRec(r) { return `<a class="li" href="#/rec/${r.n}">${isRead(r.n) ? '<span class="ck">✓</span>' : ''}<div class="th" style="${r.img ? `background-image:url(${img(r)})` : `background:linear-gradient(135deg,${r.cat.c},${r.cat.d})`}">${r.img ? '' : r.cat.em}</div><div class="tt"><b>${esc(r.t)}</b><span>${esc(r.st)}</span></div><em>‹</em></a>`; }
function vBook() {
  const rd = S.get('read', []), last = BYN[S.get('last', 0)];
  render(`<div class="fit book"><div class="bh"><h2 class="t">📖 הספר המלא</h2><span>${rd.length}/${RECS.length} נקראו</span></div>
  <div class="bar"><i style="width:${Math.max(2, rd.length / RECS.length * 100)}%"></i></div>
  <div class="srow"><input class="search" id="q" type="search" placeholder="🔍 חיפוש שיא…" autocomplete="off"><button class="ib" id="rnd" aria-label="שיא אקראי">🎲</button>${last ? `<a class="ib" href="#/rec/${last.n}" aria-label="המשך קריאה">📍</a>` : ''}</div>
  <div id="res"></div>
  <div class="grid3" id="grid">${CATS.map(c => { const k = c.recs.filter(r => rd.includes(r.n)).length; return `<a class="cat" href="#/cat/${c.id}" style="--cd:${c.d};background:linear-gradient(135deg,${c.c},${c.d})"><div class="bg" style="background-image:url(th/cat-${c.id}.jpg)"></div><div class="em">${c.em}</div><h3>${esc(c.name.split(':')[0])}</h3><small>${k}/${c.recs.length}</small><div class="pg"><i style="width:${k / c.recs.length * 100}%"></i></div></a>`; }).join('')}
  <a class="cat" href="#/fav" style="--cd:#74123f;background:linear-gradient(135deg,#ff7ab8,#74123f)"><div class="em">❤️</div><h3>המועדפים</h3><small>${S.get('fav', []).length}</small></a>
  <a class="cat" href="#/solo" style="--cd:#17267a;background:linear-gradient(135deg,#6b8cff,#17267a)"><div class="em">⚡</div><h3>בחנו אותי</h3><small>חידון</small></a></div></div>`, { tab: 'book' });
  const q = $('#q');
  q.oninput = () => { const v = q.value.trim(); $('#grid').style.display = v ? 'none' : ''; $('#res').innerHTML = v ? (RECS.filter(r => (r.t + ' ' + r.sub + ' ' + r.st + ' ' + r.body).includes(v)).slice(0, 40).map(liRec).join('') || '<p class="s">לא נמצאו שיאים. נסו מילה אחרת.</p>') : ''; };
  $('#rnd').onclick = () => go('#/rec/' + RECS[Math.floor(Math.random() * RECS.length)].n);
}

function vCat(id) {
  const c = CATS.find(x => x.id == id); if (!c) return vBook();
  const seen = S.get('catsSeen', []); if (!seen.includes(c.id)) { seen.push(c.id); S.set('catsSeen', seen); checkAch(); }
  let f = 'all';
  render(`<div class="ban" style="background-image:linear-gradient(180deg,transparent 25%,${c.d}),url(th/cat-${c.id}.jpg)"><span class="tag">${c.em} קטגוריה ${c.id} מתוך ${CATS.length}</span><h2 class="t">${esc(c.name)}</h2></div><p class="s">${esc(c.intro)}</p>
  <div class="row" style="margin-bottom:12px"><a class="btn sm blue" href="#/solo/${c.id}">⚡ חידון על הקטגוריה</a></div>
  <div class="chips" id="ff"><button class="chip on" data-f="all">הכול</button><button class="chip" data-f="new">עוד לא קראתי</button><button class="chip" data-f="pic">עם תמונה</button></div>
  <div id="lst"></div>`, { tab: 'book', mood: [c.c, c.d, '#1e3a8a'] });
  const draw = () => { const a = c.recs.filter(r => f === 'all' || (f === 'new' ? !isRead(r.n) : r.img)); $('#lst').innerHTML = `<div class="stag">${a.map(liRec).join('') || '<p class="s">אין כאן שיאים כרגע.</p>'}</div>`; };
  bindChips('ff', d => { f = d.f; draw(); }); draw();
}
function vRec(n) {
  const r = BYN[n]; if (!r) return vBook();
  const i = RECS.indexOf(r), prev = RECS[i - 1], next = RECS[i + 1], favs = S.get('fav', []);
  const rd = S.get('read', []); S.set('last', r.n); if (!rd.includes(r.n)) { rd.push(r.n); S.set('read', rd); addXP(2); }
  render(`<div class="rec">
   <div class="ph" style="background:linear-gradient(135deg,${r.cat.c},${r.cat.d})">${r.img ? `<div class="bl" style="background-image:url(${img(r)})"></div><img src="${img(r)}" alt="${esc(r.t)}">` : `<div class="noimg">${r.cat.em}</div>`}
     <div class="nn">#${r.n}</div><button class="fav ${favs.includes(r.n) ? 'on' : ''}" id="fav">${favs.includes(r.n) ? '❤️' : '🤍'}</button></div>
   <div class="st">${esc(r.st)}</div><h2>${esc(r.t)}</h2><div class="sub">${esc(r.sub)}</div>
   <div class="card body">${esc(r.body)}</div>
   ${r.fact ? `<div class="flip" id="flip"><div class="in"><div class="f"><div>💡 הידעת?<small>הקישו כדי להפוך את הקלף</small></div></div><div class="b">${esc(r.fact)}</div></div></div>` : ''}
   <div class="navrow">${next ? `<a class="btn sm" href="#/rec/${next.n}">השיא הבא ‹</a>` : ''}</div>
   <div class="navrow" style="margin-top:12px">${prev ? `<a class="btn ghost sm" href="#/rec/${prev.n}">› הקודם</a>` : ''}<a class="btn ghost sm" href="#/cat/${r.cat.id}">${r.cat.em} לקטגוריה</a><button class="btn ghost sm" id="shr">📤 שיתוף</button></div></div>`, { tab: 'book', mood: [r.cat.c, r.cat.d, '#1e3a8a'] });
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
  box.innerHTML = `${secs ? '<div class="timer"><i></i></div>' : ''}<div class="q"><div class="k">${esc(q.k)}</div><h3 class="${q.q.length > 60 ? 'long' : ''}">${esc(q.q)}</h3>${q.pic ? `<img class="qi" src="${q.pic}" alt="">` : ''}</div>
   <div class="opts">${q.opts.map((o, i) => `<button class="opt" data-i="${i}"><span class="l">${L[i]}</span><span>${esc(o)}</span></button>`).join('')}</div><div id="after"></div>`;
  const opts = $('.opts', box), t0 = Date.now(); let done = false, to = null;
  const finish = (i) => {
    if (done) return; done = true; clearTimeout(to); opts.classList.add('lock');
    const bar = $('.timer i', box); if (bar) { const w = bar.getBoundingClientRect().width / bar.parentNode.getBoundingClientRect().width; bar.style.transition = 'none'; bar.style.transform = `scaleX(${w})`; }
    const left = secs ? Math.max(0, secs - (Date.now() - t0) / 1000) : 0, correct = i === q.a;
    const reveal = () => {
      $$('.opt', box).forEach((b, k) => { b.classList.remove('sel'); if (k === q.a) b.classList.add('ok'); else if (k === i) b.classList.add('bad'); });
      if (correct) { SFX.ok(); buzz([20, 40, 20]); } else { SFX.bad(); buzz(200); }
      box.classList.add('answered'); document.body.classList.add('answered'); cleanup.push(() => document.body.classList.remove('answered'));
      $('#after', box).innerHTML = `<div class="expl"><b>${esc(q.r.t)}:</b> ${esc(q.r.st)}. ${esc(q.r.fact || '')}</div>`;
      onAnswer({ correct, left, i, el: $$('.opt', box)[q.a] });
    };
    if (suspense && i >= 0) { $$('.opt', box)[i].classList.add('sel'); SFX.sus(); later(reveal, 1500); } else reveal();
  };
  $$('.opt', box).forEach(b => b.onclick = () => finish(+b.dataset.i));
  if (secs) { const bar = $('.timer i', box); requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.transition = `transform ${secs}s linear`; bar.style.transform = 'scaleX(0)'; })); to = later(() => finish(-1), secs * 1000); }
  return { opts, finish };
}
const catChips = (sel) => `<div class="chips x" id="cc"><button class="chip ${!sel ? 'on' : ''}" data-c="0">🌟 הכול</button>${CATS.map(c => `<button class="chip ${sel == c.id ? 'on' : ''}" data-c="${c.id}">${c.em} ${esc(c.name.split(':')[0])}</button>`).join('')}</div>`;
function bindChips(id, cb) { $$('#' + id + ' .chip').forEach(b => b.onclick = () => { $$('#' + id + ' .chip').forEach(x => x.classList.remove('on')); b.classList.add('on'); cb(b.dataset); }); }

/* ---------- solo ---------- */
const QT = { all: ['holder', 'reverse', 'photo', 'stat', 'fact', 'year', 'odd', 'big'], pic: ['photo'], num: ['stat', 'year', 'big'], who: ['holder', 'reverse'], brain: ['fact', 'odd', 'big', 'year'] };
function vSolo(cat) {
  let c = +cat || 0, ty = 'all', n = CFG.n, secs = CFG.secs;
  const ch = (id, arr, cur) => `<div class="chips x" id="${id}">${arr.map(([v, l]) => `<button class="chip ${v === cur ? 'on' : ''}" data-v="${v}">${l}</button>`).join('')}</div>`;
  render(`<div class="fit"><div class="bh"><h2 class="t">⚡ טריוויה מהירה</h2><span>שיא: ${fmt(S.get('bestSolo', 0))}</span></div>
   <label class="lb">נושא</label>${catChips(c)}
   <label class="lb">סוג השאלות</label>${ch('ty', [['all', '🌟 הכול'], ['pic', '📷 תמונות'], ['num', '🔢 מספרים'], ['who', '🙋 מי ומה'], ['brain', '🧠 עובדות והשוואות']], ty)}
   <label class="lb">כמה שאלות?</label>${ch('nn', [[5, '5'], [10, '10'], [15, '15'], [20, '20']], n)}
   <label class="lb">זמן לשאלה</label>${ch('ss', [[10, '10 שנ׳'], [15, '15 שנ׳'], [20, '20 שנ׳'], [0, 'בלי שעון']], secs)}
   <span class="grow"></span><p class="s" style="margin:0">תשובה מהירה שווה יותר. ב-10 שאלות, 15 שניות והכול אפשר לאתגר חבר בקישור.</p>
   <button class="btn blue" id="go"><span class="e">🚀</span>יאללה, מתחילים</button></div>`, { tab: 'play', mood: 'solo' });
  bindChips('cc', d => c = +d.c); bindChips('ty', d => ty = d.v); bindChips('nn', d => n = +d.v); bindChips('ss', d => secs = +d.v);
  $('#go').onclick = () => playSolo(newSeed(), c, null, { n, secs, ty });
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
      if (correct) { streak++; right++; S.max('maxStreak', streak); const pts = 100 + Math.round(left * 10) + (streak > 1 ? streak * 20 : 0); score += pts; floatPts('+' + pts, el); if (streak === 3) toast('🔥 רצף של 3!'); if (streak === 5) { toast('🔥🔥 רצף של 5!'); confetti(50); } } else streak = 0;
      $('#sc').textContent = fmt(score); $('#sk').textContent = streak; i++;
      const b = document.createElement('button'); b.className = 'btn sm'; b.style.marginTop = '12px'; b.textContent = i >= qs.length ? 'לתוצאות 🏁' : 'לשאלה הבאה ‹'; b.onclick = next; $('#after').appendChild(b); b.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } });
  };
  const endSolo = () => {
    const best = std && S.max('bestSolo', score); S.inc('games'); S.inc('right', right); addXP(20 + right * 10);
    const name = S.get('name', ''), good = right >= qs.length * .5;
    let head = right >= qs.length * .8 ? 'אלופים!' : good ? 'יפה מאוד!' : 'לא נורא, עוד סיבוב?', riv = '';
    if (rival) { head = score > rival.s ? 'ניצחת! 🎉' : score === rival.s ? 'תיקו!' : 'הפעם לא…'; riv = `<div class="podium">${[[name || 'אתם', score], [rival.n, rival.s]].sort((a, b) => b[1] - a[1]).map((p, k) => `<div>${k ? '🥈' : '🥇'}<span>${esc(p[0])}</span>${fmt(p[1])}</div>`).join('')}</div>`; }
    render(`<div class="res"><div class="trophy"><div class="coin"><div>${good ? '🏆' : '💪'}</div><div>⭐</div></div></div><h2>${head}</h2><div class="big">${fmt(score)}</div>
     <p>${right} תשובות נכונות מתוך ${qs.length}${best ? ' · שיא אישי חדש! 🎉' : ''}</p>${riv}
     <div class="col">${std ? `<label class="lb" style="text-align:right">השם שלך לאתגר</label><input class="inp" id="nm" maxlength="14" placeholder="למשל: רוני" value="${esc(name)}">
     <button class="btn pink" id="ch"><span class="e">🔗</span>אתגרו חבר באותן שאלות</button>` : ''}
     <button class="btn blue" id="again"><span class="e">🔁</span>משחק חדש</button><a class="btn ghost" href="#/play">🎮 לכל המשחקים</a></div></div>`, { game: true });
    if (good || (rival && score > rival.s)) { confetti(); SFX.win(); }
    $('#again').onclick = () => playSolo(newSeed(), cat, null, o);
    if (std) $('#ch').onclick = () => { const nm = ($('#nm').value.trim() || 'חבר').replace(/\//g, ''); S.set('name', nm); share(`${nm} השיג/ה ${fmt(score)} נקודות בטריוויית השיאים. נראה אותך מנצח/ת!`, baseUrl() + '#/c/' + seed + '/' + cat + '/' + score + '/' + encodeURIComponent(nm)); };
  };
  next();
}
function vChallenge(seed, cat, s, n) {
  seed = +seed; s = +s || 0; n = (n || 'חבר').slice(0, 14);
  if (!seed) return vHome();
  render(`<div class="handoff"><div class="av">🥊</div><h2>קיבלת אתגר!</h2><p class="s" style="font-size:17px"><b style="color:#fff">${esc(n)}</b> השיג/ה <b style="color:var(--gold)">${fmt(s)}</b> נקודות.<br>אותן 10 שאלות מחכות לך. אפשר לנצח?</p><button class="btn pink" id="go"><span class="e">⚔️</span>מקבלים את האתגר</button></div>`, { game: true, mood: 'duel' });
  $('#go').onclick = () => playSolo(seed, +cat || 0, { n, s });
}

/* ---------- daily challenge ---------- */
function vDaily() {
  const d = S.get('daily', {}), t = today();
  if (d.date === t) {
    render(`<div class="res"><div class="trophy"><div class="coin"><div>📅</div><div>🔥</div></div></div><h2>האתגר היומי הושלם</h2><div class="dots">${d.marks.map(m => `<i>${m ? '🟩' : '🟥'}</i>`).join('')}</div>
     <div class="big">${d.right}/5</div><p>רצף נוכחי: ${S.get('dStreak', 0)} ימים · הרצף הארוך: ${S.get('dBest', 0)}</p><p>האתגר הבא בעוד</p><div class="cd" id="cd"></div>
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
        if (right >= 3) { confetti(); SFX.win(); } return vDaily();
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
    const end = () => { const best = S.max('bestTF', score); S.inc('games'); addXP(15 + score * 5);
      render(`<div class="res"><div class="trophy"><div class="coin"><div>${score >= 10 ? '🏆' : '⏱️'}</div><div>✅</div></div></div><h2>${score >= 15 ? 'גלאי שקר אנושי!' : score >= 8 ? 'יפה מאוד!' : 'נגמר הזמן'}</h2><div class="big">${score}</div><p>תשובות נכונות ב-60 שניות${best ? ' · שיא אישי חדש! 🎉' : ''}</p>
       <div class="col"><button class="btn green" id="re"><span class="e">🔁</span>שוב</button><a class="btn ghost" href="#/play">🎮 לכל המשחקים</a></div></div>`, { game: true });
      if (score >= 8) { confetti(); SFX.win(); } $('#re').onclick = () => { vTF(); $('#go').click(); }; };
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
  gameMood = 'mem'; const pick = shuffle(RECS.filter(r => r.img)).slice(0, pairs), cards = shuffle([...pick.map(r => ({ r, x: 0 })), ...pick.map(r => ({ r, x: txt ? 1 : 0 }))]);
  let open = [], lock = false, moves = 0, found = 0, turn = 0; const sc = [0, 0], nm = S.get('duelNames', []), P = [nm[0] || 'שחקן 1', nm[1] || 'שחקן 2'];
  const hud = () => two ? `<div class="pl">${P.map((p, k) => `<div class="${k === turn ? 'on' : ''}">${AV[k]} ${esc(p)}<b>${sc[k]}</b></div>`).join('')}</div>` : `<div class="hud"><span class="pill">מהלכים <b>${moves}</b></span><span class="pill">זוגות <b>${found}/${pairs}</b></span></div>`;
  render(`<div id="mh">${hud()}</div><div class="mg">${cards.map((r, k) => `<button class="mc" data-k="${k}"><div class="bk">🏆</div>${r.x ? `<div class="fr tx">${esc(r.r.t)}</div>` : `<div class="fr" style="background-image:url(${img(r.r)})"></div>`}</button>`).join('')}</div><div id="mi" class="expl" style="display:none"></div>`, { game: true });
  $$('.mc').forEach(b => b.onclick = () => {
    const k = +b.dataset.k; if (lock || b.classList.contains('on') || b.classList.contains('done')) return;
    b.classList.add('on'); SFX.tap(); open.push(k); if (open.length < 2) return;
    moves++; lock = true; const [a, c] = open, els = [$$('.mc')[a], $$('.mc')[c]];
    if (cards[a].r === cards[c].r) { later(() => { els.forEach(e => { e.classList.remove('on'); e.classList.add('done'); }); found++; sc[turn]++; SFX.ok(); buzz([15, 30, 15]); const r = cards[a].r, mi = $('#mi'); mi.style.display = ''; mi.innerHTML = `<b>${esc(r.t)}:</b> ${esc(r.st)}`; open = []; lock = false; $('#mh').innerHTML = hud(); if (found === pairs) later(end, 900); }, 450); }
    else later(() => { els.forEach(e => e.classList.remove('on')); open = []; lock = false; if (two) turn = 1 - turn; $('#mh').innerHTML = hud(); }, 950);
  });
  const end = () => { S.inc('games'); S.inc('memWins'); addXP(25); let head, sub, best = false;
    if (two) { head = sc[0] === sc[1] ? 'תיקו!' : esc(P[sc[0] > sc[1] ? 0 : 1]) + ' ניצח/ה!'; sub = `${esc(P[0])} ${sc[0]} · ${esc(P[1])} ${sc[1]}`; }
    else { const b = S.get('mem' + pairs, 0); if (!b || moves < b) { S.set('mem' + pairs, moves); best = true; } head = 'כל הזוגות נמצאו!'; sub = `${moves} מהלכים${best ? ' · שיא אישי חדש! 🎉' : ''}`; }
    render(`<div class="res"><div class="trophy"><div class="coin"><div>🧩</div><div>🏆</div></div></div><h2>${head}</h2><p style="font-size:18px">${sub}</p><div class="col"><button class="btn purple" id="re"><span class="e">🔁</span>שוב</button><a class="btn ghost" href="#/play">🎮 לכל המשחקים</a></div></div>`, { game: true });
    confetti(); SFX.win(); $('#re').onclick = () => playMem(pairs, two, txt); };
}

/* ---------- duel ---------- */
const AV = ['🦁', '🦊', '🐼', '🦄'];
function vDuel() {
  let n = S.get('duelN', 2), rounds = 5, cat = 0; const names = S.get('duelNames', ['', '', '', '']);
  const draw = () => {
    render(`<div class="fit"><div class="bh"><h2 class="t">⚔️ דו-קרב</h2><span>מעבירים את הטלפון מיד ליד</span></div>
     <label class="lb">כמה שחקנים?</label><div class="chips x" id="np">${[2, 3, 4].map(k => `<button class="chip ${k === n ? 'on' : ''}" data-n="${k}">${k} שחקנים</button>`).join('')}</div>
     <label class="lb">שמות</label><div class="names">${Array.from({ length: n }, (_, k) => `<input class="inp nm" maxlength="12" placeholder="${AV[k]} שחקן ${k + 1}" value="${esc(names[k] || '')}">`).join('')}</div>
     <label class="lb">כמה סיבובים?</label><div class="chips x" id="rd">${[3, 5, 8, 12].map(k => `<button class="chip ${k === rounds ? 'on' : ''}" data-r="${k}">${k} סיבובים</button>`).join('')}</div>
     <label class="lb">נושא</label>${catChips(cat)}
     <span class="grow"></span><button class="btn pink" id="go"><span class="e">⚔️</span>לקרב!</button></div>`, { tab: 'play', mood: 'duel' });
    const save = () => $$('.nm').forEach((x, k) => names[k] = x.value.trim());
    bindChips('np', d => { save(); n = +d.n; draw(); }); bindChips('rd', d => rounds = +d.r); bindChips('cc', d => cat = +d.c);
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
    confetti(180); SFX.win(); $('#re').onclick = () => playDuel(P.map(p => ({ ...p, score: 0, right: 0 })), rounds, cat);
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
  $('#go').onclick = playMillion; $('#ld').onclick = () => ladder(-1);
}
function ladder(cur) { modal(`<h3>סולם הפרסים</h3><div class="lad">${LAD.map((v, k) => `<div class="${k === cur ? 'cur' : k < cur ? 'done' : ''} ${k === 4 || k === 9 || k === 14 ? 'safe' : ''}"><span>${k + 1}${k === 4 || k === 9 ? ' 🛟' : k === 14 ? ' 👑' : ''}</span><span>${fmt(v)}</span></div>`).join('')}</div><button class="btn sm" data-close style="margin-top:12px">סגור</button>`); }
function playMillion() {
  gameMood = 'million';
  const skip = new Set(), main = RECS.filter(r => r.cat.id !== 13);
  const T1 = ['holder', 'photo', 'odd'], T2 = ['reverse', 'photo', 'fact', 'holder', 'year'], T3 = ['stat', 'big', 'year', 'fact'];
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
      if (correct) { lv++; if (lv === 15) return later(() => end(LAD[14], true), 1400); if (lv === 5 || lv === 10) { toast('🛟 הגעתם לנקודת ביטחון: ' + fmt(LAD[lv - 1])); confetti(60); }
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
     <h2>${million ? 'מיליון! אתם שיאנים!' : quit ? 'פרישה חכמה' : won ? 'כל הכבוד!' : 'אוי, כמעט…'}</h2><div class="big">${fmt(won)}</div>
     <p>${million ? 'עניתם נכון על כל 15 השאלות. שיא של ממש.' : `הגעתם לשאלה ${Math.min(15, lv + 1)} מתוך 15.`}</p>
     <div class="col"><button class="btn" id="re"><span class="e">🔁</span>משחק נוסף</button><button class="btn ghost" id="sh">📤 שתפו את התוצאה</button><a class="btn ghost" href="#/play">🎮 לכל המשחקים</a></div></div>`, { game: true });
    if (won) { confetti(million ? 320 : 150); SFX.win(); if (million) { later(() => confetti(260), 900); later(() => confetti(260), 1800); } }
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
   <span class="grow"></span><div class="row"><a class="btn sm pink" href="#/fav">❤️ מועדפים (${S.get('fav', []).length})</a><button class="btn sm ghost" id="sh">📤 שיתוף האתר</button></div></div>`, { tab: 'me' });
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
  render(`<h2 class="t">📷 קרדיטים לתמונות</h2><p class="s">כל התמונות באתר ברישיון חופשי. הקשה על שורה פותחת את מקור התמונה.</p>${Object.entries(window.TH || {}).map(([k, v]) => `<a class="li" href="${esc(v.lk)}" target="_blank" rel="noopener"><div class="th" style="background-image:url(th/${k}.jpg)"></div><div class="tt"><b>${nm[k.split('-')[0]] || k} <small style="color:var(--mut);font-weight:400">${k}</small></b><span style="direction:ltr;display:block;text-align:right;font-size:12px">${esc(v.cr)}</span></div><em>‹</em></a>`).join('')}<div class="sec">תמונות השיאים</div>${RECS.filter(r => r.img).map(r => `<a class="li" href="${esc(r.lk)}" target="_blank" rel="noopener"><div class="th" style="background-image:url(${img(r)})"></div><div class="tt"><b>${esc(r.t)}</b><span style="direction:ltr;display:block;text-align:right;font-size:12px">${esc(r.cr || 'Wikimedia Commons')}</span></div><em>‹</em></a>`).join('')}`, { tab: 'set' });
}
window.__t = { CFG, S, buildQuiz, makeQ, statOpts, RECS, rng };
route();
})();
