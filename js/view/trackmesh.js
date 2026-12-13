// Builds the 3D scene for a track from the sim's spline data. Everything here is generated in code.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { wrapS } from '../sim/track.js';
import * as TX from './tex.js';

const _o = {};
// surface point at (s, d) without ramps
export function posAt(T, s, d, out = {}) {
  s = wrapS(T, s);
  const fi = s / T.sp, fl = Math.floor(fi), i0 = fl % T.N, i1 = (i0 + 1) % T.N, f = fi - fl;
  const L = a => a[i0] + (a[i1] - a[i0]) * f, hw = L(T.hw), ad = Math.abs(d);
  out.x = L(T.px) + L(T.rx) * d; out.z = L(T.pz) + L(T.rz) * d;
  out.y = L(T.py) + d * L(T.bank) + (ad > hw ? (ad - hw) * T.shoulderSlope : 0);
  out.hw = hw; out.i0 = i0; out.yaw = T.yaw[i0];
  return out;
}
const hwAt = (T, s) => posAt(T, s, 0, _o).hw;
const loopS = T => Array.from({ length: T.N + 1 }, (_, k) => k * T.sp);
const rangeS = (s0, len, step = 1.5) => { const n = Math.max(1, Math.ceil(len / step)); return Array.from({ length: n + 1 }, (_, i) => s0 + len * i / n); };

// sweep a cross-section along the track. prof(s) -> [[d, lift, u, dRef?], ...] ; y = surface(s, dRef ?? d) + lift
function strip(T, sList, prof, vScale = 0.1, v0 = 0, swap = false) {
  const rows = sList.length, M = prof(sList[0]).length;
  const pos = new Float32Array(rows * M * 3), uv = new Float32Array(rows * M * 2), idx = [];
  for (let r = 0; r < rows; r++) {
    const s = sList[r], pr = prof(s);
    for (let j = 0; j < M; j++) {
      const e = pr[j]; posAt(T, s, e[0], _o); const x = _o.x, z = _o.z; let y = _o.y;
      if (e[3] !== undefined) y = posAt(T, s, e[3], _o).y;
      const o = r * M + j; pos[o * 3] = x; pos[o * 3 + 1] = y + e[1]; pos[o * 3 + 2] = z;
      const va = (s - v0) * vScale; uv[o * 2] = swap ? va : e[2]; uv[o * 2 + 1] = swap ? e[2] : va;
    }
  }
  for (let r = 0; r < rows - 1; r++) for (let j = 0; j < M - 1; j++) { const a = r * M + j, b = a + 1, c = a + M, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
const mirror = pr => pr.map(e => [-e[0], e[1], e[2], e[3] === undefined ? undefined : -e[3]]).reverse();

function nearest(T, x, z, step = 2) {
  let bd = 1e12, bk = 0;
  for (let k = 0; k < T.N; k += step) { const dx = x - T.px[k], dz = z - T.pz[k], d = dx * dx + dz * dz; if (d < bd) { bd = d; bk = k; } }
  return { k: bk, dist: Math.sqrt(bd) };
}
function bbox(T) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let k = 0; k < T.N; k++) { x0 = Math.min(x0, T.px[k]); x1 = Math.max(x1, T.px[k]); z0 = Math.min(z0, T.pz[k]); z1 = Math.max(z1, T.pz[k]); } return { x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 }; }

function instanced(geo, mat, list) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)), d = new THREE.Object3D(), c = new THREE.Color();
  m.count = list.length;
  list.forEach((it, i) => {
    d.position.set(it.p[0], it.p[1], it.p[2]); d.rotation.set(it.rx || 0, it.r || 0, it.rz || 0, 'YXZ');
    const s = it.s || [1, 1, 1]; d.scale.set(s[0], s[1], s[2]); d.updateMatrix(); m.setMatrixAt(i, d.matrix);
    if (it.c) m.setColorAt(i, c.set(it.c));
  });
  m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.frustumCulled = false;
  return m;
}
const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...o });
const basic = (o) => new THREE.MeshBasicMaterial(o);
let rs = 7; const rnd = () => { rs = (rs * 16807) % 2147483647; return rs / 2147483647; };
const pick = a => a[Math.floor(rnd() * a.length)];

