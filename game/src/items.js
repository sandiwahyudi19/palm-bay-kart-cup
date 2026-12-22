// Item boxes, boost pads, rockets and dropped shells. Boxes sit in rows
// across the road; what you get depends on your position, so the back of
// the pack draws the comeback items and the leader draws defence.

import { trackPoint } from './track.js';
import { spinKart } from './kart.js';

export const ITEM_INFO = {
  rocket: { label: 'ROCKET', color: '#e63946', icon: '🚀' },
  shell: { label: 'SHELL', color: '#2a9d8f', icon: '🐚' },
  boost: { label: 'TURBO', color: '#f4a261', icon: '🔥' },
  shield: { label: 'SHIELD', color: '#4cc9f0', icon: '🛡' },
  star: { label: 'STAR', color: '#ffd23f', icon: '⭐' },
};

export function buildPickups(track) {
  const boxes = [];
  const rows = [90, 210, 330, 450, 570, 635];
  for (const idx of rows) {
    for (const lateral of [-72, 0, 72]) {
      const p = trackPoint(track, idx, lateral);
      boxes.push({ x: p.x, y: p.y, index: idx, lateral, active: true, respawn: 0, spin: Math.random() * 6 });
    }
  }
  const pads = [];
  for (const idx of [150, 392, 612]) {
    const p = trackPoint(track, idx, 0);
    pads.push({ x: p.x, y: p.y, index: idx, angle: p.angle });
  }
  // A sandy shortcut chord across the infield hairpin: risky, rewarding.
  const cut = trackPoint(track, 505, 0);
  pads.push({ x: cut.x, y: cut.y, index: 505, angle: cut.angle, shortcut: true });
  return { boxes, pads, rockets: [], shells: [] };
}

export function rollItem(position, fieldSize, rng) {
  const r = rng();
  if (position <= 1) return r < 0.45 ? 'shell' : r < 0.8 ? 'shield' : 'boost';
  if (position <= 3) return r < 0.35 ? 'rocket' : r < 0.6 ? 'boost' : r < 0.85 ? 'shell' : 'shield';
  if (position >= fieldSize - 1) return r < 0.4 ? 'star' : r < 0.75 ? 'rocket' : 'boost';
  return r < 0.4 ? 'rocket' : r < 0.7 ? 'boost' : r < 0.88 ? 'star' : 'shield';
}

export function useItem(state, kart, events) {
  if (!kart.item || kart.spin > 0 || kart.finished) return;
  const item = kart.item;
  kart.item = null;
  kart.itemCooldown = 0.6;
  if (item === 'boost') {
    kart.boost = Math.max(kart.boost, 1.5);
    events.push({ type: 'boost', kart });
  } else if (item === 'shield') {
    kart.shield = 9;
    events.push({ type: 'shield', kart });
  } else if (item === 'star') {
    kart.star = 5.5;
    events.push({ type: 'star', kart });
  } else if (item === 'shell') {
    state.pickups.shells.push({
      x: kart.x - Math.cos(kart.angle) * 34,
      y: kart.y - Math.sin(kart.angle) * 34,
      owner: kart, age: 0,
    });
    events.push({ type: 'shell', kart });
  } else if (item === 'rocket') {
    // Homing rocket: locks the nearest kart ahead in race order.
    let target = null, bestGap = Infinity;
    for (const other of state.karts) {
      if (other === kart || other.finished) continue;
      const gap = other.progress - kart.progress;
      if (gap > 4 && gap < bestGap) { bestGap = gap; target = other; }
    }
    state.pickups.rockets.push({
      x: kart.x + Math.cos(kart.angle) * 36,
      y: kart.y + Math.sin(kart.angle) * 36,
      angle: kart.angle, speed: 620, owner: kart, target, age: 0,
    });
    events.push({ type: 'rocket', kart, target });
  }
}

export function updatePickups(state, dt, events) {
  const { boxes, pads, rockets, shells } = state.pickups;
  for (const box of boxes) {
    if (!box.active) {
      box.respawn -= dt;
      if (box.respawn <= 0) box.active = true;
      continue;
    }
    for (const kart of state.karts) {
      if (kart.item || kart.finished) continue;
      if (Math.hypot(kart.x - box.x, kart.y - box.y) < 42) {
        box.active = false;
        box.respawn = 6;
        kart.item = rollItem(kart.position, state.karts.length, state.rng);
        events.push({ type: 'pickup', kart, item: kart.item });
        break;
      }
    }
  }
  for (const pad of pads) {
    for (const kart of state.karts) {
      if (kart.finished) continue;
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 52 && kart.boost < 0.7) {
        kart.boost = 1.15;
        events.push({ type: 'pad', kart });
      }
    }
  }
  for (const rocket of rockets) {
    rocket.age += dt;
    if (rocket.target && !rocket.target.finished) {
      const want = Math.atan2(rocket.target.y - rocket.y, rocket.target.x - rocket.x);
      let d = want - rocket.angle;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      rocket.angle += Math.max(-2.6 * dt, Math.min(2.6 * dt, d));
    }
    rocket.speed = Math.min(880, rocket.speed + 420 * dt);
    rocket.x += Math.cos(rocket.angle) * rocket.speed * dt;
    rocket.y += Math.sin(rocket.angle) * rocket.speed * dt;
    for (const kart of state.karts) {
      if (kart === rocket.owner || kart.finished || rocket.age < 0.25) continue;
      if (Math.hypot(kart.x - rocket.x, kart.y - rocket.y) < 40) {
        const result = spinKart(kart);
        events.push({ type: 'hit', kart, by: rocket.owner, result, weapon: 'rocket' });
        rocket.dead = true;
        break;
      }
    }
    if (rocket.age > 7) rocket.dead = true;
  }
  state.pickups.rockets = rockets.filter((r) => !r.dead);

  for (const shell of shells) {
    shell.age += dt;
    for (const kart of state.karts) {
      if (kart.finished) continue;
      if (kart === shell.owner && shell.age < 1.2) continue;
      if (Math.hypot(kart.x - shell.x, kart.y - shell.y) < 36) {
        const result = spinKart(kart);
        events.push({ type: 'hit', kart, by: shell.owner, result, weapon: 'shell' });
        shell.dead = true;
        break;
      }
    }
    if (shell.age > 45) shell.dead = true;
  }
  state.pickups.shells = shells.filter((s) => !s.dead);
}

// Kart-to-kart bumps: soft separation, and a star kart bowls rivals aside.
export function collideKarts(state, events) {
  const karts = state.karts;
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist === 0 || dist > 46) continue;
      const push = (46 - dist) / 2;
      const ux = dx / dist, uy = dy / dist;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      if (a.star > 0 && b.spin <= 0) {
        const result = spinKart(b);
        if (result === 'spun') events.push({ type: 'hit', kart: b, by: a, result, weapon: 'star' });
      } else if (b.star > 0 && a.spin <= 0) {
        const result = spinKart(a);
        if (result === 'spun') events.push({ type: 'hit', kart: a, by: b, result, weapon: 'star' });
      }
    }
  }
}
