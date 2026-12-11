// GEODHA: Clean Street Challenge. A booth game: walk a small street, report each garbage spot with a
// copy of the GEODHA app on a virtual phone, file it on GBA Sahaaya and follow it until it is really clean.
// Everything here is simulated in the page. State lives in memory only, so a reload starts fresh.
import { makeWorld } from './world.js?v=20261211q';
import { CATS, cat, GENERIC, SIZES, SPOTS, EXTRA, ALL } from './data.js?v=20261211q';

const $ = (id) => document.getElementById(id);
const A = (p) => new URL(p, import.meta.url).href;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const DAY = 8000; // one game day, in real milliseconds
const STORE_PLAY = 'https://play.google.com/store/apps/details?id=com.geodha.community';
const STORE_IOS = 'https://apps.apple.com/us/app/geodha/id6779552306';
const INSTA = 'https://www.instagram.com/geodha_org';

// ---------- Icons (shapes after the Ionicons the app uses) ----------
const sv = (d, s = 24, w = 2.2) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  add: sv('<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>'),
  map: sv('<path d="M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5z"/><path d="M9 4v13.5M15 6.5V20"/>'),
  book: sv('<path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5z"/><path d="M12 6.5v13"/>'),
  user: sv('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="10" r="3"/><path d="M6.5 18.5c1.3-2.2 3.2-3.3 5.5-3.3s4.2 1.1 5.5 3.3"/>'),
  cam: sv('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.6"/>', 26),
  back: sv('<path d="m15 5-7 7 7 7"/>', 22, 2.8),
  chev: sv('<path d="m9 5 7 7-7 7"/>', 20, 2.6),
  pin: sv('<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>'),
  bug: sv('<ellipse cx="12" cy="13" rx="4" ry="6"/><path d="M12 7V4M8 9 4 7M16 9l4-2M8 13H4M16 13h4M8.5 17 5 19M15.5 17l3.5 2"/>'),
  truck: sv('<path d="M2.5 6h11v10h-11zM13.5 9.5h4l3 3.5V16h-7z"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>'),
  cards: sv('<rect x="3" y="6" width="14" height="13" rx="2"/><path d="M7 3h12a2 2 0 0 1 2 2v11"/><path d="m5 16 4-4 3 3 2-2 3 3"/>'),
  share: sv('<path d="M12 3v12M7.5 7.5 12 3l4.5 4.5"/><path d="M5 12v7h14v-7"/>', 20),
  check: sv('<path d="m5 12.5 4.5 4.5L19 7.5"/>', 20, 3),
  phone: sv('<path d="M6.5 3.5h3l1.5 4.5-2 1.5a12 12 0 0 0 5.5 5.5l1.5-2 4.5 1.5v3c0 1-1 2-2 2C10 19 5 14 4.5 5.5c0-1 1-2 2-2z"/>', 20),
  doc: sv('<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>'),
  down: sv('<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14"/>', 20),
  spark: sv('<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>', 18),
  gov: sv('<path d="M3 10 12 4l9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>'),
  people: sv('<circle cx="9" cy="8" r="3"/><path d="M3.5 19c.8-3.3 2.8-5 5.5-5s4.7 1.7 5.5 5"/><circle cx="17" cy="9" r="2.4"/><path d="M15.5 14.2c2.4-.3 4.2 1.3 5 4.3"/>'),
  scale: sv('<path d="M12 4v16M7 20h10M5 8h14M5 8l-3 6a3 3 0 0 0 6 0zM19 8l-3 6a3 3 0 0 0 6 0z"/>'),
  leaf: sv('<path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14z"/><path d="M5 19 13 11"/>'),
  lock: sv('<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>', 20),
  on: sv('<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>', 18, 2.4),
  off: sv('<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="m17 9 5 6M22 9l-5 6"/>', 18, 2.4),
  sig: '<svg width="17" height="12" viewBox="0 0 17 12" aria-hidden="true"><rect x="0" y="8" width="3" height="4" rx="1" fill="currentColor"/><rect x="4.5" y="5.5" width="3" height="6.5" rx="1" fill="currentColor"/><rect x="9" y="3" width="3" height="9" rx="1" fill="currentColor"/><rect x="13.5" y="0" width="3" height="12" rx="1" fill="currentColor"/></svg>',
  bat: '<svg width="25" height="12" viewBox="0 0 25 12" aria-hidden="true"><rect x="0.75" y="0.75" width="21" height="10.5" rx="3" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="2.5" y="2.5" width="14" height="7" rx="1.5" fill="currentColor"/><rect x="23" y="4" width="1.8" height="4" rx=".9" fill="currentColor"/></svg>',
};
const CAT_IC = { littering: 'Li', open_dump: 'Du', construction_debris: 'De', plant_waste: 'Pl', open_burning: 'Bu', other: 'Ot' };
const PRIVATE = 'This is a private property. We will clean it, but this is the responsibility of the property owner.';
const REMARKS = {
  littering: 'Area swept and litter cleared by the ward sweeping team.',
  open_dump: 'Black spot cleared and the area sprinkled.',
  construction_debris: 'Debris lifted by the C&D waste vehicle.',
  plant_waste: 'Garden waste picked up by the ward garbage team.',
  open_burning: 'Burning stopped and the waste was cleared.',
};

// ---------- Tasks ----------
const TASKS = [
  { id: 'report', main: 1, pts: 100, t: 'Report all 5 garbage spots', s: 'Walk up to each spot and snap it with the app' },
  { id: 'file', main: 1, pts: 100, t: 'File all 5 on GBA Sahaaya', s: 'Turn each report into an official complaint' },
  { id: 'verify', main: 1, pts: 150, t: 'Confirm all 5 cleanups', s: 'When GBA closes a complaint, go back and take a cleanup photo' },
  { id: 'doc', main: 1, pts: 100, t: 'Create a ward report', s: 'Account tab, once all 5 spots are reported' },
  { id: 'docShare', main: 1, pts: 50, t: 'Share your ward report', s: 'Send it to your neighbours or your ward office' },
  { id: 'ai', pts: 40, t: 'Correct the AI', s: 'One spot gets the wrong category. Fix it before you submit' },
  { id: 'fake', pts: 80, t: 'Catch a fake closure', s: 'GBA says it is fixed, but is it? Go and check' },
  { id: 'esc', pts: 60, t: 'Escalate a fake closure', s: 'Closed but not cleaned? Call GBA 1533' },
  { id: 'again', pts: 60, t: 'Report again after a rejection', s: 'File a new report when GBA rejects one' },
  { id: 'follow', pts: 30, t: 'Answer a follow-up', s: '"Is this issue still there?"' },
  { id: 'share', pts: 30, t: 'Share a report', s: 'Get more people to notice a spot' },
  { id: 'card', pts: 40, t: 'Report a printed photo card', s: 'Snap one of the photos at the booth' },
  { id: 'landmark', pts: 15, t: 'Add a landmark', s: 'Type a landmark when you report, so the ward team finds it fast' },
  { id: 'neigh', pts: 40, t: 'Check a neighbour\'s report', s: 'GBA says spot 6 is clean. Go and confirm it with a cleanup photo' },
  { id: 'think', pts: 30, t: 'Think it through', s: 'Answer two quick questions in the Blog tab' },
  { id: 'rights', pts: 20, t: 'Know your rights', s: 'Read the rules and fines for dumping' },
];
const MAX = TASKS.reduce((a, t) => a + t.pts, 0) + 5 * 35;

// ---------- State (memory only) ----------
let G, token = 0, lastTap = performance.now(), lockUntil = 0;
let V = [{ v: 'tab' }], TAB = 'report', SHEET = null, phoneOpen = false, ovOpen = false, NEAR = 0, D = null;
function fresh() { return { pts: 0, sound: G ? G.sound : true, done: new Set(), reports: [], gba: null, started: false, startAt: 0, seq: 0, unread: 0, docMade: false, finished: false, celebrated: false, think: {}, thinkOpen: null }; }
G = fresh();
const later = (f, ms) => { const t = token; setTimeout(() => { if (t === token) f(); }, ms); };
const day = () => (G.started ? 1 + Math.floor((performance.now() - G.startAt) / DAY) : 1);
const ageOf = (r) => day() - r.day;
const active = (n) => { for (let i = G.reports.length - 1; i >= 0; i--) { const r = G.reports[i]; if (r.n === n && r.status !== 'replaced') return r; } return null; };
const byId = (id) => G.reports.find((r) => r.id === id);
// Printed photo cards make their own reports (n = 10 + card number), separate from the 5 street spots.
const CARD_DEF = {
  1: ['open_burning', 'small', 'Waste is being burned in the open, sending smoke over the road.'],
  2: ['open_dump', 'medium', 'Mixed household waste dumped against a wall, right under a sign asking people not to throw garbage here.'],
  3: ['construction_debris', 'medium', 'Broken building material and other debris dumped by the roadside.'],
  4: ['plant_waste', 'large', 'Coconut fronds and garden waste piled up with plastic bags.'],
  5: ['open_dump', 'medium', 'Mixed waste has been dumped in the open, forming a black spot.'],
  6: ['open_dump', 'medium', 'Mixed waste has been dumped in the open, forming a black spot.'],
  7: ['open_dump', 'medium', 'Garbage dumped in the open, with stray animals feeding on it.'],
  8: ['open_dump', 'medium', 'Garbage dumped in the open, with stray animals feeding on it.'],
};
const isCard = (n) => n > 10;
const spot = (n) => {
  if (!isCard(n)) return ALL[n - 1];
  const k = n - 10, [c, size, desc] = CARD_DEF[k];
  return { n, card: k, cat: c, ai: c, conf: 90, size, desc, name: `Photo card ${k}`, street: 'Near the SolveCon booth', pos: null };
};
const where = (n) => (isCard(n) ? `photo card ${n - 10}` : `spot ${n}`);
const dirty = (r) => (isCard(r.n) ? !r.cleaned : W.isDirty(r.n));
const count = (f) => SPOTS.filter((s) => G.reports.some((r) => r.n === s.n && f(r))).length;

// ---------- Sound (tiny synth, starts on the first tap) ----------
const sfx = (() => {
  let ctx = null;
  const ok = () => { if (!G.sound) return null; try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); } catch (e) { ctx = null; } return ctx; };
  const tone = (f, d, type = 'sine', v = 0.12, at = 0, f2) => { const c = ok(); if (!c) return; const t = c.currentTime + at; const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(c.destination); o.start(t); o.stop(t + d + 0.02); };
  const noise = (d, v = 0.2, hp = 1200) => { const c = ok(); if (!c) return; const b = c.createBuffer(1, c.sampleRate * d, c.sampleRate), a = b.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / a.length); const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'highpass'; f.frequency.value = hp; g.gain.value = v; s.buffer = b; s.connect(f).connect(g).connect(c.destination); s.start(); };
  return {
    unlock: ok,
    tap: () => tone(660, 0.05, 'triangle', 0.05),
    shutter: () => { noise(0.09, 0.35, 2000); tone(1800, 0.04, 'square', 0.03, 0.06); },
    whoosh: () => tone(300, 0.5, 'sine', 0.08, 0, 1200),
    ding: () => { tone(880, 0.18, 'triangle', 0.08); tone(1320, 0.25, 'triangle', 0.06, 0.08); },
    notif: () => { tone(1046, 0.12, 'sine', 0.09); tone(1568, 0.2, 'sine', 0.07, 0.1); },
    buzz: () => tone(160, 0.22, 'sawtooth', 0.05),
    truck: () => tone(90, 0.9, 'sawtooth', 0.025, 0, 70),
    ring: () => { for (let i = 0; i < 2; i++) { tone(440, 0.35, 'sine', 0.06, i * 0.6); tone(480, 0.35, 'sine', 0.06, i * 0.6); } },
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.08, i * 0.12)),
  };
})();

