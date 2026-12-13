// Race world: karts, collisions, items, laps, places. Pure logic, no rendering.
import { TUNE as T, ITEM_ODDS, RIVALS, clamp, lerp, mulberry32 } from './config.js';
import { buildTrack, pointAt, project, relS, wrapS } from './track.js';
import { makeKart, placeKart, stepKart, addBoost, spinOut } from './kart.js';
import { makeAI, driveAI } from './ai.js';

const _a = {}, _p = {};

export function makeWorld(trackDef, player, opts = {}) {
  const track = buildTrack(trackDef), rng = mulberry32(opts.seed || 12345);
  const w = { track, rng, time: 0, raceTime: 0, phase: 'countdown', countT: T.countdown, lastCount: 4,
    karts: [], events: [], cones: [], shots: [], boxes: [], laps: opts.laps || track.laps, finishOrder: [], endT: 0 };
  // one or two human players on this PC, or up to four in an online race; rivals fill the grid up to six karts
  const humans = opts.humans || (opts.player2 ? [player, opts.player2] : [player]);
  const rivals = RIVALS.slice(0, opts.rivals ?? Math.max(0, 6 - humans.length));
  rivals.forEach((r, i) => { const k = makeKart(i, { name: r.name, char: r.char, outfit: r.outfit, build: { bumper: r.bumper, wheels: r.wheels, paint: r.paint }, ai: makeAI(r, rng) }); k.stats.top *= 0.9 + 0.1 * r.skill; w.karts.push(k); });
  w.humans = humans.map((h, i) => { const pk = makeKart(w.karts.length, { name: h.name, char: h.char, outfit: h.outfit, build: h.build, isPlayer: true, ai: makeAI({ skill: 0.96, aggro: 0.6 }, rng) });
    pk.auto = !!opts.autoPlayer; pk.human = i; w.karts.push(pk); return pk; });
  w.player = w.humans[0];
  // grid: two columns, player at the back
  w.karts.forEach((k, i) => { placeKart(k, track, wrapS(track, track.L - 7 - Math.floor(i / 2) * 6.5 - (i % 2) * 2.5), (i % 2 ? 1 : -1) * 2.6); k.prog = -(track.L - k.s); k.place = i + 1; });
  for (const row of track.itemRows) for (let j = 0; j < row.count; j++) {
    const d = (j - (row.count - 1) / 2) * 3.0; pointAt(track, row.s, d, _a, 0.9);
    w.boxes.push({ s: row.s, d, x: _a.x, y: _a.y, z: _a.z, t: 0 });
  }
  return w;
}