export const THEMES = {
  highway: {
    sky: [[0, '#0d0b2b'], [0.3, '#2a1a5e'], [0.44, '#8e3f7a'], [0.5, '#ff8f5a'], [0.53, '#ffcf8f'], [0.56, '#2b1a3a'], [1, '#07060d']],
    fog: '#5b3462', fogD: 0.0026, hemi: ['#a99cff', '#402540', 1.25], sun: ['#ffb27a', 2.6, [-0.65, 0.32, -0.7]], amb: 0.35,
    bloom: [0.5, 0.55, 0.85], exposure: 1.05, dust: '#b9a9c9',
  },
  canal: {
    sky: [[0, '#3f8fd8'], [0.35, '#8cc3ea'], [0.49, '#f6e9cf'], [0.52, '#e9dcc0'], [1, '#cfc3a8']],
    fog: '#e8dcc4', fogD: 0.0016, hemi: ['#ffffff', '#b9a98c', 1.5], sun: ['#fff1d6', 3.0, [0.5, 0.8, 0.3]], amb: 0.4,
    bloom: [0.18, 0.4, 0.95], exposure: 1.0, dust: '#d6cbb4',
  },
  snow: {
    sky: [[0, '#03061a'], [0.35, '#0b1638'], [0.5, '#24365f'], [0.53, '#1a2440'], [1, '#0a0f1f']],
    fog: '#16203c', fogD: 0.0052, hemi: ['#b8c8ff', '#39456b', 1.5], sun: ['#aebfff', 1.3, [0.4, 0.75, -0.5]], amb: 0.5,
    bloom: [0.6, 0.6, 0.8], exposure: 1.1, dust: '#ffffff',
  },
};

export function buildTrackScene(T, art = {}) {
  rs = 7 + T.N;
  const th = THEMES[T.def.theme] || THEMES.highway, g = new THREE.Group(), anim = [];
  const sw = T.shoulderW, wallOff = sw - 0.8 + 0.65, full = loopS(T);
  const roadV = Math.round(T.L / 8) / T.L;
  const add = (geo, mat, order) => { const m = new THREE.Mesh(geo, mat); if (order) m.renderOrder = order; g.add(m); return m; };
  const glowPts = [];   // {p:[x,y,z], c:'#', s:size}

  // ---- sky
  const skyMat = basic({ map: TX.skyGradTex(th.sky), side: THREE.BackSide, fog: false, depthWrite: false });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 16), skyMat); sky.renderOrder = -10; g.add(sky);
  let backdrop = null;
  if (art['sky_' + T.def.theme]) {      // generated skyline panorama wrapped around the horizon
    const t = TX.loadTex(art['sky_' + T.def.theme]); t.wrapS = THREE.MirroredRepeatWrapping; t.repeat.set(2, 1);
    const cyl = new THREE.CylinderGeometry(860, 860, 620, 48, 1, true);
    backdrop = new THREE.Mesh(cyl, basic({ map: t, alphaMap: TX.fadeTex(), side: THREE.BackSide, fog: false, depthWrite: false, transparent: true }));
    backdrop.renderOrder = -9; g.add(backdrop);
  }

  // ---- lights
  g.add(new THREE.HemisphereLight(th.hemi[0], th.hemi[1], th.hemi[2]));
  const sun = new THREE.DirectionalLight(th.sun[0], th.sun[1]); sun.position.set(...th.sun[2]).multiplyScalar(100); g.add(sun);
  g.add(new THREE.AmbientLight('#ffffff', th.amb));

  // ---- road
  const theme = T.def.theme;
  const roadTex = theme === 'highway' ? TX.roadTex('#2a2b33', '#e9e2cf', { patches: true })
    : theme === 'canal' ? TX.roadTex('#a9a497', '#d9c979', { patches: true, center: false })
    : TX.roadTex('#dfe7f3', null, { tracks: true, noise: 0.05 });
  add(strip(T, full, s => { const h = hwAt(T, s); return [[-h, 0, 0], [h, 0, 1]]; }, roadV), std({ map: roadTex, roughness: theme === 'snow' ? 0.95 : 0.82 }));

  // start line and gantry
  add(strip(T, rangeS(-1.2, 2.4, 1.2), s => { const h = hwAt(T, s); return [[-h, 0.03, 0], [h, 0.03, 4]]; }, 1 / 2.4, -1.2),
    std({ map: TX.checkerTex(), polygonOffset: true, polygonOffsetFactor: -2, roughness: 0.8 }));
  gantry(T, g, wallOff, glowPts);

  // boost pads
  const chev = TX.chevronTex('#ffffff');
  const padMat = basic({ map: chev, color: '#ffb020', transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3 });
  const padBase = basic({ color: '#3a2500', transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const b of T.boosts) {
    const sl = rangeS(b.s0, b.s1 - b.s0, 1.5), pr = () => [[b.d - b.hw, 0.035, 0], [b.d + b.hw, 0.035, 2]];
    add(strip(T, sl, pr, 1 / 4.5, b.s0), padBase, 1); add(strip(T, sl, () => [[b.d - b.hw, 0.05, 0], [b.d + b.hw, 0.05, 2]], 1 / 4.5, b.s0), padMat, 2);
  }
  anim.push((t) => { chev.offset.y = -(t * 1.6) % 1; });

  // ramps (plywood wedges)
  const wood = std({ map: TX.woodTex('#a9793f'), side: THREE.DoubleSide, roughness: 0.8 });
  for (const rp of T.ramps) {
    const sl = rangeS(rp.s0, rp.len, 1.0), h = s => { let rel = s - rp.s0; return rp.h * rel / rp.len; };
    add(strip(T, sl, s => [[rp.d - rp.hw, 0, 0], [rp.d - rp.hw, h(s), 0.2], [rp.d + rp.hw, h(s), 1.8], [rp.d + rp.hw, 0, 2]], 1 / 3, rp.s0), wood);
    add(strip(T, [rp.s1 - 0.001, rp.s1], () => [[rp.d - rp.hw, 0, 0], [rp.d + rp.hw, 0, 2]], 1).translate(0, 0, 0), wood);
    // back face
    const a = posAt(T, rp.s1, rp.d - rp.hw, {}), b = posAt(T, rp.s1, rp.d + rp.hw, {});
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([a.x, a.y, a.z, b.x, b.y, b.z, a.x, a.y + rp.h, a.z, b.x, b.y + rp.h, b.z]), 3));
    bg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 0.5, 2, 0.5]), 2)); bg.setIndex([0, 1, 2, 1, 3, 2]); bg.computeVertexNormals(); add(bg, wood);
    // arrows on the ramp face
    add(strip(T, rangeS(rp.s0 + 0.5, rp.len - 1, 1.0), s => [[rp.d - 1.2, h(s) + 0.04, 0], [rp.d + 1.2, h(s) + 0.04, 1]], 1 / 2.4, rp.s0), basic({ map: chev, color: '#ffffff', transparent: true, depthWrite: false, toneMapped: false }), 2);
  }

  if (theme === 'highway') highway(T, g, th, art, wallOff, full, add, glowPts, anim);
  else if (theme === 'canal') canal(T, g, th, art, wallOff, full, add, glowPts, anim);
  else snow(T, g, th, art, wallOff, full, add, glowPts, anim);

  // ---- glow sprites for lamps and bulbs (one draw call)
  if (glowPts.length) {
    const pos = new Float32Array(glowPts.length * 3), col = new Float32Array(glowPts.length * 3), c = new THREE.Color();
    glowPts.forEach((p, i) => { pos.set(p.p, i * 3); c.set(p.c).multiplyScalar(p.i || 1); col.set([c.r, c.g, c.b], i * 3); });
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pts = new THREE.Points(pg, new THREE.PointsMaterial({ map: TX.glowTex(), size: theme === 'snow' ? 0.85 : 1.7, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, fog: false }));
    pts.frustumCulled = false; g.add(pts);
  }

  return {
    group: g, theme: th, themeId: theme,
    tick(t, dt, cam) {
      sky.position.copy(cam.position);
      if (backdrop) { backdrop.position.set(cam.position.x, cam.position.y * 0.85 + (art.skyLift || 120), cam.position.z); }
      for (const f of anim) f(t, dt, cam);
    },
  };
}

