// Particles, hit rings and item props. Two point clouds (glow + soft) keep it to a few draw calls.
import * as THREE from 'three';

const VS = `attribute float size; attribute vec4 pcolor; varying vec4 vC; uniform float uScale;
void main(){ vC = pcolor; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * uScale / max(0.1,-mv.z); gl_Position = projectionMatrix * mv; }`;
const FS = `varying vec4 vC; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.12, d); if (a < 0.01) discard; gl_FragColor = vec4(vC.rgb * (ADD > 0.5 ? vC.a * a : 1.0), ADD > 0.5 ? 1.0 : vC.a * a); }`;

class Cloud {
  constructor(max, additive) {
    this.max = max; this.n = 0; this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3); this.col = new Float32Array(max * 4);
    this.size = new Float32Array(max); this.life = new Float32Array(max); this.ml = new Float32Array(max); this.grav = new Float32Array(max); this.grow = new Float32Array(max); this.a0 = new Float32Array(max); this.s0 = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('pcolor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: `#define ADD ${additive ? '1.0' : '0.0'}\n` + FS, uniforms: { uScale: { value: 600 } }, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = additive ? 12 : 11; this.geo = g; this.c = new THREE.Color();
  }
  add(x, y, z, vx, vy, vz, color, size, life, grav = 0, grow = 0, alpha = 1) {
    if (this.n >= this.max) return; const i = this.n++;
    this.pos.set([x, y, z], i * 3); this.vel.set([vx, vy, vz], i * 3); this.c.set(color); this.col.set([this.c.r, this.c.g, this.c.b, alpha], i * 4);
    this.size[i] = size; this.s0[i] = size; this.life[i] = life; this.ml[i] = life; this.grav[i] = grav; this.grow[i] = grow; this.a0[i] = alpha;
  }
  update(dt) {
    let i = 0;
    while (i < this.n) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { const l = --this.n; if (i !== l) { this.pos.copyWithin(i * 3, l * 3, l * 3 + 3); this.vel.copyWithin(i * 3, l * 3, l * 3 + 3); this.col.copyWithin(i * 4, l * 4, l * 4 + 4);
        for (const a of [this.size, this.s0, this.life, this.ml, this.grav, this.grow, this.a0]) a[i] = a[l]; } continue; }
      const o = i * 3; this.vel[o + 1] -= this.grav[i] * dt; this.pos[o] += this.vel[o] * dt; this.pos[o + 1] += this.vel[o + 1] * dt; this.pos[o + 2] += this.vel[o + 2] * dt;
      const f = this.life[i] / this.ml[i]; this.col[i * 4 + 3] = this.a0[i] * Math.min(1, f * 1.6); this.size[i] = this.s0[i] * (1 + this.grow[i] * (1 - f)); i++;
    }
    this.geo.setDrawRange(0, this.n); this.geo.attributes.position.needsUpdate = true; this.geo.attributes.pcolor.needsUpdate = true; this.geo.attributes.size.needsUpdate = true;
  }
}

const PUFF = { dust: ['#cdbfa6', 0.5], snow: ['#ffffff', 0.75], spray: ['#cfe6ff', 0.45], splash: ['#bfe9f2', 0.6] };

