// Kart + driver visuals. All motion here is procedural: wheels, steering, suspension, drift lean,
// tricks, spin-outs and the driver's arms and legs (two-bone IK to the wheel and pedals).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { PAINTS, OUTFITS, CHARACTERS, TUNE, SURF, clamp, lerp, wrapPi } from '../sim/config.js';
import { glowTex } from './tex.js';

export const TIER_COLORS = ['#ffffff', '#ffb020', '#ff3d8b', '#7df9ff'];
const DOWN = new THREE.Vector3(0, -1, 0), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Vector3(), _n = new THREE.Vector3(),
  _t = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3();
const DS = 0.88;   // driver scale against the kart
const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0);

export async function loadModels(onProgress) {
  const loader = new GLTFLoader(), out = { kart: null, drivers: {} };
  // hosted build: the host does not serve .glb, so the same bytes ship as base64 inside a .json file
  const b64 = globalThis.BR_MODELS_B64 || (typeof location !== 'undefined' && new URLSearchParams(location.search).has('b64'));
  const load = async (url) => { try {
    if (b64) { const j = await (await fetch(url + '.json')).json(), bin = atob(j.b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return (await loader.parseAsync(u8.buffer, '')).scene; }
    return (await loader.loadAsync(url)).scene;
  } catch (e) { console.warn('model failed, using fallback', url, e); return null; } };
  const names = ['bomber', 'skater', 'masked']; let done = 0; const tick = () => onProgress && onProgress(++done / 4);
  const [kart, ...drv] = await Promise.all([load('assets/models/kart.glb').then(r => (tick(), r)), ...names.map(n => load(`assets/models/driver_${n}.glb`).then(r => (tick(), r)))]);
  // real character models are one skinned mesh; the stand-ins are loose rigid parts. Both use the same joint names.
  const prep = (scene) => { let sk = false; scene.traverse(o => { if (o.isSkinnedMesh) { sk = true; o.frustumCulled = false; for (const m of [].concat(o.material)) { m.metalness = 0; m.roughness = 0.85; } } }); scene.userData.skinned = sk; return scene; };
  out.kart = kart || fallbackKart(); names.forEach((n, i) => { out.drivers[n] = prep(drv[i] || fallbackDriver()); out.drivers[n].userData.tint = (CHARACTERS.find(c => c.id === n) || {}).tint || null; });
  return out;
}

function fallbackKart() {   // simple boxes with the same node names, used only if the GLB cannot load
  const g = new THREE.Group(), mk = (name, geo, col, x, y, z, parent = g) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col })); m.name = name; m.position.set(x, y, z); parent.add(m); return m; };
  const body = mk('body', new THREE.BoxGeometry(0.9, 0.25, 1.7), '#1f8a8a', 0, 0.25, 0); body.material.name = 'Paint';
  for (const [n, x, z] of [['FL', 0.55, 0.62], ['FR', -0.55, 0.62], ['RL', 0.55, -0.55], ['RR', -0.55, -0.55]]) {
    let par = g; if (n[0] === 'F') { par = new THREE.Group(); par.name = 'steer_' + n; par.position.set(x, 0.18, z); g.add(par); }
    const sp = new THREE.Group(); sp.name = 'spin_' + n; if (par === g) sp.position.set(x, 0.18, z); par.add(sp);
    mk(`wheel_${n}_street`, new THREE.CylinderGeometry(0.18, 0.18, 0.16, 14).rotateZ(Math.PI / 2), '#111', 0, 0, 0, sp);
  }
  const st = new THREE.Group(); st.name = 'steering'; st.position.set(0, 0.555, 0.215); g.add(st);
  for (const [n, x] of [['grip_L', 0.145], ['grip_R', -0.145]]) { const e = new THREE.Group(); e.name = n; e.position.x = x; st.add(e); }
  mk('bumper_doubletube', new THREE.BoxGeometry(1.0, 0.14, 0.14), '#7b4fc4', 0, 0.2, 1.0);
  return g;
}
function fallbackDriver() {
  const g = new THREE.Group(); g.name = 'driver'; const h = new THREE.Group(); h.name = 'hips'; h.position.y = 0.9; g.add(h);
  const t = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 0.25), new THREE.MeshStandardMaterial({ color: '#3f7d4e' })); t.name = 'torso'; t.position.y = 0.3; h.add(t);
  const hd = new THREE.Mesh(new THREE.SphereGeometry(0.16), new THREE.MeshStandardMaterial({ color: '#e9bd9f' })); hd.name = 'head'; hd.position.y = 0.45; t.add(hd);
  return g;
}

