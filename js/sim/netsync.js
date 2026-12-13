// Online race sync. One player hosts: their computer runs the real race. Guests send their controls, guess ahead
// on their own copy so driving feels instant, and get corrected by the host's snapshots. Pure logic, no rendering.
import { DT, clamp } from './config.js';
import { stepWorld, respawn } from './world.js';

const STATIC = new Set(['id', 'name', 'isPlayer', 'human', 'char', 'outfit', 'build', 'stats', 'ai', 'input']);
const OPTIONAL = ['gasAt', 'hitCd'];                      // set later by the race; "not set" must survive the trip
const r4 = v => typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1e4) / 1e4 : v;

// the list of kart fields that change during a race; must be worked out before the first step so both sides agree
function keys(w) {
  if (!w._nk) { w._nk = Object.keys(w.humans[0]).filter(k => !STATIC.has(k) && !OPTIONAL.includes(k)).concat(OPTIONAL); w._ak = Object.keys(w.karts[0].ai).filter(k => k !== 'rng'); }
  return w._nk;
}

export function exportState(w) {
  const ks = keys(w), ak = w._ak;
  return {
    w: [r4(w.time), r4(w.raceTime), w.phase, r4(w.countT), w.lastCount, r4(w.endT), w.rng.get()], f: w.finishOrder.slice(), b: w.boxes.map(b => r4(b.t)),
    c: w.cones.map(c => [r4(c.x), r4(c.y), r4(c.z), c.owner, r4(c.arm), r4(c.life), c.id]),
    s: w.shots.map(s => [r4(s.s), r4(s.d), r4(s.v), r4(s.life), s.owner, r4(s.x), r4(s.y), r4(s.z), s.id]),
    k: w.karts.map(k => {
      const a = ks.map(n => { const v = k[n]; return v === undefined ? null : r4(v); }), i = k.input;
      a.push(r4(i.steer), r4(i.gas), r4(i.brake), (i.drift ? 1 : 0) | (i.bump ? 2 : 0) | (i.item ? 4 : 0));
      for (const n of ak) a.push(r4(k.ai[n]));
      return a;
    }),
  };
}

export function importState(w, s) {
  const ks = keys(w), ak = w._ak, n = ks.length;
  w.time = s.w[0]; w.raceTime = s.w[1]; w.phase = s.w[2]; w.countT = s.w[3]; w.lastCount = s.w[4]; w.endT = s.w[5]; w.rng.set(s.w[6]);
  w.finishOrder = s.f.slice(); for (let i = 0; i < w.boxes.length; i++) w.boxes[i].t = s.b[i] || 0;
  w.cones = s.c.map(c => ({ x: c[0], y: c[1], z: c[2], owner: c[3], arm: c[4], life: c[5], id: c[6] }));
  w.shots = s.s.map(c => ({ s: c[0], d: c[1], v: c[2], life: c[3], owner: c[4], x: c[5], y: c[6], z: c[7], id: c[8] }));
  for (let j = 0; j < w.karts.length; j++) {
    const k = w.karts[j], a = s.k[j]; if (!a) continue;
    for (let i = 0; i < n; i++) { let v = a[i]; if (v === null && i >= n - OPTIONAL.length) v = undefined; k[ks[i]] = v; }
    const inp = k.input, b = a[n + 3]; inp.steer = a[n]; inp.gas = a[n + 1]; inp.brake = a[n + 2]; inp.drift = !!(b & 1); inp.bump = !!(b & 2); inp.item = !!(b & 4);
    for (let i = 0; i < ak.length; i++) k.ai[ak[i]] = a[n + 4 + i];
  }
}

// one player's controls for one step, small enough to send 60 times a second: [steer, gas, brake, buttons]
export function encodeCmd(c, reset) {
  return [Math.round(clamp(c.steer, -1, 1) * 1000) / 1000, Math.round(clamp(+c.gas || 0, 0, 1) * 100) / 100, Math.round(clamp(+c.brake || 0, 0, 1) * 100) / 100, (c.drift ? 1 : 0) | (c.bump ? 2 : 0) | (c.item ? 4 : 0) | (reset ? 8 : 0)];
}
export function applyCmd(w, k, c) {
  if (k.auto || k.finished) return;
  const i = k.input, b = c[3]; i.steer = c[0]; i.gas = c[1]; i.brake = c[2]; i.drift = !!(b & 1); i.bump = !!(b & 2); i.item = !!(b & 4);
  if ((b & 8) && w.phase === 'race' && w.time - k.rsT > 2) { respawn(k, w); k.rsT = w.time; }
}

export class HostSync {
  constructor(w) {
    this.w = w; keys(w); const n = w.humans.length; this.tick = 0;
    this.q = Array.from({ length: n }, () => []); this.ack = new Array(n).fill(0); this.seen = new Array(n).fill(0); this.last = Array.from({ length: n }, () => [0, 0, 0, 0]);
  }
  // controls from guest i for their step n; late or repeated ones are dropped
  push(i, n, c) {
    if (!this.q[i] || !Number.isInteger(n) || n <= this.seen[i] || !Array.isArray(c)) return;
    this.seen[i] = n; this.q[i].push({ n, c: [clamp(+c[0] || 0, -1, 1), clamp(+c[1] || 0, 0, 1), clamp(+c[2] || 0, 0, 1), c[3] & 15] });
  }
  drop(i) { if (this.w.humans[i]) this.w.humans[i].auto = true; }   // a guest who leaves is driven by the computer
  step(cmd) {
    const w = this.w; applyCmd(w, w.humans[0], cmd);
    for (let i = 1; i < w.humans.length; i++) {
      const q = this.q[i]; if (q.length > 6) q.splice(0, q.length - 2);   // fell behind: skip ahead
      const m = q.shift(); if (m) { this.ack[i] = m.n; this.last[i] = m.c; } else this.last[i][3] &= ~8;   // nothing new: hold the last controls
      applyCmd(w, w.humans[i], this.last[i]);
    }
    stepWorld(w, DT); this.tick++;
  }
  snapshot() { return exportState(this.w); }
}

export class GuestSync {
  constructor(w, me) { this.w = w; this.me = me; keys(w); this.n = 0; this.hist = []; this.lastK = -1; }
  // one step of guessing ahead with my own controls; returns the step number to send with them
  step(cmd) {
    const w = this.w; this.n++; this.hist.push({ n: this.n, c: cmd }); if (this.hist.length > 120) this.hist.shift();
    applyCmd(w, w.humans[this.me], cmd); stepWorld(w, DT); return this.n;
  }
  // the host's word on where everything is, as of my step `ack`: take it, then redo the steps the host has not seen yet
  apply(k, ack, state) {
    if (!(k > this.lastK)) return false; this.lastK = k;
    const w = this.w, h = this.hist; importState(w, state);
    while (h.length && h[0].n <= ack) h.shift();
    if (h.length > 30) h.splice(0, h.length - 30);
    for (const m of h) { applyCmd(w, w.humans[this.me], m.c); stepWorld(w, DT); w.events.length = 0; }
    return true;
  }
}