export class FX {
  constructor(scene) {
    this.glow = new Cloud(3500, true); this.soft = new Cloud(1800, false); this.group = new THREE.Group(); this.group.add(this.soft.points, this.glow.points); scene.add(this.group);
    this.rings = []; this.dust = '#cdbfa6';
    const rg = new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2);
    for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: '#7df9ff', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false })); m.visible = false; m.renderOrder = 13; this.group.add(m); this.rings.push({ m, t: 0, life: 0, r: 1 }); }
    // item props
    this.boxMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.62, 0), new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffb020', emissiveIntensity: 0.9, roughness: 0.25, metalness: 0.1, flatShading: true }), 24);
    this.boxMesh.frustumCulled = false; this.boxMesh.count = 0; this.group.add(this.boxMesh);
    const cone = new THREE.ConeGeometry(0.34, 0.85, 12).translate(0, 0.45, 0);
    this.coneMesh = new THREE.InstancedMesh(cone, new THREE.MeshStandardMaterial({ color: '#ff6a1a', roughness: 0.6 }), 40); this.coneMesh.frustumCulled = false; this.coneMesh.count = 0; this.group.add(this.coneMesh);
    this.shotMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.45, 12, 8), new THREE.MeshBasicMaterial({ color: '#ff3d8b', toneMapped: false }), 8); this.shotMesh.frustumCulled = false; this.shotMesh.count = 0; this.group.add(this.shotMesh);
    this.d = new THREE.Object3D();
  }
  resize(h, fov) { const s = h / (2 * Math.tan(fov * Math.PI / 360)); this.glow.mat.uniforms.uScale.value = s; this.soft.mat.uniforms.uScale.value = s; }
  clear() { this.glow.n = 0; this.soft.n = 0; for (const r of this.rings) { r.life = 0; r.m.visible = false; } }
  spark(x, y, z, vx, vy, vz, color, size, life) { this.glow.add(x, y, z, vx, vy, vz, color, size, life, 9, -0.6, 1); }
  puff(x, y, z, vx, vy, vz, kind) { const p = PUFF[kind] || PUFF.dust; this.soft.add(x, y, z, vx, vy, vz, kind === 'dust' ? this.dust : p[0], 0.28 + Math.random() * 0.22, 0.4 + Math.random() * 0.3, kind === 'splash' ? 6 : -0.5, 1.5, p[1] * 0.32); }
  burst(x, y, z, color, n = 24, speed = 8, size = 0.3, life = 0.45, flash = true) {
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, e = Math.random() * 1.3, v = speed * (0.4 + Math.random() * 0.6);
      this.glow.add(x, y, z, Math.cos(a) * Math.cos(e) * v, Math.sin(e) * v, Math.sin(a) * Math.cos(e) * v, color, size * (0.6 + Math.random() * 0.8), life * (0.6 + Math.random() * 0.7), 10, -0.5, 1); }
    if (flash) this.glow.add(x, y, z, 0, 0, 0, color, size * 7, 0.1, 0, 0.5, 0.7);
  }
  blobs(x, y, z, color, n = 26) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = 2 + Math.random() * 6; this.soft.add(x, y, z, Math.cos(a) * v, 2 + Math.random() * 5, Math.sin(a) * v, color, 0.5 + Math.random() * 0.6, 0.6 + Math.random() * 0.4, 14, 0.4, 0.95); } }
  confetti(x, y, z) { const cols = ['#ff3d8b', '#ffb020', '#7df9ff', '#8fce2e', '#ffffff', '#7a3fb8']; for (let i = 0; i < 90; i++) { const a = Math.random() * 6.283, v = 2 + Math.random() * 7; this.soft.add(x + (Math.random() - 0.5) * 8, y + 3 + Math.random() * 3, z + (Math.random() - 0.5) * 8, Math.cos(a) * v, 3 + Math.random() * 6, Math.sin(a) * v, cols[i % cols.length], 0.28, 1.6 + Math.random() * 1.2, 5, 0, 1); } }
  ring(x, y, z, color = '#7df9ff', radius = 14, life = 0.55) { const r = this.rings.find(r => r.life <= 0) || this.rings[0]; r.life = life; r.t = 0; r.r = radius; r.m.position.set(x, y + 0.3, z); r.m.material.color.set(color); r.m.visible = true; }

  update(dt, w, t) {
    this.glow.update(dt); this.soft.update(dt);
    for (const r of this.rings) if (r.life > 0) { r.t += dt; const f = Math.min(1, r.t / r.life), s = 0.5 + r.r * (1 - (1 - f) * (1 - f)); r.m.scale.set(s, 1, s); r.m.material.opacity = (1 - f) * 0.9; if (f >= 1) { r.life = 0; r.m.visible = false; } }
    if (!w) { this.boxMesh.count = this.coneMesh.count = this.shotMesh.count = 0; return; }
    const d = this.d; let n = 0;
    for (const b of w.boxes) { if (n >= 24) break; const up = b.t > 0 ? 0 : 1; d.position.set(b.x, b.y + Math.sin(t * 2.2 + b.x) * 0.15, b.z); d.rotation.set(0, t * 1.6 + b.z, 0); d.scale.setScalar(up ? 1 : 0.001); d.updateMatrix(); this.boxMesh.setMatrixAt(n++, d.matrix); }
    this.boxMesh.count = n; this.boxMesh.instanceMatrix.needsUpdate = true;
    n = 0; for (const c of w.cones) { if (n >= 40) break; d.position.set(c.x, c.y, c.z); d.rotation.set(0, 0, 0); d.scale.setScalar(1); d.updateMatrix(); this.coneMesh.setMatrixAt(n++, d.matrix); }
    this.coneMesh.count = n; this.coneMesh.instanceMatrix.needsUpdate = true;
    n = 0; for (const s of w.shots) { if (n >= 8) break; d.position.set(s.x, s.y, s.z); d.scale.setScalar(1 + Math.sin(t * 30) * 0.12); d.updateMatrix(); this.shotMesh.setMatrixAt(n++, d.matrix);
      this.soft.add(s.x, s.y, s.z, (Math.random() - 0.5) * 2, Math.random() * 2, (Math.random() - 0.5) * 2, '#ff3d8b', 0.5, 0.35, 6, 0.5, 0.8); }
    this.shotMesh.count = n; this.shotMesh.instanceMatrix.needsUpdate = true;
  }
}
