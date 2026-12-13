// Track = a closed spline ribbon. Pure math, no rendering.
// Convention: Y up; heading yaw 0 faces +Z; forward = (sin yaw, cos yaw); right = (-fz, fx).

const SP = 1.5; // target sample spacing in metres

function cr(p0, p1, p2, p3, t) { // uniform Catmull-Rom
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

export function buildTrack(def) {
  const P = def.points.map(p => ({ x: p[0], z: p[1], y: p[2] || 0, bank: p[3] || 0, hw: p[4] || def.halfW }));
  const n = P.length, SUB = 32, dense = [];
  for (let i = 0; i < n; i++) {
    const a = P[(i - 1 + n) % n], b = P[i], c = P[(i + 1) % n], d = P[(i + 2) % n];
    for (let j = 0; j < SUB; j++) {
      const t = j / SUB;
      dense.push({ x: cr(a.x, b.x, c.x, d.x, t), y: cr(a.y, b.y, c.y, d.y, t), z: cr(a.z, b.z, c.z, d.z, t),
        bank: cr(a.bank, b.bank, c.bank, d.bank, t), hw: cr(a.hw, b.hw, c.hw, d.hw, t) });
    }
  }
  const m = dense.length, cum = new Float64Array(m + 1);
  for (let i = 0; i < m; i++) {
    const a = dense[i], b = dense[(i + 1) % m];
    cum[i + 1] = cum[i] + Math.hypot(b.x - a.x, b.z - a.z); // horizontal length
  }
  const L = cum[m], N = Math.round(L / SP), sp = L / N;
  const T = { def, id: def.id, name: def.name, L, N, sp,
    px: new Float32Array(N), py: new Float32Array(N), pz: new Float32Array(N),
    hx: new Float32Array(N), hz: new Float32Array(N), rx: new Float32Array(N), rz: new Float32Array(N),
    bank: new Float32Array(N), hw: new Float32Array(N), curv: new Float32Array(N), grade: new Float32Array(N),
    shoulderW: def.shoulderW || 0, shoulderSlope: def.shoulderSlope || 0,
    roadSurf: def.roadSurf || 'asphalt', shoulderSurf: def.shoulderSurf || 'dirt',
    boosts: [], ramps: [], zones: [], itemRows: [], laps: def.laps || 3 };
  let seg = 0;
  for (let k = 0; k < N; k++) {
    const target = k * sp;
    while (cum[seg + 1] < target) seg++;
    const f = (target - cum[seg]) / (cum[seg + 1] - cum[seg] || 1), a = dense[seg], b = dense[(seg + 1) % m];
    T.px[k] = a.x + (b.x - a.x) * f; T.py[k] = a.y + (b.y - a.y) * f; T.pz[k] = a.z + (b.z - a.z) * f;
    T.bank[k] = a.bank + (b.bank - a.bank) * f; T.hw[k] = a.hw + (b.hw - a.hw) * f;
  }
  const yawArr = new Float32Array(N);
  for (let k = 0; k < N; k++) {
    const a = (k - 1 + N) % N, b = (k + 1) % N;
    let dx = T.px[b] - T.px[a], dz = T.pz[b] - T.pz[a]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    T.hx[k] = dx; T.hz[k] = dz; T.rx[k] = -dz; T.rz[k] = dx;
    yawArr[k] = Math.atan2(dx, dz); T.grade[k] = (T.py[b] - T.py[a]) / (2 * sp);
  }
  const raw = new Float32Array(N);
  for (let k = 0; k < N; k++) {
    let d = yawArr[(k + 1) % N] - yawArr[(k - 1 + N) % N];
    while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    raw[k] = d / (2 * sp);
  }
  for (let k = 0; k < N; k++) { let s = 0; for (let j = -3; j <= 3; j++) s += raw[(k + j + N) % N]; T.curv[k] = s / 7; }
  T.yaw = yawArr;
  for (const f of def.features || []) {
    const s0 = (((f.at % 1) + 1) % 1) * L;
    if (f.type === 'boost') T.boosts.push({ s0, s1: s0 + (f.len || 9), d: f.d || 0, hw: f.hw || 2.2 });
    else if (f.type === 'ramp') T.ramps.push({ s0, len: f.len || 9, s1: s0 + (f.len || 9), d: f.d || 0, hw: f.hw || 3.2, h: f.h || 1.5 });
    else if (f.type === 'zone') T.zones.push({ s0, s1: s0 + f.len, d0: f.d0, d1: f.d1, surf: f.surf });
    else if (f.type === 'items') T.itemRows.push({ s: s0, count: f.count || 4 });
  }
  return T;
}

export const wrapS = (T, s) => { s %= T.L; return s < 0 ? s + T.L : s; };
export function inRange(T, s, s0, s1) { // s in [s0,s1] with wrap
  let rel = s - s0; if (rel < 0) rel += T.L; return rel <= (s1 - s0);
}
export function relS(T, a, b) { // signed shortest distance from b to a along the track
  let d = a - b; if (d > T.L / 2) d -= T.L; else if (d < -T.L / 2) d += T.L; return d;
}

// find nearest sample. hint < 0 = global search.
export function locate(T, x, y, z, hint) {
  const N = T.N; let best = 0, bd = Infinity;
  const test = i => { const dx = x - T.px[i], dz = z - T.pz[i], dy = (y - T.py[i]) * 1.5; const d = dx * dx + dz * dz + dy * dy; if (d < bd) { bd = d; best = i; } };
  if (hint < 0) for (let i = 0; i < N; i++) test(i);
  else for (let j = -18; j <= 26; j++) test((hint + j + N) % N);
  return best;
}

// fill out with s (metres), d (lateral, + = right), idx
export function project(T, x, y, z, hint, out) {
  const i = locate(T, x, y, z, hint);
  const dx = x - T.px[i], dz = z - T.pz[i];
  out.idx = i; out.s = wrapS(T, i * T.sp + dx * T.hx[i] + dz * T.hz[i]); out.d = dx * T.rx[i] + dz * T.rz[i];
  return out;
}

// ground info at (s, d)
export function ground(T, s, d, out) {
  const fi = s / T.sp, i0 = Math.floor(fi) % T.N, i1 = (i0 + 1) % T.N, f = fi - Math.floor(fi);
  const bank = T.bank[i0] + (T.bank[i1] - T.bank[i0]) * f, hw = T.hw[i0] + (T.hw[i1] - T.hw[i0]) * f;
  let y = T.py[i0] + (T.py[i1] - T.py[i0]) * f + d * bank, lat = bank, surf = T.roadSurf;
  const ad = Math.abs(d);
  if (ad > hw) { y += (ad - hw) * T.shoulderSlope; lat += Math.sign(d) * T.shoulderSlope; surf = T.shoulderSurf; }
  for (const zn of T.zones) if (d >= zn.d0 && d <= zn.d1 && inRange(T, s, zn.s0, zn.s1)) surf = zn.surf;
  out.ramp = false;
  for (const rp of T.ramps) if (Math.abs(d - rp.d) <= rp.hw && inRange(T, s, rp.s0, rp.s1)) {
    let rel = s - rp.s0; if (rel < 0) rel += T.L; y += rp.h * (rel / rp.len); out.ramp = true;
  }
  out.y = y; out.lat = lat; out.surf = surf; out.hw = hw; out.limit = hw + T.shoulderW - 0.8; out.i0 = i0;
  return out;
}

// world position of a point on the track at (s, d), optional height above ground
export function pointAt(T, s, d, out, lift = 0) {
  s = wrapS(T, s);
  const fi = s / T.sp, i0 = Math.floor(fi) % T.N, i1 = (i0 + 1) % T.N, f = fi - Math.floor(fi);
  const g = ground(T, s, d, _g);
  out.x = T.px[i0] + (T.px[i1] - T.px[i0]) * f + (T.rx[i0] + (T.rx[i1] - T.rx[i0]) * f) * d;
  out.z = T.pz[i0] + (T.pz[i1] - T.pz[i0]) * f + (T.rz[i0] + (T.rz[i1] - T.rz[i0]) * f) * d;
  out.y = g.y + lift; out.yaw = T.yaw[i0]; out.i0 = i0;
  return out;
}
const _g = {};