function gantry(T, g, wallOff, glowPts) {
  const p = posAt(T, 0, 0, {}), hw = p.hw + wallOff + 0.6, H = 6.4;
  const grp = new THREE.Group(); grp.position.set(p.x, p.y, p.z); grp.rotation.y = p.yaw;
  const steel = std({ color: '#2c2f36', metalness: 0.6, roughness: 0.5 });
  for (const sx of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.45, H, 0.45), steel); m.position.set(sx * hw, H / 2, 0); grp.add(m); }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 0.45, 0.5, 0.5), steel); beam.position.y = H; grp.add(beam);
  const ct = TX.checkerTex(); ct.repeat.set(3, 1);
  const ban = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2 - 0.6, 1.3), basic({ map: ct, side: THREE.DoubleSide })); ban.position.set(0, H - 1.0, 0); grp.add(ban);
  for (let i = -3; i <= 3; i++) glowPts.push({ p: [p.x - Math.cos(p.yaw) * i * hw / 3.4, p.y + H + 0.4, p.z + Math.sin(p.yaw) * i * hw / 3.4], c: '#fff3d0', i: 0.8 });
  g.add(grp);
}

// lamp posts down both sides; also drops soft light pools on the road
function lamps(T, g, wallOff, glowPts, color, every = 30, height = 7) {
  const poles = [], heads = [], pools = [];
  for (let s = 8, i = 0; s < T.L - 6; s += every, i++) {
    const side = i % 2 ? 1 : -1, hw = hwAt(T, s), p = posAt(T, s, side * (hw + wallOff + 0.9), {});
    poles.push({ p: [p.x, p.y + height / 2 - 1, p.z], s: [0.16, height + 2, 0.16] });
    const q = posAt(T, s, side * (hw + wallOff - 1.2), {});
    heads.push({ p: [(p.x + q.x) / 2, p.y + height, (p.z + q.z) / 2], r: p.yaw, s: [2.3, 0.1, 0.22] });
    glowPts.push({ p: [q.x, p.y + height - 0.15, q.z], c: color, i: 1 });
    const r = posAt(T, s, side * (hw - 2.5), {}); pools.push({ p: [r.x, r.y + 0.06, r.z], rx: -Math.PI / 2, s: [13, 13, 1] });
  }
  const steel = std({ color: '#24262c', roughness: 0.6, metalness: 0.5 });
  g.add(instanced(new THREE.BoxGeometry(1, 1, 1), steel, poles)); g.add(instanced(new THREE.BoxGeometry(1, 1, 1), steel, heads));
  const pm = instanced(new THREE.PlaneGeometry(1, 1), basic({ map: TX.glowTex(), color, transparent: true, opacity: 0.13, depthWrite: false, blending: THREE.AdditiveBlending }), pools);
  pm.renderOrder = 3; g.add(pm);
}