// ---------- The world (or a simple list when WebGL is missing) ----------
let W = makeWorld();
const fallback = !W;
if (fallback) {
  let here = 0; const dirty = [0, 1, 1, 1, 1, 1];
  W = {
    is3d: false, setMarker() {}, flyReport: async () => {}, bloom: async () => {}, finale: async () => {}, setFree() {}, setJoy() {}, stop() {}, holdPhone() {}, vf() {}, vfAim() {}, setOverview() {}, layout() {},
    truckClean: async (n, partial) => { await wait(1500); if (!partial) dirty[n] = 0; },
    reset() { here = 0; dirty.fill(1); drawFallback(); },
    walkToSpot(n) { here = n; drawFallback(); W.onFrame && W.onFrame(here); },
    teleport(n) { here = n; drawFallback(); W.onFrame && W.onFrame(here); },
    nearSpot: () => here, pos: () => ({ x: here ? ALL[here - 1].pos[0] : 0, z: here ? ALL[here - 1].pos[1] : 0 }),
    isDirty: (n) => !!dirty[n], viewfinder: () => null, photo: () => null, canMove: () => true, onFrame: null,
  };
}
function drawFallback() {
  if (!fallback) return; let el = document.querySelector('.fallback');
  if (!el) { el = document.createElement('div'); el.className = 'fallback'; document.body.appendChild(el); }
  const h = W.nearSpot();
  el.innerHTML = `<p style="grid-column:1/-1;margin:0;font-weight:700;background:#fff;border:2px solid #18231C;border-radius:14px;padding:8px 10px">Tap a spot to walk there, then open your phone.</p>` +
    SPOTS.map((s) => `<button class="${h === s.n ? 'here' : ''}" data-go="${s.n}">Spot ${s.n}<br><small>${esc(s.name)}</small></button>`).join('');
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b && fallback) { W.walkToSpot(+b.dataset.go); } });
const isWide = () => window.matchMedia('(min-width:900px) and (min-height:600px)').matches;
const coarse = window.matchMedia('(pointer:coarse)').matches;
W.canMove = () => G.started && !ovOpen && !(phoneOpen && !isWide());

// A placeholder photo for spots with no printed card when the 3D view is missing.
function placeholder(n) {
  const c = document.createElement('canvas'); c.width = 480; c.height = 360; const x = c.getContext('2d');
  x.fillStyle = '#9BD06A'; x.fillRect(0, 0, 480, 360); x.fillStyle = '#7A6A55'; x.beginPath(); x.ellipse(240, 220, 170, 80, 0, 0, 7); x.fill();
  if (!isCard(n)) for (let i = 0; i < 40; i++) { x.fillStyle = ['#E53935', '#FDD835', '#1E88E5', '#ECEFF1', '#8D6E63'][i % 5]; x.fillRect(110 + ((i * 53) % 260), 170 + ((i * 29) % 90), 22, 14); }
  x.fillStyle = '#18231C'; x.font = '800 28px Inter, sans-serif'; if (isCard(n)) x.fillText('Spot cleaned', 20, 336); else x.fillText(`Spot ${n}: ${ALL[n - 1].name}`, 20, 44); return c.toDataURL('image/jpeg', 0.8);
}
const cardSrc = (i) => A(`img/card${i}.jpg`);
function snapPhoto(n) { const p = W.photo(); if (p) return p; const s = ALL[n - 1]; return s.card ? cardSrc(s.card) : placeholder(n); }

// ---------- Small UI helpers ----------
function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('show'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('show'), 2300); }
function addPts(n, why) {
  G.pts += n; $('ptsN').textContent = G.pts;
  const p = $('pts'); p.classList.remove('pop'); void p.offsetWidth; p.classList.add('pop');
  toast(`+${n} · ${why}`); sfx.ding();
}
function complete(id) {
  if (G.done.has(id) || G.finished) return; const t = TASKS.find((x) => x.id === id); G.done.add(id);
  addPts(t.pts, `Task done: ${t.t}`); updTasks(); confetti(18);
  if (TASKS.filter((x) => x.main).every((x) => G.done.has(x.id)) && !G.celebrated) { G.celebrated = true; later(allDone, 2600); }
}
function updTasks() { $('tasksN').textContent = `${G.done.size}/${TASKS.length}`; }
function confetti(n = 40) {
  const box = $('conf'); for (let i = 0; i < n; i++) { const s = document.createElement('span'); s.style.left = Math.random() * 100 + 'vw'; s.style.background = ['#FFCC00', '#16864F', '#2863A7', '#C93333', '#F7A23B'][i % 5]; s.style.animationDelay = Math.random() * 0.4 + 's'; box.appendChild(s); setTimeout(() => s.remove(), 2600); }
}
const clock = () => { const d = new Date(); return `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`; };
const gid = () => String(10458000 + Math.floor(Math.random() * 90000) + G.seq * 7);

// ---------- Notifications (banner at the top, like a phone's) ----------
let nq = [], nShowing = false;
function notify(n) { nq.push(n); if (!phoneOpen) { G.unread++; badge(); } if (!nShowing) nextNotif(); }
function nextNotif() {
  const n = nq.shift(); const el = $('notif'); if (!n) { nShowing = false; return; } nShowing = true;
  const ic = n.from === 'GBA' ? '<span class="ai gba">GBA</span>' : n.from === 'SMS' ? `<span class="ai sms">${sv('<path d="M4 5h16v11H8l-4 4z"/>', 20)}</span>` : `<span class="ai"><img src="${A('img/logo.png')}" alt=""></span>`;
  const app = n.from === 'GBA' ? 'GBA Sahaaya' : n.from === 'SMS' ? 'Messages' : 'GEODHA';
  el.innerHTML = `${ic}<span style="flex:1"><span class="nt"><span>${app}</span><span>now</span></span><span class="nb">${esc(n.title)}</span><span class="t2" style="display:block;font-size:13px">${esc(n.body)}</span></span>`;
  el.onclick = () => { el.classList.remove('show'); if (n.open) { openPhone(); n.open(); } };
  sfx.notif(); el.classList.add('show');
  clearTimeout(el._t); el._t = setTimeout(() => { el.classList.remove('show'); setTimeout(nextNotif, 400); }, n.ms || 4600);
}
function badge() { const b = $('badge'); b.hidden = !G.unread; b.textContent = G.unread; $('phoneBtn').classList.toggle('pulse', !phoneOpen && (!G.opened || !!G.unread || !!(NEAR && !active(NEAR)))); }

// ---------- Phone open / close ----------
const BUSY = ['posting', 'filing', 'verifying', 'docBuild', 'call'];
function openPhone() {
  if (phoneOpen || ovOpen) return; phoneOpen = true; G.unread = 0; G.opened = true;
  const cv = view(); const busy = (BUSY.includes(cv.v) && !(cv.v === 'filing' && cv.done)) || (cv.v === 'review' && D && D.loading); if (!busy) { TAB = 'report'; V = [{ v: 'tab' }]; SHEET = null; D = null; }
  badge();
  $('phoneWrap').classList.add('open'); document.body.classList.add('phone-up'); $('phoneWrap').setAttribute('aria-hidden', 'false');
  W.holdPhone(true); if (!isWide()) W.stop(); else W.setFree({ x0: 0, x1: window.innerWidth - 420, y0: 60, y1: window.innerHeight });
  render(); updPrompt();
}
function closePhone() {
  if (!phoneOpen) return; phoneOpen = false; SHEET = null;
  $('phoneWrap').classList.remove('open'); document.body.classList.remove('phone-up'); $('phoneWrap').setAttribute('aria-hidden', 'true');
  W.holdPhone(false); W.vf(false); W.setFree(null); updPrompt(); badge();
}
window.addEventListener('resize', () => { if (phoneOpen && isWide()) W.setFree({ x0: 0, x1: window.innerWidth - 420, y0: 60, y1: window.innerHeight }); else W.setFree(null); });

// ---------- The phone's navigation ----------
const view = () => V[V.length - 1];
function go(v) { V.push(v); SHEET = null; render(true); }
function swap(v) { V[V.length - 1] = v; SHEET = null; render(true); }
function back() { if (V.length > 1) V.pop(); SHEET = null; render(true); }
function tab(t) { TAB = t; V = [{ v: 'tab' }]; SHEET = null; render(true); }
function home(t, v) { TAB = t; V = [{ v: 'tab' }]; if (v) V.push(v); SHEET = null; render(true); }
function refresh() {
  ALL.forEach((s) => W.setMarker(s.n, markerFor(s.n)));
  updPrompt(); badge();
  if (!phoneOpen) return;
  const a = document.activeElement; if (a && a.tagName === 'INPUT' && $('scr').contains(a)) return;
  render();
}
function seedNeighbour() {
  if (G.reports.some((r) => r.neighbour)) return;
  later(() => { const r = G.reports.find((x) => x.neighbour); if (r && r.status === 'closed') notify({ from: 'GEODHA', title: 'Bonus: check a neighbour\'s report', body: `GBA closed a neighbour's report at ${EXTRA.name}. Walk to spot 6 and confirm it with a cleanup photo.`, open: () => home('account', { v: 'detail', id: r.id }) }); }, 45000);
  G.reports.push({ id: 'GEO-2391', n: EXTRA.n, cat: EXTRA.cat, ai: EXTRA.ai, conf: EXTRA.conf, size: EXTRA.size, photo: W.spotPhoto(EXTRA.n) || placeholder(EXTRA.n), landmark: 'the yellow house', desc: EXTRA.desc,
    day: 1, status: 'closed', neighbour: true, gba: { id: '10545872', attempts: 1, remarks: 'Black spot cleared and the lane swept.' }, history: [], replaces: null, closedDay: 1 });
  refresh();
}
function markerFor(n) { const r = active(n); if (!r) return 'todo'; return { new: 'todo', rejected: 'todo', filed: 'sent', progress: 'sent', closed: 'closed', resolved: 'done' }[r.status] || 'todo'; }

let lastKey = '';
function render(top) {
  const v = view(), key = v.v + (v.id || '') + TAB; const body = $('body'); const keep = !top && key === lastKey && body ? body.scrollTop : 0; lastKey = key;
  const out = v.v === 'tab' ? TABV[TAB]() : VIEWS[v.v](v);
  const tabs = v.v === 'tab';
  if (out && out.full) { $('scr').innerHTML = out.full; W.vf(false); return; }
  $('scr').innerHTML = `<div class="app"><div class="sb"><span>${clock()}</span><span class="nch"></span><span class="ic">${I.sig}${I.bat}</span></div>
  <div class="body ${tabs ? '' : 'notabs'}" id="body">${out}</div>${tabs ? tabbar() : ''}${SHEET ? `<div class="msheet" data-a="sheetBg"><div class="in">${SHEET}</div></div>` : ''}</div>`;
  $('body').scrollTop = keep;
  const slot = $('vfslot');
  if (slot) { const c = W.viewfinder(); if (c) { c.className = 'vf'; slot.prepend(c); W.vf(true); } else { const im = document.createElement('img'); im.alt = ''; im.className = 'vf'; im.id = 'vfImg'; slot.prepend(im); } } else W.vf(false);
  updCap();
}
const TABDEF = [['report', 'Report', '#16864F', '#fff', I.add], ['map', 'Map', '#2863A7', '#fff', I.map], ['blog', 'Blog', '#F7A23B', '#18231C', I.book], ['account', 'Account', '#1E74E3', '#fff', I.user]];
function tabbar() {
  return `<nav class="tabs">${TABDEF.map(([id, l, bg, fg, ic]) => TAB === id
    ? `<button class="tab on" data-a="tab" data-v="${id}" style="background:${bg};color:${fg}" aria-current="page">${ic}<span>${l}</span></button>`
    : `<button class="tab" data-a="tab" data-v="${id}" style="color:${bg}" aria-label="${l}">${ic}</button>`).join('')}</nav>`;
}
const hdr = (t, backBtn = true, h = 'h2') => `<div class="hdr">${backBtn ? `<button class="bk" data-a="back" aria-label="Back">${I.back}</button>` : ''}<${h}>${esc(t)}</${h}></div>`;
const statusTag = (r) => ({
  new: '<span class="tag o">Not sent to GBA</span>', filed: '<span class="tag b">GBA: Registered</span>', progress: '<span class="tag b">GBA: In progress</span>',
  closed: '<span class="tag o">GBA: Closed</span>', rejected: '<span class="tag r">GBA: Rejected</span>', resolved: '<span class="tag g">Sahaaya resolved</span>', replaced: '<span class="tag">Replaced by a new report</span>',
}[r.status]);

