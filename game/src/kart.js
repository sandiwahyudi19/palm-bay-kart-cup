// Kart physics and the AI drivers. A kart is a point with a heading and a
// velocity vector; grip pulls velocity toward the heading, drifting loosens
// that grip and charges a mini-turbo, and sand off the road caps the speed.

import { nearestSample, lateralOffset, sampleAt, trackPoint } from './track.js';

export const RACERS = [
  { name: 'YOU', color: '#ffd23f', dark: '#c9930a', helmet: '#e63946' },
  { name: 'Mango', color: '#ff7b54', dark: '#c24e2e', helmet: '#fff3e2' },
  { name: 'Coral', color: '#ef476f', dark: '#b51f4c', helmet: '#118ab2' },
  { name: 'Lagoon', color: '#06d6a0', dark: '#04936e', helmet: '#073b4c' },
  { name: 'Breeze', color: '#4cc9f0', dark: '#2b8ab5', helmet: '#ffffff' },
  { name: 'Papaya', color: '#f72585', dark: '#b5175f', helmet: '#ffe45e' },
  { name: 'Kiwi', color: '#80ed99', dark: '#3fae5c', helmet: '#22577a' },
  { name: 'Dusk', color: '#9b5de5', dark: '#6d28b8', helmet: '#f1fa8c' },
];

export function makeKart(track, racerIndex, gridSlot) {
  // Two columns on the start straight, best slots at the front.
  const row = Math.floor(gridSlot / 2);
  const col = gridSlot % 2 === 0 ? -52 : 52;
  const index = track.samples.length - 26 - row * 14;
  const p = trackPoint(track, index, col);
  return {
    racer: RACERS[racerIndex],
    isPlayer: racerIndex === 0,
    x: p.x, y: p.y, angle: p.angle,
    vx: 0, vy: 0,
    sampleIndex: ((index % track.samples.length) + track.samples.length) % track.samples.length,
    progress: -26 - row * 14,
    lap: 1, finished: false, finishTime: 0,
    item: null, itemCooldown: 0,
    boost: 0, spin: 0, shield: 0, star: 0,
    drift: 0, driftCharge: 0, offroad: false,
    skill: 0.9 + Math.random() * 0.12,
    laneBias: (Math.random() - 0.5) * 110,
    wobble: Math.random() * Math.PI * 2,
    skid: [],
  };
}

export function kartSpeed(kart) {
  return Math.hypot(kart.vx, kart.vy);
}

