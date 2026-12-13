// Procedural textures drawn on canvases (no image files needed).
import * as THREE from 'three';

function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c;
}
function tex(c, rx = 1, ry = 1, srgb = true) {
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function noise(g, w, h, n, a, light = 255, dark = 0) {
  for (let i = 0; i < n; i++) { const v = Math.random() < 0.5 ? light : dark; g.fillStyle = `rgba(${v},${v},${v},${Math.random() * a})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2.5, 1 + Math.random() * 2.5); }
}
let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// road: u across the full width, v along. Lines at fixed u.
export function roadTex(base, line, opts = {}) {
  return tex(canvas(512, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h); noise(g, w, h, 9000, opts.noise ?? 0.10);
    if (opts.patches) for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.08})`; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 20 + Math.random() * 60, 10 + Math.random() * 30, Math.random() * 3, 0, 7); g.fill(); }
    if (opts.tracks) { g.strokeStyle = 'rgba(120,140,170,0.25)'; g.lineWidth = 7; for (const u of [0.22, 0.34, 0.5, 0.63, 0.78]) { g.beginPath(); g.moveTo(u * w, 0); g.bezierCurveTo(u * w + 14, h * 0.3, u * w - 14, h * 0.7, u * w, h); g.stroke(); } }
    if (line) { g.fillStyle = line; g.fillRect(w * 0.035, 0, 7, h); g.fillRect(w * 0.965 - 7, 0, 7, h);
      if (opts.center !== false) { g.fillRect(w * 0.5 - 3, 0, 6, h * 0.55); } }
  }), 1, 1);
}
export function plainTex(base, n = 0.1, patches = false, rx = 1, ry = 1) {
  return tex(canvas(256, 256, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); noise(g, w, h, 5000, n);
    if (patches) for (let i = 0; i < 10; i++) { g.fillStyle = `rgba(0,0,0,${0.04 + Math.random() * 0.07})`; g.fillRect(Math.random() * w, 0, 4 + Math.random() * 18, h); } }), rx, ry);
}
export function barrierTex(a = '#e23b2e', b = '#f4f1ea') {
  return tex(canvas(256, 64, (g, w, h) => { for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(i * w / 4, 0, w / 4, h); }
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, h - 10, w, 10); for (let i = 0; i < 4; i++) g.fillRect(i * w / 4 - 1, 0, 3, h); noise(g, w, h, 900, 0.08); }));
}
export function gridTex(color = '#c9ccd0', cell = 16, lw = 2, diag = false) {   // fence / net with alpha
  const t = tex(canvas(128, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = color; g.lineWidth = lw;
    if (diag) for (let i = -h; i < w + h; i += cell) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); g.beginPath(); g.moveTo(i + h, 0); g.lineTo(i, h); g.stroke(); }
    else for (let i = 0; i <= w; i += cell) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
    g.lineWidth = 6; g.strokeRect(0, 0, w, h); }));
  return t;
}
export function chevronTex(color = '#ffffff') {
  return tex(canvas(128, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = color; g.lineWidth = 16; g.lineJoin = 'miter';
    for (const y of [0, 64]) { g.beginPath(); g.moveTo(14, y + 58); g.lineTo(64, y + 14); g.lineTo(114, y + 58); g.stroke(); } }));
}
export function checkerTex() {
  return tex(canvas(128, 32, (g, w, h) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#f4f4f4'; g.fillRect(x * 8, y * 8, 8, 8); } }));
}
export function windowsTex(cols, rows, lit, palette) {
  return tex(canvas(128, 256, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); const cw = w / cols, ch = h / rows;
    for (let x = 0; x < cols; x++) for (let y = 0; y < rows; y++) if (rnd() < lit) { g.fillStyle = palette[Math.floor(rnd() * palette.length)]; g.globalAlpha = 0.45 + rnd() * 0.55; g.fillRect(x * cw + cw * 0.18, y * ch + ch * 0.2, cw * 0.64, ch * 0.55); }
    g.globalAlpha = 1; }));
}
export function cityGroundTex() {
  return tex(canvas(512, 512, (g, w, h) => { g.fillStyle = '#07080d'; g.fillRect(0, 0, w, h);
    const cols = ['#ffb347', '#ff5fa2', '#39d0c8', '#ffe2a8', '#ffffff'];
    for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(255,190,110,0.5)'; g.fillRect(0, i * 57 + 10, w, 3); g.fillRect(i * 57 + 10, 0, 3, h); }
    for (let i = 0; i < 700; i++) { g.fillStyle = cols[Math.floor(Math.random() * cols.length)]; g.globalAlpha = 0.3 + Math.random() * 0.7; g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 3, 2 + Math.random() * 3); }
    g.globalAlpha = 1; }), 14, 14);
}
// bold abstract shapes: stand-in for billboard and mural art until the generated sheets are added
export function shapesTex(w = 512, h = 256, palette = ['#ff8a3d', '#ff4f9a', '#27c7c0', '#ffd166', '#f4efe2', '#6a5cff'], bg = null) {
  return tex(canvas(w, h, (g) => { g.fillStyle = bg || palette[Math.floor(rnd() * palette.length)]; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) { g.fillStyle = palette[Math.floor(rnd() * palette.length)]; const x = rnd() * w, y = rnd() * h, s = 40 + rnd() * 140, k = Math.floor(rnd() * 4);
      g.beginPath(); if (k === 0) g.arc(x, y, s * 0.5, 0, 7); else if (k === 1) { g.moveTo(x, y - s * 0.6); g.lineTo(x + s * 0.7, y + s * 0.5); g.lineTo(x - s * 0.7, y + s * 0.5); }
      else if (k === 2) g.rect(x - s, y - s * 0.12, s * 2, s * 0.24); else { g.arc(x, y, s * 0.6, Math.PI, 0); g.arc(x, y, s * 0.3, 0, Math.PI, true); }
      g.fill(); } }));
}
export function woodTex(base = '#6b4a2e') {
  return tex(canvas(128, 128, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { g.fillStyle = `rgba(0,0,0,${0.08 + Math.random() * 0.15})`; g.fillRect(0, i * 16, w, 2); } noise(g, w, h, 1500, 0.12); }));
}
export function glowTex() {   // soft round sprite
  const t = new THREE.CanvasTexture(canvas(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }));
  return t;
}
export function skyGradTex(stops) {
  const t = new THREE.CanvasTexture(canvas(4, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); stops.forEach(([p, c]) => gr.addColorStop(p, c)); g.fillStyle = gr; g.fillRect(0, 0, w, h); }));
  t.colorSpace = THREE.SRGBColorSpace; return t;
}
// alpha ramp for the backdrop ring: solid through the horizon band, fading out at the top and the bottom
export function fadeTex() {
  return new THREE.CanvasTexture(canvas(4, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); [[0, '#000'], [0.3, '#fff'], [0.9, '#fff'], [1, '#000']].forEach(([p, c]) => gr.addColorStop(p, c)); g.fillStyle = gr; g.fillRect(0, 0, w, h); }));
}
export function loadTex(url, onload) {
  const t = new THREE.TextureLoader().load(url, onload, undefined, () => {}); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