// ---------- Report tab: StepCapture ----------
function nearestStreet() { const p = W.pos(); let b = SPOTS[0], bd = 1e9; for (const s of ALL) { const d = Math.hypot(s.pos[0] - p.x, s.pos[1] - p.z); if (d < bd) { bd = d; b = s; } } return b.street; }
let MODE = 'street';
function nextStep() {
  const card = MODE === 'card';
  const rs = G.reports.filter((r) => isCard(r.n) === card && (!r.neighbour || r.n === NEAR)).sort((x, y) => (y.n === NEAR) - (x.n === NEAR));
  for (const r of rs) {
    if (r.status === 'new') return [`File ${where(r.n)} on GBA Sahaaya so the ward office gets it.`, 'Submit to Sahaaya', 'sahaaya', r.id];
    if (r.status === 'rejected') return [`GBA rejected ${where(r.n)}. See why, then report it again.`, 'Open report', 'open', r.id];
    if (r.status === 'closed' && r.unfixed) return [r.n === 4 ? `GBA only cleared part of ${where(r.n)}. Resubmit it.` : `GBA closed ${where(r.n)}, but it is not clean. Call 1533 to escalate.`, 'Open report', 'open', r.id];
    if (r.status === 'closed') return [r.neighbour ? `A neighbour reported spot ${r.n} and GBA says it is clean. Confirm it with a cleanup photo.` : `GBA says ${where(r.n)} is done. Check that it is really clean.`, r.neighbour ? 'Take cleanup photo' : 'Open report', r.neighbour ? 'cleanup' : 'open', r.id];
    if (r.status === 'filed' && r.noResp) return [`No reply from GBA on ${where(r.n)}. Escalate it.`, 'Open report', 'open', r.id];
  }
  if (card) return [G.reports.some((r) => isCard(r.n)) ? 'Report another photo card, or switch to Street to clean up the street.' : 'Snap one of the printed photos at the booth, or tap the card you have.'];
  const n = NEAR, a = n && active(n);
  if (n && !a) return [`Spot ${n} is in frame. Tap the camera to report it.`];
  const left = SPOTS.filter((s) => !active(s.n)).length;
  if (left) return [`Walk to a yellow marker. ${left} spot${left > 1 ? 's' : ''} left to report.`, 'Show on map', 'tab', 'map'];
  const nb = G.reports.find((r) => r.neighbour && r.status === 'closed');
  if (nb && G.reports.length > 3) return [`Bonus: a neighbour's report at spot ${nb.n} was closed by GBA. Go and check it.`, 'Show on map', 'mapPin', String(nb.n)];
  if (!G.docMade) return ['All spots reported. Make your ward report.', 'Open Account', 'tab', 'account'];
  if (!G.done.has('docShare')) return ['Share your ward report with your neighbours.', 'Open Account', 'tab', 'account'];
  return ['Waiting for GBA. Updates arrive as notifications.'];
}
function nextCard() {
  const [t, b, a, v] = nextStep();
  return `<div class="card next" id="nextC"><p class="lbl"><span>Next step</span></p><p class="t1">${esc(t)}</p>${b ? `<button class="btn sm" data-a="${a}" data-v="${esc(v)}">${esc(b)}</button>` : ''}</div>`;
}
function vCapture() {
  const card = MODE === 'card';
  const sw = `<div class="mode" role="group" aria-label="What to report"><button class="${card ? '' : 'on'}" data-a="mode" data-v="street" aria-pressed="${!card}">${I.pin}Street</button><button class="${card ? 'on' : ''}" data-a="mode" data-v="card" aria-pressed="${card}">${I.cards}Card</button></div>`;
  const cam = card ? `<button class="cardcam" data-a="card"><span class="shut">${I.cam}</span><b>Snap a photo card</b><small>Hold the phone over one of the printed photos at the booth</small></button>
  <p class="lbl"><span>Or tap the card you have</span></p>
  <div class="cmp c4">${[1, 2, 3, 4, 5, 6, 7, 8].map((i) => { const r = active(10 + i); return `<div><button data-a="cardPick" data-v="${i}" aria-label="Photo card ${i}"><img src="${cardSrc(i)}" alt=""></button><span>${i}</span>${r ? `<i class="${r.status === 'resolved' ? 'ok' : ''}">${r.status === 'resolved' ? '✓' : '•'}</i>` : ''}</div>`; }).join('')}</div>`
    : '<div class="surface" id="vfslot" data-a="shoot" role="button" aria-label="Tap to take photo"><div id="capOv"></div></div>';
  return `<div class="hdr m"><h1>Report Waste</h1>${sw}</div>${nextCard()}
  ${cam}
  <div class="card loc"><div class="rowc"><span class="tile soft">${I.pin}</span><span style="flex:1;min-width:0"><p class="t1">GPS location</p><p class="t2" id="gpsT">${esc(nearestStreet())}, Bengaluru</p><p class="cap">Tap to adjust</p></span></div>
  <p class="auto">${I.spark}<span>GEODHA auto-detects your location when you take a photo.</span></p></div>`;
}
function updCap() {
  const ov = $('capOv'); const v = view();
  const img = $('vfImg');
  if (ov && v.v === 'tab') {
    const nc = $('nextC'); if (nc) { const h = nextCard(); if (nc.outerHTML !== h) nc.outerHTML = h; }
    const n = NEAR, r = n && active(n);
    if (img) img.src = n ? (ALL[n - 1].card ? cardSrc(ALL[n - 1].card) : placeholder(n)) : placeholder(1);
    if (n && (!r || r.status === 'rejected')) ov.innerHTML = `<div class="fr hit"></div><span class="okb">Spot ${n} in frame</span><div class="ov2"><div class="shut">${I.cam}</div><b>Tap to take photo</b><small>Keep the waste issue clearly in frame.</small></div>`;
    else if (n && r) ov.innerHTML = `<div class="fr"></div><div class="warnb">${r.status === 'resolved' ? `Spot ${n} is verified clean.` : r.neighbour ? `A neighbour reported spot ${n}. Tap to open it.` : `You already reported spot ${n}. Tap to open it.`}</div><div class="ov2"><b>${esc(ALL[n - 1].name)}</b><small>${r.status === 'resolved' ? 'Nice work.' : r.neighbour ? 'GBA says it is clean. Confirm it with a cleanup photo.' : 'Follow it up from your report.'}</small></div>`;
    else ov.innerHTML = `<div class="fr"></div><div class="warnb">${isWide() ? 'Walk up to a yellow marker to report it.' : 'Close the phone and walk up to a yellow marker.'}</div><div class="ov2"><div class="shut">${I.cam}</div><b>Tap to take photo</b><small>Keep the waste issue clearly in frame.</small></div>`;
    const g = $('gpsT'); if (g) g.textContent = `${nearestStreet()}, Bengaluru`;
  }
  if (ov && v.v === 'clean') {
    const r = byId(v.id), ok = NEAR === r.n;
    if (img) img.src = ok ? (W.isDirty(r.n) ? (ALL[r.n - 1].card ? cardSrc(ALL[r.n - 1].card) : placeholder(r.n)) : placeholder(r.n)) : placeholder(r.n);
    ov.innerHTML = ok ? `<div class="fr hit"></div><span class="okb">At spot ${r.n}</span><div class="ov2"><div class="shut">${I.cam}</div><b>Take cleanup photo</b><small>Same spot, same angle as before.</small></div>`
      : `<div class="fr"></div><div class="warnb">Move within about 300 metres of the report and take a new photo.</div><div class="ov2"><b>${isWide() ? `Walk to spot ${r.n}: ${esc(ALL[r.n - 1].name)}` : `Close the phone and walk to spot ${r.n}`}</b></div>`;
  }
}

// ---------- Report flow: Analyzing Photo, review, submitted ----------
function startReport(n, photo, replaces) {
  const s = spot(n); const old = replaces && byId(replaces);
  D = { n, photo, cat: s.ai, ai: s.ai, conf: s.conf, size: s.size, edited: false, landmark: '', replaces, step: 0, log: [], sizeHelp: false };
  if (old) { D.size = old.size; }
  D.loading = true; sfx.shutter(); go({ v: 'review' }); runAnalyze();
}
async function runAnalyze() {
  const t = token, d = D;
  for (let step = 1; step <= 4; step++) { await wait(step === 1 ? 900 : 1300); if (t !== token || D !== d || view().v !== 'review') return; d.step = step; render(); }
  await wait(500); if (t !== token || D !== d || view().v !== 'review') return;
  d.loading = false; render(); sfx.ding();
}
const locCard = (s, ready) => `<div class="card loc"><div class="rowc"><span class="tile soft">${I.pin}</span><span style="flex:1;min-width:0"><p class="t1">${ready ? 'GPS location' : 'Getting location'}</p><p class="t2">${ready ? `${esc(s.street)}, Bengaluru` : 'GPS is warming up in the background.'}</p></span>${ready ? '<button class="tag" data-a="realOnly">Adjust</button>' : '<span class="mini-spin"></span>'}</div>
  <p class="auto">${I.spark}<span>GEODHA auto-detects your location when you take a photo. You can adjust the pin if it is off.</span></p></div>`;
