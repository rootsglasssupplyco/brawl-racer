// One kart's physics step. Pure logic, no rendering.
import { TUNE as T, SURF, clamp, lerp, wrapPi, statsFor } from './config.js';
import { project, ground, relS } from './track.js';

const _p = {}, _g = {};

export function makeKart(id, o) {
  return {
    id, name: o.name, isPlayer: !!o.isPlayer, human: -1, char: o.char, outfit: o.outfit || 'original', build: o.build, stats: statsFor(o.build), ai: o.ai || null,
    x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, vy: 0, kx: 0, kz: 0, gyPrev: 0,
    grounded: true, airT: 0, hopping: false, hopT: 0, surf: 'asphalt', s: 0, d: 0, idx: -1, lat: 0,
    lap: 0, prog: 0, place: id + 1, finished: false, finishTime: 0, lapStart: 0, bestLap: 0, lastLap: 0,
    speed: 0, yawRate: 0, drift: 0, driftT: 0, driftArmed: false, heat: 0, heatTier: 0,
    boostT: 0, stunT: 0, invulnT: 0, wobbleT: 0, slowT: 0, splatT: 0,
    swipeT: 0, swipeDir: 0, swipeCd: 0, ramT: 0, ramPow: 0, padCd: 0,
    trickT: 0, tricked: false, trickId: 0, pips: 3, item: null, itemT: 0, catchup: 1, stuckT: 0, wrongT: 0, rsT: -9,
    input: { steer: 0, gas: 0, brake: 0, drift: false, bump: false, item: false }, prevDrift: false, prevBump: false, prevItem: false,
  };
}

export function placeKart(k, tr, s, d) {
  const i = Math.floor(s / tr.sp) % tr.N;
  k.x = tr.px[i] + tr.rx[i] * d; k.z = tr.pz[i] + tr.rz[i] * d; k.yaw = tr.yaw[i];
  project(tr, k.x, tr.py[i], k.z, -1, _p); k.idx = _p.idx; k.s = _p.s; k.d = _p.d;
  ground(tr, k.s, k.d, _g); k.y = _g.y; k.gyPrev = _g.y; k.surf = _g.surf;
  k.vx = k.vz = k.vy = k.kx = k.kz = 0; k.grounded = true; k.drift = 0; k.heat = 0; k.heatTier = 0;
}

export function addBoost(k, w, dur, kind) {
  k.boostT = Math.min(T.boostMax, Math.max(k.boostT, 0) + dur * k.stats.boostLen);
  w.events.push({ type: 'boost', kart: k.id, dur, kind });
}

export function spinOut(k, w) {
  if (k.invulnT > 0 || k.stunT > 0) return;
  k.stunT = T.spinTime; k.drift = 0; k.heat = 0; k.heatTier = 0; k.boostT = 0; k.driftArmed = false;
  w.events.push({ type: 'spin', kart: k.id });
}

function endDrift(k, w, cash) {
  if (cash && k.heat >= T.heatT1) addBoost(k, w, T.boostDur[k.heatTier], 'drift');
  k.drift = 0; k.heat = 0; k.heatTier = 0; k.driftArmed = false;
  w.events.push({ type: 'driftEnd', kart: k.id });
}