function highway(T, g, th, art, wallOff, full, add, glowPts, anim) {
  const conc = std({ color: '#5d5f69', map: TX.plainTex('#8a8c95', 0.12, true, 1, 1), side: THREE.DoubleSide });
  const prof = s => { const w = hwAt(T, s) + wallOff; return [[w, 0, 0], [w + 0.08, 0.5, 0.3], [w + 0.2, 0.85, 0.5], [w + 0.5, 0.85, 0.6], [w + 0.5, -1.5, 1]]; };
  add(strip(T, full, prof, 0.1), conc); add(strip(T, full, s => mirror(prof(s)), 0.1), conc);
  add(strip(T, full, s => { const w = hwAt(T, s) + wallOff + 0.5; return [[-w, -1.5, 0], [w, -1.5, 1]]; }, 0.05), std({ color: '#191a20', side: THREE.DoubleSide }));
  const neon = (c, sgn) => add(strip(T, full, s => { const w = hwAt(T, s) + wallOff; const pr = [[w + 0.1, 0.56, 0], [w + 0.17, 0.76, 1]]; return sgn > 0 ? pr : mirror(pr); }, 0.1), basic({ color: c, side: THREE.DoubleSide, toneMapped: false }));
  neon('#27e6ea', 1); neon('#ff3d9a', -1);
  // pillars
  const pil = []; for (let s = 10; s < T.L; s += 30) { const p = posAt(T, s, 0, {}); pil.push({ p: [p.x, (p.y - 1.5) / 2, p.z], r: p.yaw, s: [3, p.y - 1.5, 2.2] }); }
  g.add(instanced(new THREE.BoxGeometry(1, 1, 1), std({ color: '#3a3b44' }), pil));
  lamps(T, g, wallOff, glowPts, '#ffd9a0', 30, 7);
  // city floor and towers
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), basic({ map: TX.cityGroundTex() })); floor.rotation.x = -Math.PI / 2; const bb = bbox(T); floor.position.set(bb.cx, 0, bb.cz); g.add(floor);
  const sets = [[], [], []];
  for (let x = bb.x0 - 300; x < bb.x1 + 300; x += 36) for (let z = bb.z0 - 300; z < bb.z1 + 300; z += 36) {
    const px = x + (rnd() - 0.5) * 16, pz = z + (rnd() - 0.5) * 16, w = 15 + rnd() * 14, dp = 15 + rnd() * 14, n = nearest(T, px, pz, 3);
    if (n.dist < T.hw[n.k] + 6 + Math.max(w, dp) * 0.75 || rnd() < 0.18) continue;
    const far = Math.min(1, n.dist / 220), h = 22 + rnd() * rnd() * 110 * (1 - far * 0.4);
    sets[Math.floor(rnd() * 3)].push({ p: [px, h / 2, pz], r: rnd() < 0.5 ? 0 : Math.PI / 2, s: [w, h, dp] });
  }
  const pal = [['#ffd08a', '#ffb347', '#fff1cf'], ['#7fe3ff', '#bfe9ff', '#ffffff', '#ff8fd0'], ['#ffb347', '#ff6f91', '#9be7ff', '#fff1cf']];
  sets.forEach((list, i) => { const wt = TX.windowsTex(6, 16, 0.42 + i * 0.08, pal[i]); g.add(instanced(new THREE.BoxGeometry(1, 1, 1), std({ color: '#0d0c16', emissive: '#ffffff', emissiveMap: wt, emissiveIntensity: 0.85 }), list)); });
  // billboards on the outside of bends
  const bbMaps = [], sheet = art.billboards ? TX.loadTex(art.billboards, () => bbMaps.forEach(m => { m.needsUpdate = true; })) : null;
  [0.09, 0.2, 0.36, 0.5, 0.66, 0.82].forEach((f, i) => {
    const s = f * T.L, k = Math.floor(s / T.sp) % T.N, side = T.curv[k] > 0 ? 1 : -1, hw = T.hw[k], p = posAt(T, s, side * (hw + wallOff + 7.5), {});
    let map; if (sheet) { map = sheet.clone(); map.repeat.set(1 / 3, 1 / 2); map.offset.set((i % 3) / 3, i < 3 ? 0.5 : 0); bbMaps.push(map); } else map = TX.shapesTex(512, 256);
    const grp = new THREE.Group(); grp.position.set(p.x, p.y, p.z); grp.rotation.y = p.yaw + Math.PI - side * 0.55;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(14.6, 7.6, 0.4), std({ color: '#15161b' })); frame.position.set(0, 8.2, -0.25); grp.add(frame);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(14, 7), basic({ map })); face.position.y = 8.2; grp.add(face);
    for (const sx of [-4, 4]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.5, p.y + 6, 0.5), std({ color: '#22242a' })); leg.position.set(sx, (6 - p.y) / 2 - 1, -0.4); grp.add(leg); }
    g.add(grp);
    for (const sx of [-5, 0, 5]) glowPts.push({ p: [p.x + Math.cos(grp.rotation.y) * sx, p.y + 12.6, p.z - Math.sin(grp.rotation.y) * sx], c: '#fff2d6', i: 0.5 });
  });
}