function vReview() {
  const s = spot(D.n), c = cat(D.cat), low = D.conf < 70 && !D.edited, busy = D.loading;
  const desc = D.cat === s.ai || D.cat === s.cat ? s.desc : GENERIC[D.cat];
  const steps = ['Uploading photo', 'Reading photo', 'Finding location', 'Preparing suggestions'];
  const think = `<div class="card think"><div class="th"><img src="${D.photo}" alt=""><div class="sweep"></div></div><div style="flex:1;min-width:0">
    <p class="t1">Reading photo <span class="live"><i></i>AI</span></p><p class="t2">${steps[Math.min(D.step, 3)]}…</p><div class="meter"><i></i></div></div></div>
    <ul class="steps">${steps.map((l, i) => `<li class="${D.step > i ? 'on' : ''}"><i>${D.step > i ? '✓' : i + 1}</i>${l}</li>`).join('')}</ul>`;
  const fields = `<div class="card"><div class="rowc" style="margin-bottom:10px"><span class="tile soft sm">${I.spark}</span><span style="flex:1;min-width:0"><p class="t1">${D.edited ? 'Selected details' : 'AI suggestion'}</p>
      <p class="t2" ${low ? 'style="color:#663C00;font-weight:700"' : ''}>${D.edited ? `Edited · AI said ${cat(D.ai).label}` : low ? 'Needs your verification. Tap to correct' : 'Tap to correct'}</p></span>${D.edited ? '' : `<span class="tag ${low ? 'o' : 'g'}">${D.conf}% sure</span>`}</div>
    <div class="chips">${CATS.map((x) => `<button class="chip ${x.id === D.cat ? 'sel' : ''}" data-a="cat" data-v="${x.id}"><span class="dot" style="background:${x.color}"></span>${x.label}</button>`).join('')}</div>
    <div class="sz"><span class="t1">Size <button class="qm" data-a="sizeHelp" aria-label="Explain size estimates">?</button></span><div class="sseg">${SIZES.map(([id, l]) => `<button class="${id === D.size ? 'sel' : ''}" data-a="size" data-v="${id}">${l}</button>`).join('')}</div></div>
    ${D.sizeHelp ? '<div class="more"><p><b>Small:</b> fits in one bag.</p><p><b>Medium:</b> a handcart load.</p><p><b>Large:</b> needs a truck.</p></div>' : ''}</div>
  <div class="fld"><span class="fl">Description</span><div class="desc">${esc(desc)}</div><p class="hint">${I.spark} Written by AI, edit if needed</p></div>
  <div class="fld"><span class="fl">Landmark (optional)${G.done.has('landmark') ? '' : ' <span class="tag o" style="margin-left:6px">+15 bonus</span>'}</span><input class="inp" id="lm" maxlength="60" placeholder="Nearby shop, junction, gate..." value="${esc(D.landmark)}"></div>`;
  return `${hdr('Review Details', false)}${locCard(s, !busy || D.step >= 3)}${busy ? think : fields}
  <div class="navb"><button class="btn w" data-a="cancel">✕ Cancel</button><button class="btn" data-a="submitReport" ${busy ? 'disabled' : ''}>${busy ? '<span class="mini-spin w"></span> Analyzing Photo' : `${I.check} Submit Report`}</button></div>`;
}
async function submitReport() {
  const s = spot(D.n), d = D; const lm = $('lm'); if (lm) d.landmark = lm.value.trim();
  const old = d.replaces && byId(d.replaces);
  G.seq++;
  const r = {
    id: 'GEO-' + (2400 + G.seq), n: d.n, cat: d.cat, ai: d.ai, conf: d.conf, size: d.size, photo: d.photo, landmark: d.landmark,
    desc: d.cat === s.ai || d.cat === s.cat ? s.desc : GENERIC[d.cat], day: day(), status: 'new', gba: null, history: [], replaces: d.replaces || null,
  };
  swap({ v: 'posting' });
  await wait(1100); if (view().v !== 'posting') return;
  if (old) { old.status = 'replaced'; old.run = -1; }
  G.reports.push(r); D = null;
  const first = G.reports.filter((x) => x.n === r.n).length === 1;
  if (isCard(r.n)) complete('card'); else if (first) addPts(10, 'Report submitted');
  if (r.landmark && r.landmark.length >= 3) complete('landmark');
  if (d.edited && r.cat === s.cat && s.ai !== s.cat) complete('ai');
  if (old && old.status === 'replaced' && old.gba && old.gba.rejected) complete('again');
  if (count(() => true) === 5) complete('report');
  if (count(() => true) === 5 && !G.docNoted) { G.docNoted = true; later(() => notify({ from: 'GEODHA', title: 'Ward report unlocked', body: 'All 5 spots are reported. Create a documentation report from the Account tab.', open: () => tab('account') }), 2500); }
  FOLD = {}; swap({ v: 'submitted', id: r.id }); refresh();
}
const vPosting = () => `${hdr('Submit Report', false)}<div class="spin"></div><p class="center t1">Submitting…</p><div class="api"><span class="m">POST</span> /v1/reports <span class="d">→</span> 201 Created</div>`;
let FOLD = {};
function vSubmitted(v) {
  const r = byId(v.id), c = cat(r.cat), s = spot(r.n), why = THINK.find((t) => t[0] === r.cat);
  const fold = (k, title, sum, body) => `<div class="fold ${FOLD[k] ? 'on' : ''}"><button class="fh" data-a="fold" data-v="${k}" aria-expanded="${!!FOLD[k]}"><b>${title}</b><span class="sum">${sum}</span><span class="chev">${I.chev}</span></button>${FOLD[k] ? `<div class="in">${body}</div>` : ''}</div>`;
  const main = r.status === 'new'
    ? `<div class="card prim"><div class="ph1"><span class="tile" style="background:#2563eb">${I.gov}</span><span><p class="t1">Send it to GBA now</p><p class="t2">Make it an official complaint, so the ward office has to respond.</p></span></div>
      <button class="btn b big" data-a="sahaaya" data-v="${r.id}">${I.gov} Submit to GBA Sahaaya</button></div>`
    : `<div class="sah"><div class="h">GBA Sahaaya</div><p class="t1" style="margin-top:4px">${r.gba ? `Complaint filed · ID ${r.gba.id}` : 'Complaint sent'}</p><p class="t2">GBA updates arrive as notifications.</p></div>`;
  return `<div class="hdr"><h2>Report submitted</h2><button class="bk" data-a="cancel" aria-label="Close">✕</button></div>
  <div class="ok"><span class="c">${I.check}</span><span>Report submitted. Thanks for your contribution and support!</span></div>
  ${main}
  ${fold('det', 'Report details', `${c.label} · ${esc(s.street)}`, `<div class="card"><div class="kv"><span>Category</span><span><span class="dot" style="background:${c.color}"></span> ${c.label}</span></div><div class="kv"><span>Size</span><span>${esc(SIZES.find((x) => x[0] === r.size)[1])}</span></div>
  <div class="kv"><span>AI Summary</span><span>${esc(r.desc)}</span></div><div class="kv"><span>Location</span><span>${esc(s.street)}${r.landmark ? ', near ' + esc(r.landmark) : ''}</span></div>
  <div class="links"><button class="tag" data-a="realOnly">${I.map} Map</button><button class="tag" data-a="photoR" data-v="${r.id}">${I.cards} Photo</button></div></div>`)}
  ${fold('more', 'More you can do', 'Why it happens, your rights, getting help', `${why ? `<button class="card tap rowc why" data-a="thinkAbout" data-v="${r.cat}"><span class="tile" style="background:#F7A23B;color:#18231C">?</span><span><p class="t1">Why does this keep happening?</p><p class="t2">${esc(why[1])}</p></span><span class="chev">${I.chev}</span></button>` : ''}
  ${rightsCard()}
  <div class="card act"><span class="tile" style="background:#2563eb">${I.phone}</span><span style="flex:1"><p class="t1">Closed but not cleaned?</p><p class="t2">Call GBA 1533 to escalate and get your ward marshal's contact.</p></span></div>
  ${actionCard('#7c3aed', I.people, 'Stuck? Get Help For Escalating Issues', 'Broseph volunteers can help escalate ignored complaints.', 'Visit broseph.in', 'broseph', '')}
  ${actionCard('#16a34a', I.leaf, 'Segregation guide', '4 stream rules &amp; hard to recycle disposal options.', 'Open guide', 'seg', '')}`)}
  <button class="btn w" data-a="myReports">Go to My Reports</button>`;
}
const actionCard = (col, ic, t, s, b, a, v) => `<div class="card act"><span class="tile" style="background:${col}">${ic}</span><span style="flex:1"><p class="t1">${t}</p><p class="t2">${s}</p><button class="btn sm" style="background:${col}" data-a="${a}" data-v="${v}">${b}</button></span></div>`;
let rightsOpen = false, segOpen = false;
function rightsCard() {
  return `<div class="card act"><span class="tile" style="background:#dc2626">${I.scale}</span><span style="flex:1"><p class="t1">Know Your Rights</p><p class="t2">Rules, fines, and legal routes for dumping or burning.</p>
  ${rightsOpen ? `<div class="more"><p><b>Solid Waste Management Rules 2026:</b> every household and shop must segregate waste and hand it to the collector.</p><p><b>Open dumping:</b> GBA can fine up to ₹25,000.</p><p><b>Burning waste:</b> it is banned, and KSPCB can fine you for it.</p><p><b>If nobody acts:</b> escalate on GBA 1533 or iPGRS Janaspandana.</p></div>` : `<button class="btn sm" style="background:#dc2626" data-a="rights">Read the rules</button>`}</span></div>`;
}

// ---------- GBA Sahaaya: connect account, file, follow ----------
function sahaaya(id) {
  const r = byId(id); if (!r) return;
  if (r.status !== 'new' && r.status !== 'closed' && r.status !== 'rejected') return go({ v: 'detail', id });
  if (!G.gba) G.gba = '98•••••210';
  file(r);
}
function vConnect(v) {
  const top = hdr('Connect My GBA Account');
  if (v.step === 'phone') return `${top}<div class="card"><p class="t1">Verify your phone number</p><p class="t2" style="margin-bottom:12px">Enter the mobile number to be used for submitting reports to GBA / NammaBengaluru on your behalf.</p>
    <input class="inp" id="phn" inputmode="numeric" maxlength="10" placeholder="Phone number (10 digits)" value="${esc(v.phone)}">
    <button class="btn b" data-a="sendOtp">Send OTP</button><button class="btn w sm" data-a="demoNum">Use a demo number</button></div>`;
  if (v.step === 'otp') return `${top}<div class="card"><p class="t1">Enter OTP</p><p class="t2" style="margin-bottom:12px">OTP sent to ${esc(v.phone)}</p>
    <input class="inp otp" id="otp" inputmode="numeric" maxlength="6" placeholder="6-digit code" value="${esc(v.otp)}">
    <button class="btn b" data-a="verify" ${v.otp.length === 6 ? '' : ''}>Verify</button><button class="btn w sm" data-a="resend">Resend OTP</button></div>`;
  if (v.step === 'verifying') return `${top}<div class="spin"></div><p class="center t1">Verifying...</p><div class="api"><span class="m">POST</span> /v1/sahaaya/verify-otp <span class="d">→</span> 200</div>`;
  return `${top}<div class="ok"><span class="c">${I.check}</span><span>Connected! Your GBA account is linked.</span></div><div class="spin"></div><p class="center t2">Submitting complaint...</p>`;
}
function vFiling(v) {
  const r = byId(v.id), c = cat(r.cat);
  if (!v.done) return `${hdr('Submit to GBA', false)}<div class="spin"></div><p class="center t1">Submitting complaint...</p>
    <div class="api"><span class="m">POST</span> /v1/sahaaya/complaints\n<span class="d">{ category: "${r.cat}", ward: 112, photo: "${r.id}.jpg" }</span>${v.line ? '\n' + v.line : ''}</div>`;
  return `${hdr('Official complaint filed', false)}<div class="ok"><span class="c">${I.check}</span><span>Official complaint filed! ID: ${r.gba.id}</span></div>
    <div class="card"><div class="kv"><span>Sent to</span><span>${esc(c.dept)}</span></div><div class="kv"><span>Complaint</span><span>#${r.gba.id}</span></div><div class="kv"><span>Status</span><span>Registered</span></div></div>
    <p class="t2" style="margin:0 2px 4px">GBA updates arrive as notifications. Keep walking and reporting while you wait.</p>
    <button class="btn" data-a="open" data-v="${r.id}">Track this complaint</button><button class="btn w" data-a="closeAll">Report the next spot</button>`;
}
async function file(r) {
  const t = token;
  go({ v: 'filing', id: r.id });
  await wait(1300); if (t !== token) return;
  const id = gid(); const prev = r.gba; const attempt = prev ? prev.attempts + 1 : 1;
  if (prev) r.history.push({ id: prev.id, how: prev.rejected ? 'Rejected' : 'Closed', remarks: prev.remarks });
  r.gba = { id, attempts: attempt, remarks: '' }; r.status = 'filed'; r.noResp = false; r.fake = false; r.unfixed = false; r.esc = false; r.filedDay = day();
  const v = view(); if (v.v === 'filing' && v.id === r.id) { v.line = `<span class="d">→</span> 201 · complaint #${id}`; render(); }
  await wait(700); if (t !== token) return;
  const v2 = view(); if (v2.v === 'filing' && v2.id === r.id) { v2.done = true; render(true); }
  sfx.whoosh(); if (!isCard(r.n)) W.flyReport(r.n);
  if (!isCard(r.n) && attempt === 1 && G.reports.filter((x) => x.n === r.n && x.gba).length === 1) addPts(10, 'Complaint filed');
  if (count((x) => x.gba) === 5) complete('file');
  schedule(r, plan(r)); refresh();
}
function plan(r) {
  if (r.n === 3 && r.cat !== 'construction_debris') return 'reject';
  // Spot 2 is closed without being cleaned. A plain resubmit gets the same fake closure once more, so 1533 can still be tried.
  if (r.gba.attempts === 1 && r.n === 2 && !r.replaces) return 'fake';
  // The mega dump: the first complaint only clears part of the pile, so the visitor resubmits it.
  if (r.gba.attempts === 1 && r.n === 4 && !r.replaces) return 'partial';
  return 'clean';
}
function schedule(r, kind) {
  const k = r.run = (r.run > 0 ? r.run : 0) + 1; const ok = () => r.run === k && G.reports.includes(r);
  const s = spot(r.n), c = cat(r.cat), open = () => home('account', { v: 'detail', id: r.id });
  if (kind === 'clean' || kind === 'esc' || kind === 'partial') {
    later(() => { if (!ok() || r.status !== 'filed') return; r.status = 'progress'; notify({ from: 'GEODHA', title: 'GBA/BBMP complaint in progress', body: `#${r.gba.id} ${c.label} at ${s.name}: the GBA/BBMP ward team is on it.`, open }); refresh(); }, kind === 'esc' ? 3500 : 5500);
    later(async () => {
      if (!ok()) return; if (isCard(r.n)) r.cleaned = true; else if (W.isDirty(r.n)) { sfx.truck(); await W.truckClean(r.n, kind === 'partial'); }
      if (!ok() || (r.status !== 'filed' && r.status !== 'progress')) return;
      const priv = r.n === 5;
      r.status = 'closed'; if (kind === 'partial') r.fake = true; r.gba.remarks = priv ? PRIVATE : REMARKS[r.cat] || 'Work completed.'; r.closedDay = day();
      notify({ from: 'GEODHA', title: 'GBA/BBMP closed your complaint', body: priv ? `#${r.gba.id} at ${s.name}: "This is a private property." Open it to read the GBA/BBMP remarks.` : `#${r.gba.id} at ${s.name}. Is it really clean? Take a cleanup photo to confirm.`, open }); refresh();
    }, kind === 'esc' ? 6000 : 8500);
  } else if (kind === 'fake') {
    later(() => {
      if (!ok() || (r.status !== 'filed' && r.status !== 'progress')) return;
      r.status = 'closed'; r.fake = true; r.gba.remarks = 'Work completed.'; r.closedDay = day();
      notify({ from: 'GEODHA', title: r.gba.attempts > 1 ? 'GBA/BBMP closed your complaint again' : 'GBA/BBMP closed your complaint', body: r.gba.attempts > 1 ? `#${r.gba.id} at ${s.name}: "Work completed." If it is still dirty, call 1533 to escalate.` : `#${r.gba.id} at ${s.name}: "Work completed." Go and check it.`, open }); refresh();
    }, 9000);
  } else if (kind === 'silent') {
    later(() => { if (!ok() || r.status !== 'filed') return; r.noResp = true; notify({ from: 'GEODHA', title: 'No reply from GBA yet', body: `Your complaint about ${s.name} has had no update for 3 days. Open it to escalate.`, open }); refresh(); }, 15000);
  } else if (kind === 'reject') {
    later(() => {
      if (!ok() || r.status !== 'filed') return;
      r.status = 'rejected'; r.gba.rejected = true; r.gba.remarks = 'We are clearing garbage daily. This is debris pertaining to the engineering department. Please file another complaint.';
      notify({ from: 'GEODHA', title: 'GBA/BBMP rejected your complaint', body: `#${r.gba.id} at ${s.name} was rejected. Open it to see why.`, open }); refresh();
    }, 6500);
  }
}