export function stepWorld(w, dt) {
  const tr = w.track; w.time += dt;
  if (w.phase === 'countdown') {
    w.countT -= dt; const n = Math.ceil(w.countT);
    if (n !== w.lastCount && n > 0 && n <= 3) { w.lastCount = n; w.events.push({ type: 'count', n }); }
    if (w.countT <= 0) { w.phase = 'race'; w.events.push({ type: 'go' });
      for (const k of w.karts) { k.lapStart = 0; if (k.input.gas > 0 && k.gasAt !== undefined && w.time - k.gasAt < 0.75) addBoost(k, w, 0.7, 'start'); } }
    else for (const k of w.karts) { if (k.input.gas > 0) { if (k.gasAt === undefined) k.gasAt = w.time; } else k.gasAt = undefined; }
  } else w.raceTime += dt;

  for (const k of w.karts) { if (k.ai && (!k.isPlayer || k.auto || k.finished)) driveAI(k, w, dt); }
  for (const k of w.karts) stepKart(k, w, dt);
  collide(w);
  if (w.phase !== 'countdown') { items(w, dt); laps(w); }

  // places and catch-up
  const order = w.karts.slice().sort((a, b) => (a.finished || b.finished) ? (a.finished ? (b.finished ? a.finishTime - b.finishTime : -1) : 1) : b.prog - a.prog);
  const lead = order[0].prog;
  order.forEach((k, i) => { k.place = i + 1; k.catchup = i === 0 ? 1 : 1 + T.catchupMax * clamp((lead - k.prog) / T.catchupDist, 0, 1); });
  // rivals ahead of a human player ease off a little, so a first race stays winnable
  let pl = null; for (const h of w.humans) if (!h.auto && !h.finished && (!pl || h.prog < pl.prog)) pl = h;   // the human furthest back
  if (pl) for (const k of w.karts) if (!k.isPlayer && k.prog > pl.prog) k.catchup = 1 - T.leadEase * clamp((k.prog - pl.prog) / T.leadEaseDist, 0, 1);

  // stuck or wrong-way recovery
  for (const k of w.karts) if (w.phase === 'race' && !k.finished) {
    const facing = Math.sin(k.yaw) * tr.hx[k.idx] + Math.cos(k.yaw) * tr.hz[k.idx];
    k.wrongT = facing < -0.3 && k.speed > 3 ? k.wrongT + dt : 0;
    k.stuckT = Math.abs(k.speed) < 1.5 && k.stunT <= 0 ? k.stuckT + dt : 0;
    if ((!k.isPlayer || k.auto) && k.stuckT > 3.5) respawn(k, w);
  }
  if (w.phase === 'finish') w.endT += dt;
}

export function respawn(k, w) {
  placeKart(k, w.track, k.s, clamp(k.d, -2, 2)); k.stuckT = 0; k.invulnT = 1; k.vx = Math.sin(k.yaw) * 9; k.vz = Math.cos(k.yaw) * 9;
  w.events.push({ type: 'respawn', kart: k.id });
}

function knock(k, nx, nz, amt) { k.kx += nx * amt; k.kz += nz * amt; }

