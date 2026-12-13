// Brawl Racer tuning and content data. All numbers are our own starting points
// (see design/handling-and-animation-spec.md) and are meant to be tuned by play.

export const DT = 1 / 60;

export const TUNE = {
  topSpeed: 26, accelK: 1.05, brakeDecel: 23.6, reverseTop: 7, reverseAccel: 9, coast: 4,
  overcap: 10, overcapOff: 22,
  turnLow: 2.0, turnHigh: 1.31, airTurn: 0.7,          // rad/s (115, 75, 40 deg/s)
  gripK: 11.5, driftGripK: 3.4, scrub: 0.2, driftScrub: 0.05,
  gravity: 15.7, kartRadius: 0.95,
  hopVy: 2.8, hopTime: 0.3, hopMinSpeed: 6, driftMinSpeed: 9, driftRadius: 30,
  heatFill: 2.8, heatT1: 0.35, heatT2: 0.7, heatT3: 1.0,
  boostDur: [0, 0.5, 1.0, 1.6], boostCap: 0.35, boostMax: 3, padBoost: 1.0, trickBoost: 0.6,
  trickTime: 0.35, wobbleTime: 0.4,
  swipeDist: 2.5, swipeTime: 0.18, swipeCd: 1.2, ramTime: 0.4,
  knockDecay: 0.22, basePush: 9, spinTime: 0.9, invulnTime: 1.5,
  wallBounce: 0.35, wallScrub: 0.06, slopeSlide: 9,
  catchupMax: 0.05, catchupDist: 150, leadEase: 0.07, leadEaseDist: 120,
  laps: 3, countdown: 3.2,
};

// surface table: cap = share of top speed, grip = share of grip
export const SURF = {
  asphalt:  { cap: 1.0, grip: 1.0, fx: null },
  concrete: { cap: 1.0, grip: 1.0, fx: 'dust' },
  wet:      { cap: 1.0, grip: 0.85, fx: 'spray' },
  snow:     { cap: 0.92, grip: 0.78, fx: 'snow' },
  deepsnow: { cap: 0, offroad: true, grip: 0.62, fx: 'snow' },
  dirt:     { cap: 0, offroad: true, grip: 0.7, fx: 'dust' },
  water:    { cap: 0.8, grip: 0.6, fx: 'splash', coolsHeat: true },
};

const lerp = (a, b, t) => a + (b - a) * t;
const r = (rating, lo, hi) => lerp(lo, hi, (rating - 1) / 4);

export const BODIES = [
  { id: 'tube', name: 'Tube Frame', rarity: 'common', weight: 3, top: 3 },
];
export const BUMPERS = [
  { id: 'foambrick', name: 'Foam Brick', rarity: 'epic', bump: 4, grip: 2 },
  { id: 'rubberpad', name: 'Rubber Pad', rarity: 'rare', bump: 2, grip: 4 },
  { id: 'doubletube', name: 'Double Tube', rarity: 'common', bump: 3, grip: 3 },
  { id: 'chunky', name: 'Chunky Rubber', rarity: 'legendary', bump: 5, grip: 1 },
];
export const WHEELS = [
  { id: 'street', name: 'Street', rarity: 'common', grip: 4, offroad: 2 },
  { id: 'chunky', name: 'Chunky', rarity: 'rare', grip: 2, offroad: 4 },
  { id: 'slick', name: 'Slick', rarity: 'epic', grip: 5, offroad: 1 },
];
export const PAINTS = [
  { id: 'teal', name: 'Teal', hex: '#1f8a8a' }, { id: 'orange', name: 'Orange', hex: '#f26a1b' },
  { id: 'red', name: 'Red', hex: '#d92b2b' }, { id: 'yellow', name: 'Yellow', hex: '#f2c21b' },
  { id: 'lime', name: 'Lime', hex: '#8fce2e' }, { id: 'green', name: 'Green', hex: '#2f9e4f' },
  { id: 'sky', name: 'Sky', hex: '#2f8fd6' }, { id: 'blue', name: 'Blue', hex: '#2450b8' },
  { id: 'purple', name: 'Purple', hex: '#7a3fb8' }, { id: 'pink', name: 'Pink', hex: '#e0509a' },
  { id: 'cream', name: 'Cream', hex: '#eee6d2' }, { id: 'black', name: 'Black', hex: '#1c1c1c' },
];