// ---------- Report detail ----------
function vDetail(v) {
  const r = byId(v.id); if (!r) return hdr('Report');
  const s = spot(r.n), c = cat(r.cat), age = ageOf(r);
  const ask = ['filed', 'progress', 'closed'].includes(r.status) && age >= 2 && !r.unfixed;
  return `${hdr(`${c.label} Report`)}
  ${r.status === 'resolved' ? `<div class="cmp"><div><img src="${r.photo}" alt=""><span>Before</span></div><div><img src="${r.after}" alt=""><span>After</span></div></div>` : `<div class="ph"><img src="${r.photo}" alt=""></div>`}
  ${sahaayaBlock(r)}
  ${ask ? followAsk(r, age) : ''}
  ${(r.status === 'closed' && r.unfixed && !r.esc && r.n !== 4) || (r.noResp && (r.status === 'filed' || r.status === 'progress')) ? `<div class="card act"><span class="tile" style="background:#2563eb">${I.phone}</span><span style="flex:1"><p class="t1">Escalate via GBA 1533</p><p class="t2">${r.unfixed ? 'GBA closed it, but the spot is not clean.' : 'No response from officials?'} Call GBA 1533 to escalate and get your ward marshal contact.</p><button class="btn sm b" data-a="call" data-v="${r.id}">Call 1533</button></span></div>
    ${actionCard('#7c3aed', I.people, 'Stuck? Get Help For Escalating Issues', 'Broseph volunteers can help escalate ignored complaints.', 'Visit broseph.in', 'broseph', '')}` : ''}
  <div class="card"><p class="lbl"><span>Details</span><span class="tag">Day ${r.day}</span></p>
    <div class="kv"><span>Category</span><span><span class="dot" style="background:${c.color}"></span> ${c.label}</span></div>
    <div class="kv"><span>Size</span><span>${SIZES.find((x) => x[0] === r.size)[1]}</span></div>
    <div class="kv"><span>Location</span><span>${esc(s.street)}${r.landmark ? ', near ' + esc(r.landmark) : ''}</span></div>
    <div class="kv"><span>Report ID</span><span>${r.id}</span></div>
    <div class="kv"><span>Description</span><span>${esc(r.desc)}</span></div></div>
  ${['filed', 'progress', 'closed'].includes(r.status) ? `<button class="btn" data-a="cleanup" data-v="${r.id}">${I.cam} Take cleanup photo</button>` : ''}
  ${r.status !== 'replaced' ? `<button class="btn w" data-a="shareR" data-v="${r.id}">${I.share} Share</button>` : ''}`;
}
function sahaayaBlock(r) {
  const g = r.gba, past = r.history.length ? `<p class="t2" style="margin-top:6px">${r.history.length} earlier attempt${r.history.length > 1 ? 's' : ''}: ${r.history.map((h) => `#${h.id} ${h.how.toLowerCase()}`).join(', ')}</p>` : '';
  if (r.status === 'replaced') return `<div class="sah"><div class="h">GBA Sahaaya</div><p class="t2">You filed a new report for this spot after GBA rejected this one.</p></div>`;
  if (r.status === 'new') return `<div class="sah warn"><div class="h">GBA Sahaaya <span class="tag o">Not sent to GBA</span></div><p class="t2" style="margin-top:4px">This report hasn't been sent to GBA.</p><button class="btn b sm" data-a="sahaaya" data-v="${r.id}">Submit to GBA</button></div>`;
  if (r.status === 'filed' || r.status === 'progress') return `<div class="sah"><div class="h">GBA Sahaaya</div><p class="t1" style="margin-top:4px">Complaint filed · ID ${g.id}</p><p class="t2">Status: ${r.status === 'filed' ? 'Registered' : 'In progress'}${r.esc ? ' · escalated to ward marshal' : ''}</p>${past}</div>`;
  if (r.status === 'closed') return `<div class="sah warn"><div class="h">GBA Sahaaya</div><p class="t1" style="margin-top:4px">Complaint closed · ID ${g.id}</p><div class="rem"><b>GBA remarks</b>${esc(g.remarks)}</div>${g.remarks === PRIVATE ? '<p class="t2" style="margin-top:8px">GBA says it will clean up this time, but keeping a private plot clean is the owner\'s job.</p>' : ''}<p class="t2" style="margin-top:8px">Go and check the spot. If it is clean, take a cleanup photo. ${fixHint(r)}</p>${fixBtns(r, 'call1533', ' sm')}${past}</div>`;
  if (r.status === 'rejected') return `<div class="sah bad"><div class="h">GBA Sahaaya <span class="tag r">Rejected</span></div><p class="t1" style="margin-top:4px">GBA rejected this complaint.</p><div class="rem"><b>GBA remarks</b>${esc(g.remarks)}</div>${r.n === 3 ? '<p class="t2" style="margin-top:8px"><b>Tip:</b> report it again under <b>Debris</b>, so it goes to the engineering department.</p>' : ''}<button class="btn sm" data-a="again" data-v="${r.id}">Report again</button>${past}</div>`;
  return `<div class="sah good"><div class="h">${I.check} Sahaaya resolved</div><p class="t2" style="margin-top:4px">Government cleanup confirmed by a citizen with a verified cleanup photo.</p><p class="t2">Complaint #${g.id} · cleared by ${esc(r.who || 'GBA / Government')}</p>${past}</div>`;
}
const followAsk = (r, age) => `<div class="ask"><p class="q">${age} days old. Is this issue still there?</p><div class="row2"><button class="btn y sm" data-a="still" data-v="${r.id}">Yes, still there</button><button class="btn w sm" data-a="gone" data-v="${r.id}">No, resolved</button></div></div>`;
// Spot 2 (closed but never cleaned) is escalated on 1533; spot 4 (the mega dump, partly cleared) is resubmitted.
function fixHint(r) { return r.n === 2 ? 'If not, call 1533 to escalate.' : r.n === 4 ? 'If not, resubmit it.' : 'If not, call 1533 to escalate or resubmit it.'; }
function fixBtns(r, callAct, sm) {
  const call = `<button class="btn b${sm}" data-a="${callAct}" data-v="${r.id}">${I.phone} Call GBA 1533${sm ? '' : ' to escalate'}</button>`;
  const re = `<button class="btn w${sm}" data-a="resubmit" data-v="${r.id}"${sm && r.n !== 4 ? ' style="margin-top:8px"' : ''}>Resubmit${sm ? '' : ' to GBA'}</button>`;
  return r.n === 2 ? call : r.n === 4 ? re : call + re;
}
function unfixed(r) { r.unfixed = true; if (r.fake) complete('fake'); }
function still(r) {
  if (!dirty(r)) { sfx.buzz(); return toast(isCard(r.n) ? 'GBA has cleaned it. Take a cleanup photo instead.' : 'Walk over and look: the garbage is gone now'); }
  complete('follow');
  if (r.status === 'closed') { unfixed(r); toast(r.n === 4 ? 'Noted. Resubmit it so GBA clears the rest.' : r.n === 2 ? 'Noted. Call 1533 to escalate it.' : 'Noted. Call 1533 to escalate, or resubmit it.'); return render(); }
  toast('Noted. GBA is still working on it.');
}
function gone(r) {
  if (dirty(r)) { sfx.buzz(); return toast(isCard(r.n) ? 'GBA has not cleaned it yet. Wait for its update.' : 'Walk over and look first: the garbage is still there'); }
  complete('follow'); go({ v: 'clean', id: r.id });
}

// ---------- Escalation call to 1533 ----------
const CALL = (r) => [
  'GBA helpline 1533. How can I help you?',
  r.status === 'closed' ? `You: Complaint #${r.gba.id} about ${cat(r.cat).label.toLowerCase()} at ${spot(r.n).name} was closed as done, but the garbage is still there.` : `You: Complaint #${r.gba.id} about ${cat(r.cat).label.toLowerCase()} at ${spot(r.n).name} has had no reply for 3 days.`,
  'Noted. I have escalated it to your ward marshal and the zonal officer.',
  'You will get an update from the ward team soon.',
];
function vCall(v) {
  const r = byId(v.id), lines = CALL(r).slice(0, v.k || 0);
  return { full: `<div class="call"><div class="av2">1533</div><b style="font-size:22px">GBA Helpline</b><span style="opacity:.8">${v.k >= 4 ? 'Call ended soon' : 'Connected'}</span>
    <div class="lines">${lines.map((l) => `<p>${esc(l)}</p>`).join('')}</div><button class="end" data-a="endCall" data-v="${r.id}" aria-label="End call">End</button></div>` };
}
async function runCall(id) {
  const t = token; sfx.ring();
  for (let k = 1; k <= 4; k++) { await wait(k === 1 ? 1300 : 1500); const v = view(); if (t !== token || v.v !== 'call' || v.id !== id) return; v.k = k; render(); }
}
async function escRefile(r) { r.unfixed = false; await file(r); if (r.status === 'filed') { r.esc = true; schedule(r, 'esc'); refresh(); } }
function endCall(id) {
  const r = byId(id), v = view();
  back();
  if ((v.k || 0) >= 3 && r && !r.esc && r.status === 'closed' && r.unfixed) {
    complete('esc'); escRefile(r);
  } else if ((v.k || 0) >= 3 && r && !r.esc && (r.status === 'filed' || r.status === 'progress')) {
    r.esc = true; r.noResp = false; complete('esc'); schedule(r, 'esc'); render();
  } else if (r && !r.esc) toast('Stay on the call until it is escalated');
}

// ---------- Cleanup photo and verification ----------
function vClean(v) {
  return `${hdr('Take cleanup photo')}<div class="surface" id="vfslot" data-a="shootClean" data-v="${v.id}" role="button" aria-label="Take cleanup photo"><div id="capOv"></div></div>
  <div class="card"><p class="t2">The app checks that your new photo is near the original report and compares the two photos.</p></div>
  <button class="btn w" data-a="realOnly">Choose from gallery</button>`;
}
function vCleanForm(v) {
  const r = byId(v.id);
  return `${hdr('Confirm cleanup')}<div class="cmp"><div><img src="${r.photo}" alt=""><span>Original</span></div><div><img src="${v.photo}" alt=""><span>Now</span></div></div>
  <div class="card"><p class="lbl"><span>Who cleared this up?</span></p><div class="opts">${['GBA / Government', 'Volunteers / an org', 'Not sure'].map((o) => `<button class="${v.who === o ? 'sel' : ''}" data-a="who" data-v="${o}"><i></i>${o}</button>`).join('')}</div></div>
  <div class="card"><p class="lbl"><span>What happened? (optional)</span></p><input class="inp" id="note" maxlength="80" placeholder="The truck came this morning"></div>
  <button class="btn" data-a="verifyClean" ${v.who ? '' : 'disabled'}>Submit &amp; verify</button>`;
}
const vVerifying = () => `${hdr('Verifying', false)}<div class="spin"></div><p class="center t1">Uploading and comparing cleanup photos…</p><div class="api"><span class="m">POST</span> /v1/reports/cleanup <span class="d">→</span> 200\n<span class="m">POST</span> /v1/ai/compare <span class="d">…</span></div>`;
function vCleanFail(v) {
  const r = byId(v.id);
  return `${hdr('Not clean yet')}<div class="sah bad"><div class="h">The garbage is still in your new photo</div><p class="t2" style="margin-top:4px">${r.status === 'closed' ? (r.n === 4 ? 'GBA closed this complaint, but only part of the garbage was cleared. Resubmit it so GBA finishes the job.' : r.n === 2 ? 'GBA closed this complaint, but the spot is not clean. Call 1533 to escalate it.' : 'GBA closed this complaint, but the spot is not clean. Call 1533 to escalate it, or send it back to GBA.') : 'GBA is still working on this complaint. Check again later.'}</p></div>
  <div class="cmp"><div><img src="${r.photo}" alt=""><span>Original</span></div><div><img src="${v.photo}" alt=""><span>Now</span></div></div>
  ${r.status === 'closed' ? fixBtns(r, 'call', '') : ''}<button class="btn w" data-a="open" data-v="${r.id}">Back to report</button>`;
}
async function verifyClean() {
  const v = view(), r = byId(v.id), t = token; const nt = $('note'); r.note = nt ? nt.value.trim() : '';
  swap({ v: 'verifying', id: r.id }); await wait(3200); if (t !== token || view().v !== 'verifying') return;
  if (dirty(r)) { sfx.buzz(); if (r.status === 'closed') unfixed(r); return swap({ v: 'cleanFail', id: r.id, photo: v.photo }); }
  r.status = 'resolved'; r.after = v.photo; r.who = v.who; r.run = -1;
  if (r.neighbour) complete('neigh');
  if (isCard(r.n)) { confetti(20); sfx.win(); toast('Cleanup verified'); } else { addPts(15, 'Cleanup verified'); W.bloom(r.n); confetti(30); sfx.win(); }
  swap({ v: 'detail', id: r.id }); refresh();
  if (count((x) => x.status === 'resolved') === 5) { complete('verify'); W.finale(); }
}

