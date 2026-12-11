// GEODHA booth demo: a small low-poly street where visitors report garbage spots and follow them until they are really fixed.
// Everything here is make-believe. Nothing is stored beyond this page, and nothing is sent anywhere.
import * as THREE from './three.module.min.js';

const A = (p) => new URL(p, import.meta.url).href;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- Content ----------
const CATS = [
  { id: 'littering', label: 'Litter', color: '#f97316', dept: 'Solid Waste Management: ward sweeping team', ic: '🧹' },
  { id: 'open_dump', label: 'Dump', color: '#dc2626', dept: 'Solid Waste Management: black spot clearance', ic: '🚛' },
  { id: 'construction_debris', label: 'Debris', color: '#7c3aed', dept: 'Construction and demolition waste cell', ic: '🧱' },
  { id: 'plant_waste', label: 'Plant', color: '#16a34a', dept: 'Horticulture: garden waste pickup', ic: '🌿' },
  { id: 'open_burning', label: 'Burning', color: '#b91c1c', dept: 'Health and environment: burning complaints', ic: '🔥' },
  { id: 'other', label: 'Other', color: '#6b7280', dept: 'Ward office', ic: '🏛️' },
];
const cat = (id) => CATS.find((c) => c.id === id);
const GENERIC = {
  littering: 'Litter is scattered in the open here.',
  open_dump: 'Mixed waste has been dumped in the open, forming a black spot.',
  construction_debris: 'Construction debris has been dumped here.',
  plant_waste: 'Garden and plant waste has been dumped here.',
  open_burning: 'Waste is being burned in the open here.',
  other: 'A waste problem has been spotted here.',
};
const SIZES = [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']];
// x, z positions on the island; truck routes run along the roads from the ward office's parking.
const DEPOT = [9.8, -1.6];
const SPOTS = [
  { n: 1, card: null, cat: 'littering', ai: 'littering', conf: 91, size: 'large', name: 'Bus stop', hint: 'Litter all around the bus stop', pos: [6.9, 6.2],
    desc: 'Plastic wrappers, bags and loose litter spread along the roadside for several metres.', route: [DEPOT, [9.8, 2.9], [7.4, 2.9]] },
  { n: 2, card: 2, cat: 'open_dump', ai: 'open_dump', conf: 88, size: 'medium', name: 'Wall by the road', hint: 'Garbage dumped under a "don\'t dump" sign', pos: [-6.2, -1.25],
    desc: 'Mixed household waste dumped against a wall, right under a sign asking people not to throw garbage here.', route: [DEPOT, [9.8, 1.1], [-5.6, 1.1]] },
  { n: 3, card: 3, cat: 'construction_debris', ai: 'construction_debris', conf: 84, size: 'medium', name: 'Building site', hint: 'Broken tiles and rubble on the footpath', pos: [3.9, -4.6],
    desc: 'Broken building material and other debris dumped by the road next to a building site.', route: [DEPOT, [9.8, 1.1], [0.9, 1.1], [0.9, -4.2]] },
  { n: 4, card: 4, cat: 'plant_waste', ai: 'littering', conf: 64, size: 'large', name: 'Park corner', hint: 'A big heap at the park corner', pos: [-7, 6.2],
    desc: 'Coconut fronds and garden waste piled up with plastic bags at the corner of the park.', route: [DEPOT, [9.8, 2.9], [-6.4, 2.9]] },
  { n: 5, card: 1, cat: 'open_burning', ai: 'open_burning', conf: 93, size: 'small', name: 'Empty plot', hint: 'Someone is burning waste', pos: [10.3, 8.6],
    desc: 'Waste is being burned in an empty plot, sending smoke over the road.', route: [DEPOT, [9.8, 2.9], [10.2, 6.4]] },
];
const BADGES = [
  { id: 'first', m: '1', name: 'First report' },
  { id: 'ai', m: 'AI', name: 'AI trainer' },
  { id: 'check', m: '✓', name: 'Closure checker' },
  { id: 'all', m: '5', name: 'Ward champion' },
];
const ICON = {
  cam: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.6"/></svg>',
  on: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/></svg>',
  off: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="m17 9 5 6M22 9l-5 6"/></svg>',
};

// ---------- State (memory only; a reload starts fresh) ----------
let G, R = null, token = 0, mode = 'intro', focused = 0, lockUntil = 0, lastTap = performance.now();
function freshState() { return { pts: 0, done: [], badges: [], falseClosureShown: false, sound: G ? G.sound : true }; }
G = freshState();
const later = (f, ms) => { const t = token; setTimeout(() => { if (t === token) f(); }, ms); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = (t) => t === token;
const locked = () => performance.now() < lockUntil;
const lock = (ms) => { lockUntil = performance.now() + ms; };

// ---------- Small UI helpers ----------
function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('show'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('show'), 1900); }
function addPts(n, why) {
  G.pts += n; $('ptsN').textContent = G.pts;
  const p = $('pts'); p.classList.remove('pop'); void p.offsetWidth; p.classList.add('pop');
  toast(`+${n} pts · ${why}`); sfx.ding();
}
function badge(id) {
  if (G.badges.includes(id)) return; G.badges.push(id);
  later(() => toast('Badge unlocked: ' + BADGES.find((b) => b.id === id).name), 2000);
}
function confetti() {
  const c = $('conf'); const cols = ['#FFCC00', '#66CC00', '#0099FF', '#16864F', '#fff'];
  for (let i = 0; i < 44; i++) { const s = document.createElement('span'); s.style.left = Math.random() * 100 + 'vw'; s.style.background = cols[i % 5]; s.style.animationDelay = Math.random() * 0.5 + 's'; c.appendChild(s); }
  setTimeout(() => (c.innerHTML = ''), 2600);
}
function setDay(d) { const e = $('day'); if (d == null) { e.hidden = true; return; } e.hidden = false; e.textContent = 'Day ' + d; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); }
function sheet(html, size = 'md', keep = false) {
  const s = $('sheet'), top = s.scrollTop;
  document.documentElement.style.setProperty('--sheet', size === 'lg' ? '74vh' : size === 'sm' ? '46vh' : '52vh');
  $('sheetIn').innerHTML = html;
  if (keep) { s.scrollTop = top; } else { s.scrollTop = 0; s.classList.remove('in'); void s.offsetWidth; s.classList.add('in'); }
  world.layout();
}
const dots = () => `<div class="dots" aria-label="${G.done.length} of 5 spots fixed">${SPOTS.map((s) => `<span class="${G.done.includes(s.n) ? 'd' : R && R.spot.n === s.n ? 'p' : ''}">${G.done.includes(s.n) ? '✓' : s.n}</span>`).join('')}</div>`;
const nextSpot = (from = 0) => { for (let i = 1; i <= 5; i++) { const n = ((from + i - 1) % 5) + 1; if (!G.done.includes(n)) return n; } return 0; };