function cloneWithMap(src) {
  const obj = src.userData.skinned ? cloneSkinned(src) : src.clone(true), map = {};
  obj.traverse(o => { const n = (o.userData && o.userData.name) || o.name; if (n && !map[n]) map[n] = o; });
  return { obj, map };
}

// ---- outfit colours: repaint the green parts of a driver's clothes (see OUTFITS in sim/config.js)
function toHsl(r, g, b, o) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, c = mx - mn; let h = 0, s = 0;
  if (c > 1e-5) { s = c / (1 - Math.abs(2 * l - 1) + 1e-5); h = mx === r ? ((g - b) / c) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4; h *= 60; if (h < 0) h += 360; }
  o[0] = h; o[1] = Math.min(1, s); o[2] = l; o[3] = c;
}
function fromHsl(h, s, l, o) {
  const c = (1 - Math.abs(2 * l - 1)) * s, hp = (((h % 360) + 360) % 360) / 60, x = c * (1 - Math.abs(hp % 2 - 1)), m = l - c / 2;
  let r = 0, g = 0, b = 0; if (hp < 1) { r = c; g = x; } else if (hp < 2) { r = x; g = c; } else if (hp < 3) { g = c; b = x; } else if (hp < 4) { g = x; b = c; } else if (hp < 5) { r = x; b = c; } else { r = c; b = x; }
  o[0] = r + m; o[1] = g + m; o[2] = b + m;
}
const _hsl = [0, 0, 0, 0], _rgb = [0, 0, 0];
function tintTexture(tex, of, tp) {
  const img = tex.image, w = img.width, h = img.height, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, w, h), a = d.data, add = of.add || 0;
  for (let i = 0; i < a.length; i += 4) {
    const r = a[i] / 255, gg = a[i + 1] / 255, b = a[i + 2] / 255; if (gg <= r && gg <= b) continue;
    toHsl(r, gg, b, _hsl);
    // how much this pixel counts as the green outfit: by hue, colour strength and a floor on raw colour difference
    const m = clamp((_hsl[0] - tp.h0) / 12, 0, 1) * clamp((tp.h1 - _hsl[0]) / 12, 0, 1) * clamp((_hsl[1] - tp.s0) / 0.05, 0, 1) * clamp((_hsl[3] - tp.c0) / 0.025, 0, 1);
    if (m <= 0) continue;
    // dull cloth gets a little extra colour so a red jacket reads as red; white and black keep theirs low
    fromHsl(of.h, of.s < 0.5 ? _hsl[1] * of.s : Math.min(0.8, _hsl[1] * of.s + 0.16), clamp(_hsl[2] * of.l + add, 0, 1), _rgb);
    a[i] = (r + (_rgb[0] - r) * m) * 255; a[i + 1] = (gg + (_rgb[1] - gg) * m) * 255; a[i + 2] = (b + (_rgb[2] - b) * m) * 255;
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.flipY = tex.flipY; t.colorSpace = tex.colorSpace; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.channel = tex.channel; t.anisotropy = tex.anisotropy;
  return t;
}
// swap a cloned driver's materials for ones in the chosen outfit colour (made once per model and colour, then shared)
function dress(src, obj, outfitId) {
  const of = OUTFITS.find(o => o.id === outfitId); if (!of || of.h === undefined) return;
  const all = src.userData.dress || (src.userData.dress = {}), cache = all[of.id] || (all[of.id] = new Map());
  obj.traverse(o => {
    if (!o.isMesh || Array.isArray(o.material) || !o.material) return; const m = o.material;
    if (!cache.has(m)) {
      let n = m;
      if (m.map && m.map.image && src.userData.tint) { n = m.clone(); n.map = tintTexture(m.map, of, src.userData.tint); }
      else if (/_top$/.test(m.name)) { n = m.clone(); n.color.set(of.hex); }
      cache.set(m, n);
    }
    o.material = cache.get(m);
  });
}