function collide(w) {
  const K = w.karts, R = T.kartRadius * 2;
  for (let i = 0; i < K.length; i++) for (let j = i + 1; j < K.length; j++) {
    const a = K[i], b = K[j]; let dx = b.x - a.x, dz = b.z - a.z; const d2 = dx * dx + dz * dz;
    if (d2 > R * R || d2 < 1e-6 || Math.abs(a.y - b.y) > 1.3) continue;
    const dist = Math.sqrt(d2); dx /= dist; dz /= dist; const ov = R - dist;
    const ma = a.stats.weight, mb = b.stats.weight, tot = ma + mb;
    a.x -= dx * ov * mb / tot; a.z -= dz * ov * mb / tot; b.x += dx * ov * ma / tot; b.z += dz * ov * ma / tot;
    const rel = (a.vx + a.kx - b.vx - b.kx) * dx + (a.vz + a.kz - b.vz - b.kz) * dz;   // closing speed
    if (rel <= 0 && a.ramT <= 0 && b.ramT <= 0 && a.swipeT <= 0 && b.swipeT <= 0) continue;
    if (a.hitCd && w.time - a.hitCd < 0.25 && b.hitCd && w.time - b.hitCd < 0.25) continue;
    a.hitCd = b.hitCd = w.time;
    const pair = (att, vic, nx, nz) => {            // att hits vic along (nx, nz)
      const weak = vic.pips <= 0 ? 2 : 1, inv = vic.invulnT > 0 || vic.stunT > 0;
      const res = att.stats.bump / (vic.stats.hold * vic.stats.weight) * weak;
      if (att.ramT > 0) {
        if (!inv) { knock(vic, nx, nz, T.basePush * (0.7 + att.ramPow) * res); vic.heat *= 0.5; vic.boostT = 0; vic.wobbleT = Math.max(vic.wobbleT, 0.45);
          if (vic.pips > 0) { vic.pips--; w.events.push({ type: 'pip', kart: vic.id, pips: vic.pips }); }
          if (att.ramPow >= 0.99 || weak > 1) spinOut(vic, w); }
        w.events.push({ type: 'hit', kind: 'ram', a: att.id, b: vic.id, power: att.ramPow, x: (att.x + vic.x) / 2, y: att.y, z: (att.z + vic.z) / 2 });
        att.ramT = 0; return true;
      }
      if (att.swipeT > 0) {
        const sx = -Math.cos(att.yaw) * att.swipeDir, sz = Math.sin(att.yaw) * att.swipeDir;
        if (sx * nx + sz * nz > 0.2) {
          if (!inv) { knock(vic, sx, sz, T.basePush * 0.85 * res); vic.heat *= 0.5; vic.wobbleT = Math.max(vic.wobbleT, 0.3); if (vic.drift) vic.drift = 0; }
          w.events.push({ type: 'hit', kind: 'swipe', a: att.id, b: vic.id, power: 0.5, x: (att.x + vic.x) / 2, y: att.y, z: (att.z + vic.z) / 2 });
          att.swipeT = 0; return true;
        }
      }
      return false;
    };
    if (pair(a, b, dx, dz) || pair(b, a, -dx, -dz)) continue;
    // plain bump or shunt: share the closing speed by weight
    const imp = rel * 0.75; knock(a, -dx, -dz, imp * mb / tot); knock(b, dx, dz, imp * ma / tot);
    const fa = Math.sin(a.yaw) * dx + Math.cos(a.yaw) * dz, fb = -(Math.sin(b.yaw) * dx + Math.cos(b.yaw) * dz);
    if (rel > 3) {
      if (fa > 0.75) { a.vx *= 0.85; a.vz *= 0.85; b.wobbleT = Math.max(b.wobbleT, 0.3); }
      else if (fb > 0.75) { b.vx *= 0.85; b.vz *= 0.85; a.wobbleT = Math.max(a.wobbleT, 0.3); }
      w.events.push({ type: 'hit', kind: 'bump', a: a.id, b: b.id, power: clamp(rel / 14, 0, 1), x: (a.x + b.x) / 2, y: a.y, z: (a.z + b.z) / 2 });
    }
  }
}

function rollItem(k, w) {
  const f = (k.place - 1) / Math.max(1, w.karts.length - 1); let tot = 0; const ids = Object.keys(ITEM_ODDS);
  const ws = ids.map(id => { const v = lerp(ITEM_ODDS[id][0], ITEM_ODDS[id][1], f); tot += v; return v; });
  let r = w.rng() * tot; for (let i = 0; i < ids.length; i++) { r -= ws[i]; if (r <= 0) return ids[i]; }
  return ids[0];
}