export const CHARACTERS = [
  { id: 'bomber', name: 'Remi', crew: 'Street crew', model: 'driver_bomber', blurb: 'Bomber jacket, grey cargos', part: 'jacket', real: true, tint: { h0: 62, h1: 178, s0: 0.035, c0: 0.018 } },
  { id: 'skater', name: 'Dax', crew: 'Skaters', model: 'driver_skater', blurb: 'Rust beanie, baggy jeans', part: 'tee', real: false },
  { id: 'masked', name: 'Zero', crew: 'Masked crew', model: 'driver_masked', blurb: 'Blank mask, full tracksuit', part: 'tracksuit', real: true, tint: { h0: 38, h1: 185, s0: 0.05, c0: 0.012 } },
];

// Outfit colours. The view repaints the green parts of a driver's clothes: h = new hue in degrees,
// s and l scale the colour strength and brightness, add lifts brightness (for white).
// Each real driver's tint says which texture colours count as the outfit: hue from h0 to h1, colour strength above s0.
export const OUTFITS = [
  { id: 'original', name: 'Original', hex: '#5f9e4a' },
  { id: 'red', name: 'Red', hex: '#c8362f', h: 3, s: 1.2, l: 0.95 },
  { id: 'orange', name: 'Orange', hex: '#e2761f', h: 24, s: 1.25, l: 1.02 },
  { id: 'yellow', name: 'Yellow', hex: '#e3bd2b', h: 47, s: 1.25, l: 1.08 },
  { id: 'sky', name: 'Sky', hex: '#3d9bd4', h: 202, s: 1.15, l: 1.02 },
  { id: 'blue', name: 'Blue', hex: '#2f55b5', h: 224, s: 1.2, l: 0.9 },
  { id: 'purple', name: 'Purple', hex: '#7a47b5', h: 268, s: 1.1, l: 0.92 },
  { id: 'pink', name: 'Pink', hex: '#dc5a9c', h: 328, s: 1.15, l: 1.05 },
  { id: 'white', name: 'White', hex: '#eceae4', h: 45, s: 0.08, l: 0.75, add: 0.36 },
  { id: 'black', name: 'Black', hex: '#232323', h: 220, s: 0.12, l: 0.34 },
];

// AI roster: name, driver model, kart build, skill 0..1, aggression 0..1
export const RIVALS = [
  { name: 'Moss', char: 'skater', outfit: 'original', paint: 'green', bumper: 'rubberpad', wheels: 'street', skill: 0.82, aggro: 0.3 },
  { name: 'Vex', char: 'masked', outfit: 'purple', paint: 'purple', bumper: 'chunky', wheels: 'street', skill: 0.88, aggro: 0.9 },
  { name: 'Tully', char: 'bomber', outfit: 'yellow', paint: 'yellow', bumper: 'doubletube', wheels: 'chunky', skill: 0.9, aggro: 0.5 },
  { name: 'Bricks', char: 'skater', outfit: 'red', paint: 'red', bumper: 'foambrick', wheels: 'slick', skill: 0.94, aggro: 0.7 },
  { name: 'Okami', char: 'masked', outfit: 'black', paint: 'black', bumper: 'doubletube', wheels: 'slick', skill: 0.98, aggro: 0.6 },
];

export const ITEMS = [
  { id: 'nitro', name: 'Nitro Can' }, { id: 'cones', name: 'Cone Drop' },
  { id: 'paint', name: 'Paint Bomb' }, { id: 'pulse', name: 'Neon Pulse' },
];
// item odds [first place .. last place], lerped by place
export const ITEM_ODDS = { nitro: [15, 45], cones: [50, 10], paint: [30, 25], pulse: [5, 20] };

export function statsFor(build) {
  const body = BODIES[0];
  const bum = BUMPERS.find(b => b.id === build.bumper) || BUMPERS[0];
  const wh = WHEELS.find(w => w.id === build.wheels) || WHEELS[0];
  return {
    weight: r(body.weight, 0.8, 1.3), top: r(body.top, 0.94, 1.06),
    grip: r(wh.grip, 0.85, 1.15), offroad: r(wh.offroad, 0.5, 0.8),
    bump: r(bum.bump, 0.7, 1.4), hold: r(bum.grip, 0.7, 1.4),
    boostPow: 1.0, boostLen: 1.0,
  };
}

export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export { lerp };
export const wrapPi = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
export function mulberry32(seed) {
  let a = seed >>> 0;
  const f = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.get = () => a; f.set = v => { a = v >>> 0; };   // lets an online race copy the dice between computers
  return f;
}
