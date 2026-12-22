// All drawing: the island, the road with kerbs and start grid, karts with
// drivers, item boxes and rockets, plus the HUD, menu and results screens.
// The camera follows the player and leans into the direction of travel.

import { ITEM_INFO } from './items.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'center', weight = 'bold') {
  ctx.font = `${weight} ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function outlinedText(ctx, str, x, y, size, fill, align = 'center') {
  ctx.font = `900 ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(4, size / 7);
  ctx.strokeStyle = 'rgba(7,43,60,0.9)';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(str, x, y);
}

export function formatTime(seconds) {
  if (!isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function drawIsland(ctx, cam, time) {
  // Sea, then a sandy island blob under the whole circuit.
  const sea = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sea.addColorStop(0, '#1282b8');
  sea.addColorStop(1, '#0a5d8a');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 14; i++) {
    const wx = ((i * 317 + time * 22) % (VIEW_W + 240)) - 120;
    const wy = (i * 149) % VIEW_H;
    ctx.beginPath();
    ctx.arc(wx, wy, 34, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(VIEW_W / 2 - cam.x, VIEW_H / 2 - cam.y);
  ctx.fillStyle = '#f2d492';
  ctx.beginPath();
  ctx.ellipse(0, 60, 1620, 1560, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#eed086';
  ctx.beginPath();
  ctx.ellipse(-60, 20, 1460, 1400, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7ec850';
  ctx.beginPath();
  ctx.ellipse(0, 40, 1330, 1270, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8fd45e';
  for (let i = 0; i < 46; i++) {
    const a = i * 2.39996;
    const r = 180 + (i * 173) % 1050;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * r, 40 + Math.sin(a) * r * 0.94, 90 + (i % 5) * 26, 54 + (i % 4) * 18, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function strokeCenterline(ctx, track, width, style, dash) {
  ctx.beginPath();
  const s = track.samples;
  ctx.moveTo(s[0].x, s[0].y);
  for (let i = 1; i < s.length; i++) ctx.lineTo(s[i].x, s[i].y);
  ctx.closePath();
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (dash) ctx.setLineDash(dash);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawRoad(ctx, state, time) {
  const track = state.track;
  strokeCenterline(ctx, track, track.width + 46, '#e8c877');
  strokeCenterline(ctx, track, track.width + 30, '#d64550');
  strokeCenterline(ctx, track, track.width + 30, '#ffffff', [46, 46]);
  strokeCenterline(ctx, track, track.width, '#4a4e69');
  strokeCenterline(ctx, track, track.width - 14, '#555a78');
  strokeCenterline(ctx, track, 7, 'rgba(255,255,255,0.75)', [38, 44]);

  // Start/finish checker band and the painted grid slots.
  const s0 = track.samples[0];
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(Math.atan2(s0.ty, s0.tx));
  const half = track.width / 2;
  const cell = 25;
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < Math.floor(track.width / cell); col++) {
      ctx.fillStyle = (row + col) % 2 ? '#14141c' : '#f8f9fa';
      ctx.fillRect(-cell + row * cell, -half + col * cell, cell, cell);
    }
  }
  ctx.restore();
  for (let slot = 0; slot < 8; slot++) {
    const row = Math.floor(slot / 2);
    const col = slot % 2 === 0 ? -52 : 52;
    const idx = track.samples.length - 26 - row * 14;
    const s = track.samples[idx];
    ctx.save();
    ctx.translate(s.x + s.nx * col, s.y + s.ny * col);
    ctx.rotate(Math.atan2(s.ty, s.tx));
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(-30, -24, 60, 48);
    ctx.restore();
  }

  // Boost pads: glowing chevrons pointing down the road.
  for (const pad of state.pickups.pads) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    const glow = 0.8 + Math.sin(time * 6) * 0.2;
    ctx.fillStyle = `rgba(255,122,0,${glow})`;
    roundRect(ctx, -46, -58, 92, 116, 14);
    ctx.fill();
    ctx.fillStyle = '#fff3b0';
    for (const off of [-24, 4]) {
      ctx.beginPath();
      ctx.moveTo(off, -34);
      ctx.lineTo(off + 26, 0);
      ctx.lineTo(off, 34);
      ctx.lineTo(off + 12, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawScenery(ctx, state, cam) {
  for (const item of state.scenery) {
    if (Math.abs(item.x - cam.x) > VIEW_W * 0.75 || Math.abs(item.y - cam.y) > VIEW_H * 0.85) continue;
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.scale(item.size, item.size);
    if (item.kind === 'palm') {
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.beginPath(); ctx.ellipse(10, 14, 34, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#8a5a33';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 16);
      ctx.quadraticCurveTo(item.lean * 30, -12, item.lean * 52, -38);
      ctx.stroke();
      const tx = item.lean * 52, ty = -38;
      ctx.strokeStyle = item.hue < 0.5 ? '#2a9d4f' : '#35b558';
      ctx.lineWidth = 7;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + item.hue * 3;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.quadraticCurveTo(tx + Math.cos(a) * 30, ty + Math.sin(a) * 22 - 12,
          tx + Math.cos(a) * 52, ty + Math.sin(a) * 34 + 8);
        ctx.stroke();
      }
      ctx.fillStyle = '#6b4226';
      ctx.beginPath(); ctx.arc(tx - 6, ty + 6, 6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(tx + 7, ty + 7, 6, 0, Math.PI * 2); ctx.fill();
    } else if (item.kind === 'umbrella') {
      const colors = ['#ef476f', '#ffd166', '#06d6a0', '#4cc9f0'];
      const c = colors[Math.floor(item.hue * 4) % 4];
      ctx.fillStyle = 'rgba(0,0,0,0.15)';
      ctx.beginPath(); ctx.ellipse(8, 12, 40, 15, 0, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 ? '#ffffff' : c;
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.arc(0, -6, 42, (i / 8) * Math.PI * 2, ((i + 1) / 8) * Math.PI * 2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#5a4632';
      ctx.beginPath(); ctx.arc(0, -6, 5, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.15)';
      ctx.beginPath(); ctx.ellipse(6, 12, 30, 11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#9aa5b1';
      ctx.beginPath();
      ctx.moveTo(-28, 12); ctx.lineTo(-16, -14); ctx.lineTo(6, -24);
      ctx.lineTo(26, -6); ctx.lineTo(30, 12);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c3ccd6';
      ctx.beginPath();
      ctx.moveTo(-16, -14); ctx.lineTo(6, -24); ctx.lineTo(12, -2); ctx.lineTo(-6, 4);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}

function drawKart(ctx, kart, time) {
  for (const s of kart.skid) {
    ctx.fillStyle = `rgba(20,20,28,${Math.min(0.5, s.life * 0.22)})`;
    ctx.beginPath(); ctx.arc(s.x, s.y, 7, 0, Math.PI * 2); ctx.fill();
  }
  ctx.save();
  ctx.translate(kart.x, kart.y);
  ctx.rotate(kart.angle);
  const r = kart.racer;
  // Shadow and wheels.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(3, 7, 34, 24, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#191922';
  for (const [wx, wy] of [[16, -21], [16, 21], [-17, -22], [-17, 22]]) {
    roundRect(ctx, wx - 9, wy - 6, 18, 12, 5);
    ctx.fill();
  }
  // Boost flame.
  if (kart.boost > 0 || kart.star > 0) {
    const flick = 26 + Math.sin(time * 42 + kart.wobble) * 9;
    const flame = ctx.createLinearGradient(-26, 0, -26 - flick - 26, 0);
    flame.addColorStop(0, '#fff3b0');
    flame.addColorStop(0.45, '#ff9e00');
    flame.addColorStop(1, 'rgba(230,57,70,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-24, -10);
    ctx.lineTo(-26 - flick - 24, 0);
    ctx.lineTo(-24, 10);
    ctx.closePath();
    ctx.fill();
  }
  // Body: nose, side pods, seat and rear wing.
  ctx.fillStyle = r.dark;
  roundRect(ctx, -27, -20, 54, 40, 13); ctx.fill();
  ctx.fillStyle = r.color;
  roundRect(ctx, -25, -18, 52, 36, 12); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(27, 0); ctx.lineTo(12, -13); ctx.lineTo(12, 13);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, 2, -5, 24, 10, 5); ctx.fill();
  ctx.fillStyle = r.dark;
  roundRect(ctx, -30, -24, 10, 48, 4); ctx.fill();
  // Driver: suit, arms, helmet with visor.
  ctx.fillStyle = r.dark;
  ctx.beginPath(); ctx.arc(-6, 0, 13, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = r.dark;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-4, -9); ctx.lineTo(10, -8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-4, 9); ctx.lineTo(10, 8); ctx.stroke();
  ctx.fillStyle = '#22223b';
  ctx.beginPath(); ctx.arc(13, 0, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = r.helmet;
  ctx.beginPath(); ctx.arc(-7, 0, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#14213d';
  ctx.beginPath(); ctx.arc(-3, 0, 7.5, -0.9, 0.9); ctx.lineTo(-3, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  roundRect(ctx, -16, -3, 6, 6, 3); ctx.fill();
  ctx.restore();

  if (kart.shield > 0) {
    ctx.strokeStyle = `rgba(76,201,240,${0.55 + Math.sin(time * 7) * 0.25})`;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(kart.x, kart.y, 46, 0, Math.PI * 2); ctx.stroke();
  }
  if (kart.star > 0) {
    for (let i = 0; i < 5; i++) {
      const a = time * 5 + (i / 5) * Math.PI * 2;
      text(ctx, '✦', kart.x + Math.cos(a) * 44, kart.y + Math.sin(a) * 40, 22, '#ffd23f');
    }
  }
  if (kart.spin > 0) {
    text(ctx, '💫', kart.x, kart.y - 46, 26, '#ffffff');
  }
}

function drawPickups(ctx, state, time) {
  for (const box of state.pickups.boxes) {
    if (!box.active) continue;
    const bob = Math.sin(time * 3.2 + box.spin) * 5;
    ctx.save();
    ctx.translate(box.x, box.y + bob);
    ctx.rotate(Math.sin(time * 2 + box.spin) * 0.28);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(0, 26 - bob, 24, 8, 0, 0, Math.PI * 2); ctx.fill();
    const grad = ctx.createLinearGradient(-24, -24, 24, 24);
    grad.addColorStop(0, '#ffe45e');
    grad.addColorStop(0.5, '#ff9e00');
    grad.addColorStop(1, '#ef476f');
    ctx.fillStyle = grad;
    roundRect(ctx, -24, -24, 48, 48, 11); ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    roundRect(ctx, -24, -24, 48, 48, 11); ctx.stroke();
    outlinedText(ctx, '?', 0, 2, 36, '#ffffff');
    ctx.restore();
  }
  for (const shell of state.pickups.shells) {
    ctx.save();
    ctx.translate(shell.x, shell.y);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(2, 8, 20, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2a9d8f';
    ctx.beginPath(); ctx.arc(0, 0, 19, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e9f5ec';
    ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2a9d8f';
    ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  for (const rocket of state.pickups.rockets) {
    ctx.save();
    ctx.translate(rocket.x, rocket.y);
    ctx.rotate(rocket.angle);
    const flick = 20 + Math.sin(time * 46) * 7;
    ctx.fillStyle = '#ff9e00';
    ctx.beginPath();
    ctx.moveTo(-16, -7); ctx.lineTo(-16 - flick, 0); ctx.lineTo(-16, 7);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e63946';
    ctx.beginPath();
    ctx.moveTo(26, 0); ctx.lineTo(2, -11); ctx.lineTo(-16, -8);
    ctx.lineTo(-16, 8); ctx.lineTo(2, 11);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(8, 0, 6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawMinimap(ctx, state) {
  const w = 216, h = 216, x = VIEW_W - w - 22, y = VIEW_H - h - 22;
  ctx.fillStyle = 'rgba(7,43,60,0.62)';
  roundRect(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 16); ctx.stroke();
  const scale = 0.068;
  const cx = x + w / 2, cy = y + h / 2 - 4;
  ctx.beginPath();
  const s = state.track.samples;
  for (let i = 0; i < s.length; i += 6) {
    const px = cx + s[i].x * scale, py = cy + s[i].y * scale;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.lineWidth = 13;
  ctx.strokeStyle = '#8ecae6';
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#023047';
  ctx.stroke();
  for (const kart of state.karts) {
    ctx.fillStyle = kart.racer.color;
    ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = kart.isPlayer ? 3 : 1.5;
    ctx.beginPath();
    ctx.arc(cx + kart.x * scale, cy + kart.y * scale, kart.isPlayer ? 7 : 5, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
}

function drawStandings(ctx, state) {
  const rows = [...state.karts].sort((a, b) => a.position - b.position);
  const x = 22, y = 96, w = 196;
  ctx.fillStyle = 'rgba(7,43,60,0.58)';
  roundRect(ctx, x, y, w, rows.length * 30 + 16, 14); ctx.fill();
  rows.forEach((kart, i) => {
    const ry = y + 23 + i * 30;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,210,63,0.28)';
      roundRect(ctx, x + 6, ry - 13, w - 12, 26, 8); ctx.fill();
    }
    text(ctx, `${i + 1}`, x + 24, ry, 19, '#ffffff');
    ctx.fillStyle = kart.racer.color;
    ctx.beginPath(); ctx.arc(x + 50, ry, 9, 0, Math.PI * 2); ctx.fill();
    text(ctx, kart.racer.name, x + 68, ry, 18, kart.isPlayer ? '#ffd23f' : '#eaf6fb', 'left');
    if (kart.finished) text(ctx, '🏁', x + w - 24, ry, 17, '#ffffff');
    else if (kart.item) text(ctx, ITEM_INFO[kart.item].icon, x + w - 24, ry, 17, '#ffffff');
  });
}

function drawHud(ctx, state) {
  const player = state.karts[0];
  // Lap and race clock, top left.
  ctx.fillStyle = 'rgba(7,43,60,0.62)';
  roundRect(ctx, 22, 20, 250, 62, 14); ctx.fill();
  outlinedText(ctx, `LAP ${Math.min(player.lap, state.totalLaps)}/${state.totalLaps}`, 44, 52, 34, '#ffffff', 'left');
  text(ctx, formatTime(state.raceTime), 252, 52, 24, '#ffd23f', 'right');
  if (state.bestLap) {
    ctx.fillStyle = 'rgba(7,43,60,0.5)';
    roundRect(ctx, 22, 88, 150, 30, 10); ctx.fill();
    text(ctx, `best ${formatTime(state.bestLap)}`, 36, 103, 18, '#cdeffb', 'left');
  }
  if (state.wrongWay) {
    outlinedText(ctx, '⚠ WRONG WAY!', VIEW_W / 2, 196, 46, '#ff5964');
  }
  // Big position, top right.
  const suffix = ['st', 'nd', 'rd'][player.position - 1] || 'th';
  outlinedText(ctx, `${player.position}`, VIEW_W - 118, 58, 76, '#ffd23f', 'right');
  outlinedText(ctx, suffix, VIEW_W - 104, 38, 34, '#ffffff', 'left');
  outlinedText(ctx, `/ ${state.karts.length}`, VIEW_W - 100, 76, 26, '#cdeffb', 'left');
  // Held item, bottom left.
  const bx = 26, by = VIEW_H - 118;
  ctx.fillStyle = 'rgba(7,43,60,0.62)';
  roundRect(ctx, bx, by, 196, 92, 16); ctx.fill();
  ctx.strokeStyle = player.item ? ITEM_INFO[player.item].color : 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 4;
  roundRect(ctx, bx, by, 196, 92, 16); ctx.stroke();
  if (player.item) {
    text(ctx, ITEM_INFO[player.item].icon, bx + 48, by + 46, 52, '#ffffff');
    text(ctx, ITEM_INFO[player.item].label, bx + 88, by + 34, 24, '#ffffff', 'left');
    text(ctx, 'SPACE / tap', bx + 88, by + 62, 16, '#cdeffb', 'left');
  } else {
    text(ctx, 'ITEM', bx + 98, by + 34, 22, 'rgba(255,255,255,0.55)');
    text(ctx, 'grab a ? box', bx + 98, by + 62, 16, 'rgba(205,239,251,0.7)');
  }
  // Speed and drift charge, bottom centre.
  const speed = Math.round(Math.hypot(player.vx, player.vy) * 0.42);
  outlinedText(ctx, `${speed}`, VIEW_W / 2 - 34, VIEW_H - 52, 52, '#ffffff', 'right');
  text(ctx, 'km/h', VIEW_W / 2 - 24, VIEW_H - 38, 20, '#cdeffb', 'left');
  if (player.driftCharge > 0.08) {
    const w = 220, frac = Math.min(1, player.driftCharge / 1.1);
    ctx.fillStyle = 'rgba(7,43,60,0.65)';
    roundRect(ctx, VIEW_W / 2 - w / 2, VIEW_H - 104, w, 18, 9); ctx.fill();
    ctx.fillStyle = frac >= 0.5 ? '#ffd23f' : '#4cc9f0';
    roundRect(ctx, VIEW_W / 2 - w / 2 + 3, VIEW_H - 101, (w - 6) * frac, 12, 6); ctx.fill();
    text(ctx, frac >= 0.5 ? 'RELEASE FOR TURBO!' : 'DRIFT…', VIEW_W / 2, VIEW_H - 122, 18, '#ffffff');
  }
  if (state.message && state.time < state.messageUntil) {
    outlinedText(ctx, state.message, VIEW_W / 2, 128, 44, '#ffd23f');
  }
  drawStandings(ctx, state);
  drawMinimap(ctx, state);
}

function drawMenu(ctx, state, time) {
  // Title banner over the live grid scene.
  ctx.fillStyle = 'rgba(7,43,60,0.42)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  outlinedText(ctx, 'PALM BAY', VIEW_W / 2, 128, 84, '#ffd23f');
  outlinedText(ctx, 'KART CUP', VIEW_W / 2, 208, 92, '#ffffff');
  text(ctx, '8 karts · 3 laps · rockets, shells, stars and one very sandy shortcut', VIEW_W / 2, 272, 26, '#eaf6fb');
  const pulse = 1 + Math.sin(time * 4) * 0.035;
  ctx.save();
  ctx.translate(VIEW_W / 2, 392);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#e63946';
  roundRect(ctx, -190, -40, 380, 80, 40); ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  roundRect(ctx, -190, -40, 380, 80, 40); ctx.stroke();
  outlinedText(ctx, '🏁  START RACE', 0, 2, 40, '#ffffff');
  ctx.restore();
  const lines = [
    'Drive:  WASD or arrow keys        Drift: hold SHIFT in a bend, release for turbo',
    'Item:  SPACE        Pause: P        Restart: R        Touch buttons appear on small screens',
    'Grab ? boxes — the further back you are, the stronger the item. Cross the line first!',
  ];
  lines.forEach((line, i) => text(ctx, line, VIEW_W / 2, 500 + i * 38, 23, '#eaf6fb'));
  // Racer chips along the bottom.
  state.karts.forEach((kart, i) => {
    const x = VIEW_W / 2 + (i - 3.5) * 132;
    ctx.fillStyle = kart.racer.color;
    ctx.beginPath(); ctx.arc(x, 648, 21, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke();
    text(ctx, kart.racer.name, x, 684, 18, '#ffffff');
  });
}

function drawCountdown(ctx, state) {
  const t = state.countdown;
  const label = t > 2 ? '3' : t > 1 ? '2' : t > 0 ? '1' : 'GO!';
  const frac = t > 0 ? 1 - (t % 1) : 1;
  const size = 150 + frac * 60;
  outlinedText(ctx, label, VIEW_W / 2, VIEW_H / 2 - 90, size, label === 'GO!' ? '#06d6a0' : '#ffd23f');
  if (t > 0) text(ctx, 'Hold W / ↑ to launch — tap it on GO for a boost start!', VIEW_W / 2, VIEW_H / 2 + 70, 26, '#ffffff');
}

function drawResults(ctx, state) {
  ctx.fillStyle = 'rgba(7,43,60,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const player = state.karts[0];
  const rows = [...state.karts].sort((a, b) => a.position - b.position);
  const won = player.position === 1;
  outlinedText(ctx, won ? '🏆 YOU WIN THE CUP!' : `🏁 FINISHED ${player.position}${['st', 'nd', 'rd'][player.position - 1] || 'th'}`, VIEW_W / 2, 92, 62, won ? '#ffd23f' : '#ffffff');
  const x = VIEW_W / 2 - 300, y = 150, w = 600;
  ctx.fillStyle = 'rgba(7,43,60,0.82)';
  roundRect(ctx, x, y, w, rows.length * 52 + 26, 20); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 3;
  roundRect(ctx, x, y, w, rows.length * 52 + 26, 20); ctx.stroke();
  rows.forEach((kart, i) => {
    const ry = y + 39 + i * 52;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,210,63,0.25)';
      roundRect(ctx, x + 10, ry - 22, w - 20, 44, 12); ctx.fill();
    }
    text(ctx, i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}`, x + 52, ry, 30, '#ffffff');
    ctx.fillStyle = kart.racer.color;
    ctx.beginPath(); ctx.arc(x + 108, ry, 15, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5; ctx.stroke();
    text(ctx, kart.racer.name, x + 140, ry, 28, kart.isPlayer ? '#ffd23f' : '#ffffff', 'left');
    const when = kart.finished ? formatTime(kart.finishTime) : `+${Math.max(0, Math.round((rows[0].progress - kart.progress) / 14))} m`;
    text(ctx, when, x + w - 36, ry, 26, '#cdeffb', 'right');
  });
  text(ctx, `Your best lap ${formatTime(state.bestLap)}   ·   Press ENTER or tap to race again`, VIEW_W / 2, y + rows.length * 52 + 72, 26, '#ffffff');
}

export function render(ctx, state) {
  const player = state.karts[0];
  const lookX = player.x + player.vx * 0.32;
  const lookY = player.y + player.vy * 0.32;
  if (!state.cam) state.cam = { x: lookX, y: lookY };
  const ease = state.phase === 'menu' ? 0.02 : 0.085;
  state.cam.x += (lookX - state.cam.x) * ease;
  state.cam.y += (lookY - state.cam.y) * ease;
  const cam = state.cam;

  drawIsland(ctx, cam, state.time);
  ctx.save();
  ctx.translate(VIEW_W / 2 - cam.x, VIEW_H / 2 - cam.y);
  drawRoad(ctx, state, state.time);
  drawScenery(ctx, state, cam);
  drawPickups(ctx, state, state.time);
  const ordered = [...state.karts].sort((a, b) => a.y - b.y);
  for (const kart of ordered) drawKart(ctx, kart, state.time);
  // Name plates over rivals so the pack reads at a glance.
  if (state.phase === 'race' || state.phase === 'countdown') {
    for (const kart of state.karts) {
      if (kart.isPlayer) continue;
      ctx.font = 'bold 17px "Trebuchet MS", Verdana, sans-serif';
      const w = ctx.measureText(kart.racer.name).width + 18;
      ctx.fillStyle = 'rgba(7,43,60,0.62)';
      roundRect(ctx, kart.x - w / 2, kart.y - 66, w, 24, 12); ctx.fill();
      text(ctx, kart.racer.name, kart.x, kart.y - 53, 17, '#ffffff');
    }
  }
  ctx.restore();

  // Player marker so you never lose yourself in the pack.
  if (state.phase === 'race' || state.phase === 'countdown') {
    const px = VIEW_W / 2 + (player.x - cam.x);
    const py = VIEW_H / 2 + (player.y - cam.y);
    const bob = Math.sin(state.time * 5) * 5;
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = 'rgba(7,43,60,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px, py - 62 + bob);
    ctx.lineTo(px - 15, py - 88 + bob);
    ctx.lineTo(px + 15, py - 88 + bob);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  }

  if (state.phase === 'menu') drawMenu(ctx, state, state.time);
  else if (state.phase === 'countdown') { drawHud(ctx, state); drawCountdown(ctx, state); }
  else if (state.phase === 'race') drawHud(ctx, state);
  else if (state.phase === 'results') drawResults(ctx, state);
  else if (state.phase === 'paused') {
    drawHud(ctx, state);
    ctx.fillStyle = 'rgba(7,43,60,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    outlinedText(ctx, '⏸ PAUSED', VIEW_W / 2, VIEW_H / 2 - 30, 72, '#ffffff');
    text(ctx, 'P to resume · R to restart the race', VIEW_W / 2, VIEW_H / 2 + 40, 28, '#eaf6fb');
  }
}