function items(w, dt) {
  const tr = w.track;
  for (const b of w.boxes) {
    if (b.t > 0) { b.t -= dt; continue; }
    for (const k of w.karts) if (!k.item && !k.finished && Math.abs(k.y - b.y) < 2.2) {
      const dx = k.x - b.x, dz = k.z - b.z;
      if (dx * dx + dz * dz < 4.4) { b.t = 4; k.item = rollItem(k, w); k.itemT = 0.5; w.events.push({ type: 'itemGet', kart: k.id, item: k.item, x: b.x, y: b.y, z: b.z }); break; }
    }
  }
  for (const k of w.karts) {
    const press = k.input.item && !k.prevItem; k.prevItem = k.input.item;
    if (!press || !k.item || k.itemT > 0 || k.stunT > 0 || k.finished) continue;
    const it = k.item; k.item = null; w.events.push({ type: 'itemUse', kart: k.id, item: it });
    if (it === 'nitro') addBoost(k, w, 1.2, 'nitro');
    else if (it === 'cones') for (const off of [-1.7, 0, 1.7]) {
      pointAt(tr, k.s - 3, clamp(k.d + off, -100, 100), _a); w.cones.push({ x: _a.x, y: _a.y, z: _a.z, owner: k.id, arm: 0.6, life: 40, id: w.rng() });
    } else if (it === 'paint') w.shots.push({ s: wrapS(tr, k.s + 2.5), d: k.d, v: Math.max(k.speed, 12) + 22, life: 3.2, owner: k.id, x: k.x, y: k.y, z: k.z, id: w.rng() });
    else if (it === 'pulse') {
      w.events.push({ type: 'pulse', kart: k.id, x: k.x, y: k.y, z: k.z });
      for (const o of w.karts) if (o !== k && o.invulnT <= 0) {
        const dx = o.x - k.x, dz = o.z - k.z, d = Math.hypot(dx, dz);
        if (d < 14 && Math.abs(o.y - k.y) < 3) { o.boostT = 0; o.heat = 0; o.heatTier = 0; o.drift = 0; o.wobbleT = Math.max(o.wobbleT, 0.6); knock(o, dx / (d || 1), dz / (d || 1), 6); w.events.push({ type: 'zap', kart: o.id }); }
      }
    }
  }
  for (let i = w.cones.length - 1; i >= 0; i--) {
    const c = w.cones[i]; c.life -= dt; if (c.arm > 0) c.arm -= dt; let gone = c.life <= 0;
    if (!gone && c.arm <= 0) for (const k of w.karts) {
      const dx = k.x - c.x, dz = k.z - c.z;
      if (dx * dx + dz * dz < 1.7 && Math.abs(k.y - c.y) < 1.2) {
        gone = true; if (k.invulnT <= 0) { k.slowT = 1.0; k.vx *= 0.6; k.vz *= 0.6; k.wobbleT = Math.max(k.wobbleT, 0.5); if (k.drift) { k.drift = 0; k.heat = 0; k.heatTier = 0; } }
        w.events.push({ type: 'coneHit', kart: k.id, x: c.x, y: c.y, z: c.z }); break;
      }
    }
    if (gone) w.cones.splice(i, 1);
  }
  for (let i = w.shots.length - 1; i >= 0; i--) {
    const sh = w.shots[i]; sh.life -= dt; sh.s = wrapS(tr, sh.s + sh.v * dt); pointAt(tr, sh.s, sh.d, _a, 0.7); sh.x = _a.x; sh.y = _a.y; sh.z = _a.z;
    let gone = sh.life <= 0;
    if (!gone) for (const k of w.karts) if (k.id !== sh.owner) {
      const dx = k.x - sh.x, dz = k.z - sh.z;
      if (dx * dx + dz * dz < 3.2 && Math.abs(k.y - sh.y) < 2) {
        gone = true; if (k.invulnT <= 0) { k.splatT = 1.8; k.vx *= 0.8; k.vz *= 0.8; k.boostT = 0; }
        w.events.push({ type: 'splat', kart: k.id, x: sh.x, y: sh.y, z: sh.z }); break;
      }
    }
    if (gone) w.shots.splice(i, 1);
  }
}

function laps(w) {
  const L = w.track.L;
  for (const k of w.karts) {
    const lap = Math.floor(k.prog / L);
    if (lap > k.lap && !k.finished) {
      k.lap = lap; k.lastLap = w.raceTime - k.lapStart; k.lapStart = w.raceTime;
      if (!k.bestLap || k.lastLap < k.bestLap) k.bestLap = k.lastLap;
      if (k.pips < 3) { k.pips = 3; w.events.push({ type: 'pip', kart: k.id, pips: 3, repair: true }); }
      if (lap >= w.laps) {
        k.finished = true; k.finishTime = w.raceTime; w.finishOrder.push(k.id);
        w.events.push({ type: 'finish', kart: k.id, place: w.finishOrder.length });
        if (k.isPlayer && w.humans.every(h => h.finished)) w.phase = 'finish';
      } else w.events.push({ type: 'lap', kart: k.id, lap: lap + 1, time: k.lastLap });
    }
  }
}

export { project, relS };