// aim a two-segment limb at a target given in the parent's space. r1 and r2 are the rest directions of the two
// segments (straight down for the stand-in drivers, measured from the skeleton for the real ones)
function ik2(upper, lower, L1, L2, target, pole, r1 = DOWN, r2 = DOWN) {
  _d.copy(target).sub(upper.position); let d = _d.length(); _d.normalize(); d = clamp(d, Math.abs(L1 - L2) + 0.01, L1 + L2 - 0.004);
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  _p.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize();
  _e.copy(_d).multiplyScalar(a).addScaledVector(_p, h);
  upper.quaternion.setFromUnitVectors(r1, _n.copy(_e).normalize());
  _t.copy(_d).multiplyScalar(d).sub(_e).normalize().applyQuaternion(_q.copy(upper.quaternion).invert());
  lower.quaternion.setFromUnitVectors(r2, _t);
}

function nameTag(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  g.font = '600 30px Geist, Inter, system-ui, sans-serif'; const w = Math.min(240, g.measureText(text).width + 36);
  g.fillStyle = 'rgba(255,255,255,0.92)'; g.beginPath(); g.roundRect((256 - w) / 2, 10, w, 44, 22); g.fill();
  g.fillStyle = '#0a0a0a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 33);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false })); s.scale.set(2.2, 0.55, 1); s.position.y = 2.05; s.renderOrder = 20;
  return s;
}