// ---------- Sound (tiny synth, starts on the first tap) ----------
const sfx = (() => {
  let ctx = null;
  const ok = () => { if (!G.sound) return null; try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); } catch (e) { ctx = null; } return ctx; };
  const tone = (f, d, type = 'sine', v = 0.12, at = 0, f2) => { const c = ok(); if (!c) return; const t = c.currentTime + at; const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(c.destination); o.start(t); o.stop(t + d + 0.02); };
  const noise = (d, v = 0.2, hp = 1200) => { const c = ok(); if (!c) return; const b = c.createBuffer(1, c.sampleRate * d, c.sampleRate), a = b.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / a.length); const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'highpass'; f.frequency.value = hp; g.gain.value = v; s.buffer = b; s.connect(f).connect(g).connect(c.destination); s.start(); };
  return {
    unlock: ok,
    tap: () => tone(660, 0.05, 'triangle', 0.06),
    shutter: () => { noise(0.09, 0.35, 2000); tone(1800, 0.04, 'square', 0.03, 0.06); },
    whoosh: () => tone(300, 0.5, 'sine', 0.08, 0, 1200),
    ding: () => { tone(880, 0.18, 'triangle', 0.08); tone(1320, 0.25, 'triangle', 0.06, 0.08); },
    buzz: () => tone(160, 0.22, 'sawtooth', 0.05),
    truck: () => tone(90, 0.9, 'sawtooth', 0.025, 0, 70),
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.08, i * 0.12)),
  };
})();
function soundIcon() { $('snd').innerHTML = G.sound ? ICON.on : ICON.off; $('snd').setAttribute('aria-label', G.sound ? 'Turn sound off' : 'Turn sound on'); }

// ---------- The 3D world ----------
const world = makeWorld();

