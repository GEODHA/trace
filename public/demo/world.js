// The low-poly street: a walkable island with five garbage spots, a ward office and a garbage truck.
import * as THREE from './three.module.min.js';
import { ALL as SPOTS, DEPOT } from './data.js?v=20261211q';

const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function makeWorld() {
  const canvas = $('c');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: (window.devicePixelRatio || 1) < 2, alpha: true, powerPreference: 'low-power' });
  } catch (e) { return null; }
  if (!renderer.getContext()) return null;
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
    const decal = new THREE.Mesh(new THREE.CircleGeometry(s.mega ? 2.5 : 1.55, s.mega ? 12 : 9), new THREE.MeshLambertMaterial({ color: '#7A6A55', flatShading: true })); decal.rotation.x = -Math.PI / 2; decal.position.y = 0.16; g.add(decal);
    const pile = new THREE.Group(); g.add(pile);
    const pieces = [];
    const add = (geo, color, x, y, z, sc = 1) => { const m = new THREE.Mesh(geo, M(color)); m.position.set(x, 0.16 + y, z); m.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3)); m.scale.setScalar(sc); m.userData.home = m.position.clone(); m.userData.sc = sc; pile.add(m); pieces.push(m); return m; };
    const fire = [], smoke = [];
    if (s.cat === 'littering') {
      for (let i = 0; i < 18; i++) { const a = rnd(0, 6.3), r = rnd(0.2, 1.35); add(i % 3 ? new THREE.BoxGeometry(0.3, 0.06, 0.2) : new THREE.TetrahedronGeometry(0.18), PLASTIC[i % PLASTIC.length], Math.cos(a) * r, 0.04, Math.sin(a) * r * 0.7); }
      add(new THREE.CylinderGeometry(0.09, 0.09, 0.35, 6), '#9CD3F0', 0.5, 0.1, 0.2); add(new THREE.CylinderGeometry(0.09, 0.09, 0.35, 6), '#66CC00', -0.6, 0.1, -0.3);
    } else if (s.mega) {
      // A mega dump: a wide mound of mixed garbage, taller than a person, with bags, tyres and sacks.
      for (let i = 0; i < 34; i++) { const a = rnd(0, 6.3), r = Math.sqrt(Math.random()) * 2.1, h = Math.max(0, 1.5 - r * 0.7); add(new THREE.DodecahedronGeometry(rnd(0.35, 0.8), 0), ['#3E3E3E', '#5D4037', '#263238', '#6D6D6D', '#4E4234'][i % 5], Math.cos(a) * r, h * rnd(0.6, 1) + 0.1, Math.sin(a) * r * 0.75); }
      for (let i = 0; i < 22; i++) { const a = rnd(0, 6.3), r = rnd(0.2, 2.2), h = Math.max(0.1, 1.7 - r * 0.75); add(new THREE.IcosahedronGeometry(rnd(0.22, 0.4), 0), PLASTIC[i % PLASTIC.length], Math.cos(a) * r, h, Math.sin(a) * r * 0.75); }
      for (let i = 0; i < 3; i++) { const t = add(new THREE.TorusGeometry(0.32, 0.12, 5, 10), '#1A1A1A', rnd(-1.6, 1.6), 0.15, rnd(-1.2, 1.2)); t.rotation.set(-Math.PI / 2 + rnd(-0.4, 0.4), 0, 0); }
      for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(0.55, 0.4, 0.4), ['#E8E0C8', '#D7CCA8'][i % 2], rnd(-1.8, 1.8), 0.25, rnd(-1.4, 1.4));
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
    const ring = new THREE.Mesh(new THREE.RingGeometry(s.mega ? 2.45 : 1.45, s.mega ? 2.8 : 1.75, 28), new THREE.MeshBasicMaterial({ color: '#FFCC00', transparent: true, opacity: 0.85, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.19; g.add(ring);
    const marker = new THREE.Sprite(new THREE.SpriteMaterial({ map: markerTexture('todo', s.n), depthTest: false })); marker.scale.set(1.6, 1.6, 1); marker.position.y = 3; marker.renderOrder = 10; g.add(marker);
    const flowers = new THREE.Group(); g.add(flowers);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28, r = i ? 0.9 : 0; const f = new THREE.Group(); f.position.set(Math.cos(a) * r, 0.16, Math.sin(a) * r * 0.7); box(f, 0.05, 0.45, 0.05, '#2E7D32', 0, 0, 0); mesh(f, new THREE.IcosahedronGeometry(0.17, 0), ['#FF80AB', '#FFEB3B', '#FFFFFF', '#FF7043'][i % 4], 0, 0.5, 0); flowers.add(f); }
    const sap = tree(0, 0, 0.55); island.remove(sap); sap.position.set(0, 0.1, 0); flowers.add(sap);
    flowers.scale.setScalar(0.001); flowers.visible = false;
    return { s, g, decal, pile, pieces, fire, smoke, ring, marker, flowers, state: 'todo', clean: false };
  });

  // Rainbow for the finale.
  const rainbow = new THREE.Group(); rainbow.position.set(0, 0, -3); rainbow.visible = false; island.add(rainbow);
  ['#E53935', '#FB8C00', '#FDD835', '#43A047', '#1E88E5', '#8E24AA'].forEach((c, i) => { const t = new THREE.Mesh(new THREE.TorusGeometry(10 - i * 0.45, 0.24, 4, 28, Math.PI), new THREE.MeshBasicMaterial({ color: c })); rainbow.add(t); });

  // ---------- The player ----------
  const player = new THREE.Group(); island.add(player);
  const body = new THREE.Group(); player.add(body);
  const legL = box(body, 0.2, 0.62, 0.22, '#2F3B52', -0.13, 0, 0), legR = box(body, 0.2, 0.62, 0.22, '#2F3B52', 0.13, 0, 0);
  box(body, 0.56, 0.62, 0.34, '#16864F', 0, 0.6, 0);
  box(body, 0.58, 0.12, 0.36, '#FFCC00', 0, 0.98, 0);
  const armL = box(body, 0.14, 0.56, 0.16, '#C68E64', -0.36, 0.62, 0), armR = box(body, 0.14, 0.56, 0.16, '#C68E64', 0.36, 0.62, 0);
  box(body, 0.34, 0.34, 0.32, '#C68E64', 0, 1.1, 0);
  box(body, 0.38, 0.12, 0.36, '#2B2118', 0, 1.42, 0);
  box(body, 0.06, 0.06, 0.02, '#18231C', -0.08, 1.28, 0.165); box(body, 0.06, 0.06, 0.02, '#18231C', 0.08, 1.28, 0.165);
  const ph = box(body, 0.16, 0.26, 0.04, '#18231C', 0.3, 0.92, 0.24); ph.visible = false;
  const youRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 20), new THREE.MeshBasicMaterial({ color: '#2863A7', side: THREE.DoubleSide })); youRing.rotation.x = -Math.PI / 2; youRing.position.y = 0.17; player.add(youRing);
  for (const l of [legL, legR, armL, armR]) { l.geometry = l.geometry.clone(); l.geometry.translate(0, -0.5, 0); l.position.y += l.scale.y / 2; }
  const START = [1.2, 5.6];
  const P = { x: START[0], z: START[1], h: Math.PI, moving: 0, target: null, stuck: 0 };

  // Things you can't walk through: [centre x, centre z, half width, half depth].
  const OB = [
    [-8.6, -8, 2.2, 2], [-4.9, -9.6, 1.4, 1.5], [-9.8, -3.6, 1.3, 1.2], [-6.2, -2.3, 2.8, 0.18], [8, -8.2, 3, 2],
    [4.8, 10.4, 1.5, 1.3], [7.8, 10.4, 1.4, 1.3], [5.9, -3.6, 0.25, 0.25], [5.9, -5.4, 0.25, 0.25], [7.1, -4.5, 0.3, 1.3],
    [-3.9, 9.4, 0.7, 0.6], [6.2, -5.9, 0.3, 0.3], [9.8, -5.9, 0.3, 0.3], [-8.3, 8.9, 0.85, 0.3], [4.3, 6.05, 1, 0.3],
    ...[[-3.9, -5.2], [11, -4.4], [-10.3, 7], [-9.4, 10.6], [-5.2, 10.9], [-4.3, 8.2], [11.2, 4.9], [-11, -11], [11.2, -11.2]].map(([x, z]) => [x, z, 0.3, 0.3]),
  ];
  const R = 0.33, LIM = 11.4;
  function collide() {
    P.x = Math.max(-LIM, Math.min(LIM, P.x)); P.z = Math.max(-LIM, Math.min(LIM, P.z));
    for (const [cx, cz, hw, hd] of OB) {
      const dx = P.x - cx, dz = P.z - cz, px = hw + R - Math.abs(dx), pz = hd + R - Math.abs(dz);
      if (px > 0 && pz > 0) { if (px < pz) P.x += Math.sign(dx || 1) * px; else P.z += Math.sign(dz || 1) * pz; }
    }
  }
  let joy = { x: 0, y: 0 };
  const keys = new Set();
  window.addEventListener('keydown', (e) => { if (e.target.closest && e.target.closest('input,textarea')) return; const k = e.key.toLowerCase(); if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { keys.add(k); P.target = null; e.preventDefault(); } });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());
  const AZ = 0.62; // camera's fixed compass angle
  function stepPlayer(dt) {
    let ix = joy.x, iy = joy.y;
    if (keys.has('a') || keys.has('arrowleft')) ix -= 1; if (keys.has('d') || keys.has('arrowright')) ix += 1;
    if (keys.has('w') || keys.has('arrowup')) iy -= 1; if (keys.has('s') || keys.has('arrowdown')) iy += 1;
    let mx = 0, mz = 0, speed = 0;
    const il = Math.hypot(ix, iy);
    if (il > 0.12) {
      P.target = null;
      const sx = ix / Math.max(1, il), sy = iy / Math.max(1, il);
      // Screen up is away from the camera.
      mx = sx * Math.cos(AZ) + sy * Math.sin(AZ); mz = -sx * Math.sin(AZ) + sy * Math.cos(AZ);
      speed = 4.4 * Math.min(1, il);
    } else if (P.target) {
      const dx = P.target[0] - P.x, dz = P.target[1] - P.z, d = Math.hypot(dx, dz);
      if (d < 0.15) { P.target = null; if (api.onArrive) api.onArrive(); } else { mx = dx / d; mz = dz / d; speed = Math.min(4.4, 2 + d * 3); }
    }
    if (speed) {
      const ox = P.x, oz = P.z, ml = Math.hypot(mx, mz) || 1;
      P.x += (mx / ml) * speed * dt; P.z += (mz / ml) * speed * dt; collide();
      const moved = Math.hypot(P.x - ox, P.z - oz);
      if (P.target) { if (moved < speed * dt * 0.25) { if ((P.stuck += dt) > 0.5) { P.target = null; P.stuck = 0; } } else P.stuck = 0; }
      const want = Math.atan2(mx, mz); let dr = want - P.h; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); P.h += dr * Math.min(1, dt * 12);
      P.moving = Math.min(1, P.moving + dt * 6);
    } else P.moving = Math.max(0, P.moving - dt * 6);
  }
  let walkT = 0;
  function posePlayer(dt) {
    walkT += dt * 9 * P.moving;
    const sw = Math.sin(walkT) * 0.7 * P.moving;
    player.position.set(P.x, 0.15, P.z); player.rotation.y = P.h;
    legL.rotation.x = sw; legR.rotation.x = -sw;
    if (ph.visible) { armR.rotation.x = -1.2; armL.rotation.x = -sw * 0.8; } else { armL.rotation.x = -sw * 0.8; armR.rotation.x = sw * 0.8; }
    body.position.y = Math.abs(Math.sin(walkT)) * 0.06 * P.moving;
  }
  function nearSpot(max = 3.1) {
    let best = 0, bd = max;
    for (const s of SPOTS) { const d = Math.hypot(s.pos[0] - P.x, s.pos[1] - P.z); if (d < bd) { bd = d; best = s.n; } }
    return best;
  }

  // ---------- Animation ----------
  const anims = [];
  const easeIO = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
  const backOut = (k) => { const c = 1.7; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
  const anim = (dur, fn, ease = easeIO) => new Promise((res) => anims.push({ t: 0, dur, fn, ease, res }));

  // ---------- Camera: follows the player from a fixed angle ----------
  const cam = { tx: P.x, tz: P.z, dist: 30 };
  let W = 1, H = 1, tanV = 0.3, tanH = 0.3, free = null, wide = false;
  function layout() {
    W = window.innerWidth; H = window.innerHeight; renderer.setSize(W, H, false);
    let x0 = 0, x1 = W, y0 = 60, y1 = H - 10;
    if (free) ({ x0, x1, y0, y1 } = free);
    if (x1 - x0 < 160) x1 = x0 + 160; if (y1 - y0 < 160) y1 = y0 + 160;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, dx = cx - W / 2, dy = cy - H / 2;
    const FW = W + 2 * Math.abs(dx), FH = H + 2 * Math.abs(dy);
    const t20 = Math.tan((20 * Math.PI) / 180);
    camera.fov = (2 * Math.atan((t20 * FH) / H) * 180) / Math.PI; camera.aspect = FW / FH;
    camera.setViewOffset(FW, FH, Math.abs(dx) - dx, Math.abs(dy) - dy, W, H); camera.updateProjectionMatrix();
    tanV = (t20 * (y1 - y0)) / H; tanH = (t20 * (x1 - x0)) / H;
  }
  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', () => setTimeout(layout, 300));
  const EL = 0.92;
  let overview = 0;
  function placeCamera(dt, t) {
    const k = 1 - Math.exp(-dt * 4);
    const want = overview ? Math.max(17.5 / tanH, 15.5 / tanV) : Math.min(34, Math.max(13, 6.2 / tanH, 6.5 / tanV));
    const tx = overview ? 0 : P.x, tz = overview ? 0.5 : P.z;
    cam.tx += (tx - cam.tx) * k; cam.tz += (tz - cam.tz) * k; cam.dist += (want - cam.dist) * (1 - Math.exp(-dt * 2.5));
    const az = AZ + (overview ? Math.sin(t * 0.25) * 0.07 : 0);
    camera.position.set(cam.tx + cam.dist * Math.cos(EL) * Math.sin(az), cam.dist * Math.sin(EL), cam.tz + cam.dist * Math.cos(EL) * Math.cos(az));
    camera.lookAt(cam.tx, 0.4, cam.tz);
  }

  // ---------- The phone camera: a second small renderer that sees what the player sees ----------
  let vf = null, vfOn = false, vfLast = 0;
  const vfCam = new THREE.PerspectiveCamera(55, 4 / 3, 0.2, 200);
  function vfEnsure() {
    if (vf) return vf;
    const c = document.createElement('canvas'); c.width = 480; c.height = 360; c.className = 'vf';
    try { vf = new THREE.WebGLRenderer({ canvas: c, antialias: true, preserveDrawingBuffer: true }); vf.setPixelRatio(1); vf.setSize(480, 360, false); vf.setClearColor('#BFE3F2', 1); } catch (e) { vf = null; }
    return vf;
  }
  function aimVf() {
    const n = nearSpot(3.6);
    if (n) {
      const s = SPOTS[n - 1].pos; let dx = P.x - s[0], dz = P.z - s[1]; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
      const k = SPOTS[n - 1].mega ? 5 : 3.3; vfCam.position.set(s[0] + dx * k, SPOTS[n - 1].mega ? 2.6 : 1.9, s[1] + dz * k); vfCam.lookAt(s[0], 0.5, s[1]);
      P.h = Math.atan2(-dx, -dz);
    } else {
      vfCam.position.set(P.x + Math.sin(P.h) * 0.2, 1.55, P.z + Math.cos(P.h) * 0.2);
      vfCam.lookAt(P.x + Math.sin(P.h) * 6, 0.6, P.z + Math.cos(P.h) * 6);
    }
    return n;
  }
  function vfRender() { if (!vfEnsure()) return; player.visible = false; aimVf(); vf.render(scene, vfCam); player.visible = true; }

  // ---------- Frame loop ----------
  const clock = new THREE.Clock(); let slow = 0, frames = 0, adapted = false;
  function frame() {
    requestAnimationFrame(frame);
    if (document.hidden) return;
    const dt = Math.min(clock.getDelta(), 0.1), t = clock.elapsedTime;
    if (!adapted && t > 1) { frames++; if (dt > 0.034) slow++; if (frames > 90) { adapted = true; if (slow > 45 && dpr > 1) { dpr = 1; renderer.setPixelRatio(1); layout(); } } }
    if (api.canMove()) stepPlayer(dt); else P.moving = Math.max(0, P.moving - dt * 6);
    posePlayer(dt);
    for (let i = anims.length - 1; i >= 0; i--) { const a = anims[i]; a.t += dt; const q = Math.min(1, a.t / a.dur); a.fn(a.ease(q)); if (q >= 1) { anims.splice(i, 1); a.res(); } }
    const near = nearSpot();
    for (const sp of spots) {
      sp.marker.scale.setScalar(sp.s.n === near ? 2 : 1.6);
      sp.marker.position.y = 3 + Math.sin(t * 2.4 + sp.s.n) * 0.15;
      if (sp.ring.visible && sp.state === 'todo') { const q = (t * 0.8 + sp.s.n * 0.2) % 1; sp.ring.scale.setScalar(0.85 + q * 0.35); sp.ring.material.opacity = 0.9 * (1 - q); }
      sp.fire.forEach((f) => { f.scale.set(1, 0.75 + Math.abs(Math.sin(t * 9 + f.userData.ph)) * 0.5, 1); });
      sp.smoke.forEach((p) => { if (!sp.fire.length || !sp.fire[0].visible) { p.visible = false; return; } p.visible = true; const q = (t * 0.35 + p.userData.t) % 1; p.position.set(Math.sin(q * 6 + p.userData.t * 9) * 0.4, 1 + q * 4, -q * 0.8); p.scale.setScalar(0.6 + q * 1.6); p.material.opacity = 0.55 * (1 - q); });
    }
    youRing.material.opacity = 1; youRing.scale.setScalar(1 + Math.sin(t * 4) * 0.06);
    cowHead.rotation.z = Math.sin(t * 0.7) * 0.25 - 0.15;
    placeCamera(dt, t);
    renderer.render(scene, camera);
    if (vfOn && t - vfLast > 0.06) { vfLast = t; vfRender(); }
    if (api.onFrame) api.onFrame(near);
  }

  // ---------- Taps on the 3D view: tap the ground to walk there, or a marker to walk to it ----------
  const v = new THREE.Vector3(), ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.15), hit = new THREE.Vector3();
  function pickSpot(px, py) {
    let best = 0, bd = Infinity;
    for (const sp of spots) for (const y of [0.5, sp.marker.position.y]) {
      v.set(sp.s.pos[0], y, sp.s.pos[1]).project(camera);
      const d = Math.hypot(((v.x + 1) / 2) * W - px, ((1 - v.y) / 2) * H - py); if (d < bd) { bd = d; best = sp.s.n; }
    }
    return bd <= Math.max(44, Math.min(W, H) * 0.08) ? best : 0;
  }
  function walkToSpot(n) { const s = SPOTS[n - 1].pos; let dx = P.x - s[0], dz = P.z - s[1]; const d = Math.hypot(dx, dz) || 1; const k = SPOTS[n - 1].mega ? 2.9 : 1.9; P.target = [s[0] + (dx / d) * k, s[1] + (dz / d) * k]; P.stuck = 0; }
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || down.id !== e.pointerId) return; const d = down; down = null;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 30 || performance.now() - d.t > 1200 || !api.canMove()) return;
    const n = pickSpot(e.clientX, e.clientY);
    if (n) { walkToSpot(n); api.onTapSpot && api.onTapSpot(n); return; }
    ray.setFromCamera({ x: (e.clientX / W) * 2 - 1, y: -(e.clientY / H) * 2 + 1 }, camera);
    if (ray.ray.intersectPlane(ground, hit)) { P.target = [Math.max(-LIM, Math.min(LIM, hit.x)), Math.max(-LIM, Math.min(LIM, hit.z))]; P.stuck = 0; api.onTapGround && api.onTapGround(); }
  });
  canvas.addEventListener('pointercancel', () => (down = null));
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); });

  // ---------- Actions used by the game ----------
  function setMarker(n, kind) { const sp = spots[n - 1]; sp.state = kind; sp.marker.material.map = markerTexture(kind, n); sp.marker.material.needsUpdate = true; sp.ring.visible = kind === 'todo'; }
  async function flyReport(n) {
    const p = SPOTS[n - 1].pos, from = new THREE.Vector3(p[0], 1.2, p[1]), to = new THREE.Vector3(8, 4.2, -8.2);
    const paper = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, 0.5), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    const glow = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 0), new THREE.MeshBasicMaterial({ color: '#66CC00', transparent: true, opacity: 0.7 }));
    paper.add(glow); island.add(paper);
    await anim(1.5, (k) => { paper.position.lerpVectors(from, to, k); paper.position.y += Math.sin(k * Math.PI) * 6; paper.rotation.set(k * 6, k * 9, 0); });
    island.remove(paper);
  }
  async function drive(route) {
    const pts = route.map(([x, z]) => new THREE.Vector3(x, 0, z));
    const lens = []; let total = 0; for (let i = 1; i < pts.length; i++) { lens.push(pts[i].distanceTo(pts[i - 1])); total += lens[i - 1]; }
    await anim(total / 6, (k) => {
      let d = k * total, i = 0; while (i < lens.length - 1 && d > lens[i]) { d -= lens[i]; i++; }
      const a = pts[i], b = pts[i + 1]; truck.position.lerpVectors(a, b, Math.min(1, d / lens[i]));
      const want = Math.atan2(-(b.z - a.z), b.x - a.x); let dr = want - truck.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); truck.rotation.y += dr * 0.25;
      truck.position.y = Math.abs(Math.sin(k * total * 3)) * 0.04;
    }, (k) => k);
  }
  let truckQ = Promise.resolve(), gen = 0;
  // partial: GBA only clears the outer part of the pile (used for the mega dump's first complaint).
  function truckClean(n, partial) {
    const g = gen;
    truckQ = truckQ.then(async () => {
      if (g !== gen) return;
      const sp = spots[n - 1];
      await drive(SPOTS[n - 1].route); if (g !== gen) return;
      const dest = truck.position.clone().add(new THREE.Vector3(0, 1.4, 0)).sub(sp.g.position);
      sp.fire.forEach((f) => (f.visible = false));
      const take = sp.pieces.filter((m) => m.visible && (!partial || Math.hypot(m.userData.home.x, m.userData.home.z / 0.75) > 1.3));
      await Promise.all(take.map((m, i) => { const h = m.userData.home.clone(); return wait(i * 40).then(() => anim(0.55, (k) => { m.position.lerpVectors(h, dest, k); m.position.y += Math.sin(k * Math.PI) * 1.6; m.scale.setScalar(m.userData.sc * (1 - k * 0.9)); })); }));
      if (partial) { take.forEach((m) => (m.visible = false)); if (g !== gen) return; await drive([...SPOTS[n - 1].route].reverse()); truck.rotation.y = Math.PI; return; }
      sp.pile.visible = false; sp.dirty = false; if (g !== gen) return;
      const c0 = new THREE.Color('#7A6A55'), c1 = new THREE.Color('#9C8E78'); sp.decal.material = sp.decal.material.clone();
      anim(0.6, (k) => sp.decal.material.color.copy(c0).lerp(c1, k));
      await drive([...SPOTS[n - 1].route].reverse());
      truck.rotation.y = Math.PI;
    });
    return truckQ;
  }
  async function bloom(n) {
    const sp = spots[n - 1];
    const c0 = sp.decal.material.color.clone(), c1 = new THREE.Color('#7CC35A'); sp.decal.material = sp.decal.material.clone();
    sp.flowers.visible = true;
    await anim(0.9, (k) => { sp.decal.material.color.copy(c0).lerp(c1, Math.min(1, k)); sp.flowers.scale.setScalar(Math.max(0.001, k)); }, backOut);
  }
  async function finale() { overview = 1; rainbow.visible = true; await anim(1.6, (k) => rainbow.scale.setScalar(Math.max(0.001, k)), backOut); }
  function reset() {
    gen++; anims.length = 0; truckQ = Promise.resolve(); parkTruck(); rainbow.visible = false; overview = 0;
    for (const sp of spots) {
      sp.dirty = true; sp.pile.visible = true; sp.fire.forEach((f) => (f.visible = true));
      sp.pieces.forEach((m) => { m.position.copy(m.userData.home); m.scale.setScalar(m.userData.sc); m.visible = true; });
      sp.decal.material.color.set('#7A6A55'); sp.flowers.visible = false; sp.flowers.scale.setScalar(0.001); setMarker(sp.s.n, 'todo');
      if (sp.s.extra) preClean(sp);
    }
    P.x = START[0]; P.z = START[1]; P.h = Math.PI; P.target = null; cam.tx = P.x; cam.tz = P.z;
  }
  function preClean(sp) { sp.dirty = false; sp.pile.visible = false; sp.fire.forEach((f) => (f.visible = false)); sp.smoke.forEach((p) => (p.visible = false)); sp.decal.material = sp.decal.material.clone(); sp.decal.material.color.set('#9C8E78'); setMarker(sp.s.n, 'closed'); }
  spots.forEach((sp) => { sp.dirty = true; if (sp.s.extra) preClean(sp); });

  const api = {
    is3d: true, layout, setMarker, flyReport, truckClean, bloom, finale, reset,
    setFree(f) { free = f; layout(); },
    setJoy(x, y) { joy = { x, y }; },
    stop() { P.target = null; joy = { x: 0, y: 0 }; keys.clear(); },
    walkToSpot, nearSpot, pos: () => ({ x: P.x, z: P.z, h: P.h }),
    teleport(n) { const s = SPOTS[n - 1].pos; let dx = START[0] - s[0], dz = START[1] - s[1]; const d = Math.hypot(dx, dz) || 1; const k = SPOTS[n - 1].mega ? 2.9 : 1.9; P.x = s[0] + (dx / d) * k; P.z = s[1] + (dz / d) * k; collide(); P.target = null; },
    isDirty: (n) => spots[n - 1].dirty,
    holdPhone(on) { ph.visible = on; },
    viewfinder() { return vfEnsure() ? vf.domElement : null; },
    vf(on) { vfOn = on; if (on) vfRender(); },
    vfAim: () => aimVf(),
    photo() { if (!vfEnsure()) return null; vfRender(); return vf.domElement.toDataURL('image/jpeg', 0.82); },
    // A photo of a spot as it looked while still dirty, from the road side (used for the neighbour's report).
    spotPhoto(n) {
      if (!vfEnsure()) return null; const sp = spots[n - 1], s = sp.s.pos;
      const was = [sp.pile.visible, sp.decal.material.color.clone(), sp.marker.visible, sp.ring.visible];
      sp.pile.visible = true; sp.decal.material.color.set('#7A6A55'); sp.marker.visible = false; sp.ring.visible = false;
      let dx = START[0] - s[0], dz = START[1] - s[1]; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
      vfCam.position.set(s[0] + dx * 3.3, 1.9, s[1] + dz * 3.3); vfCam.lookAt(s[0], 0.35, s[1]);
      player.visible = false; vf.render(scene, vfCam); player.visible = true;
      const url = vf.domElement.toDataURL('image/jpeg', 0.82);
      sp.pile.visible = was[0]; sp.decal.material.color.copy(was[1]); sp.marker.visible = was[2]; sp.ring.visible = was[3];
      return url;
    },
    setOverview(o) { overview = o ? 1 : 0; },
    canMove: () => true, onFrame: null, onArrive: null, onTapSpot: null, onTapGround: null,
  };
  layout(); cam.dist = 40; requestAnimationFrame(frame);
  return api;
}