function angleDelta(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// input: { throttle: -1..1, steer: -1..1, drift: bool }
export function driveKart(track, kart, input, dt, raceTime) {
  const near = nearestSample(track, kart.x, kart.y, kart.sampleIndex);
  const n = track.samples.length;
  let step = near.index - kart.sampleIndex;
  if (step > n / 2) step -= n;
  if (step < -n / 2) step += n;
  kart.progress += step;
  kart.sampleIndex = near.index;
  kart.lateral = lateralOffset(track, kart.x, kart.y, near.index);
  kart.offroad = near.dist > track.width / 2 - 14;

  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.angle += dt * 11;
    kart.vx *= Math.pow(0.12, dt);
    kart.vy *= Math.pow(0.12, dt);
  } else {
    const speed = kartSpeed(kart);
    const boosting = kart.boost > 0 || kart.star > 0;
    let topSpeed = kart.offroad ? 215 : 430;
    if (boosting) topSpeed = kart.offroad ? 330 : 585;
    if (kart.isPlayer) topSpeed *= 1.0;
    else topSpeed *= kart.skill;

    const accel = boosting ? 560 : 380;
    if (input.throttle > 0) {
      kart.vx += Math.cos(kart.angle) * accel * input.throttle * dt;
      kart.vy += Math.sin(kart.angle) * accel * input.throttle * dt;
    } else if (input.throttle < 0) {
      const brake = speed > 40 ? 620 : 240;
      kart.vx -= Math.cos(kart.angle) * brake * dt;
      kart.vy -= Math.sin(kart.angle) * brake * dt;
    }

    const drifting = input.drift && speed > 190 && Math.abs(input.steer) > 0.15;
    if (drifting) {
      if (kart.drift === 0) kart.drift = Math.sign(input.steer);
      kart.driftCharge = Math.min(1.6, kart.driftCharge + dt);
    } else {
      if (kart.drift !== 0 && kart.driftCharge > 0.55) {
        kart.boost = Math.max(kart.boost, 0.45 + kart.driftCharge * 0.45);
        kart.justBoosted = raceTime;
      }
      kart.drift = 0;
      kart.driftCharge = 0;
    }

    const turnRate = (drifting ? 2.55 : 1.95) * Math.min(1, speed / 170 + 0.12);
    kart.angle += input.steer * turnRate * dt * (input.throttle < 0 && speed < 60 ? -1 : 1);

    // Grip: kill sideways velocity, less of it while drifting.
    const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
    const forward = kart.vx * fx + kart.vy * fy;
    const sideX = kart.vx - fx * forward, sideY = kart.vy - fy * forward;
    const grip = drifting ? 2.1 : 7.5;
    const keep = Math.exp(-grip * dt);
    kart.vx = fx * forward + sideX * keep;
    kart.vy = fy * forward + sideY * keep;

    // Drag toward the surface's top speed.
    const now = kartSpeed(kart);
    if (now > topSpeed) {
      const f = Math.max(topSpeed / now, 1 - 1.9 * dt);
      kart.vx *= f; kart.vy *= f;
    } else {
      const drag = kart.offroad ? 0.55 : 0.16;
      const f = Math.exp(-drag * dt);
      kart.vx *= f; kart.vy *= f;
    }
  }

  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.boost = Math.max(0, kart.boost - dt);
  kart.shield = Math.max(0, kart.shield - dt);
  kart.star = Math.max(0, kart.star - dt);
  kart.itemCooldown = Math.max(0, kart.itemCooldown - dt);

  if (kart.drift !== 0 && kartSpeed(kart) > 200) {
    kart.skid.push({ x: kart.x, y: kart.y, life: 2.4 });
    if (kart.skid.length > 90) kart.skid.shift();
  }
  for (const s of kart.skid) s.life -= dt;
  kart.skid = kart.skid.filter((s) => s.life > 0);
}

// AI: chase a point ahead on the racing line, ease off for sharp bends,
// drift the long ones, and use items with a human-ish delay.
export function aiInput(track, kart, raceTime, leaderProgress, rivals = []) {
  const speed = kartSpeed(kart);
  const lookAhead = 26 + Math.floor(speed / 9);
  const wobble = Math.sin(raceTime * 0.35 + kart.wobble) * 34;
  let lane = kart.laneBias + wobble;
  // Overtaking: if a rival is just ahead in our lane, swing out to pass.
  for (const other of rivals) {
    if (other === kart) continue;
    const gap = other.progress - kart.progress;
    if (gap > 0 && gap < 16 && Math.abs((other.lateral || 0) - lane) < 58) {
      lane += (lane <= (other.lateral || 0) ? -1 : 1) * 72;
      lane = Math.max(-88, Math.min(88, lane));
    }
  }
  const target = trackPoint(track, kart.sampleIndex + lookAhead, lane);
  const want = Math.atan2(target.y - kart.y, target.x - kart.x);
  const delta = angleDelta(want, kart.angle);
  const steer = Math.max(-1, Math.min(1, delta * 2.4));

  const ahead = sampleAt(track, kart.sampleIndex + 46);
  const here = sampleAt(track, kart.sampleIndex);
  const bend = Math.abs(angleDelta(Math.atan2(ahead.ty, ahead.tx), Math.atan2(here.ty, here.tx)));
  let throttle = 1;
  if (bend > 0.85 && speed > 330) throttle = 0.25;
  else if (bend > 0.55 && speed > 385) throttle = 0.55;

  // Gentle rubber-banding keeps the pack honest without teleporting anyone.
  const gap = leaderProgress - kart.progress;
  kart.skill = Math.max(0.88, Math.min(1.05, kart.skill + (gap > 260 ? 0.0006 : gap < 60 ? -0.0004 : 0)));

  return { throttle, steer, drift: bend > 0.62 && speed > 300 && Math.abs(delta) > 0.18 };
}

export function spinKart(kart) {
  if (kart.shield > 0) { kart.shield = 0; return 'blocked'; }
  if (kart.star > 0) return 'immune';
  kart.spin = 1.15;
  kart.drift = 0;
  kart.driftCharge = 0;
  return 'spun';
}