function makeWorld() {
  const canvas = $('c');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: (window.devicePixelRatio || 1) < 2, alpha: true, powerPreference: 'low-power' });
  } catch (e) { return fallbackWorld(); }
  if (!renderer.getContext()) return fallbackWorld();
  let dpr = Math.min(window.devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(dpr);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 400);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x6f8f5c, 2.1));
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.3); sun.position.set(7, 14, 9); scene.add(sun);

  const mats = {};
  const M = (c) => mats[c] || (mats[c] = new THREE.MeshLambertMaterial({ color: c, flatShading: true }));
  const BOX = new THREE.BoxGeometry(1, 1, 1);
  function box(parent, w, h, d, color, x, y, z, ry = 0) { const m = new THREE.Mesh(BOX, M(color)); m.scale.set(w, h, d); m.position.set(x, y + h / 2, z); m.rotation.y = ry; parent.add(m); return m; }
  function mesh(parent, geo, color, x, y, z) { const m = new THREE.Mesh(geo, typeof color === 'string' || typeof color === 'number' ? M(color) : color); m.position.set(x, y, z); parent.add(m); return m; }
  function label(text, bg, fg, w, h, px = 64) {
    const c = document.createElement('canvas'); c.width = 512; c.height = Math.round((512 * h) / w);
    const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); x.strokeStyle = '#18231C'; x.lineWidth = 14; x.strokeRect(7, 7, c.width - 14, c.height - 14);
    x.fillStyle = fg; x.font = `800 ${px}px Inter, system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    const lines = text.split('\n'); lines.forEach((l, i) => x.fillText(l, c.width / 2, c.height / 2 + (i - (lines.length - 1) / 2) * px * 1.1));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2;
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
  }
  const island = new THREE.Group(); scene.add(island);

  // Island slab: grass on top, soil and rock underneath.
  const soil = M('#9C7A54');
  const slab = new THREE.Mesh(new THREE.BoxGeometry(24, 2.4, 24), [soil, soil, M('#9BD06A'), soil, soil, soil]); slab.position.y = -1.2; island.add(slab);
  box(island, 22.4, 1.4, 22.4, '#7E6248', 0, -3.8, 0);
  box(island, 19, 1.2, 19, '#6B523C', 0, -5, 0);

  // Roads, lane dashes and footpaths.
  box(island, 3.6, 0.06, 24, '#5E6672', 0, 0, 0);
  box(island, 24, 0.061, 3.6, '#5E6672', 0, 0, 2);
  for (let i = -11; i <= 11; i += 1.6) {
    if (Math.abs(i - 2) > 2.4) box(island, 0.12, 0.07, 0.7, '#F4F1E8', 0, 0, i);
    if (Math.abs(i) > 2.4) box(island, 0.7, 0.07, 0.12, '#F4F1E8', i, 0, 2);
  }
  for (const x of [-2.6, 2.6]) for (const [z0, z1] of [[-12, 0.2], [3.8, 12]]) box(island, 1.2, 0.14, z1 - z0, '#D8CDB8', x, 0, (z0 + z1) / 2);
  for (const z of [-0.4, 4.4]) for (const [x0, x1] of [[-12, -1.8], [1.8, 12]]) box(island, x1 - x0, 0.139, 1.2, '#D8CDB8', (x0 + x1) / 2, 0, z);
  for (let i = 0; i < 5; i++) box(island, 0.5, 0.075, 2.6, '#F4F1E8', -1.2 + i * 0.6, 0, 6.8 - 0.6); // zebra crossing

  function tree(x, z, s = 1, c) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s);
    box(g, 0.28, 1.1, 0.28, '#8D6E63', 0, 0, 0);
    mesh(g, new THREE.IcosahedronGeometry(0.95, 0), c || ['#4CAF50', '#43A047', '#66BB6A'][Math.floor(Math.random() * 3)], 0, 1.75, 0);
    mesh(g, new THREE.IcosahedronGeometry(0.6, 0), '#58B85C', 0.35, 2.35, 0.1);
    island.add(g); return g;
  }
  function building(x, z, w, d, h, color, roof) {
    box(island, w, h, d, color, x, 0, z);
    const win = M('#3B5B7A');
    for (let yy = 0.9; yy < h - 0.5; yy += 1.1) {
      for (let xx = -w / 2 + 0.7; xx <= w / 2 - 0.5; xx += 1.0) { const m = new THREE.Mesh(BOX, win); m.scale.set(0.5, 0.6, 0.06); m.position.set(x + xx, yy + 0.3, z + d / 2 + 0.02); island.add(m); }
      for (let zz = -d / 2 + 0.7; zz <= d / 2 - 0.5; zz += 1.0) { const m = new THREE.Mesh(BOX, win); m.scale.set(0.06, 0.6, 0.5); m.position.set(x + w / 2 + 0.02, yy + 0.3, z + zz); island.add(m); }
    }
    if (roof === 'tank') { mesh(island, new THREE.CylinderGeometry(0.45, 0.45, 0.7, 8), '#2B2B2B', x - w / 4, h + 0.35, z - d / 4); box(island, w + 0.2, 0.18, d + 0.2, '#E9E2D0', x, h, z); }
    if (roof === 'peak') { const r = mesh(island, new THREE.ConeGeometry(Math.max(w, d) * 0.78, 1.4, 4), '#B5523B', x, h + 0.7, z); r.rotation.y = Math.PI / 4; r.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d)); }
  }

  // Back left: homes and the wall where people dump.
  building(-8.6, -8, 4.4, 4, 6.2, '#F2C14E', 'tank');
  building(-4.9, -9.6, 2.8, 3, 3, '#E07A5F', 'peak');
  building(-9.8, -3.6, 2.6, 2.4, 2.4, '#A8DADC', 'tank');
  box(island, 5.6, 1.4, 0.3, '#C9B79C', -6.2, 0, -2.3);
  const sign = label('PLEASE DON\'T\nDUMP HERE', '#ffffff', '#C93333', 2.2, 0.85, 62); sign.position.set(-6.2, 0.85, -2.13); island.add(sign);
  tree(-3.9, -5.2, 0.9);
  // Back right: the ward office, its truck parking and a building site.
  box(island, 6, 3.6, 4, '#F5F5F0', 8, 0, -8.2);
  box(island, 6.4, 0.32, 4.4, '#16864F', 8, 3.6, -8.2);
  box(island, 1.2, 1.8, 0.1, '#3A2E25', 8, 0, -6.15);
  box(island, 2.4, 0.3, 0.8, '#C9C3B5', 8, 0, -5.8);
  const ws = label('WARD OFFICE', '#16864F', '#ffffff', 3.4, 0.7, 70); ws.position.set(8, 2.45, -6.14); island.add(ws);
  box(island, 0.08, 4.2, 0.08, '#9E9E9E', 4.9, 0, -6.4);
  box(island, 1.1, 0.7, 0.04, '#66CC00', 5.45, 3.4, -6.4);
  for (const xx of [6.2, 9.8]) { box(island, 0.5, 0.5, 0.5, '#9E9E9E', xx, 0, -5.9); mesh(island, new THREE.IcosahedronGeometry(0.35, 0), '#66BB6A', xx, 0.75, -5.9); }
  box(island, 4.2, 0.08, 2.8, '#8A8F96', 9.8, 0, -1.9);
  for (const zz of [-2.9, -0.9]) box(island, 3.8, 0.09, 0.08, '#F4F1E8', 9.8, 0, zz);
  for (const zz of [-3.6, -5.4]) { box(island, 0.4, 2.2, 0.4, '#A7A7A7', 5.9, 0, zz); for (const dx of [-0.12, 0.12]) box(island, 0.04, 0.6, 0.04, '#5D4037', 5.9 + dx, 2.2, zz); }
  box(island, 0.6, 0.3, 2.6, '#B5523B', 7.1, 0, -4.5);
  box(island, 0.6, 0.3, 2.6, '#B5523B', 7.1, 0.3, -4.4);
  tree(11, -4.4, 0.85);
  // Front left: the park.
  box(island, 8.6, 0.05, 6.4, '#7DC05A', -7.6, 0, 8.6);
  tree(-10.3, 7, 1.05); tree(-9.4, 10.6, 0.95); tree(-5.2, 10.9, 1.1); tree(-4.3, 8.2, 0.85);
  box(island, 1.6, 0.12, 0.5, '#A1662F', -8.3, 0.4, 8.9); for (const dx of [-0.6, 0.6]) box(island, 0.1, 0.4, 0.45, '#5D4037', -8.3 + dx, 0, 8.9);
  // Front right: shops, a bus stop and an empty plot.
  building(4.8, 10.4, 3, 2.6, 2.6, '#81B29A');
  building(7.8, 10.4, 2.8, 2.6, 3.1, '#3D85C6');
  for (const [xx, col] of [[4.8, '#E63946'], [7.8, '#FFCC00']]) { const a = box(island, 3, 0.12, 1.1, col, xx, 2.1, 9.0); a.rotation.x = 0.28; }
  box(island, 3, 0.05, 6.6, '#B89B72', 10.4, 0, 8.4);
  box(island, 2.6, 0.1, 1.1, '#2863A7', 4.3, 2, 5.7); for (const dx of [-1.1, 1.1]) box(island, 0.08, 2, 0.08, '#555', 4.3 + dx, 0, 6.15);
  box(island, 1.8, 0.1, 0.45, '#A1662F', 4.3, 0.45, 6.05);
  const bs = label('BUS', '#2863A7', '#ffffff', 0.7, 0.45, 150); bs.position.set(3.0, 1.9, 5.5); island.add(bs); box(island, 0.06, 1.7, 0.06, '#555', 3.0, 0, 5.45);
  tree(11.2, 4.9, 0.7); tree(-11, -11, 0.9); tree(11.2, -11.2, 0.8);

  // A cow, because Bengaluru.
  const cow = new THREE.Group(); cow.position.set(-3.9, 0, 9.4); cow.rotation.y = -0.6; island.add(cow);
  box(cow, 1.2, 0.6, 0.55, '#F7F3EC', 0, 0.55, 0); box(cow, 0.4, 0.4, 0.4, '#F7F3EC', 0.75, 0.85, 0);
  box(cow, 0.42, 0.02, 0.3, '#3E3E3E', -0.15, 1.15, 0); box(cow, 0.08, 0.18, 0.08, '#C9B79C', 0.8, 1.25, 0.14); box(cow, 0.08, 0.18, 0.08, '#C9B79C', 0.8, 1.25, -0.14);
  for (const [lx, lz] of [[0.45, 0.18], [0.45, -0.18], [-0.45, 0.18], [-0.45, -0.18]]) box(cow, 0.14, 0.55, 0.14, '#E8E1D5', lx, 0, lz);
  const cowHead = cow.children[1];

  // The garbage truck.
  const truck = new THREE.Group(); island.add(truck);
  box(truck, 2.4, 0.3, 1.1, '#333333', 0, 0.3, 0);
  box(truck, 0.85, 0.95, 1.1, '#16864F', 0.78, 0.55, 0);
  box(truck, 0.05, 0.42, 0.9, '#9CD3F0', 1.21, 1.0, 0);
  box(truck, 1.5, 1.05, 1.12, '#F5F5F0', -0.38, 0.6, 0);
  box(truck, 1.52, 0.18, 1.14, '#16864F', -0.38, 1.0, 0);
  for (const [wx, wz] of [[0.75, 0.56], [0.75, -0.56], [-0.7, 0.56], [-0.7, -0.56]]) { const w = mesh(truck, new THREE.CylinderGeometry(0.27, 0.27, 0.16, 8), '#222222', wx, 0.3, wz); w.rotation.x = Math.PI / 2; }
  function parkTruck() { truck.position.set(DEPOT[0], 0, DEPOT[1]); truck.rotation.y = Math.PI; truck.visible = true; }
  parkTruck();

  // Garbage spots.
  const rnd = (a, b) => a + Math.random() * (b - a);
  const PLASTIC = ['#E53935', '#FDD835', '#1E88E5', '#FFFFFF', '#8E24AA', '#43A047', '#FF7043'];
  const smokeMat = new THREE.MeshLambertMaterial({ color: '#8C8C8C', transparent: true, opacity: 0.6, flatShading: true });
  const markerTex = {};
  function markerTexture(kind, n) {
    const key = kind + n; if (markerTex[key]) return markerTex[key];
    const c = document.createElement('canvas'); c.width = c.height = 160; const x = c.getContext('2d');
    const fill = { todo: '#FFCC00', sent: '#9CC2EE', closed: '#F7A23B', done: '#16864F' }[kind];
    x.fillStyle = '#18231C'; x.beginPath(); x.moveTo(80, 156); x.lineTo(56, 112); x.lineTo(104, 112); x.fill();
    x.beginPath(); x.arc(84, 70, 60, 0, Math.PI * 2); x.fill();
    x.fillStyle = fill; x.beginPath(); x.arc(78, 64, 58, 0, Math.PI * 2); x.fill(); x.lineWidth = 8; x.strokeStyle = '#18231C'; x.stroke();
    x.fillStyle = kind === 'done' ? '#ffffff' : '#18231C'; x.font = '800 68px Inter, system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(kind === 'done' ? '✓' : kind === 'sent' ? '…' : kind === 'closed' ? '?' : String(n), 78, 68);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return (markerTex[key] = t);
  }
  const spots = SPOTS.map((s) => {
    const g = new THREE.Group(); g.position.set(s.pos[0], 0, s.pos[1]); island.add(g);
    const decal = new THREE.Mesh(new THREE.CircleGeometry(1.55, 9), new THREE.MeshLambertMaterial({ color: '#7A6A55', flatShading: true })); decal.rotation.x = -Math.PI / 2; decal.position.y = 0.16; g.add(decal);
    const pile = new THREE.Group(); g.add(pile);
    const pieces = [];
    const add = (geo, color, x, y, z, sc = 1) => { const m = new THREE.Mesh(geo, M(color)); m.position.set(x, 0.16 + y, z); m.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3)); m.scale.setScalar(sc); m.userData.home = m.position.clone(); m.userData.sc = sc; pile.add(m); pieces.push(m); return m; };
    const fire = [], smoke = [];
    if (s.cat === 'littering') {
      for (let i = 0; i < 18; i++) { const a = rnd(0, 6.3), r = rnd(0.2, 1.35); add(i % 3 ? new THREE.BoxGeometry(0.3, 0.06, 0.2) : new THREE.TetrahedronGeometry(0.18), PLASTIC[i % PLASTIC.length], Math.cos(a) * r, 0.04, Math.sin(a) * r * 0.7); }
      add(new THREE.CylinderGeometry(0.09, 0.09, 0.35, 6), '#9CD3F0', 0.5, 0.1, 0.2); add(new THREE.CylinderGeometry(0.09, 0.09, 0.35, 6), '#66CC00', -0.6, 0.1, -0.3);
    } else if (s.cat === 'open_dump') {
      for (let i = 0; i < 11; i++) { const a = rnd(0, 6.3), r = rnd(0, 0.9); add(new THREE.DodecahedronGeometry(rnd(0.3, 0.55), 0), ['#3E3E3E', '#5D4037', '#263238', '#6D6D6D'][i % 4], Math.cos(a) * r, rnd(0.1, 0.5), Math.sin(a) * r * 0.6); }
      for (let i = 0; i < 5; i++) add(new THREE.IcosahedronGeometry(0.32, 0), ['#FFFFFF', '#1E88E5', '#E53935'][i % 3], rnd(-1, 1), rnd(0.2, 0.7), rnd(-0.4, 0.4));
    } else if (s.cat === 'construction_debris') {
      for (let i = 0; i < 12; i++) add(new THREE.BoxGeometry(rnd(0.25, 0.55), rnd(0.15, 0.3), rnd(0.2, 0.45)), ['#9E9E9E', '#BDBDBD', '#B5523B', '#8D8D8D'][i % 4], rnd(-0.9, 0.9), rnd(0.05, 0.4), rnd(-0.6, 0.6));
      const seat = add(new THREE.TorusGeometry(0.28, 0.08, 5, 10), '#FFFFFF', 0.6, 0.12, 0.35); seat.rotation.set(-Math.PI / 2, 0, 0);
    } else if (s.cat === 'plant_waste') {
      for (let i = 0; i < 9; i++) { const f = add(new THREE.ConeGeometry(0.22, 2.1, 4), ['#7CB342', '#A1887F', '#C0A060', '#8BC34A'][i % 4], rnd(-0.5, 0.5), rnd(0.15, 0.5), rnd(-0.5, 0.5)); f.rotation.set(Math.PI / 2 + rnd(-0.3, 0.3), 0, rnd(0, 6.3)); }
      for (let i = 0; i < 3; i++) add(new THREE.IcosahedronGeometry(0.28, 0), ['#FFFFFF', '#1E88E5', '#E53935'][i], rnd(-0.8, 0.8), 0.2, rnd(-0.6, 0.6));
    } else if (s.cat === 'open_burning') {
      for (let i = 0; i < 8; i++) add(new THREE.DodecahedronGeometry(rnd(0.25, 0.45), 0), ['#2B2B2B', '#4E342E', '#3E3E3E'][i % 3], rnd(-0.6, 0.6), rnd(0.05, 0.3), rnd(-0.5, 0.5));
      for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.28 - i * 0.05, 1.1 - i * 0.2, 5), new THREE.MeshBasicMaterial({ color: ['#FF7043', '#FFA726', '#FFEB3B'][i] })); f.position.set(rnd(-0.25, 0.25), 0.75, rnd(-0.2, 0.2)); f.userData.ph = rnd(0, 6); pile.add(f); fire.push(f); }
      for (let i = 0; i < 6; i++) { const p = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 0), smokeMat.clone()); p.userData.t = i / 6; g.add(p); smoke.push(p); }
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.45, 1.75, 24), new THREE.MeshBasicMaterial({ color: '#FFCC00', transparent: true, opacity: 0.85, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.19; g.add(ring);
    const marker = new THREE.Sprite(new THREE.SpriteMaterial({ map: markerTexture('todo', s.n), depthTest: false })); marker.scale.set(2.4, 2.4, 1); marker.position.y = 3.3; marker.renderOrder = 10; g.add(marker);
    const flowers = new THREE.Group(); g.add(flowers);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28, r = i ? 0.9 : 0; const f = new THREE.Group(); f.position.set(Math.cos(a) * r, 0.16, Math.sin(a) * r * 0.7); box(f, 0.05, 0.45, 0.05, '#2E7D32', 0, 0, 0); mesh(f, new THREE.IcosahedronGeometry(0.17, 0), ['#FF80AB', '#FFEB3B', '#FFFFFF', '#FF7043'][i % 4], 0, 0.5, 0); flowers.add(f); }
    const sap = tree(0, 0, 0.55); island.remove(sap); sap.position.set(0, 0.1, 0); flowers.add(sap);
    flowers.scale.setScalar(0.001); flowers.visible = false;
    return { s, g, decal, pile, pieces, fire, smoke, ring, marker, flowers, state: 'todo', clean: false };
  });

  // Rainbow for the finale.
  const rainbow = new THREE.Group(); rainbow.position.set(0, 0, -3); rainbow.visible = false; island.add(rainbow);
  ['#E53935', '#FB8C00', '#FDD835', '#43A047', '#1E88E5', '#8E24AA'].forEach((c, i) => { const t = new THREE.Mesh(new THREE.TorusGeometry(10 - i * 0.45, 0.24, 4, 28, Math.PI), new THREE.MeshBasicMaterial({ color: c })); rainbow.add(t); });

  // ---------- Animation ----------
  const anims = [];
  const easeIO = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
  const backOut = (k) => { const c = 1.7; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
  const anim = (dur, fn, ease = easeIO) => new Promise((res) => anims.push({ t: 0, dur, fn, ease, res }));

  // Camera follows a goal smoothly; layout decides how much of the screen is free above the sheet.
  const cam = { tx: 0, ty: 0, tz: 0.5, az: 0.62, el: 0.9, dist: 60 };
  const goal = { ...cam, kind: 'overview', n: 0 };
  let W = 1, H = 1, tanV = 0.3, tanH = 0.3;
  function layout() {
    W = window.innerWidth; H = window.innerHeight; renderer.setSize(W, H, false);
    const hud = $('hud').getBoundingClientRect(), shEl = $('sheet');
    let x0 = 0, x1 = W, y0 = hud.bottom, y1 = H - shEl.offsetHeight;
    if (W >= 900) { x1 = shEl.offsetLeft - 12; y1 = H; }
    if (y1 - y0 < 120) y1 = y0 + 120;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, dx = cx - W / 2, dy = cy - H / 2;
    const FW = W + 2 * Math.abs(dx), FH = H + 2 * Math.abs(dy);
    const t20 = Math.tan((20 * Math.PI) / 180);
    camera.fov = (2 * Math.atan((t20 * FH) / H) * 180) / Math.PI; camera.aspect = FW / FH;
    camera.setViewOffset(FW, FH, Math.abs(dx) - dx, Math.abs(dy) - dy, W, H); camera.updateProjectionMatrix();
    tanV = (t20 * (y1 - y0)) / H; tanH = (t20 * (x1 - x0)) / H;
    aim(goal.kind, goal.n);
  }
  function aim(kind, n) {
    goal.kind = kind; goal.n = n;
    if (kind === 'overview') { Object.assign(goal, { tx: 0, ty: 0, tz: 0.6, el: 0.9, dist: Math.max(17.5 / tanH, 15.5 / tanV) }); }
    else { const p = SPOTS[n - 1].pos; Object.assign(goal, { tx: p[0], ty: 0.6, tz: p[1], el: 1.02, dist: Math.min(70, Math.max(12, 6.5 / tanH, 5 / tanV)) }); }
  }
  new ResizeObserver(() => layout()).observe($('sheet'));
  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', () => setTimeout(layout, 300));

  function placeCamera(t) {
    const az = cam.az + (goal.kind === 'overview' ? Math.sin(t * 0.25) * 0.07 : Math.sin(t * 0.4) * 0.025);
    camera.position.set(cam.tx + cam.dist * Math.cos(cam.el) * Math.sin(az), cam.ty + cam.dist * Math.sin(cam.el), cam.tz + cam.dist * Math.cos(cam.el) * Math.cos(az));
    camera.lookAt(cam.tx, cam.ty, cam.tz);
  }

  // ---------- Frame loop ----------
  const clock = new THREE.Clock(); let slow = 0, frames = 0, adapted = false;
  function frame() {
    requestAnimationFrame(frame);
    if (document.hidden) return;
    const dt = Math.min(clock.getDelta(), 0.1), t = clock.elapsedTime;
    if (!adapted && t > 1) { frames++; if (dt > 0.034) slow++; if (frames > 90) { adapted = true; if (slow > 45 && dpr > 1) { dpr = 1; renderer.setPixelRatio(1); layout(); } } }
    const k = 1 - Math.exp(-dt * 3.2);
    for (const key of ['tx', 'ty', 'tz', 'az', 'el', 'dist']) cam[key] += (goal[key] - cam[key]) * k;
    for (let i = anims.length - 1; i >= 0; i--) { const a = anims[i]; a.t += dt; const q = Math.min(1, a.t / a.dur); a.fn(a.ease(q)); if (q >= 1) { anims.splice(i, 1); a.res(); } }
    for (const sp of spots) {
      const solo = goal.kind === 'spot', mine = goal.n === sp.s.n;
      sp.marker.visible = !solo || mine; sp.marker.scale.setScalar(solo ? 1.7 : 2.4);
      sp.marker.position.y = (solo ? 3.6 : 3.3) + Math.sin(t * 2.4 + sp.s.n) * 0.15;
      if (sp.ring.visible && sp.state === 'todo') { const q = (t * 0.8 + sp.s.n * 0.2) % 1; sp.ring.scale.setScalar(0.85 + q * 0.35); sp.ring.material.opacity = 0.9 * (1 - q); }
      sp.fire.forEach((f) => { f.scale.set(1, 0.75 + Math.abs(Math.sin(t * 9 + f.userData.ph)) * 0.5, 1); });
      sp.smoke.forEach((p) => { if (!sp.fire.length || !sp.fire[0].visible) { p.visible = false; return; } p.visible = true; const q = (t * 0.35 + p.userData.t) % 1; p.position.set(Math.sin(q * 6 + p.userData.t * 9) * 0.4, 1 + q * 4, -q * 0.8); p.scale.setScalar(0.6 + q * 1.6); p.material.opacity = 0.55 * (1 - q); });
    }
    cowHead.rotation.z = Math.sin(t * 0.7) * 0.25 - 0.15;
    placeCamera(t);
    renderer.render(scene, camera);
  }

  // ---------- Picking: nearest spot on screen, with a big forgiving radius ----------
  const v = new THREE.Vector3();
  function pick(px, py) {
    let best = 0, bd = Infinity;
    for (const sp of spots) {
      for (const y of [0.5, sp.marker.position.y]) {
        v.set(sp.s.pos[0], y, sp.s.pos[1]).project(camera);
        const sx = ((v.x + 1) / 2) * W, sy = ((1 - v.y) / 2) * H, d = Math.hypot(sx - px, sy - py);
        if (d < bd) { bd = d; best = sp.s.n; }
      }
    }
    return bd <= Math.max(64, Math.min(W, H) * 0.14) ? best : 0;
  }

  // ---------- Actions used by the game ----------
  function setMarker(n, kind) { const sp = spots[n - 1]; sp.state = kind; sp.marker.material.map = markerTexture(kind, n); sp.marker.material.needsUpdate = true; sp.ring.visible = kind === 'todo'; }
  function snapshot() {
    renderer.render(scene, camera);
    const src = renderer.domElement, hud = $('hud').getBoundingClientRect(), shEl = $('sheet');
    const sx = src.width / W, top = hud.bottom * sx, bottom = (W >= 900 ? H : H - shEl.offsetHeight) * sx, right = (W >= 900 ? shEl.offsetLeft : W) * sx;
    let h = bottom - top, w = h * (4 / 3); if (w > right) { w = right; h = (w * 3) / 4; }
    const c = document.createElement('canvas'); c.width = 640; c.height = 480; const x = c.getContext('2d');
    x.fillStyle = '#CFEFFF'; x.fillRect(0, 0, 640, 480);
    try { x.drawImage(src, (right - w) / 2, top + (bottom - top - h) / 2, w, h, 0, 0, 640, 480); } catch (e) {}
    return c.toDataURL('image/jpeg', 0.82);
  }
  async function flyReport(n) {
    const p = SPOTS[n - 1].pos, from = new THREE.Vector3(p[0], 1.2, p[1]), to = new THREE.Vector3(8, 4.2, -8.2);
    const paper = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, 0.5), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    const glow = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 0), new THREE.MeshBasicMaterial({ color: '#66CC00', transparent: true, opacity: 0.7 }));
    paper.add(glow); island.add(paper); sfx.whoosh();
    aim('overview');
    await anim(1.5, (k) => { paper.position.lerpVectors(from, to, k); paper.position.y += Math.sin(k * Math.PI) * 6; paper.rotation.set(k * 6, k * 9, 0); });
    island.remove(paper);
    const office = island.children.find((c) => c.position.x === 8 && c.position.z === -8.2);
    await anim(0.4, (k) => office && office.scale.set(6 * (1 + Math.sin(k * Math.PI) * 0.06), 3.6 * (1 + Math.sin(k * Math.PI) * 0.1), 4));
  }
  async function drive(route, t0) {
    const pts = route.map(([x, z]) => new THREE.Vector3(x, 0, z));
    const lens = []; let total = 0; for (let i = 1; i < pts.length; i++) { lens.push(pts[i].distanceTo(pts[i - 1])); total += lens[i - 1]; }
    sfx.truck();
    await anim(total / 7, (k) => {
      let d = k * total, i = 0; while (i < lens.length - 1 && d > lens[i]) { d -= lens[i]; i++; }
      const a = pts[i], b = pts[i + 1]; truck.position.lerpVectors(a, b, Math.min(1, d / lens[i]));
      const want = Math.atan2(-(b.z - a.z), b.x - a.x); let dr = want - truck.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); truck.rotation.y += dr * 0.25;
      truck.position.y = Math.abs(Math.sin(k * total * 3)) * 0.04;
    }, (k) => k);
  }
  async function truckClean(n, t) {
    const sp = spots[n - 1];
    aim('spot', n);
    await drive(SPOTS[n - 1].route, t); if (!alive(t)) return;
    const dest = truck.position.clone().add(new THREE.Vector3(0, 1.4, 0)).sub(sp.g.position);
    sp.fire.forEach((f) => (f.visible = false));
    await Promise.all(sp.pieces.map((m, i) => { const h = m.userData.home.clone(); return wait(i * 40).then(() => anim(0.55, (k) => { m.position.lerpVectors(h, dest, k); m.position.y += Math.sin(k * Math.PI) * 1.6; m.scale.setScalar(m.userData.sc * (1 - k * 0.9)); })); }));
    sp.pile.visible = false; if (!alive(t)) return;
    await drive([...SPOTS[n - 1].route].reverse(), t);
    truck.rotation.y = Math.PI;
  }
  async function bloom(n) {
    const sp = spots[n - 1]; sp.clean = true;
    const c0 = new THREE.Color('#7A6A55'), c1 = new THREE.Color('#7CC35A'); sp.decal.material = sp.decal.material.clone();
    sp.flowers.visible = true;
    await anim(0.9, (k) => { sp.decal.material.color.copy(c0).lerp(c1, Math.min(1, k)); sp.flowers.scale.setScalar(Math.max(0.001, k)); }, backOut);
  }
  async function finale() { rainbow.visible = true; await anim(1.6, (k) => rainbow.scale.setScalar(Math.max(0.001, k)), backOut); }
  function reset() {
    anims.length = 0; parkTruck(); rainbow.visible = false;
    for (const sp of spots) {
      sp.clean = false; sp.pile.visible = true; sp.fire.forEach((f) => (f.visible = true));
      sp.pieces.forEach((m) => { m.position.copy(m.userData.home); m.scale.setScalar(m.userData.sc); });
      sp.decal.material.color.set('#7A6A55'); sp.flowers.visible = false; sp.flowers.scale.setScalar(0.001); setMarker(sp.s.n, 'todo');
    }
    aim('overview');
  }

  // Taps on the 3D view: short, still presses only, so a shaky or double touch does nothing odd.
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || down.id !== e.pointerId) return; const d = down; down = null;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 30 || performance.now() - d.t > 1200) return;
    const n = pick(e.clientX, e.clientY); if (n) api.onTap(n);
  });
  canvas.addEventListener('pointercancel', () => (down = null));
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); });

  const api = { layout, aim, setMarker, snapshot, flyReport, truckClean, bloom, finale, reset, onTap: () => {}, is3d: true };
  layout(); cam.dist = goal.dist * 1.6; cam.az = goal.az - 0.5; requestAnimationFrame(frame);
  return api;
}

// Without WebGL the game still works: spots become big buttons above the sheet.
function fallbackWorld() {
  $('c').hidden = true; const box = $('fallback'); box.hidden = false;
  const state = {};
  const draw = () => { box.innerHTML = SPOTS.map((s) => `<button data-n="${s.n}" class="${state[s.n] === 'done' ? 'd' : ''}">${state[s.n] === 'done' ? '✓ ' : ''}Spot ${s.n}<br><small>${esc(s.name)}</small></button>`).join(''); };
  box.addEventListener('click', (e) => { const b = e.target.closest('[data-n]'); if (b) api.onTap(+b.dataset.n); });
  const api = {
    layout() {}, aim() {}, setMarker(n, k) { state[n] = k; draw(); },
    snapshot() { const c = document.createElement('canvas'); c.width = 640; c.height = 480; const x = c.getContext('2d'); x.fillStyle = '#5E6672'; x.fillRect(0, 0, 640, 480); x.fillStyle = '#FF7043'; x.beginPath(); x.moveTo(320, 120); x.lineTo(400, 380); x.lineTo(240, 380); x.fill(); return c.toDataURL('image/jpeg', 0.8); },
    flyReport: () => wait(900), truckClean: () => wait(1500), bloom: () => wait(300), finale: () => wait(300),
    reset() { for (const k in state) delete state[k]; draw(); }, onTap() {}, is3d: false,
  };
  draw(); return api;
}

// ---------- Matching a photo of a printed card ----------
const CARD_SRC = [1, 2, 3, 4].map((i) => A(`img/card${i}.jpg`));
const FEAT = [];
function toCanvas(img, rot) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = Math.min(1, 400 / Math.max(w, h));
  const c = document.createElement('canvas'); const W = Math.round(w * k), H = Math.round(h * k);
  c.width = rot ? H : W; c.height = rot ? W : H; const x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); x.rotate((rot * Math.PI) / 180); x.drawImage(img, -W / 2, -H / 2, W, H); return c;
}
function feat(src, frac) {
  const w = src.width, h = src.height, s = Math.min(w / 4, h / 3) * frac, cw = 4 * s, ch = 3 * s;
  const c = document.createElement('canvas'); c.width = 32; c.height = 24; const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(src, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, 32, 24); const d = x.getImageData(0, 0, 32, 24).data;
  const hist = new Float32Array(72), lay = new Float32Array(48);
  for (let i = 0; i < 768; i++) {
    const r = d[i * 4] / 255, g = d[i * 4 + 1] / 255, b = d[i * 4 + 2] / 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), vv = mx, ss = mx ? (mx - mn) / mx : 0; let hh = 0;
    if (mx !== mn) { hh = mx === r ? ((g - b) / (mx - mn)) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4; hh = (hh * 60 + 360) % 360; }
    hist[Math.min(7, Math.floor(hh / 45)) * 9 + Math.min(2, Math.floor(ss * 3)) * 3 + Math.min(2, Math.floor(vv * 3))] += 1 / 768;
    const px = i % 32, py = Math.floor(i / 32); lay[Math.floor(py / 4) * 8 + Math.floor(px / 4)] += (0.3 * r + 0.59 * g + 0.11 * b) / 16;
  }
  const m = lay.reduce((a, b) => a + b) / 48; let sd = 0; for (let i = 0; i < 48; i++) { lay[i] -= m; sd += lay[i] * lay[i]; } sd = Math.sqrt(sd) || 1; for (let i = 0; i < 48; i++) lay[i] /= sd;
  return { hist, lay };
}
const score = (a, b) => { let hi = 0, co = 0; for (let i = 0; i < 72; i++) hi += Math.min(a.hist[i], b.hist[i]); for (let i = 0; i < 48; i++) co += a.lay[i] * b.lay[i]; return 0.65 * hi + 0.35 * (co + 1) / 2; };
CARD_SRC.forEach((src, i) => { const im = new Image(); im.onload = () => { try { FEAT[i] = feat(toCanvas(im, 0), 0.7); } catch (e) {} }; im.src = src; });
function match(img) {
  const best = [0, 0, 0, 0];
  for (const rot of [0, 90, 270]) { const cv = toCanvas(img, rot); for (const fr of [0.5, 0.65, 0.8]) { const f = feat(cv, fr); FEAT.forEach((r, i) => { if (r) best[i] = Math.max(best[i], score(f, r)); }); } }
  const ord = best.map((s, i) => [s, i]).sort((a, b) => b[0] - a[0]); const gap = ord[0][0] - ord[1][0];
  if (ord[0][0] < 0.55 || gap < 0.02) return null;
  return { card: ord[0][1] + 1, conf: Math.min(96, Math.round(74 + gap * 250)) };
}

// ---------- Screens ----------
function intro() {
  mode = 'intro'; R = null; setDay(null); world.aim('overview');
  sheet(`<p class="kicker">GEODHA · booth demo</p>
  <h1>Clean up this street</h1>
  <p class="sub">There are 5 garbage spots on this street. Report each one like you would in the GEODHA app, then make sure it really gets fixed.</p>
  <button class="btn" data-a="start">Start</button>
  <button class="btn w" data-a="card">${ICON.cam} Snap a printed photo card</button>
  <p class="foot">A practice version of the app. Nothing you do here is sent anywhere.</p>`);
}
function overview() {
  mode = 'overview'; R = null; focused = 0; setDay(null); world.aim('overview');
  const n = nextSpot(); if (!n) return finish();
  sheet(`${dots()}<h1>Tap a garbage spot</h1>
  <p class="sub">Look for the yellow markers, or jump straight to one.</p>
  <button class="btn" data-a="go" data-v="${n}">Go to spot ${n}</button>
  <div class="row"><button class="btn w" data-a="card">${ICON.cam} Photo card</button>${G.done.length ? '<button class="btn w" data-a="finish">Finish</button>' : ''}</div>`, 'sm');
}
function focus(n) {
  mode = 'focus'; focused = n; world.aim('spot', n); sfx.tap();
  const s = SPOTS[n - 1];
  if (G.done.includes(n)) {
    return sheet(`${dots()}<p class="kicker">Spot ${n} of 5 · ${esc(s.name)}</p><h1>Already fixed. Nice work!</h1>
    <button class="btn" data-a="go" data-v="${nextSpot(n) || n}">Next spot</button><button class="btn w" data-a="overview">See the whole street</button>`, 'sm');
  }
  sheet(`${dots()}<p class="kicker">Spot ${n} of 5 · ${esc(s.name)}</p>
  <h1>${esc(s.hint)}</h1>
  <p class="sub">Snap a photo to start a report.</p>
  <button class="btn" data-a="snap">${ICON.cam} Snap photo</button>
  <div class="row"><button class="btn w" data-a="overview">All spots</button><button class="btn w" data-a="go" data-v="${nextSpot(n) || n}">Next spot ›</button></div>`, 'sm');
}
async function snap(n, photo, conf) {
  const t = token, s = SPOTS[n - 1];
  mode = 'busy';
  const f = $('flash'); f.classList.add('on'); sfx.shutter(); try { navigator.vibrate && navigator.vibrate(25); } catch (e) {}
  const img = photo || (s.card ? CARD_SRC[s.card - 1] : world.snapshot());
  setTimeout(() => f.classList.remove('on'), 90);
  R = { spot: s, img, own: !!photo, conf: conf || s.conf, ai: photo && conf ? s.cat : s.ai, sel: photo && conf ? s.cat : s.ai, size: s.size, id: 'DEMO-' + Math.floor(10000 + Math.random() * 89999), pts: 0, fixedAI: false };
  addPts(10, 'photo added');
  const st = ['Checking the photo', 'Looking for waste', 'Finding your ward'];
  sheet(`<p class="kicker">Analysing</p><div class="photo"><img src="${img}" alt="Your photo of spot ${n}"><div class="scan"></div></div>
  <ul class="steps" id="st">${st.map((x) => `<li><i></i>${x}</li>`).join('')}</ul>`, 'lg');
  for (let i = 0; i < st.length; i++) { await wait(420); if (!alive(t)) return; const li = $('st').children[i]; li.classList.add('on'); li.firstChild.textContent = '✓'; }
  await wait(300); if (!alive(t)) return;
  review();
}
function review(keep = false) {
  mode = 'review';
  const s = R.spot, wrong = R.ai !== s.cat;
  const chip = (c) => `<button class="chip ${c.id === R.sel ? 'sel' : ''}" data-a="cat" data-v="${c.id}"><span class="dot" style="background:${c.color}"></span>${c.label}</button>`;
  const desc = R.sel === s.cat ? s.desc : GENERIC[R.sel];
  sheet(`<p class="kicker">Review details</p>
  <div class="cardx shot"><img src="${R.img}" alt=""><div class="fact">GPS location<small>${esc(s.name)}, demo street, Bengaluru (demo location)</small></div></div>
  <div class="cardx"><p class="lbl"><span>AI SUGGESTION · TAP TO CORRECT</span><span class="sure ${wrong && !R.fixedAI ? 'lo' : ''}">${R.conf}% SURE</span></p>
   <div class="chips">${CATS.map(chip).join('')}</div>
   ${wrong && !R.fixedAI ? '<p class="hint">THE AI ISN\'T SURE. IS IT REALLY LITTER? TAP THE RIGHT TYPE.</p>' : ''}</div>
  <div class="cardx"><p class="lbl">SIZE</p><div class="chips s">${SIZES.map(([id, l]) => `<button class="chip ${id === R.size ? 'sel' : ''}" data-a="size" data-v="${id}">${l}</button>`).join('')}</div></div>
  <div class="cardx"><p class="lbl">DESCRIPTION</p><div class="desc">${esc(desc)}</div><p class="hint">WRITTEN BY AI · YOU CAN EDIT IT IN THE REAL APP</p></div>
  <button class="btn" data-a="submit">Submit report</button>
  <button class="btn w" data-a="cancel">Cancel</button>`, 'lg', keep);
}
async function submitted() {
  const t = token, s = R.spot, n = s.n;
  mode = 'busy'; addPts(15, 'report submitted'); badge('first');
  world.setMarker(n, 'sent');
  const c = cat(R.sel), right = R.sel === s.cat;
  const steps = [['Report submitted', 0], ['Checked by 3 neighbours nearby', 0], [`Complaint filed: ${R.id}`, 1], ['Assigned to the ward team', 1]];
  sheet(`<p class="kicker">Report ${R.id}</p><h1>Sent to the right team</h1>
  <div class="cardx dept"><span class="ic" aria-hidden="true">${c.ic}</span><div class="fact">Filed with<small>${esc(c.dept)}</small></div></div>
  ${right ? '' : `<p class="hint" style="margin:-4px 0 10px">IN THE REAL APP, PICKING THE RIGHT TYPE SENDS IT TO THE RIGHT TEAM. THIS ONE IS REALLY ${esc(cat(s.cat).label.toUpperCase())}.</p>`}
  <ul class="steps" id="tl">${steps.map(([x]) => `<li><i></i>${esc(x)}</li>`).join('')}</ul>`);
  setDay(0);
  const fly = world.flyReport(n);
  for (let i = 0; i < steps.length; i++) { await wait(i ? 650 : 300); if (!alive(t)) return; setDay(steps[i][1]); const li = $('tl').children[i]; li.classList.add('on'); li.firstChild.textContent = '✓'; }
  await fly; await wait(500); if (!alive(t)) return;
  if (!G.falseClosureShown) falseClosure(); else onTheWay();
}
// The first report a visitor makes gets "closed" without anyone cleaning it, so they see why checking matters.
function falseClosure() {
  const n = R.spot.n; G.falseClosureShown = true; R.falseClosure = true;
  mode = 'check1'; setDay(3); world.setMarker(n, 'closed'); world.aim('spot', n); sfx.buzz();
  sheet(`<p class="kicker">Day 3</p><span class="status">Closed by officials</span>
  <h1 style="margin-top:8px">The ward marked it fixed. Is it?</h1>
  <p class="sub">GEODHA asks people nearby to check. Look at the spot above.</p>
  <div class="row"><button class="btn r" data-a="dirty">Still dirty</button><button class="btn" data-a="clean">It's clean</button></div>`);
}
async function reopened() {
  const t = token, n = R.spot.n;
  mode = 'busy'; addPts(25, 'caught a false closure'); badge('check'); R.pts += 25;
  world.setMarker(n, 'sent');
  sheet(`<p class="kicker">Day 4</p><span class="status bad">Reopened</span>
  <h1 style="margin-top:8px">Good catch. The ward has been told.</h1>
  <p class="sub">Your check reopened the complaint. The truck is on its way for real this time.</p>`);
  await wait(900); if (!alive(t)) return; setDay(4);
  await world.truckClean(n, t); if (!alive(t)) return;
  confirmClean();
}
async function onTheWay() {
  const t = token, n = R.spot.n;
  mode = 'busy'; setDay(2);
  sheet(`<p class="kicker">Day 2</p><h1>The ward team is on the way</h1><p class="sub">Watch the truck clean up the spot.</p>`, 'sm');
  await world.truckClean(n, t); if (!alive(t)) return;
  confirmClean();
}
function confirmClean() {
  const n = R.spot.n; mode = 'check2'; world.setMarker(n, 'closed'); world.aim('spot', n); sfx.buzz();
  sheet(`<p class="kicker">Day ${R.falseClosure ? 5 : 3}</p><span class="status">Closed by officials</span>
  <h1 style="margin-top:8px">Is it really clean now?</h1>
  <p class="sub">Take a look at the spot above.</p>
  <div class="row"><button class="btn r" data-a="dirty2">Still dirty</button><button class="btn" data-a="clean2">It's clean</button></div>`);
  setDay(R.falseClosure ? 5 : 3);
}
async function fixed() {
  const t = token, n = R.spot.n;
  mode = 'busy'; G.done.push(n); world.setMarker(n, 'done'); addPts(20, 'confirmed the fix');
  await world.bloom(n); if (!alive(t)) return;
  if (G.done.length === 5) { badge('all'); sfx.win(); confetti(); await world.finale(); if (!alive(t)) return; return finish(); }
  confetti();
  mode = 'fixed';
  sheet(`${dots()}<span class="status ok">Resolved · confirmed by you</span>
  <h1 style="margin-top:8px">Spot ${n} is fixed!</h1>
  <p class="sub">${G.done.length} of 5 spots fixed. Every spot you fix turns green.</p>
  <button class="btn" data-a="go" data-v="${nextSpot(n)}">Next spot</button>
  <button class="btn w" data-a="finish">Finish and see my score</button>`);
  R = null; setDay(null);
}
function finish() {
  mode = 'finish'; R = null; setDay(null); world.aim('overview');
  const all = G.done.length === 5;
  sheet(`<p class="kicker">${all ? 'Ward champion!' : 'Your score'}</p>
  <div class="big">${G.pts} pts</div>
  <p class="sub" style="margin-top:6px">${G.done.length} of 5 spots fixed${all ? '. The whole street is clean.' : '.'}</p>
  <div class="badges">${BADGES.map((b) => `<div class="badge ${G.badges.includes(b.id) ? 'got' : 'lock'}"><div class="m">${b.m}</div>${b.name}</div>`).join('')}</div>
  <p class="sub">In the real GEODHA app, reports go on a public map and to the right department, and neighbours check that closures are real.</p>
  ${all ? '' : '<button class="btn" data-a="overview">Keep playing</button>'}
  <button class="btn y" data-a="again">Play again (next visitor)</button>
  <p class="foot">Practice version for event booths. The real app is at <a href="https://www.geodha.org" target="_blank" rel="noopener">geodha.org</a></p>`);
}
function chooseCard(photo) {
  mode = 'choose';
  sheet(`<p class="kicker">Photo card</p><h1>Which card did you snap?</h1><p class="sub">The photo wasn't clear enough to tell. Tap the matching card.</p>
  <div class="picks">${[1, 2, 3, 4].map((i) => `<button class="cardpick" data-a="pick" data-v="${i}"><img src="${CARD_SRC[i - 1]}" alt="Photo card ${i}"><span>Card ${i}</span></button>`).join('')}</div>
  <button class="btn w" data-a="overview">Cancel</button>`, 'lg');
  chooseCard.photo = photo;
}
function fromCard(cardN, photo, conf) {
  const n = (SPOTS.find((x) => x.card === cardN) || {}).n; // card 1 is spot 5 (burning); cards 2 to 4 are spots 2 to 4
  if (!n) return chooseCard(photo);
  if (G.done.includes(n)) { toast(`Spot ${n} is already fixed. Try another card.`); return overview(); }
  world.aim('spot', n); focused = n; snap(n, photo, conf);
}
function reset() { token++; G = freshState(); $('ptsN').textContent = 0; world.reset(); soundIcon(); intro(); }