// ---------- Sharing (a share sheet, nothing leaves the page) ----------
function shareSheet(kind, id) {
  const r = id && byId(id);
  const prev = kind === 'doc' ? `<div class="preview"><span class="tile" style="background:#16864F">${I.doc}</span><span><b>Ward cleanliness report</b><br><span class="t2">5 spots · ${count((x) => x.status === 'resolved')} cleaned</span></span></div>`
    : `<div class="preview"><img src="${r.photo}" alt=""><span><b>${cat(r.cat).label} at ${esc(spot(r.n).street)}</b><br><span class="t2">Reported on GEODHA · ${r.gba ? 'GBA #' + r.gba.id : 'not filed yet'}</span></span></div>`;
  SHEET = `<div class="grab"></div><p class="t1">Share</p>${prev}<div class="shares">
    ${[['WhatsApp', '#25D366', 'W'], ['Instagram', 'linear-gradient(45deg,#f58529,#dd2a7b,#8134af)', 'IG'], ['Email', '#2863A7', '@'], ['Copy link', '#18231C', '⧉']].map(([l, bg, g]) => `<button data-a="doShare" data-v="${kind}|${id || ''}|${l}"><i style="background:${bg}">${g}</i>${l}</button>`).join('')}</div>
    <button class="btn w sm" data-a="sheetX">Cancel</button>`;
  render();
}
function doShare(v) {
  const [kind, , where] = v.split('|'); SHEET = null; render();
  toast(where === 'Copy link' ? 'Link copied' : `Shared on ${where}`); sfx.whoosh();
  complete(kind === 'doc' ? 'docShare' : 'share');
}

// ---------- Map tab ----------
let mapSel = 0, mapList = false;
const mx = (x) => ((x + 12) * 10).toFixed(1);
function vMap() {
  const p = W.pos(); const col = { todo: '#FFCC00', sent: '#9CC2EE', closed: '#F7A23B', done: '#16864F' };
  const pins = ALL.map((s) => { const k = markerFor(s.n); return `<g class="pin" data-a="pin" data-v="${s.n}"><circle cx="${mx(s.pos[0])}" cy="${mx(s.pos[1])}" r="${mapSel === s.n ? 13 : 11}" fill="${col[k]}" stroke="#18231C" stroke-width="3"/><text x="${mx(s.pos[0])}" y="${(+mx(s.pos[1]) + 4.5).toFixed(1)}" text-anchor="middle" font-weight="800" font-size="13" fill="${k === 'done' ? '#fff' : '#18231C'}">${k === 'done' ? '✓' : s.n}</text></g>`; }).join('');
  const sel = mapSel && ALL[mapSel - 1], r = mapSel && active(mapSel);
  const list = ALL.map((s) => { const a = active(s.n); return `<button class="card tap rowc" data-a="pin" data-v="${s.n}"><span class="tile" style="background:${cat(s.cat).color}">${s.n}</span><span style="flex:1"><p class="t1">${esc(s.name)}</p><p class="t2">${esc(s.street)}</p></span>${a ? statusTag(a) : '<span class="tag">Not reported</span>'}</button>`; }).join('');
  return `${hdr(mapList ? 'Reports List' : 'Community Map', false, 'h1')}
  <div class="seg"><button class="${mapList ? '' : 'on'}" data-a="mapMode" data-v="0">Community Map</button><button class="${mapList ? 'on' : ''}" data-a="mapMode" data-v="1">Reports List</button></div>
  ${mapList ? list : `<div class="map"><svg viewBox="0 0 240 240" role="img" aria-label="Map of the street">
    <rect x="102" y="0" width="36" height="240" fill="#5E6672"/><rect x="0" y="122" width="240" height="36" fill="#5E6672"/>
    <rect x="-6" y="56" width="0" height="0"/><rect x="31" y="22" width="86" height="0" fill="none"/>
    <rect x="160" y="18" width="60" height="40" fill="#F5F5F0" stroke="#18231C" stroke-width="2"/><text x="190" y="42" text-anchor="middle" font-size="9" font-weight="800" fill="#16864F">WARD OFFICE</text>
    <rect x="34" y="174" width="86" height="64" fill="#7DC05A"/><text x="77" y="232" text-anchor="middle" font-size="9" font-weight="800" fill="#18231C">PARK</text>
    <rect x="40" y="18" width="44" height="40" fill="#F2C14E" stroke="#18231C" stroke-width="2"/><rect x="143" y="88" width="34" height="2" fill="#18231C"/>
    ${pins}<circle cx="${mx(p.x)}" cy="${mx(p.z)}" r="7" fill="#1E74E3" stroke="#fff" stroke-width="3"/><text x="${mx(p.x)}" y="${(+mx(p.z) - 11).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="800" fill="#18231C">You</text></svg></div>
    <p class="t2" style="margin:-4px 2px 12px">Yellow: not reported · Blue: filed · Orange: closed by GBA · Green: verified clean</p>`}
  ${sel ? `<div class="card"><p class="t1">Spot ${sel.n}: ${esc(sel.name)}</p><p class="t2">${esc(sel.street)} · ${r ? statusTag(r) : 'Not reported yet'}</p>
    <div class="row2"><button class="btn sm" data-a="walk" data-v="${sel.n}">Walk here</button>${r ? `<button class="btn w sm" data-a="open" data-v="${r.id}">Open report</button>` : ''}</div></div>` : ''}`;
}

// ---------- Blog tab ----------
const POSTS = [
  ['#C93333', 'Why burning waste hurts everyone', 'Smoke from burning plastic carries harmful chemicals into the air your street breathes.'],
  ['#16864F', 'The 4 streams of segregation', 'Wet, dry, sanitary and special care waste each go out separately.'],
  ['#2863A7', 'How a complaint gets fixed', 'Report, file on Sahaaya, follow up, then confirm the cleanup with a photo.'],
];
// Quick questions per kind of waste, short to read, each pointing to the GEODHA stall.
const THINK = [
  ['open_dump', 'Why does one spot keep getting garbage?', ['The van misses some houses', 'It already looks like a dump', 'Nobody is watching'], 'Usually all three. A dirty spot invites more garbage.'],
  ['construction_debris', 'Who should clear building debris?', ['The builder or owner', 'GBA garbage team', 'Anyone with a truck'], 'The builder or owner. GBA sends it to its engineering side.'],
  ['open_burning', 'Why do people burn waste?', ['To get rid of it fast', 'Collection does not reach them', 'They do not know it is harmful'], 'All three. The smoke is toxic, and burning waste is banned.'],
  ['plant_waste', 'What is best for garden waste?', ['Compost it', 'Burn it', 'Leave it by the road'], 'Compost it. Dry leaves make good manure.'],
  ['littering', 'Why does litter keep piling up?', ['Nobody segregates waste', 'It is already dirty', 'One wrapper feels harmless'], 'All three. Dirt attracts more dirt.'],
];
const vBlog = () => {
  const open = G.thinkOpen;
  const qs = THINK.slice().sort((a, b) => (b[0] === open) - (a[0] === open)).map(([cid, q, opts, ans]) => {
    const pick = G.think[cid], c = cat(cid);
    return `<div class="card qz ${cid === open ? 'hl2' : ''}" id="qz-${cid}"><p class="lbl"><span><span class="dot" style="background:${c.color}"></span> ${c.label}</span></p>
      <p class="t1">${esc(q)}</p>
      <div class="qo">${opts.map((o, i) => `<button class="${pick === i ? 'sel' : ''}" data-a="think" data-v="${cid}:${i}">${esc(o)}</button>`).join('')}</div>
      ${pick != null ? `<div class="ans"><p>${esc(ans)}</p><p class="stall">${I.people}<span>Want to know more? Ask us at the GEODHA stall.</span></p></div>` : ''}</div>`;
  }).join('');
  return `${hdr('Blog', false, 'h1')}
  <div class="card ask2"><span class="tile" style="background:#18231C">${I.people}</span><span><p class="t1">Curious about a problem?</p><p class="t2">Talk to the GEODHA team at the stall.</p></span></div>
  <p class="lbl"><span>Quick questions</span></p>${qs}
  <p class="lbl"><span>Read more</span></p>
  ${POSTS.map(([c, t, s]) => `<button class="card tap blog" data-a="realOnly"><div class="im" style="background:${c};color:#fff">${I.book}</div><div class="tx"><p class="t1">${t}</p><p class="t2">${s}</p></div></button>`).join('')}`;
};


