// Chase camera with intro sweep, finish orbit, speed FOV and shake.
import { TUNE, clamp, lerp, wrapPi } from '../sim/config.js';
import { project, ground } from '../sim/track.js';
const _pr = {}, _gr = {};

export class ChaseCam {
  constructor(camera) { this.cam = camera; this.yaw = 0; this.y = 0; this.sh = 0; this.fov = 62; this.wide = 0; this.orbit = 0; this.init = false; this.lookY = 0; }
  reset() { this.init = false; this.sh = 0; this.orbit = 0; }
  shake(a) { this.sh = Math.min(1.2, this.sh + a); }
  // p: {x,y,z,yaw} interpolated kart pose; mode: 'race' | 'intro' | 'finish' | 'attract'
  update(k, p, w, dt, mode, t) {
    const cam = this.cam;
    if (!this.init) { this.yaw = p.yaw; this.y = p.y; this.lookY = p.y; this.init = true; }
    // follow heading; during a drift look a little into the turn
    const target = p.yaw - k.drift * 0.16;
    this.yaw = wrapPi(this.yaw + wrapPi(target - this.yaw) * Math.min(1, dt * (k.drift ? 4.2 : 5.5)));
    this.y += (p.y - this.y) * Math.min(1, dt * (p.y > this.y ? 9 : 5)); this.lookY += (p.y - this.lookY) * Math.min(1, dt * 12);
    const s01 = clamp(Math.abs(k.speed) / TUNE.topSpeed, 0, 1.4), boost = k.boostT > 0 ? 1 : 0;
    let dist = 4.5 + s01 * 1.0 + boost * 0.6, h = 1.95, ang = this.yaw, lookAhead = 3.2;
    if (mode === 'intro') { const f = clamp(1 - w.countT / TUNE.countdown, 0, 1), e = f * f * (3 - 2 * f); ang += (1 - e) * 2.6; dist += (1 - e) * 3.5; h += (1 - e) * 1.2; lookAhead *= e; }
    else if (mode === 'finish') { this.orbit += dt * 0.55; ang += Math.PI + this.orbit; dist = 5.4; h = 1.7; lookAhead = 0; }
    else if (mode === 'attract') { ang += Math.sin(t * 0.17) * 2.4 + 0.6; dist = 7.5 + Math.sin(t * 0.23) * 1.5; h = 2.6 + Math.sin(t * 0.31) * 0.9; lookAhead = 1; }
    const fx = Math.sin(ang), fz = Math.cos(ang);
    let cx = p.x - fx * dist, cy = this.y + h, cz = p.z - fz * dist;
    if (this.sh > 0.001) { const a = this.sh * 0.35; cx += (Math.random() - 0.5) * a; cy += (Math.random() - 0.5) * a; cz += (Math.random() - 0.5) * a; this.sh *= Math.exp(-dt * 7); }
    // keep the camera above the road, banks and ramps
    project(w.track, cx, cy, cz, k.idx, _pr);
    { const tr = w.track, i = _pr.idx, lim = tr.hw[i] + tr.shoulderW - 1.3;      // and inside the walls
      if (Math.abs(_pr.d) > lim) { const ex = _pr.d - Math.sign(_pr.d) * lim; cx -= tr.rx[i] * ex; cz -= tr.rz[i] * ex; _pr.d -= ex; } }
    ground(w.track, _pr.s, _pr.d, _gr); if (cy < _gr.y + 1.0) cy = _gr.y + 1.0;
    cam.position.set(cx, cy, cz);
    cam.lookAt(p.x + Math.sin(p.yaw) * lookAhead, this.lookY + 0.95, p.z + Math.cos(p.yaw) * lookAhead);
    const tf = 60 + this.wide + s01 * 9 + boost * 12; this.fov += (tf - this.fov) * Math.min(1, dt * 4);
    if (Math.abs(cam.fov - this.fov) > 0.05) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
  }
}