function terrain(T, cell, margin, pad, lift, mat, flat) {
  const bb = bbox(T), nx = Math.ceil((bb.x1 - bb.x0 + margin * 2) / cell), nz = Math.ceil((bb.z1 - bb.z0 + margin * 2) / cell);
  const pts = []; for (let k = 0; k < T.N; k += 6) pts.push(k);
  const hAt = (x, z) => { if (flat !== undefined) return flat; let sw = 0, sy = 0; for (const k of pts) { const dx = x - T.px[k], dz = z - T.pz[k], w = 1 / ((dx * dx + dz * dz + 30) ** 2); sw += w; sy += w * T.py[k]; } return sy / sw + lift; };
  const pos = [], uv = [], idx = [], vid = new Int32Array((nx + 1) * (nz + 1)).fill(-1);
  const vert = (i, j) => { const o = j * (nx + 1) + i; if (vid[o] < 0) { const x = bb.x0 - margin + i * cell, z = bb.z0 - margin + j * cell; vid[o] = pos.length / 3; pos.push(x, hAt(x, z), z); uv.push(x / 14, z / 14); } return vid[o]; };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const cx = bb.x0 - margin + (i + 0.5) * cell, cz = bb.z0 - margin + (j + 0.5) * cell, n = nearest(T, cx, cz, 2);
    if (n.dist < T.hw[n.k] + T.shoulderW + pad + cell * 0.71) continue;
    const a = vert(i, j), b = vert(i + 1, j), c = vert(i, j + 1), d = vert(i + 1, j + 1); idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  return { mesh: new THREE.Mesh(geo, mat), hAt };
}