// ---------- Input ----------
const ACT = {
  start: () => overview(),
  overview: () => overview(),
  go: (v) => focus(+v),
  snap: () => snap(focused),
  cat: (v) => {
    const s = R.spot; if (R.sel === v) return; R.sel = v; sfx.tap();
    if (R.ai !== s.cat && v === s.cat && !R.fixedAI) { R.fixedAI = true; addPts(5, 'you corrected the AI'); badge('ai'); }
    review(true);
  },
  size: (v) => { R.size = v; sfx.tap(); review(true); },
  submit: () => submitted(),
  cancel: () => { R = null; world.setMarker(focused, 'todo'); focus(focused); },
  dirty: () => reopened(),
  clean: () => { sfx.buzz(); toast('Look again: the garbage is still there'); },
  dirty2: () => { sfx.buzz(); toast('Look again: it really is clean now'); },
  clean2: () => fixed(),
  finish: () => finish(),
  again: () => reset(),
  card: () => { sfx.unlock(); const c = $('cam'); c.value = ''; c.click(); },
  pick: (v) => fromCard(+v, chooseCard.photo, 90),
};
$('sheet').addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  lastTap = performance.now();
  if (locked()) return; lock(380); sfx.unlock();
  const f = ACT[b.dataset.a]; if (f) f(b.dataset.v);
});
world.onTap = (n) => {
  lastTap = performance.now();
  if (locked()) return; lock(380); sfx.unlock();
  if (mode === 'intro' || mode === 'overview' || mode === 'fixed' || mode === 'finish') return focus(n);
  if (mode === 'focus') return n === focused && !G.done.includes(n) ? snap(n) : focus(n);
};
$('snd').addEventListener('click', () => { G.sound = !G.sound; soundIcon(); if (G.sound) sfx.tap(); });
$('cam').addEventListener('change', (e) => {
  const file = e.target.files && e.target.files[0]; if (!file) return;
  const url = URL.createObjectURL(file); const im = new Image();
  im.onload = () => {
    const c = document.createElement('canvas'); const k = Math.min(1, 900 / Math.max(im.naturalWidth, im.naturalHeight));
    c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    let m = null; try { m = match(im); } catch (err) {}
    const photo = c.toDataURL('image/jpeg', 0.8); URL.revokeObjectURL(url);
    token++; if (m) fromCard(m.card, photo, m.conf); else chooseCard(photo);
  };
  im.onerror = () => toast('Could not open that photo');
  im.src = url;
});
// A booth phone left alone for 4 minutes goes back to the start for the next visitor.
setInterval(() => { if (performance.now() - lastTap > 240000 && (G.pts > 0 || mode !== 'intro') && !mode.startsWith('check') && mode !== 'busy') { lastTap = performance.now(); reset(); } }, 15000);

$('logo').src = A('img/logo.png');
soundIcon();
intro();