export class KartView {
  constructor(models, spec, opts = {}) {
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    const k = cloneWithMap(models.kart); this.kart = k.obj; this.n = k.map; this.body.add(this.kart);
    this.paintMat = null;
    this.kart.traverse(o => { if (o.isMesh && o.material && o.material.name === 'Paint') { if (!this.paintMat) { this.paintMat = o.material.clone(); this.paintMat.name = 'Paint'; } o.material = this.paintMat; } });
    this.steerBase = this.n.steering ? this.n.steering.quaternion.clone() : new THREE.Quaternion();
    this.models = models; this.driver = null; this.dn = {};
    // blob shadow
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.4), new THREE.MeshBasicMaterial({ map: glowTex(), color: '#000000', transparent: true, opacity: 0.5, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2; this.shadow.renderOrder = 4; this.root.add(this.shadow);
    // exhaust flame
    const fg = new THREE.ConeGeometry(0.1, 0.7, 8).translate(0, 0.35, 0).rotateX(-Math.PI / 2);
    this.flame = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: '#ffb020', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.flame.position.set(-0.36, 0.31, -1.04); this.flame.visible = false; this.body.add(this.flame);
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: '#ffb020', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.glow.position.set(0, 0.25, -0.9); this.glow.scale.set(2.2, 2.2, 1); this.body.add(this.glow);
    if (opts.tag) { this.tag = nameTag(opts.tag); this.root.add(this.tag); this.ownCam = null;
      // fade by distance for whichever camera is drawing (split screen draws twice); hidden in the owner's own view
      this.tag.onBeforeRender = (r, s, c) => { const dd = c.position.distanceTo(this.root.position); this.tag.material.opacity = c === this.ownCam ? 0 : clamp((60 - dd) / 25, 0, 1) * (dd > 6 ? 1 : 0); }; }
    this.spin = 0; this.sy = 0; this.svy = 0; this.pitch = 0; this.roll = 0; this.dPitch = 0; this.dRoll = 0; this.dYaw = 0; this.lean = 0; this.steerVis = 0;
    this.prevSpeed = 0; this.accelS = 0; this.t = 0; this.emit = 0; this.cheer = 0; this.flinch = 0; this.px = 0; this.py = 0; this.pz = 0; this.pyaw = 0; this.nx = 0; this.ny = 0; this.nz = 0; this.nyaw = 0;   // n*: online correction being eased out
    this.setBuild(spec.build); this.setDriver(spec.char, spec.outfit);
  }

  setBuild(b) {
    this.build = { ...b };
    for (const key in this.n) {
      const wm = key.match(/^wheel_(FL|FR|RL|RR)_([a-z]+)$/), bm = key.match(/^bumper_([a-z]+)$/);
      if (wm) this.n[key].visible = wm[2] === (b.wheels || 'street');
      else if (bm) this.n[key].visible = bm[1] === (b.bumper || 'doubletube');
    }
    const p = PAINTS.find(x => x.id === b.paint) || PAINTS[0];
    if (this.paintMat) this.paintMat.color.set(p.hex);
  }

  setDriver(id, outfit) {
    if (this.driver) this.body.remove(this.driver);
    const src = this.models.drivers[id] || this.models.drivers.bomber, d = cloneWithMap(src); dress(src, d.obj, outfit);
    this.driver = d.obj; this.dn = d.map; this.char = id; this.outfit = outfit || 'original';
    const hipY = this.dn.hips ? this.dn.hips.position.y : 0.9;
    this.driver.scale.setScalar(DS); this.driver.position.set(0, 0.245 + 0.1 - hipY * DS, -0.2); this.body.add(this.driver);
    // limb lengths and rest directions per side. With a fingers joint the arm reaches to the knuckles, so the palm lands on the grip
    this.limb = {};
    for (const s of ['L', 'R']) {
      const p = n => this.dn[n + s] ? this.dn[n + s].position : null, f = p('forearm_'), h = p('hand_'), fg = p('fingers_'), sh = p('shin_'), ft = p('foot_');
      const a2 = (h ? h.clone() : new THREE.Vector3(0, -0.3, 0)); if (fg) a2.add(fg);
      const seg = v => v && v.lengthSq() > 1e-6 ? { len: v.length(), dir: v.clone().normalize() } : { len: 0.3, dir: DOWN };
      this.limb[s] = { a1: seg(f), a2: seg(a2), l1: seg(sh), l2: seg(ft) };
    }
    this.pose(0, 0, 0, 0, 0);
  }

  // place the driver's body and limbs. steer -1..1, lean, pitch (forward +), mood: 0 drive, 1 cheer, 2 flinch
  pose(steer, lean, pitch, cheer, flinch) {
    const dn = this.dn; if (!dn.hips) return;
    dn.hips.rotation.set(-0.14 + pitch * 0.5, 0, lean * 0.35);
    if (dn.torso) dn.torso.rotation.set(0.12 + pitch * 0.6 - cheer * 0.2, -steer * 0.12, lean * 0.6 + steer * 0.06);
    if (dn.head) dn.head.rotation.set(-0.05 - pitch * 0.5 - cheer * 0.25 + flinch * 0.35, -steer * 0.4, -lean * 0.5 + Math.sin(this.t * 31) * flinch * 0.2);
    this.body.updateWorldMatrix(true, true);
    for (const [s, sx] of [['L', 1], ['R', -1]]) {
      const arm = dn['arm_' + s], fore = dn['forearm_' + s], grip = this.n['grip_' + s];
      if (arm && fore && grip && dn.torso) {
        grip.getWorldPosition(_v);
        if (cheer > 0.01 && (s === 'L' || cheer > 0.6)) { _w.set(sx * 0.4, 1.4 + Math.sin(this.t * 9 + sx) * 0.07, -0.15); this.body.localToWorld(_w); _v.lerp(_w, Math.min(1, cheer * (s === 'L' ? 1 : 0.9))); }
        const lb = this.limb[s]; dn.torso.worldToLocal(_v); ik2(arm, fore, lb.a1.len, lb.a2.len, _v, _w.set(sx * 0.8, -1, -0.35), lb.a1.dir, lb.a2.dir);
        const fg = dn['fingers_' + s]; if (fg) fg.rotation.z = -sx * 1.25 * (1 - Math.min(1, cheer) * 0.7);   // curl around the wheel rim
      }
      const leg = dn['leg_' + s], shin = dn['shin_' + s], foot = dn['foot_' + s];
      if (leg && shin) {
        _v.set(sx * 0.2, 0.275, 0.4 + (s === 'R' ? this.accelS * 0.04 : 0)); this.body.localToWorld(_v); dn.hips.worldToLocal(_v);
        const lb = this.limb[s]; ik2(leg, shin, lb.l1.len, lb.l2.len, _v, _w.set(sx * 0.95, 1, 0.1), lb.l1.dir, lb.l2.dir);
        if (foot) { shin.getWorldQuaternion(_q); this.body.getWorldQuaternion(_q2); _q2.multiply(_qTilt); foot.quaternion.copy(_q.invert()).multiply(_q2); }
      }
    }
  }

  snapshot(k) { this.px = k.x; this.py = k.y; this.pz = k.z; this.pyaw = k.yaw; }

  // k: sim kart, w: world, a: interpolation 0..1, fx: particle system (may be null)
  update(k, w, dt, a, fx, cam) {
    this.t += dt; const tr = w.track, T = TUNE;
    const x = lerp(this.px, k.x, a) + this.nx, y = lerp(this.py, k.y, a) + this.ny, z = lerp(this.pz, k.z, a) + this.nz, yaw = this.pyaw + wrapPi(k.yaw - this.pyaw) * a + this.nyaw;
    const fx_ = Math.sin(yaw), fz_ = Math.cos(yaw), sp = k.speed, i = Math.max(0, k.idx);
    // slope under the kart
    const gx = tr.grade[i] * tr.hx[i] + k.lat * tr.rx[i], gz = tr.grade[i] * tr.hz[i] + k.lat * tr.rz[i];
    let sf = gx * fx_ + gz * fz_, sr = gx * -fz_ + gz * fx_;
    if (k.grounded && Math.abs(sp) > 5) sf = clamp(k.vy / Math.abs(sp), -0.6, 0.6) * Math.sign(sp);
    else if (!k.grounded) { sf = clamp(k.vy / Math.max(8, Math.abs(sp)), -0.7, 0.7) * 0.7; sr *= 0.3; }
    const kq = Math.min(1, dt * (k.grounded ? 14 : 5));
    this.pitch += (-Math.atan(sf) - this.pitch) * kq; this.roll += (-Math.atan(sr) - this.roll) * kq;
    this.root.position.set(x, y, z); this.root.rotation.set(this.pitch, yaw, this.roll, 'YXZ');

    // body offsets: suspension spring, accel pitch, drift swing, tricks, spin-out, wobble
    const acc = clamp((sp - this.prevSpeed) / Math.max(dt, 1e-3), -40, 40); this.prevSpeed = sp; this.accelS += (acc - this.accelS) * Math.min(1, dt * 6);
    this.svy += (-this.sy * 260 - this.svy * 16) * dt; this.sy += this.svy * dt;
    const boosting = k.boostT > 0, s01 = clamp(Math.abs(sp) / T.topSpeed, 0, 1.4);
    const steerIn = clamp(k.input.steer, -1, 1); this.steerVis += (steerIn - this.steerVis) * Math.min(1, dt * 12);
    let tp = clamp(-this.accelS * 0.0035, -0.07, 0.06) + (boosting ? -0.06 : 0) + (k.ramT > 0 ? 0.08 : 0);
    let trl = -this.steerVis * s01 * 0.05 - k.drift * 0.09, tyw = -k.drift * 0.38 * clamp(k.driftT * 5, 0, 1) - this.steerVis * (k.drift ? 0.1 : 0);
    if (k.swipeT > 0) trl += k.swipeDir * 0.28;
    if (k.wobbleT > 0) { trl += Math.sin(this.t * 34) * 0.09; tyw += Math.sin(this.t * 27) * 0.12; }
    const kq2 = Math.min(1, dt * 10);
    this.dPitch += (tp - this.dPitch) * kq2; this.dRoll += (trl - this.dRoll) * kq2; this.dYaw += (tyw - this.dYaw) * Math.min(1, dt * 7);
    let ex = this.dPitch, ey = this.dYaw, ez = this.dRoll;
    if (k.tricked && k.trickT > 0) { const p = 1 - k.trickT / T.trickTime, ang = (p * p * (3 - 2 * p)) * Math.PI * 2; if (k.trickId === 0) ey += ang; else if (k.trickId === 1) ez += ang; else ex -= ang; }
    if (k.stunT > 0) { const p = 1 - k.stunT / T.spinTime; ey += (1 - (1 - p) * (1 - p)) * Math.PI * 4; }
    const bob = k.grounded ? Math.sin(this.t * 40 + k.id) * 0.006 * s01 * (SURF[k.surf] && SURF[k.surf].offroad ? 3 : 1) : 0;
    this.body.rotation.set(ex, ey, ez, 'YXZ'); this.body.position.y = this.sy + bob;
    const st = k.ramT > 0 ? 1.08 : 1; this.body.scale.set(1 / Math.sqrt(st), 1 - Math.max(0, -this.sy) * 0.6, st);

    // wheels and steering wheel
    this.spin += sp * dt; const n = this.n;
    for (const p of ['FL', 'FR', 'RL', 'RR']) { const o = n['spin_' + p]; if (o) o.rotation.x = this.spin / (p[0] === 'F' ? 0.169 : 0.194); }
    const sa = -this.steerVis * 0.42 + (k.drift ? k.drift * 0.25 : 0);
    if (n.steer_FL) n.steer_FL.rotation.y = sa; if (n.steer_FR) n.steer_FR.rotation.y = sa;
    if (n.steering) n.steering.quaternion.copy(this.steerBase).multiply(_q.setFromAxisAngle(AY, -this.steerVis * 1.1 + (k.drift ? k.drift * 0.5 : 0)));

    // driver
    this.cheer += ((k.finished && k.place <= 3 ? 1 : (k.tricked ? 0.8 : 0)) - this.cheer) * Math.min(1, dt * 7);
    this.flinch += ((k.stunT > 0 || k.wobbleT > 0 ? 1 : 0) - this.flinch) * Math.min(1, dt * 12);
    const lean = clamp(this.steerVis * s01 * 0.5 + k.drift * 0.45 + (k.swipeT > 0 ? k.swipeDir * 0.9 : 0), -1, 1); this.lean += (lean - this.lean) * Math.min(1, dt * 9);
    this.pose(this.steerVis, this.lean, clamp(-this.accelS * 0.006, -0.25, 0.25) + (boosting ? -0.22 : 0) + (k.ramT > 0 ? 0.3 : 0), this.cheer, this.flinch);

    // shadow stays on the ground
    const air = Math.max(0, y - k.gyPrev); this.shadow.position.y = -air + 0.05; this.shadow.material.opacity = 0.5 / (1 + air * 0.8); const ss = 1 + air * 0.25; this.shadow.scale.set(ss, ss, 1);

    // flame and heat glow
    const tier = k.heatTier, tc = TIER_COLORS[tier];
    this.flame.visible = boosting; if (boosting) { this.flame.scale.set(1 + Math.random() * 0.3, 1 + Math.random() * 0.3, 1.2 + Math.random() * 0.9 + (k.ramT > 0 ? 1 : 0)); this.flame.material.color.set(k.ramT > 0 ? '#ff3d8b' : '#ffb020'); }
    const gt = k.drift ? 0.25 + k.heat * 0.6 : boosting ? 0.5 : 0; this.glow.material.opacity += (gt - this.glow.material.opacity) * Math.min(1, dt * 10); if (k.drift) this.glow.material.color.set(tc); else if (boosting) this.glow.material.color.set('#ffb020');

    // particles
    if (fx && k.grounded) {
      this.emit += dt; const rx = -fz_, rz = fx_;
      while (this.emit > 0.016) {
        this.emit -= 0.016;
        for (const side of [-1, 1]) {
          const wx = x - fx_ * 0.55 + rx * side * 0.55, wz = z - fz_ * 0.55 + rz * side * 0.55;
          if (k.drift && Math.abs(sp) > 6) fx.spark(wx, y + 0.08, wz, -fx_ * 2 + rx * k.drift * 3 + (Math.random() - 0.5) * 3, 1.5 + Math.random() * 3, -fz_ * 2 + rz * k.drift * 3 + (Math.random() - 0.5) * 3, tc, 0.11 + tier * 0.03, 0.3);
          const sf_ = SURF[k.surf] || SURF.asphalt, kind = sf_.fx;
          if (Math.abs(sp) > 7 && (kind && (kind !== 'dust' || k.drift || sf_.offroad) || (k.drift && Math.random() < 0.5)) && Math.random() < 0.4)
            fx.puff(wx, y + 0.1, wz, -fx_ * 1.5 + (Math.random() - 0.5) * 2, 0.8 + Math.random() * 1.2, -fz_ * 1.5 + (Math.random() - 0.5) * 2, kind || 'dust');
        }
        if (boosting) fx.spark(x - fx_ * 1.1 + rx * -0.36, y + 0.32, z - fz_ * 1.1 + rz * -0.36, -fx_ * 6 + (Math.random() - 0.5) * 2, Math.random() * 1.5, -fz_ * 6 + (Math.random() - 0.5) * 2, Math.random() < 0.5 ? '#ffb020' : '#ff6a2b', 0.16, 0.22);
      }
    }
  }

  land(power) { this.svy -= clamp(power, 0, 14) * 0.11; }
  bump(power) { this.svy -= power * 0.5; }

  // turntable pose for the garage
  showcase(t, dt) {
    this.t += dt; this.root.position.set(0, 0, 0); this.root.rotation.set(0, t * 0.5, 0); this.body.rotation.set(0, 0, 0); this.body.position.y = Math.sin(t * 2) * 0.004; this.body.scale.set(1, 1, 1);
    const s = Math.sin(t * 0.9) * 0.6; this.steerVis = s; const n = this.n;
    if (n.steer_FL) n.steer_FL.rotation.y = -s * 0.42; if (n.steer_FR) n.steer_FR.rotation.y = -s * 0.42;
    if (n.steering) n.steering.quaternion.copy(this.steerBase).multiply(_q.setFromAxisAngle(AY, -s * 1.1));
    this.pose(s, s * 0.15, 0, 0, 0); this.shadow.position.y = 0.02; this.flame.visible = false; this.glow.material.opacity = 0;
  }
}
const _qTilt = new THREE.Quaternion().setFromAxisAngle(AX, -0.35);

// A driver standing on their own, for the character screen: slow breathing and a look around, all in code.
export class DriverStand {
  constructor(models) {
    this.models = models; this.root = new THREE.Group(); this.obj = null; this.dn = {}; this.yaw = 0.3;
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: glowTex(), color: '#000000', transparent: true, opacity: 0.35, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.012; this.root.add(sh);
  }
  set(id, outfit) {
    if (this.obj) this.root.remove(this.obj);
    const src = this.models.drivers[id] || this.models.drivers.bomber, d = cloneWithMap(src); dress(src, d.obj, outfit);
    this.obj = d.obj; this.dn = d.map; this.root.add(this.obj);
  }
  update(t) {
    const dn = this.dn, b = Math.sin(t * 1.7); this.root.rotation.y = this.yaw; if (!dn.hips) return;
    dn.hips.rotation.set(0, 0, Math.sin(t * 0.8) * 0.012);
    if (dn.torso) dn.torso.rotation.set(b * 0.012, Math.sin(t * 0.45) * 0.06, -Math.sin(t * 0.8) * 0.012);
    if (dn.head) dn.head.rotation.set(-b * 0.012, Math.sin(t * 0.6) * 0.25, 0);
    if (dn.arm_L) dn.arm_L.rotation.set(Math.sin(t * 0.9) * 0.03, 0, 0.035 + b * 0.012);
    if (dn.arm_R) dn.arm_R.rotation.set(-Math.sin(t * 0.9) * 0.03, 0, -0.035 - b * 0.012);
  }
}