function canal(T, g, th, art, wallOff, full, add, glowPts, anim) {
  const sw = T.shoulderW, top = s => hwAt(T, s) + sw;
  const bankTex = TX.plainTex('#b3ad9f', 0.1, true, 1, 1);
  const bankMat = std({ map: bankTex, roughness: 0.9, side: THREE.DoubleSide });
  const bank = s => { const h = hwAt(T, s); return [[h, 0, 0], [h + sw, 0, 1]]; };
  add(strip(T, full, bank, 1 / 12), bankMat); add(strip(T, full, s => mirror(bank(s)), 1 / 12), bankMat);
  // kerb where the sim wall is, flat rim, fence
  const kerb = s => { const c = hwAt(T, s) + wallOff; return [[c, 0, 0], [c, 0.5, 0.3], [c + 0.45, 0.5, 0.7], [c + 0.45, 0, 1]]; };
  const kerbMat = std({ map: TX.barrierTex('#d9a441', '#3a3a3a'), side: THREE.DoubleSide });
  add(strip(T, full, kerb, 1 / 4), kerbMat); add(strip(T, full, s => mirror(kerb(s)), 1 / 4), kerbMat);
  const rimMat = std({ map: TX.plainTex('#9a927f', 0.12, false, 1, 1), side: THREE.DoubleSide });
  const rim = s => { const t = top(s); return [[t, 0, 0, t], [t + 2.6, 0, 0.2, t], [t + 13, -1.8, 1, t]]; };
  add(strip(T, full, rim, 1 / 10), rimMat); add(strip(T, full, s => mirror(rim(s)), 1 / 10), rimMat);
  const fenceTex = TX.gridTex('#d8dbe0', 16, 2, true); const fenceMat = std({ map: fenceTex, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide, metalness: 0.4, roughness: 0.6 });
  const fence = s => { const t = top(s); return [[t + 0.9, 0, 0, t], [t + 0.9, 2.4, 1, t]]; };
  add(strip(T, full, fence, 1 / 2.4), fenceMat); add(strip(T, full, s => mirror(fence(s)), 1 / 2.4), fenceMat);
  // water in the centre channel
  const water = std({ color: '#3b8f9c', roughness: 0.12, metalness: 0.3, transparent: true, opacity: 0.82, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const z of T.zones) if (z.surf === 'water') add(strip(T, rangeS(z.s0, z.s1 - z.s0, 1.5), () => [[z.d0, 0.03, 0], [z.d1, 0.03, 1]], 0.1), water, 1);
  // murals on the banks
  const muMaps = [], sheet = art.mural ? TX.loadTex(art.mural, () => muMaps.forEach(m => { m.needsUpdate = true; })) : null;
  [0.06, 0.2, 0.33, 0.5, 0.64, 0.8, 0.93].forEach((f, i) => {
    const s0 = f * T.L, len = 22, sgn = i % 2 ? 1 : -1;
    let map; if (sheet) { map = sheet.clone(); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(0.5, 0.5); map.offset.set((i % 2) * 0.5, (Math.floor(i / 2) % 2) * 0.5); muMaps.push(map); } else map = TX.shapesTex(512, 128, ['#ff5a36', '#ffd23f', '#2ec4b6', '#f4efe2', '#3a86ff', '#ff4f9a']);
    const pr = s => { const h = hwAt(T, s); const p = [[h + 0.5, 0.04, 0.02], [h + sw - 1.1, 0.04, 0.98]]; return sgn > 0 ? p : mirror(p); };
    add(strip(T, rangeS(s0, len, 1.5), pr, 0.98 / len, s0, true), basic({ map, transparent: true, opacity: 0.92, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }), 1);
  });
  // surrounding ground
  const ter = terrain(T, 7, 240, 3, sw * T.shoulderSlope - 0.45, std({ map: TX.plainTex('#9c917b', 0.14, false, 1, 1) }));
  g.add(ter.mesh);
  // bridges
  const conc = std({ color: '#a39d90', map: TX.plainTex('#c9c3b5', 0.1, true) });
  [0.27, 0.6, 0.92].forEach((f, i) => {
    const s = f * T.L, p = posAt(T, s, 0, {}), half = p.hw + sw + 7, H = sw * T.shoulderSlope + 4.6;
    const grp = new THREE.Group(); grp.position.set(p.x, p.y, p.z); grp.rotation.y = p.yaw;
    const mural = basic({ map: art.mural ? TX.loadTex(art.mural) : TX.shapesTex(512, 64, ['#ff5a36', '#ffd23f', '#2ec4b6', '#f4efe2', '#3a86ff']) });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(half * 2, 1.3, 8), [conc, conc, conc, conc, mural, mural]); deck.position.y = H + 0.65; grp.add(deck);
    for (const sx of [-1, 1]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(half * 2, 0.9, 0.25), conc); rail.position.set(0, H + 1.7, sx * 3.85); grp.add(rail);
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.4, H + 3, 6), conc); col.position.set(sx * (p.hw + sw + 2.2), (H - 3) / 2 + 1, 0); grp.add(col); }
    g.add(grp);
  });
  // warehouses and palms
  const bb = bbox(T), boxes = [], trunks = [], crowns = [];
  for (let i = 0; i < 90; i++) {
    const x = bb.x0 - 150 + rnd() * (bb.x1 - bb.x0 + 300), z = bb.z0 - 150 + rnd() * (bb.z1 - bb.z0 + 300), w = 14 + rnd() * 22, dp = 12 + rnd() * 18, n = nearest(T, x, z, 3);
    if (n.dist < T.hw[n.k] + sw + 12 + Math.max(w, dp) * 0.75) continue;
    const h = 5 + rnd() * 9, y = ter.hAt(x, z); boxes.push({ p: [x, y + h / 2 - 1, z], r: rnd() * 3, s: [w, h + 2, dp], c: pick(['#d9cfbd', '#c7bba3', '#b9c2c4', '#e0d6c6', '#a8998a', '#cdb79a']) });
  }
  g.add(instanced(new THREE.BoxGeometry(1, 1, 1), std({ color: '#ffffff', map: TX.plainTex('#ffffff', 0.1, true) }), boxes));
  for (let s = 5; s < T.L; s += 13 + rnd() * 14) {
    const side = rnd() < 0.5 ? -1 : 1, off = top(s) + 3.2 + rnd() * 4, p = posAt(T, s, side * off, {}), ty = posAt(T, s, side * top(s), {}).y, h = 8 + rnd() * 5;
    if (nearest(T, p.x, p.z, 2).dist < off - 1.5) continue;
    trunks.push({ p: [p.x, ty + h / 2 - 1, p.z], s: [0.28, h + 2, 0.28], rz: (rnd() - 0.5) * 0.12 }); crowns.push({ p: [p.x, ty + h, p.z], s: [2.6, 1.1, 2.6], r: rnd() * 3 });
  }
  g.add(instanced(new THREE.CylinderGeometry(0.8, 1, 1, 7), std({ color: '#7a6248' }), trunks));
  g.add(instanced(new THREE.IcosahedronGeometry(1, 0), std({ color: '#3f6b35', flatShading: true }), crowns));
}

