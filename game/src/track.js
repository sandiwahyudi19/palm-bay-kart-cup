// Palm Bay circuit: a closed coastal loop built from control points.
// The centerline is sampled once; every other system (physics, AI, items,
// rendering, ranking) reads positions, tangents and widths from here.

const CONTROL_POINTS = [
  [0, -980], [520, -940], [880, -700], [940, -300], [700, -60],
  [760, 300], [1080, 520], [1020, 900], [560, 1080], [120, 900],
  [-160, 1080], [-620, 980], [-980, 640], [-860, 240], [-1080, -120],
  [-900, -560], [-520, -820], [-240, -700],
];

export const TRACK_WIDTH = 250;
export const SAMPLE_COUNT = 720;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const pts = [];
  const n = CONTROL_POINTS.length;
  const per = Math.floor(SAMPLE_COUNT / n);
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL_POINTS[(i - 1 + n) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let j = 0; j < per; j++) pts.push(catmullRom(p0, p1, p2, p3, j / per));
  }
  while (pts.length < SAMPLE_COUNT) pts.push(pts[pts.length - 1].slice());
  const samples = pts.map(([x, y], i) => {
    const next = pts[(i + 1) % pts.length];
    const prev = pts[(i - 1 + pts.length) % pts.length];
    let tx = next[0] - prev[0], ty = next[1] - prev[1];
    const len = Math.hypot(tx, ty) || 1;
    tx /= len; ty /= len;
    return { x, y, tx, ty, nx: -ty, ny: tx };
  });
  let length = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i], b = samples[(i + 1) % samples.length];
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return { samples, length, width: TRACK_WIDTH };
}

export function sampleAt(track, index) {
  const n = track.samples.length;
  return track.samples[((index % n) + n) % n];
}

// Nearest centerline sample near a hint index (karts move a few samples per
// frame, so a local window search is exact and cheap).
export function nearestSample(track, x, y, hint) {
  const n = track.samples.length;
  let best = hint, bestDist = Infinity;
  for (let d = -40; d <= 40; d++) {
    const i = (((hint + d) % n) + n) % n;
    const s = track.samples[i];
    const dist = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (dist < bestDist) { bestDist = dist; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestDist) };
}

// Signed lateral offset from the centerline: positive is left of travel.
export function lateralOffset(track, x, y, index) {
  const s = sampleAt(track, index);
  return (x - s.x) * s.nx + (y - s.y) * s.ny;
}

// A point on the racing surface: centerline index plus lateral offset.
export function trackPoint(track, index, lateral) {
  const s = sampleAt(track, index);
  return { x: s.x + s.nx * lateral, y: s.y + s.ny * lateral, angle: Math.atan2(s.ty, s.tx) };
}

// Decorative palms, umbrellas and rocks scattered off the racing surface,
// placed deterministically so every load shows the same island.
export function buildScenery(track, rng) {
  const items = [];
  const n = track.samples.length;
  for (let i = 0; i < 260; i++) {
    const idx = Math.floor(rng() * n);
    const side = rng() < 0.5 ? -1 : 1;
    const lateral = side * (TRACK_WIDTH / 2 + 60 + rng() * 420);
    const p = trackPoint(track, idx, lateral);
    const near = nearestSample(track, p.x, p.y, idx);
    if (near.dist < TRACK_WIDTH / 2 + 45) continue;
    const kind = rng();
    items.push({
      x: p.x, y: p.y,
      kind: kind < 0.62 ? 'palm' : kind < 0.82 ? 'umbrella' : 'rock',
      size: 0.75 + rng() * 0.7,
      hue: rng(),
      lean: (rng() - 0.5) * 0.5,
    });
  }
  return items;
}
