// AI driver: produces the same inputs a player would. Pure logic.
import { clamp, lerp, wrapPi } from './config.js';

export function makeAI(r, rng) {
  return { skill: r.skill, aggro: r.aggro, rng, lane: (rng() - 0.5) * 1.2, laneT: 2 + rng() * 3, holdT: 1 + rng() * 3,
    besideT: 0, revT: 0, revSteer: 0, slowT: 0, driftHold: false, driftDir: 0, driftCd: 0, driftWait: 0, startLuck: rng() };
}

export function driveAI(k, w, dt) {
  const tr = w.track, ai = k.ai, inp = k.input, N = tr.N, rng = ai.rng;
  inp.item = false; inp.bump = false;
  if (w.phase === 'countdown') { inp.steer = 0; inp.brake = 0; inp.drift = false; inp.gas = (ai.startLuck < ai.skill * 0.6 && w.countT < 0.5) ? 1 : 0; return; }
  if (ai.revT > 0) { ai.revT -= dt; inp.gas = 0; inp.brake = 1; inp.steer = ai.revSteer; inp.drift = false; ai.driftHold = false; return; }

  // lane: wander, then lean to the inside of the next bend, then line up pads and ramps
  ai.laneT -= dt; if (ai.laneT <= 0) { ai.laneT = 2 + rng() * 4; ai.lane = (rng() - 0.5) * 1.4; }
  const hw = tr.hw[k.idx];
  let cmax = 0, csum = 0;
  for (let j = 1; j <= 22; j++) { const c = tr.curv[(k.idx + j) % N]; csum += c; if (Math.abs(c) > cmax) cmax = Math.abs(c); }
  const cavg = csum / 22;
  let lane = ai.lane * hw * 0.55 + clamp(-cavg * 70, -1, 1) * hw * 0.4;
  for (const b of tr.boosts) { let rel = b.s0 - k.s; if (rel < 0) rel += tr.L; if (rel < 50 && ai.skill > 0.6) lane = b.d; }
  for (const rp of tr.ramps) { let rel = rp.s0 - k.s; if (rel < 0) rel += tr.L; if (rel < 45) lane = rp.d; }
  for (const c of w.cones) { const dx = c.x - k.x, dz = c.z - k.z, f = dx * Math.sin(k.yaw) + dz * Math.cos(k.yaw); if (f > 2 && f < 22 && Math.abs(dx * -Math.cos(k.yaw) + dz * Math.sin(k.yaw)) < 1.6 && c.owner !== k.id) lane += (lane > 0 ? -2.6 : 2.6); }
  lane = clamp(lane, -hw + 1.6, hw - 1.6);

  const look = clamp(7 + k.speed * 0.5, 7, 24), ti = (k.idx + Math.round(look / tr.sp)) % N;
  const tx = tr.px[ti] + tr.rx[ti] * lane, tz = tr.pz[ti] + tr.rz[ti] * lane;
  const diff = wrapPi(Math.atan2(tx - k.x, tz - k.z) - k.yaw);
  let steer = clamp(-diff * 2.4, -1, 1);

  const vSafe = (0.95 + 0.3 * ai.skill) / (cmax + 1e-4);
  inp.gas = k.speed < vSafe ? 1 : 0; inp.brake = k.speed > vSafe * 1.2 ? 1 : 0;

  // drift through bends that suit the drift arc
  ai.driftCd -= dt;
  if (!ai.driftHold && ai.driftCd <= 0 && k.grounded && !k.drift && k.speed > 16 && Math.abs(cavg) > 0.02 && cmax < 0.085 && Math.abs(diff) < 0.5 && ai.skill > 0.5) {
    ai.driftHold = true; ai.driftDir = cavg < 0 ? 1 : -1; ai.driftWait = 0;
  }
  if (ai.driftHold) {
    inp.drift = true;
    if (!k.drift) { steer = ai.driftDir; ai.driftWait += dt; if (ai.driftWait > 0.9) ai.driftHold = false; }
    else {
      const wantHeat = ai.skill > 0.9 ? 0.72 : 0.37, over = Math.abs(cavg) < 0.009, nearWall = Math.abs(k.d) > hw - 1.4 && k.d * -k.drift > 0;
      if ((over && k.heat >= 0.35) || (k.heat >= wantHeat && Math.abs(cavg) < 0.016) || k.driftT > 3.2 || (over && k.driftT > 0.5) || nearWall || k.drift !== ai.driftDir) ai.driftHold = false;
    }
    if (!ai.driftHold) { inp.drift = false; ai.driftCd = 0.6; }
  } else inp.drift = false;
  if (!k.grounded && !k.hopping && k.airT > 0.1 && !k.tricked && !ai.driftHold && k.airT < 0.22 && ai.skill > 0.8) inp.drift = true;

  // brawling
  let beside = false;
  const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw);
  for (const o of w.karts) if (o !== k && Math.abs(o.y - k.y) < 1.5) {
    const dx = o.x - k.x, dz = o.z - k.z, f = dx * fx + dz * fz, s = dx * -fz + dz * fx;
    if (k.drift && k.heat >= 0.4 && f > 1 && f < 8 && Math.abs(s) < 2.4 && rng() < ai.aggro * 0.2) inp.bump = true;
    if (Math.abs(f) < 1.9 && Math.abs(s) < 3.1) { beside = true; if (ai.besideT > lerp(2.4, 0.7, ai.aggro) && k.swipeCd <= 0 && !k.drift) { steer = Math.sign(s); inp.bump = true; ai.besideT = 0; } }
  }
  ai.besideT = beside ? ai.besideT + dt : Math.max(0, ai.besideT - dt);

  // items
  if (k.item) {
    ai.holdT -= dt;
    if (ai.holdT <= 0) {
      let use = false;
      if (k.item === 'nitro') use = cmax < 0.012 && k.boostT <= 0;
      else if (k.item === 'pulse') use = w.karts.some(o => o !== k && Math.hypot(o.x - k.x, o.z - k.z) < 11);
      else if (k.item === 'cones') use = w.karts.some(o => { const dx = o.x - k.x, dz = o.z - k.z, f = dx * fx + dz * fz; return o !== k && f < -3 && f > -16; }) || ai.holdT < -6;
      else if (k.item === 'paint') use = w.karts.some(o => { const dx = o.x - k.x, dz = o.z - k.z, f = dx * fx + dz * fz; return o !== k && f > 4 && f < 40 && Math.abs(o.d - k.d) < 2.5; }) || ai.holdT < -6;
      if (use) { inp.item = true; ai.holdT = 1 + rng() * 3; }
    }
  }

  // unstick
  ai.slowT = Math.abs(k.speed) < 1.2 && k.stunT <= 0 ? ai.slowT + dt : 0;
  if (ai.slowT > 1.1) { ai.slowT = 0; ai.revT = 0.9; ai.revSteer = Math.sign(diff) || 1; }
  inp.steer = steer;
}