function snow(T, g, th, art, wallOff, full, add, glowPts, anim) {
  const sw = T.shoulderW, snowMat = std({ map: TX.plainTex('#f1f5fb', 0.05, false, 1, 1), roughness: 1, side: THREE.DoubleSide });
  const sh = s => { const h = hwAt(T, s); return [[h, 0, 0], [h + sw, 0, 1]]; };
  add(strip(T, full, sh, 1 / 6), snowMat); add(strip(T, full, s => mirror(sh(s)), 1 / 6), snowMat);
  const bankP = s => { const w = hwAt(T, s) + wallOff; return [[w - 0.3, 0, 0], [w + 0.25, 0.75, 0.2], [w + 1.2, 1.05, 0.4], [w + 2.8, 0.6, 0.7], [w + 6, -1.2, 1]]; };
  add(strip(T, full, bankP, 1 / 6), snowMat); add(strip(T, full, s => mirror(bankP(s)), 1 / 6), snowMat);
  const ter = terrain(T, 8, 230, 3.5, -0.35, snowMat); g.add(ter.mesh);
  lamps(T, g, wallOff + 0.6, glowPts, '#ffc98a', 36, 5.5);
  // cabins
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const c2 = cv.getContext('2d');
  c2.fillStyle = '#000'; c2.fillRect(0, 0, 256, 128); c2.fillStyle = '#ffc56e';
  for (const x of [28, 100, 172]) { c2.fillRect(x, 42, 44, 40); c2.clearRect(x + 20, 42, 4, 40); c2.fillStyle = '#000'; c2.fillRect(x + 20, 42, 4, 40); c2.fillRect(x, 60, 44, 4); c2.fillStyle = '#ffc56e'; }
  const winTex = new THREE.CanvasTexture(cv); winTex.colorSpace = THREE.SRGBColorSpace;
  const wallMat = std({ color: '#ffffff', map: TX.woodTex('#7a5234'), emissive: '#ffffff', emissiveMap: winTex, emissiveIntensity: 1.3 });
  const roofGeo = (() => { const v = [-0.62, 0, -0.56, 0.62, 0, -0.56, 0, 0.55, -0.56, -0.62, 0, 0.56, 0.62, 0, 0.56, 0, 0.55, 0.56];
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); gg.setIndex([0, 2, 1, 3, 4, 5, 0, 3, 5, 0, 5, 2, 1, 2, 5, 1, 5, 4]); const ng = gg.toNonIndexed(); ng.computeVertexNormals(); return ng; })();
  const walls = [], roofs = [], trees = [], caps = [], houseAt = [];
  for (let s = 12; s < T.L - 8; s += 17 + rnd() * 6) for (const side of [-1, 1]) {
    if (rnd() < 0.2) continue;
    const w = 9 + rnd() * 4, dp = 7.5 + rnd() * 3, h = 4.6 + rnd() * 1.6, off = hwAt(T, s) + wallOff + 6.5 + dp / 2, p = posAt(T, s, side * off, {});
    if (nearest(T, p.x, p.z, 2).dist < off - 2.5) continue;
    const y = posAt(T, s, 0, {}).y - 0.4, yaw = p.yaw;
    walls.push({ p: [p.x, y + h / 2 - 1.5, p.z], r: yaw, s: [dp, h + 3, w], c: pick(['#ffffff', '#e8d2b8', '#c9a27e', '#d8b0a0', '#b9c7d6']) });
    roofs.push({ p: [p.x, y + h, p.z], r: yaw, s: [dp, 3.4 + rnd(), w] }); houseAt.push([p.x, p.z]);
    glowPts.push({ p: [p.x - Math.cos(yaw) * -side * (dp / 2 + 0.3), y + 2.4, p.z + Math.sin(yaw) * -side * (dp / 2 + 0.3)], c: '#ffb45e', i: 0.5 });
  }
  g.add(instanced(new THREE.BoxGeometry(1, 1, 1), wallMat, walls)); g.add(instanced(roofGeo, std({ color: '#eef3fa', roughness: 1 }), roofs));
  // pines
  const bb = bbox(T);
  for (let i = 0; i < 520; i++) {
    const x = bb.x0 - 170 + rnd() * (bb.x1 - bb.x0 + 340), z = bb.z0 - 170 + rnd() * (bb.z1 - bb.z0 + 340), n = nearest(T, x, z, 3);
    if (n.dist < T.hw[n.k] + sw + 5.5 || houseAt.some(h => Math.hypot(h[0] - x, h[1] - z) < 9)) continue;
    const h = 5 + rnd() * 6, y = ter.hAt(x, z) - 0.3; trees.push({ p: [x, y, z], s: [h * 0.34, h, h * 0.34], r: rnd() * 3 }); caps.push({ p: [x, y + h * 0.52, z], s: [h * 0.2, h * 0.5, h * 0.2] });
  }
  const pine = mergeGeometries([new THREE.ConeGeometry(1, 0.62, 7).translate(0, 0.45, 0), new THREE.ConeGeometry(0.72, 0.5, 7).translate(0, 0.76, 0), new THREE.CylinderGeometry(0.12, 0.14, 0.2, 5).translate(0, 0.08, 0)]);
  g.add(instanced(pine, std({ color: '#1f4030', flatShading: true }), trees)); g.add(instanced(new THREE.ConeGeometry(1, 1, 7).translate(0, 0.5, 0), std({ color: '#e9f0fa', flatShading: true }), caps));
  // string lights across the street
  const bulbs = [], posts = [], cols = ['#ffd27a', '#ff6b6b', '#7be0a3', '#7ab8ff', '#ffe9b8'];
  for (let s = 20, n = 0; s < T.L - 10; s += 23, n++) {
    const w = hwAt(T, s) + wallOff + 0.9, a = posAt(T, s, -w, {}), b = posAt(T, s, w, {}), H = 5.2;
    posts.push({ p: [a.x, a.y + H / 2 - 1, a.z], s: [0.14, H + 2, 0.14] }, { p: [b.x, b.y + H / 2 - 1, b.z], s: [0.14, H + 2, 0.14] });
    for (let i = 1; i < 12; i++) { const t = i / 12, sag = Math.sin(t * Math.PI) * 1.25, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t + H - sag, z = a.z + (b.z - a.z) * t, c = cols[(i + n) % cols.length];
      bulbs.push({ p: [x, y, z], s: [0.13, 0.13, 0.13], c }); glowPts.push({ p: [x, y, z], c, i: 0.55 }); }
  }
  g.add(instanced(new THREE.BoxGeometry(1, 1, 1), std({ color: '#3b2d22' }), posts));
  g.add(instanced(new THREE.SphereGeometry(1, 8, 6), basic({ color: '#ffffff', toneMapped: false }), bulbs));
  // stars, moon, snowfall
  const sp = new Float32Array(700 * 3); for (let i = 0; i < 700; i++) { const a = rnd() * Math.PI * 2, e = 0.08 + rnd() * 1.4, r = 850; sp.set([Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r], i * 3); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#dfe8ff', size: 1.6, sizeAttenuation: false, fog: false, depthWrite: false, transparent: true, opacity: 0.85 })); stars.renderOrder = -8; stars.frustumCulled = false; g.add(stars);
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glowTex(), color: '#e8eeff', fog: false, depthWrite: false, blending: THREE.AdditiveBlending })); moon.scale.set(80, 80, 1); moon.renderOrder = -7; g.add(moon);
  const NF = 1400, fp = new Float32Array(NF * 3); for (let i = 0; i < NF; i++) fp.set([(rnd() - 0.5) * 70, rnd() * 28, (rnd() - 0.5) * 70], i * 3);
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3));
  const flakes = new THREE.Points(fg, new THREE.PointsMaterial({ map: TX.glowTex(), color: '#ffffff', size: 0.22, transparent: true, opacity: 0.85, depthWrite: false, fog: false })); flakes.frustumCulled = false; g.add(flakes);
  anim.push((t, dt, cam) => {
    stars.position.copy(cam.position); moon.position.set(cam.position.x + 380, cam.position.y + 330, cam.position.z - 520);
    const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z;
    for (let i = 0; i < NF; i++) { const o = i * 3; fp[o + 1] -= (2.2 + (i % 5) * 0.4) * dt; fp[o] += Math.sin(t * 0.7 + i) * 0.4 * dt;
      if (fp[o + 1] < cy - 8) fp[o + 1] += 28; if (fp[o + 1] > cy + 20) fp[o + 1] -= 28;
      if (fp[o] < cx - 35) fp[o] += 70; else if (fp[o] > cx + 35) fp[o] -= 70; if (fp[o + 2] < cz - 35) fp[o + 2] += 70; else if (fp[o + 2] > cz + 35) fp[o + 2] -= 70; }
    fg.attributes.position.needsUpdate = true;
  });
}