// ---------- Account tab ----------
function vAccount() {
  const rep = count(() => true), filed = count((x) => x.gba), clean = count((x) => x.status === 'resolved');
  const mine = [...G.reports].reverse();
  return `${hdr('Account', false, 'h1')}
  <div class="card prof"><span class="av">You</span><span style="flex:1"><p class="t1">SolveCon visitor</p><p class="t2">${G.gba ? `GBA account linked · ${esc(G.gba)}` : 'GBA account not connected'}</p></span></div>
  <div class="stat"><div><b>${rep}</b>Reported</div><div><b>${filed}</b>Filed on GBA</div><div><b>${clean}</b>Verified clean</div></div>
  <div class="card act"><span class="tile" style="background:#16864F">${rep === 5 ? I.doc : I.lock}</span><span style="flex:1"><p class="t1">Ward documentation report</p>
    <p class="t2">${rep === 5 ? 'A one-page report of every spot, its complaint and its status. Share it with your ward office or neighbours.' : `Report all 5 spots to unlock (${rep}/5).`}</p>
    ${rep === 5 ? `<button class="btn sm" data-a="${G.docMade ? 'openDoc' : 'makeDoc'}">${G.docMade ? 'Open report' : 'Create documentation report'}</button>` : ''}</span></div>
  <p class="lbl"><span>My Reports</span></p>
  <div class="flt"><span class="tag k">Filter</span><span class="tag">Sort: newest</span><span>${mine.length} of ${mine.length} reports</span></div>
  ${mine.length ? mine.map(repCard).join('') : '<div class="card flat"><p class="t2">No reports yet. Walk up to a yellow marker and use the Report tab.</p></div>'}`;
}
function repCard(r) {
  const c = cat(r.cat), age = ageOf(r), ask = ['filed', 'progress', 'closed'].includes(r.status) && age >= 2;
  return `<div class="card rep" style="${r.status === 'replaced' ? 'opacity:.6' : ''}"><button class="top" data-a="open" data-v="${r.id}" style="border:0;background:none;padding:0;text-align:left;width:100%">
    <img src="${r.photo}" alt=""><span style="flex:1"><p class="t1">${c.label} Report</p><p class="t2">${esc(spot(r.n).street)} · ${r.neighbour ? 'Reported by a neighbour' : `Day ${r.day}`}</p><span class="st">${statusTag(r)}${r.gba ? `<span class="tag">#${r.gba.id}</span>` : ''}</span></span></button>
    ${ask ? followAsk(r, age) : ''}${r.status === 'new' ? `<button class="btn b sm" data-a="sahaaya" data-v="${r.id}">Submit to GBA</button>` : ''}</div>`;
}
const vDocBuild = () => `${hdr('Ward report', false)}<div class="spin"></div><p class="center t1">Building your report…</p><div class="api"><span class="m">POST</span> /v1/reports/ward-summary <span class="d">→</span> 200 · 1 page</div>`;
function vDoc() {
  const d = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const rows = SPOTS.map((s) => { const r = active(s.n); return `<div class="ln">${r ? `<img src="${r.status === 'resolved' ? r.after : r.photo}" alt="">` : ''}<span style="flex:1"><b>${s.n}. ${esc(s.name)}</b><small>${esc(s.street)} · ${r ? cat(r.cat).label : ''}${r && r.gba ? ' · GBA #' + r.gba.id : ''}</small><span style="display:block;margin-top:4px">${r ? statusTag(r) : ''}</span></span></div>`; }).join('');
  return `${hdr('Ward report')}<div class="doc"><p class="kick" style="color:#16864F">GEODHA documentation report</p><h3>Cleanliness report: 5th Cross Road area</h3><p class="t2">${d} · prepared by a resident</p>
    <div class="stat" style="margin:10px 0 4px"><div><b>${count(() => true)}</b>Reported</div><div><b>${count((x) => x.gba)}</b>Filed</div><div><b>${count((x) => x.status === 'resolved')}</b>Clean</div></div>${rows}</div>
    <button class="btn" data-a="shareDoc">${I.share} Share report</button><button class="btn w" data-a="dl">${I.down} Download PDF</button>`;
}

// ---------- Views table ----------
const TABV = { report: vCapture, map: vMap, blog: vBlog, account: vAccount };
const VIEWS = { review: vReview, posting: vPosting, submitted: vSubmitted, connect: vConnect, filing: vFiling, detail: vDetail, call: vCall, clean: vClean, cleanForm: vCleanForm, verifying: vVerifying, cleanFail: vCleanFail, docBuild: vDocBuild, doc: vDoc };

// ---------- Actions inside the phone ----------
const ACT = {
  tab: (t) => tab(t), back: () => back(), cancel: () => { D = null; tab('report'); }, closeAll: () => { tab('report'); closePhone(); },
  sheetX: () => { SHEET = null; render(); }, sheetBg: (v, b, e) => { if (e.target === b) { SHEET = null; render(); } },
  realOnly: () => toast('That part is in the real GEODHA app'),
  photoR: (id) => { const r = byId(id); SHEET = `<div class="grab"></div><p class="t1">Uploaded photo</p><div class="ph" style="margin-top:10px"><img src="${r.photo}" alt=""></div><button class="btn w sm" data-a="sheetX">Close</button>`; render(); },
  shoot: () => {
    const n = NEAR; if (!n) { sfx.buzz(); return toast(isWide() ? 'Walk up to a yellow marker first' : 'Close the phone and walk to a yellow marker'); }
    const r = active(n);
    if (r && r.status !== 'rejected') return go({ v: 'detail', id: r.id });
    startReport(n, snapPhoto(n), r ? r.id : null);
  },
  card: () => { const c = $('cam'); c.value = ''; c.click(); },
  think: (v) => { const [cid, i] = v.split(':'); G.think[cid] = +i; if (Object.keys(G.think).length >= 2) complete('think'); render(); later(() => document.querySelector(`#qz-${cid}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60); },
  thinkAbout: (cid) => { G.thinkOpen = cid; SHEET = null; V = [{ v: 'tab' }]; TAB = 'blog'; render(true); },
  mode: (m) => { MODE = m === 'card' ? 'card' : 'street'; render(); },
  cardPick: (i) => fromCard(+i, cardSrc(+i)),
  cat: (id) => { D.cat = id; D.edited = id !== D.ai; render(); },
  size: (id) => { D.size = id; render(); }, sizeHelp: () => { D.sizeHelp = !D.sizeHelp; render(); },
  submitReport: () => { if (D && !D.loading) submitReport(); },
  sahaaya: (id) => sahaaya(id), myReports: () => tab('account'),
  rights: () => { rightsOpen = true; render(); complete('rights'); },
  seg: () => toast('Wet, dry, sanitary and special care waste: four separate streams'),
  broseph: () => { SHEET = `<div class="grab"></div><p class="t1">Opening broseph.in</p><p class="t2" style="margin:6px 0 10px">In the real app this button opens broseph.in, where volunteers can help escalate ignored complaints.</p><button class="btn w sm" data-a="sheetX">OK</button>`; render(); },
  demoNum: () => { const v = view(); v.phone = '9876543210'; render(); },
  sendOtp: () => {
    const v = view(); const p = ($('phn') || {}).value || ''; v.phone = p.replace(/\D/g, '');
    if (v.phone.length !== 10) { sfx.buzz(); render(); return toast('Enter a 10-digit number, or use a demo number'); }
    v.step = 'otp'; v.otp = ''; render(); sendSms(v);
  },
  resend: () => sendSms(view()),
  verify: async () => {
    const v = view(); const o = ($('otp') || {}).value || v.otp; v.otp = o.replace(/\D/g, '');
    if (v.otp !== v.code) { sfx.buzz(); render(); return toast('Wrong code. Check the SMS.'); }
    const t = token; v.step = 'verifying'; render(); await wait(1200); if (t !== token || view() !== v) return;
    G.gba = v.phone.replace(/(\d{2})\d{5}(\d{3})/, '$1•••••$2'); v.step = 'done'; render(); await wait(1100); if (t !== token || view() !== v) return;
    V.pop(); file(byId(v.id));
  },
  open: (id) => { const r = byId(id); if (!r) return; if (view().v === 'tab' && TAB === 'account') go({ v: 'detail', id }); else home('account', { v: 'detail', id }); },
  still: (id) => still(byId(id)), gone: (id) => gone(byId(id)),
  resubmit: (id) => { const r = byId(id); if (dirty(r)) { if (r.fake) complete('fake'); complete('follow'); file(r); } else { sfx.buzz(); toast('It looks clean now. Take a cleanup photo instead.'); } },
  again: (id) => { const r = byId(id); startReport(r.n, r.photo, r.id); },
  call: (id) => { go({ v: 'call', id, k: 0 }); runCall(id); },
  call1533: (id) => { const r = byId(id); if (dirty(r)) { unfixed(r); go({ v: 'call', id, k: 0 }); runCall(id); } else { sfx.buzz(); toast('It looks clean now. Take a cleanup photo instead.'); } }, endCall: (id) => endCall(id),
  cleanup: (id) => { const r = byId(id); if (isCard(r.n)) { if (dirty(r)) { sfx.buzz(); return toast('GBA has not cleaned it yet. Wait for its update.'); } sfx.shutter(); return go({ v: 'cleanForm', id, photo: placeholder(r.n), who: null }); } go({ v: 'clean', id }); },
  shootClean: (id) => {
    const r = byId(id); if (NEAR !== r.n) { sfx.buzz(); return toast('Move closer to the spot first'); }
    sfx.shutter(); go({ v: 'cleanForm', id, photo: snapPhoto(r.n), who: null });
  },
  who: (o) => { const v = view(); const nt = $('note'); v.noteVal = nt ? nt.value : ''; v.who = o; render(); if ($('note')) $('note').value = v.noteVal; },
  verifyClean: () => verifyClean(),
  shareR: (id) => shareSheet('report', id), shareDoc: () => shareSheet('doc'), doShare: (v) => doShare(v),
  makeDoc: async () => { const t = token; go({ v: 'docBuild' }); await wait(1800); if (t !== token || view().v !== 'docBuild') return; G.docMade = true; swap({ v: 'doc' }); complete('doc'); },
  openDoc: () => go({ v: 'doc' }), dl: () => { toast('Saved: Ward cleanliness report.pdf'); sfx.ding(); },
  pin: (n) => { mapSel = +n; render(); }, fold: (k) => { FOLD[k] = !FOLD[k]; render(); }, mapPin: (n) => { mapSel = +n; mapList = false; tab('map'); }, mapMode: (v) => { mapList = v === '1'; render(); },
  walk: (n) => { W.walkToSpot(+n); if (!isWide()) closePhone(); toast(`Walking to spot ${n}`); },
  pickCard: (i) => { SHEET = null; fromCard(+i, pickPhoto); },
};
function sendSms(v) {
  v.code = String(100000 + Math.floor(Math.random() * 899999));
  later(() => {
    notify({ from: 'SMS', title: `${v.code} is your OTP`, body: 'Use it to link your GBA / NammaBengaluru account. Do not share it with anyone.', ms: 3600 });
    later(() => { const cur = view(); if (cur === v && v.step === 'otp') { v.otp = v.code; render(); toast('OTP filled from SMS'); } }, 1200);
  }, 900);
}
$('scr').addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  lastTap = performance.now(); if (performance.now() < lockUntil && b.dataset.a !== 'sheetBg') return; lockUntil = performance.now() + 280;
  sfx.unlock(); if (b.dataset.a !== 'sheetBg') sfx.tap();
  const f = ACT[b.dataset.a]; if (f) f(b.dataset.v, b, e);
});
$('scr').addEventListener('input', (e) => { const v = view(); if (e.target.id === 'otp') v.otp = e.target.value; if (e.target.id === 'phn') v.phone = e.target.value; if (e.target.id === 'lm' && D) D.landmark = e.target.value; });

