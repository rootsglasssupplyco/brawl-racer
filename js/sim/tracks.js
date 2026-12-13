// Track layouts. points: [x, z, y, bank, halfWidth]. Features use "at" = share of the lap (0..1).
// bank is height change per metre toward the right side (positive = right side higher).

export const TRACKS = [
  {
    id: 'highway', name: 'Highway Dusk', theme: 'highway', blurb: 'Elevated loop above the neon district',
    halfW: 7.5, shoulderW: 0.6, shoulderSlope: 0, roadSurf: 'asphalt', shoulderSurf: 'asphalt', laps: 3,
    points: [
      [0, 0, 14], [0, 80, 14], [22, 142, 14, 0.06], [84, 178, 16, 0.08], [150, 168, 19, 0.08],
      [190, 118, 21, 0.06], [182, 58, 21, 0.05], [142, 18, 19, -0.08], [150, -42, 15, -0.04],
      [198, -92, 11, 0.07], [188, -150, 9, 0.08], [130, -182, 9, 0.08], [70, -162, 11, 0.07],
      [40, -110, 13, 0.03], [12, -58, 14],
    ],
    features: [
      { type: 'boost', at: 0.035, d: 0 }, { type: 'boost', at: 0.26, d: -2.5 }, { type: 'boost', at: 0.445, d: 2.5 },
      { type: 'ramp', at: 0.535, d: 0, hw: 3.6, len: 10, h: 1.6 },
      { type: 'boost', at: 0.74, d: 0 }, { type: 'boost', at: 0.9, d: -2.5 },
      { type: 'items', at: 0.12, count: 4 }, { type: 'items', at: 0.4, count: 4 }, { type: 'items', at: 0.66, count: 4 },
    ],
  },
  {
    id: 'canal', name: 'Concrete Canal', theme: 'canal', blurb: 'Banked concrete and a plywood jump',
    halfW: 8, shoulderW: 5.5, shoulderSlope: 0.5, roadSurf: 'concrete', shoulderSurf: 'concrete', laps: 3,
    points: [
      [0, 0, 0], [0, 70, 0], [-30, 130, 0], [-92, 152, 0.5], [-142, 110, 1], [-132, 50, 1], [-82, 18, 0.5],
      [-70, -42, 0], [-122, -82, -0.5], [-112, -142, -0.5], [-52, -172, 0], [12, -142, 0], [32, -82, 0], [12, -38, 0],
    ],
    features: [
      { type: 'zone', at: 0.02, len: 70, d0: -1.6, d1: 1.6, surf: 'water' },
      { type: 'zone', at: 0.47, len: 90, d0: -1.6, d1: 1.6, surf: 'water' },
      { type: 'boost', at: 0.17, d: 3.5 }, { type: 'boost', at: 0.36, d: -3.5 }, { type: 'boost', at: 0.7, d: 3.5 },
      { type: 'ramp', at: 0.585, d: -4, hw: 3.2, len: 9, h: 1.7 }, { type: 'ramp', at: 0.86, d: 4, hw: 3.2, len: 9, h: 1.4 },
      { type: 'items', at: 0.1, count: 4 }, { type: 'items', at: 0.43, count: 4 }, { type: 'items', at: 0.78, count: 4 },
    ],
  },
  {
    id: 'snow', name: 'Snow Town', theme: 'snow', blurb: 'A night run down the main street',
    halfW: 6.5, shoulderW: 2.6, shoulderSlope: 0.12, roadSurf: 'snow', shoulderSurf: 'deepsnow', laps: 3,
    points: [
      [0, 0, 10], [0, 60, 10], [26, 112, 8, 0.04], [76, 132, 5, 0.06], [122, 106, 2, 0.06], [126, 50, 0, 0.04],
      [96, 10, 0, -0.05], [110, -42, 1, -0.03], [150, -82, 3, 0.05], [140, -136, 6, 0.06], [90, -156, 9, 0.06],
      [46, -126, 11, 0.04], [30, -72, 11], [10, -34, 10.5],
    ],
    features: [
      { type: 'boost', at: 0.04, d: 0 }, { type: 'boost', at: 0.33, d: 2 }, { type: 'boost', at: 0.62, d: -2 },
      { type: 'ramp', at: 0.215, d: 0, hw: 3, len: 8, h: 1.3 },
      { type: 'items', at: 0.13, count: 3 }, { type: 'items', at: 0.48, count: 3 }, { type: 'items', at: 0.8, count: 3 },
    ],
  },
];