export function stepKart(k, w, dt) {
  const tr = w.track, inp = k.input, racing = w.phase === 'race' || w.phase === 'finish';
  for (const t of ['boostT', 'invulnT', 'wobbleT', 'slowT', 'splatT', 'swipeCd', 'padCd', 'hopT', 'trickT', 'ramT', 'itemT'])
    if (k[t] > 0) k[t] = Math.max(0, k[t] - dt);
  const wasStun = k.stunT > 0;
  if (wasStun) { k.stunT = Math.max(0, k.stunT - dt); if (k.stunT === 0) k.invulnT = T.invulnTime; }

  let steer = clamp(inp.steer, -1, 1), gas = inp.gas, brake = inp.brake;
  const free = racing && k.stunT <= 0;
  if (!free) { gas = 0; brake = 0; steer = 0; }
  if (k.wobbleT > 0) steer *= 0.4;
  if (k.splatT > 0 && !k.isPlayer) steer = clamp(steer + Math.sin(w.time * 9 + k.id * 2) * 0.55, -1, 1);

  let fx = Math.sin(k.yaw), fz = Math.cos(k.yaw);
  let vf = k.vx * fx + k.vz * fz, vl = k.vx * -fz + k.vz * fx;
  const surf = SURF[k.surf] || SURF.asphalt, boosting = k.boostT > 0;
  let cap = T.topSpeed * k.stats.top * k.catchup * (surf.offroad ? k.stats.offroad : surf.cap);
  if (k.slowT > 0) cap *= 0.6;
  if (boosting) cap = T.topSpeed * k.stats.top * (1 + T.boostCap * k.stats.boostPow) * (surf.offroad ? 0.92 : 1);

  // --- hop, drift, trick, ram, swipe (edge triggered)
  const driftDown = inp.drift && !k.prevDrift, bumpDown = inp.bump && !k.prevBump;
  if (free) {
    if (driftDown) {
      if (k.grounded && vf > T.hopMinSpeed && k.hopT <= 0 && !k.drift) {
        k.vy = T.hopVy; k.grounded = false; k.hopping = true; k.hopT = T.hopTime; k.airT = 0;
        w.events.push({ type: 'hop', kart: k.id });
      } else if (!k.grounded && !k.hopping && k.airT > 0.1 && !k.tricked) {
        k.trickT = T.trickTime; k.tricked = true; k.trickId = (k.trickId + 1) % 3;
        w.events.push({ type: 'trick', kart: k.id, id: k.trickId });
      }
    }
    if (!inp.drift) k.driftArmed = false;
    if (!k.drift && inp.drift && k.grounded && k.driftArmed && Math.abs(steer) > 0.3 && vf > T.driftMinSpeed) {
      k.drift = Math.sign(steer); k.driftT = 0; w.events.push({ type: 'driftStart', kart: k.id, dir: k.drift });
    }
    if (k.drift) {
      k.driftT += dt;
      const fill = surf.coolsHeat ? 0.35 : 1;
      k.heat = Math.min(1, k.heat + dt / T.heatFill * fill * (1 + 0.25 * Math.max(0, steer * k.drift)));
      const tier = k.heat >= T.heatT3 ? 3 : k.heat >= T.heatT2 ? 2 : k.heat >= T.heatT1 ? 1 : 0;
      if (tier > k.heatTier) { k.heatTier = tier; w.events.push({ type: 'heatTier', kart: k.id, tier }); }
      if (bumpDown && k.heat >= T.heatT1) {          // Ram: spend Heat on a forward charge
        k.ramT = T.ramTime; k.ramPow = k.heat; k.boostT = Math.max(k.boostT, T.ramTime + 0.15);
        k.drift = 0; k.heat = 0; k.heatTier = 0; k.driftArmed = false; vl = 0;
        w.events.push({ type: 'ram', kart: k.id, pow: k.ramPow });
      } else if (!inp.drift) endDrift(k, w, true);
      else if (vf < T.driftMinSpeed * 0.7 || (!k.grounded && k.airT > 0.4)) endDrift(k, w, false);
    } else if (bumpDown && k.swipeCd <= 0 && k.grounded && k.ramT <= 0) {
      let dir = Math.abs(steer) > 0.25 ? Math.sign(steer) : 0;
      if (!dir) { // toward the nearest kart beside us
        let best = 5; for (const o of w.karts) if (o !== k) {
          const dx = o.x - k.x, dz = o.z - k.z, side = dx * -fz + dz * fx, fwd = dx * fx + dz * fz;
          if (Math.abs(fwd) < 3 && Math.abs(side) < best) { best = Math.abs(side); dir = Math.sign(side); }
        }
        if (!dir) dir = 1;
      }
      k.swipeT = T.swipeTime; k.swipeDir = dir; k.swipeCd = T.swipeCd;
      w.events.push({ type: 'swipe', kart: k.id, dir });
    }
  } else if (k.drift) endDrift(k, w, false);

  // --- steering
  const sp01 = clamp(Math.abs(vf) / T.topSpeed, 0, 1);
  let yawRate;
  if (k.drift) yawRate = -k.drift * Math.max(vf, 10) / (T.driftRadius * lerp(1.9, 0.55, (clamp(steer * k.drift, -1, 1) + 1) / 2));
  else if (!k.grounded && !k.hopping) yawRate = -steer * T.airTurn;
  else yawRate = -steer * lerp(T.turnLow, T.turnHigh, sp01) * clamp(Math.abs(vf) / 4, 0, 1) * (vf < -0.5 ? -1 : 1);
  if (k.ramT > 0) yawRate *= 0.3;
  if (k.hopping) yawRate *= 0.35;                 // the hop sets up a drift, it should not swing the nose
  k.yaw = wrapPi(k.yaw + yawRate * dt); k.yawRate = yawRate;
  fx = Math.sin(k.yaw); fz = Math.cos(k.yaw);
  vf = k.vx * fx + k.vz * fz; vl = k.vx * -fz + k.vz * fx;

  // --- grip: turn sideways speed into forward speed, keeping total speed, then scrub a little
  if (k.grounded || k.hopping) {
    const gk = (k.drift ? T.driftGripK : T.gripK * surf.grip * k.stats.grip) * (k.wobbleT > 0 ? 0.45 : 1);
    const v2 = vf * vf + vl * vl, nl = vl * Math.exp(-gk * dt);
    vf = (vf < 0 ? -1 : 1) * Math.sqrt(Math.max(0, v2 - nl * nl));
    const loss = (k.drift ? T.driftScrub : T.scrub) * Math.abs(vl - nl);      // cornering costs a little speed
    vf = vf > 0 ? Math.max(0, vf - loss) : Math.min(0, vf + loss);
    vl = nl;
  }

  // --- throttle
  if (k.grounded || k.hopping) {
    if (boosting) vf += (cap - vf) * Math.min(1, 7 * dt);
    else if (gas > 0 && brake <= 0 && vf < cap) vf += (cap * 1.04 - vf) * T.accelK * gas * dt;
    if (brake > 0 && !boosting) {
      if (vf > 0.5) vf = Math.max(0, vf - T.brakeDecel * brake * dt);
      else if (gas <= 0) vf = Math.max(-T.reverseTop, vf - T.reverseAccel * dt);
    }
    if (gas <= 0 && brake <= 0 && !boosting) vf -= Math.sign(vf) * Math.min(Math.abs(vf), T.coast * dt);
    if (vf > cap) vf = Math.max(cap, vf - (surf.offroad ? T.overcapOff : T.overcap) * dt);
    if (k.stunT > 0) vf *= Math.exp(-2.4 * dt);
  }
  k.vx = fx * vf - fz * vl; k.vz = fz * vf + fx * vl; k.speed = vf;

  // --- move (drive velocity + knockback + side swipe + slope slide)
  let mx = k.vx + k.kx, mz = k.vz + k.kz;
  if (k.swipeT > 0) { const sv = k.swipeDir * T.swipeDist / T.swipeTime; mx += -fz * sv; mz += fx * sv; }
  const kd = Math.exp(-dt / T.knockDecay); k.kx *= kd; k.kz *= kd;
  k.x += mx * dt; k.z += mz * dt;

  project(tr, k.x, k.y, k.z, k.idx, _p);
  let i = _p.idx, d = _p.d;
  ground(tr, _p.s, d, _g);
  if (k.grounded && _g.lat) { const sl = -_g.lat * T.slopeSlide * dt; k.x += tr.rx[i] * sl; k.z += tr.rz[i] * sl; d += sl; }

  // --- walls
  const over = Math.abs(d) - _g.limit;
  if (over > 0) {
    const sg = Math.sign(d), wx = tr.rx[i] * sg, wz = tr.rz[i] * sg;
    k.x -= wx * over; k.z -= wz * over; d -= sg * over;
    const vo = k.vx * wx + k.vz * wz;
    if (vo > 0) {
      k.vx -= wx * vo * (1 + T.wallBounce); k.vz -= wz * vo * (1 + T.wallBounce);
      const sc = 1 - Math.min(0.3, 0.004 + vo * 0.02); k.vx *= sc; k.vz *= sc;
      // nudge the nose along the wall so karts slide instead of sticking
      const along = wrapPi(tr.yaw[i] + ((k.vx * tr.hx[i] + k.vz * tr.hz[i]) < 0 ? Math.PI : 0) - k.yaw);
      k.yaw = wrapPi(k.yaw + along * Math.min(1, 0.25 + vo * 0.03));
      if (vo > 3) { w.events.push({ type: 'wall', kart: k.id, power: vo }); if (k.drift && vo > 7) endDrift(k, w, false); }
    }
    const ko = k.kx * wx + k.kz * wz; if (ko > 0) { k.kx -= wx * ko * 1.5; k.kz -= wz * ko * 1.5; }
    ground(tr, _p.s, d, _g);
  }
  k.idx = i; k.d = d; k.lat = _g.lat;
  const ds = relS(tr, _p.s, k.s); k.s = _p.s; k.prog += ds;

  // --- vertical
  const gy = _g.y;
  k.vy -= T.gravity * dt; k.y += k.vy * dt;
  if (k.y <= gy + 0.001 || (!k.hopping && k.grounded && k.y - gy <= 0.09)) {
    if (!k.grounded) land(k, w);
    const rise = gy - k.gyPrev;              // follow the ground; a sudden step up is not a launch
    k.vy = rise > 0.3 ? 0 : clamp(rise / dt, -30, 12); k.y = gy; k.grounded = true; k.airT = 0;
  } else { if (k.grounded) { k.grounded = false; k.airT = 0; } k.airT += dt; }
  k.gyPrev = gy;
  if (k.grounded) k.surf = _g.surf;

  // --- boost pads
  if (k.grounded && k.padCd <= 0) for (const b of tr.boosts) {
    let rel = k.s - b.s0; if (rel < 0) rel += tr.L;
    if (rel <= b.s1 - b.s0 && Math.abs(k.d - b.d) <= b.hw) { addBoost(k, w, T.padBoost, 'pad'); k.padCd = 0.6; break; }
  }
  k.prevDrift = inp.drift; k.prevBump = inp.bump;
}

function land(k, w) {
  const hop = k.hopping; k.hopping = false;
  if (hop) { if (k.input.drift) k.driftArmed = true; return; }
  if (k.airT > 0.22) w.events.push({ type: 'land', kart: k.id, power: -k.vy });
  if (k.tricked) {
    if (k.trickT > 0) { k.wobbleT = T.wobbleTime; w.events.push({ type: 'wobble', kart: k.id }); }
    else addBoost(k, w, T.trickBoost, 'trick');
  }
  k.tricked = false; k.trickT = 0;
}