// ---------- Printed photo cards: match a photo of one of the 8 booth cards ----------
const CARD_SPOT = { 1: 5, 2: 2, 3: 3, 4: 4, 5: 2, 6: 2, 7: 2, 8: 2 };
const FEAT = [];
function toCanvas(img, rot) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = Math.min(1, 400 / Math.max(w, h));
  const c = document.createElement('canvas'); const Wd = Math.round(w * k), Hd = Math.round(h * k);
  c.width = rot ? Hd : Wd; c.height = rot ? Wd : Hd; const x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); x.rotate((rot * Math.PI) / 180); x.drawImage(img, -Wd / 2, -Hd / 2, Wd, Hd); return c;
}
function feat(src, frac) {
  const w = src.width, h = src.height, s = Math.min(w / 4, h / 3) * frac, cw = 4 * s, ch = 3 * s;
  const c = document.createElement('canvas'); c.width = 32; c.height = 24; const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(src, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, 32, 24); const d = x.getImageData(0, 0, 32, 24).data;
  const hist = new Float32Array(72), lay = new Float32Array(48);
  for (let i = 0; i < 768; i++) {
    const r = d[i * 4] / 255, g = d[i * 4 + 1] / 255, b = d[i * 4 + 2] / 255; const mxv = Math.max(r, g, b), mn = Math.min(r, g, b), vv = mxv, ss = mxv ? (mxv - mn) / mxv : 0; let hh = 0;
    if (mxv !== mn) { hh = mxv === r ? ((g - b) / (mxv - mn)) % 6 : mxv === g ? (b - r) / (mxv - mn) + 2 : (r - g) / (mxv - mn) + 4; hh = (hh * 60 + 360) % 360; }
    hist[Math.min(7, Math.floor(hh / 45)) * 9 + Math.min(2, Math.floor(ss * 3)) * 3 + Math.min(2, Math.floor(vv * 3))] += 1 / 768;
    const px = i % 32, py = Math.floor(i / 32); lay[Math.floor(py / 4) * 8 + Math.floor(px / 4)] += (0.3 * r + 0.59 * g + 0.11 * b) / 16;
  }
  const m = lay.reduce((a, b) => a + b) / 48; let sd = 0; for (let i = 0; i < 48; i++) { lay[i] -= m; sd += lay[i] * lay[i]; } sd = Math.sqrt(sd) || 1; for (let i = 0; i < 48; i++) lay[i] /= sd;
  return { hist, lay };
}
const score = (a, b) => { let hi = 0, co = 0; for (let i = 0; i < 72; i++) hi += Math.min(a.hist[i], b.hist[i]); for (let i = 0; i < 48; i++) co += a.lay[i] * b.lay[i]; return 0.65 * hi + 0.35 * (co + 1) / 2; };
for (let i = 1; i <= 8; i++) { const im = new Image(); im.onload = () => { try { FEAT[i - 1] = feat(toCanvas(im, 0), 0.7); } catch (e) {} }; im.src = cardSrc(i); }
function match(img) {
  const best = new Array(8).fill(0);
  for (const rot of [0, 90, 270]) { const cv = toCanvas(img, rot); for (const fr of [0.5, 0.65, 0.8]) { const f = feat(cv, fr); FEAT.forEach((r, i) => { if (r) best[i] = Math.max(best[i], score(f, r)); }); } }
  const ord = best.map((s, i) => [s, i]).sort((a, b) => b[0] - a[0]);
  // Cards 5 to 8 all belong to spot 2, so a near tie among them still counts as a clear match.
  const top = ord[0], runner = ord.find((o) => CARD_SPOT[o[1] + 1] !== CARD_SPOT[top[1] + 1]);
  if (top[0] < 0.55 || (runner && top[0] - runner[0] < 0.02)) return null;
  return top[1] + 1;
}
let pickPhoto = null;
function fromCard(cardN, photo) {
  const n = 10 + cardN, r = active(n);
  if (!phoneOpen) openPhone();
  if (r && r.status === 'resolved') { toast(`Photo card ${cardN} is already verified clean. Try another card.`); return; }
  if (r && r.status !== 'rejected') { toast(`You already reported photo card ${cardN}. Here it is.`); return home('account', { v: 'detail', id: r.id }); }
  startReport(n, photo, r ? r.id : null);
}
$('cam').addEventListener('change', (e) => {
  const file = e.target.files && e.target.files[0]; if (!file) return;
  const url = URL.createObjectURL(file); const im = new Image();
  im.onload = () => {
    const c = document.createElement('canvas'); const k = Math.min(1, 900 / Math.max(im.naturalWidth, im.naturalHeight));
    c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    let m = null; try { m = match(im); } catch (err) {}
    const photo = c.toDataURL('image/jpeg', 0.8); URL.revokeObjectURL(url);
    if (m) return fromCard(m, photo);
    pickPhoto = photo;
    SHEET = `<div class="grab"></div><p class="t1">Which card did you snap?</p><p class="t2" style="margin:4px 0 10px">The photo wasn't clear enough to tell. Tap the matching card.</p>
      <div class="cmp" style="grid-template-columns:repeat(4,1fr)">${[1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<div><button data-a="pickCard" data-v="${i}" style="border:0;padding:0;background:none;width:100%"><img src="${cardSrc(i)}" alt="Card ${i}"></button><span>${i}</span></div>`).join('')}</div>
      <button class="btn w sm" data-a="sheetX">Cancel</button>`;
    render();
  };
  im.onerror = () => toast('Could not open that photo');
  im.src = url;
});

// ---------- The world's prompts ----------
function updPrompt() {
  const el = $('prompt'); const n = NEAR;
  if (!G.started || ovOpen || (phoneOpen && !isWide()) || !n) { el.hidden = true; return; }
  const s = ALL[n - 1], r = active(n);
  const msg = !r ? 'Open your phone and take a photo' : {
    new: 'Reported. Now file it on GBA Sahaaya', rejected: 'GBA rejected this one. Report it again', filed: 'Complaint filed. Waiting for GBA',
    progress: 'GBA is working on it', closed: 'GBA says it is fixed. Is it really clean?', resolved: 'Verified clean. Nice work!',
  }[r.status];
  el.innerHTML = `<b>Spot ${n} · ${esc(s.name)}</b><small>${r && r.neighbour && r.status === 'closed' ? 'A neighbour reported this. Is it really clean?' : msg}</small>`; el.hidden = false;
}
W.onFrame = (near) => {
  if (near !== NEAR) { NEAR = near; updPrompt(); updCap(); badge(); }
  if (phoneOpen && view().v === 'tab' && TAB === 'map' && !mapList && performance.now() - (W._mapT || 0) > 500) { W._mapT = performance.now(); const sv2 = document.querySelector('.map svg'); if (sv2) render(); }
};

// ---------- Overlays: intro, tasks, finish ----------
const OVX = `<button class="ovx" data-o="dismiss" aria-label="Close and go back to the street"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button>`;
function overlay(html, x) { ovOpen = true; W.stop(); $('ovIn').innerHTML = (x ? OVX : '') + html; $('ovIn').scrollTop = 0; $('ov').hidden = false; updPrompt(); }
function closeOv() { ovOpen = false; $('ov').hidden = true; updPrompt(); }
function intro() {
  overlay(`<p class="kick">GEODHA · SolveCon</p><h1>Clean Street Challenge</h1>
  <p>This street has <b>5 garbage spots</b>. Report each one with the GEODHA app on your phone, file it with GBA, and follow it until the spot is really clean.</p>
  <ul class="how">
    <li><i>${coarse ? '◎' : 'W'}</i>${coarse ? 'Drag the joystick or tap the ground to walk' : 'Walk with W A S D, the arrow keys or a click on the ground'}</li>
    <li><i style="background:#FFCC00">1</i>Walk up to a yellow marker</li>
    <li><i style="background:#18231C;color:#fff">${sv('<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>', 18)}</i>Open your phone to report, track and follow up</li>
    <li><i style="background:#16864F;color:#fff">★</i>Finish the tasks and see your score</li>
  </ul>
  <p class="sub">Have a printed photo card from the booth? Open the phone and switch to <b>Card</b> at the top of the Report screen.</p>
  <button class="gbtn" data-o="start">Start</button>`);
}
function tasksPanel() {
  const row = (t) => `<li class="${G.done.has(t.id) ? 'done' : ''}"><span class="ck">${G.done.has(t.id) ? '✓' : ''}</span><span><b>${esc(t.t)}</b><small>${esc(t.s)}</small></span><span class="pt">+${t.pts}</span></li>`;
  overlay(`<p class="kick">Day ${day()} · ${G.pts} points</p><h1>Your tasks</h1>
  <p class="sec">Main tasks</p><ul class="tl">${TASKS.filter((t) => t.main).map(row).join('')}</ul>
  <p class="sec">Bonus tasks</p><ul class="tl">${TASKS.filter((t) => !t.main).map(row).join('')}</ul>
  <button class="gbtn" data-o="close">Back to the street</button>${G.reports.length ? '<button class="gbtn w" data-o="finish">Finish and see my score</button>' : ''}`, true);
}
function allDone() {
  if (G.finished) return; confetti(60); sfx.win();
  overlay(`<p class="kick">Every main task done</p><h1>Your street is clean!</h1><p>You reported, filed, followed up and shared. That is exactly how GEODHA users get spots fixed in Bengaluru.</p>
  <button class="gbtn" data-o="finish">See my score</button><button class="gbtn w" data-o="close">Keep playing for bonus tasks</button>`, true);
}
function scorecard() {
  G.finished = true; closePhone();
  const main = TASKS.filter((t) => t.main), mainDone = main.filter((t) => G.done.has(t.id)).length;
  const stars = mainDone === main.length ? 3 : mainDone >= 2 || G.pts >= 300 ? 2 : 1;
  const row = (t) => `<li class="${G.done.has(t.id) ? 'done' : 'miss'}"><span class="ck">${G.done.has(t.id) ? '✓' : ''}</span><span><b>${esc(t.t)}</b></span><span class="pt">${G.done.has(t.id) ? '+' + t.pts : '0'}</span></li>`;
  overlay(`<p class="kick">Your scorecard</p><div class="big">${G.pts}</div><p class="sub" style="margin:2px 0 0">points out of ${MAX}</p>
  <div class="stars" aria-label="${stars} of 3 stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>
  <div class="stat3"><div><b>${count(() => true)}</b>Reported</div><div><b>${count((x) => x.gba)}</b>Filed on GBA</div><div><b>${count((x) => x.status === 'resolved')}</b>Verified clean</div></div>
  <ul class="tl">${TASKS.map(row).join('')}</ul>
  <p class="sec">Now do it for real</p><p style="margin:0 0 4px">Get the GEODHA app and report the garbage spots on your own street.</p>
  <div class="stores"><a class="gbtn k" href="${STORE_PLAY}" target="_blank" rel="noopener"><small>Get it on</small>Google Play</a><a class="gbtn k" href="${STORE_IOS}" target="_blank" rel="noopener"><small>Download on the</small>App Store</a></div>
  <a class="gbtn ig" href="${INSTA}" target="_blank" rel="noopener">Follow @geodha_org on Instagram</a>
  <button class="gbtn w" data-o="again">Play again</button>`, true);
  confetti(50); sfx.win();
}
$('ov').addEventListener('click', (e) => {
  const b = e.target.closest('[data-o]'); if (!b) return; lastTap = performance.now(); sfx.unlock(); sfx.tap();
  const o = b.dataset.o;
  if (o === 'start') { closeOv(); G.started = true; G.startAt = performance.now(); seedNeighbour(); $('day').hidden = false; tickDay(); }
  if (o === 'close') closeOv();
  if (o === 'dismiss') { G.finished = false; closeOv(); }
  if (o === 'finish') scorecard();
  if (o === 'again') reset();
});

// ---------- HUD, joystick, keys ----------
function tickDay() { if (G.started) { const d = day(); if ($('day').textContent !== `Day ${d}`) { $('day').textContent = `Day ${d}`; if (phoneOpen) { const a = document.activeElement; if (!(a && a.tagName === 'INPUT') && ['tab', 'detail'].includes(view().v)) render(); } } } }
setInterval(tickDay, 1000);
setInterval(() => { if (phoneOpen) { const sb = document.querySelector('.sb span'); if (sb) sb.textContent = clock(); } }, 20000);
$('phoneBtn').addEventListener('click', () => { lastTap = performance.now(); sfx.unlock(); if (!G.started) return; phoneOpen ? closePhone() : openPhone(); });
$('closePh').addEventListener('click', () => { lastTap = performance.now(); closePhone(); });
// Swipe the phone down to put it away: from the top strip any time, or from the screen when it is scrolled to the top.
(() => {
  const wrap = $('phoneWrap'); let sw = null;
  const setDy = (y) => wrap.style.setProperty('--dy', y + 'px');
  wrap.addEventListener('touchstart', (e) => {
    if (!phoneOpen || e.touches.length !== 1 || SHEET) { sw = null; return; }
    const t = e.target, top = $('phTop').contains(t) && !$('closePh').contains(t), sc = $('scr').querySelector('.body');
    if (!top && (t.closest('input,textarea,select') || (sc && sc.scrollTop > 2))) { sw = null; return; }
    sw = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: performance.now(), dy: 0, top, on: false };
  }, { passive: true });
  wrap.addEventListener('touchmove', (e) => {
    if (!sw) return; const p = e.touches[0], dx = p.clientX - sw.x, dy = p.clientY - sw.y;
    if (!sw.on) {
      if (Math.abs(dy) < 8 && Math.abs(dx) < 8) return;
      const sc = $('scr').querySelector('.body');
      if (dy <= 0 || Math.abs(dx) > dy || (!sw.top && sc && sc.scrollTop > 2)) { sw = null; return; }
      sw.on = true; wrap.classList.add('drag');
    }
    e.preventDefault(); sw.dy = Math.max(0, dy); setDy(sw.dy);
  }, { passive: false });
  const end = () => {
    if (!sw) return; const s = sw; sw = null; wrap.classList.remove('drag');
    if (!s.on) return;
    const v = s.dy / Math.max(1, performance.now() - s.t);
    if (s.dy > 120 || (s.dy > 50 && v > 0.6)) { lastTap = performance.now(); closePhone(); setTimeout(() => setDy(0), 400); } else setDy(0);
  };
  wrap.addEventListener('touchend', end); wrap.addEventListener('touchcancel', end);
})();
const menuSet = (on) => { $('menu').hidden = !on; $('menuBtn').setAttribute('aria-expanded', on); };
$('menuBtn').addEventListener('click', (e) => { e.stopPropagation(); lastTap = performance.now(); menuSet($('menu').hidden); });
document.addEventListener('pointerdown', (e) => { if (!$('menu').hidden && !e.target.closest('.hl')) menuSet(false); });
$('tasksBtn').addEventListener('click', () => { lastTap = performance.now(); sfx.unlock(); if (G.started && !G.finished) tasksPanel(); });
function soundIcon() { $('snd').innerHTML = G.sound ? I.on : I.off; $('snd').setAttribute('aria-label', G.sound ? 'Turn sound off' : 'Turn sound on'); }
$('snd').addEventListener('click', () => { G.sound = !G.sound; soundIcon(); if (G.sound) sfx.tap(); });
window.addEventListener('keydown', (e) => {
  if (e.target.closest && e.target.closest('input,textarea')) return;
  lastTap = performance.now();
  if (e.key === 'p' || e.key === 'P') { if (G.started && !ovOpen) phoneOpen ? closePhone() : openPhone(); }
  if (e.key === 'Escape') { if (ovOpen && G.started) { G.finished = false; closeOv(); } else if (phoneOpen) closePhone(); }
});
(function joystick() {
  const j = $('joy'), k = j.querySelector('.k'); let id = null, cx = 0, cy = 0;
  const set = (x, y) => { const R = 44, d = Math.hypot(x, y), s = d > R ? R / d : 1; x *= s; y *= s; k.style.transform = `translate(${x}px,${y}px)`; W.setJoy(x / R, y / R); };
  j.addEventListener('pointerdown', (e) => { id = e.pointerId; j.setPointerCapture(id); const b = j.getBoundingClientRect(); cx = b.left + b.width / 2; cy = b.top + b.height / 2; set(e.clientX - cx, e.clientY - cy); lastTap = performance.now(); sfx.unlock(); });
  j.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e.clientX - cx, e.clientY - cy); });
  const end = (e) => { if (e.pointerId !== id) return; id = null; k.style.transform = ''; W.setJoy(0, 0); };
  j.addEventListener('pointerup', end); j.addEventListener('pointercancel', end);
})();
document.addEventListener('pointerdown', () => { lastTap = performance.now(); }, true);

// ---------- Reset (Play again, and an idle booth phone after 4 minutes) ----------
function reset() {
  token++; const snd = G.sound; G = fresh(); G.sound = snd; D = null; NEAR = 0; nq = []; rightsOpen = false; mapSel = 0; mapList = false;
  $('notif').classList.remove('show'); closePhone(); V = [{ v: 'tab' }]; TAB = 'report';
  W.reset(); $('ptsN').textContent = '0'; $('day').hidden = true; $('day').textContent = 'Day 1'; updTasks(); badge(); refresh(); intro();
}
setInterval(() => { if (performance.now() - lastTap > 240000 && G.started) { lastTap = performance.now(); reset(); } }, 15000);

// ---------- Start ----------
$('logo').src = A('img/logo.png');
if (coarse && !fallback) $('joy').hidden = false; else if (!fallback) $('keys').hidden = false;
if (fallback) drawFallback();
soundIcon(); updTasks(); render(); intro();
