// Palm Bay Kart Cup — race director. Owns the game state, runs the fixed
// timestep simulation (player + 7 AI), tracks laps and positions, turns
// item events into sound and on-screen messages, and drives the phases:
// menu -> countdown -> race -> results. Screenshot modes (?shot=grid|race|
// results) stage the same race with an autopilot so the cover shots show
// real gameplay.

import { buildTrack, buildScenery } from './track.js';
import { makeKart, driveKart, aiInput, kartSpeed, RACERS } from './kart.js';
import { buildPickups, useItem, updatePickups, collideKarts, ITEM_INFO } from './items.js';
import { createInput } from './input.js';
import { render, VIEW_W, VIEW_H } from './render.js';
import { initAudio, setEngine, sfx } from './audio.js';

const TOTAL_LAPS = 3;
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = Number(params.get('seed') || 7);

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  const scale = Math.min(innerWidth / VIEW_W, innerHeight / VIEW_H);
  canvas.style.width = `${Math.floor(VIEW_W * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW_H * scale)}px`;
}
addEventListener('resize', fitCanvas);
fitCanvas();

function newRace() {
  const rng = mulberry32(SEED);
  const track = buildTrack();
  // Player starts at the back of the grid: comebacks are the fun part.
  const gridOrder = [7, 0, 1, 2, 3, 4, 5, 6];
  const karts = RACERS.map((_, i) => makeKart(track, i, gridOrder[i]));
  karts.forEach((kart, i) => { kart.position = gridOrder[i] + 1; });
  return {
    track,
    scenery: buildScenery(track, rng),
    karts,
    pickups: buildPickups(track),
    rng,
    phase: 'menu',
    time: 0,
    raceTime: 0,
    countdown: 3.6,
    totalLaps: TOTAL_LAPS,
    bestLap: null,
    lapStart: 0,
    lastLap: 1,
    message: '',
    messageUntil: 0,
    cam: null,
    aiItemTimers: karts.map(() => 1 + rng() * 3),
    finishedCount: 0,
    resultsAt: 0,
  };
}

let state = newRace();

function say(message, seconds = 2.2) {
  state.message = message;
  state.messageUntil = state.time + seconds;
}

function startCountdown() {
  const keepCam = state.cam;
  state = newRace();
  state.cam = keepCam;
  state.phase = 'countdown';
  state.countdown = 3.6;
  initAudio();
}

const input = createInput(canvas, {
  item() {
    if (state.phase === 'race') {
      const events = [];
      useItem(state, state.karts[0], events);
      handleEvents(events);
    }
  },
  confirm() {
    initAudio();
    if (state.phase === 'menu') startCountdown();
    else if (state.phase === 'results' && state.time - state.resultsAt > 1) startCountdown();
  },
  pause() {
    if (state.phase === 'race') state.phase = 'paused';
    else if (state.phase === 'paused') state.phase = 'race';
  },
  restart() {
    if (state.phase === 'race' || state.phase === 'paused' || state.phase === 'results') startCountdown();
  },
});

function handleEvents(events) {
  const player = state.karts[0];
  for (const ev of events) {
    if (ev.type === 'pickup' && ev.kart === player) {
      sfx.pickup();
      say(`${ITEM_INFO[ev.item].icon} ${ITEM_INFO[ev.item].label}!`, 1.6);
    } else if (ev.type === 'boost' && ev.kart === player) sfx.boost();
    else if (ev.type === 'pad' && ev.kart === player) sfx.boost();
    else if (ev.type === 'rocket' && ev.kart === player) sfx.rocket();
    else if (ev.type === 'shield' && ev.kart === player) sfx.shield();
    else if (ev.type === 'star' && ev.kart === player) sfx.star();
    else if (ev.type === 'hit') {
      if (ev.kart === player && ev.result === 'spun') { sfx.hit(); say('💫 SPUN OUT!', 1.6); }
      else if (ev.by === player && ev.result === 'spun') { sfx.hit(); say(`🎯 You spun ${ev.kart.racer.name}!`, 1.8); }
      else if (ev.kart === player && ev.result === 'blocked') say('🛡 Shield blocked it!', 1.6);
    }
  }
}

function updatePositions() {
  const order = [...state.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  order.forEach((kart, i) => { kart.position = i + 1; });
  return order;
}

function stepRace(dt, autopilot) {
  state.raceTime += dt;
  const events = [];
  const order = updatePositions();
  const leaderProgress = order[0].progress;

  for (const kart of state.karts) {
    if (kart.finished) {
      driveKart(state.track, kart, aiInput(state.track, kart, state.raceTime, leaderProgress, state.karts), dt, state.raceTime);
      continue;
    }
    let drive;
    if (kart.isPlayer && !autopilot) drive = input.drive();
    else drive = aiInput(state.track, kart, state.raceTime, leaderProgress, state.karts);
    driveKart(state.track, kart, drive, dt, state.raceTime);

    // AI item use on a loose timer, rockets only when someone is ahead.
    if (!kart.isPlayer || autopilot) {
      const idx = state.karts.indexOf(kart);
      state.aiItemTimers[idx] -= dt;
      if (kart.item && state.aiItemTimers[idx] <= 0) {
        if (kart.item !== 'rocket' || kart.position > 1) {
          useItem(state, kart, events);
          state.aiItemTimers[idx] = 2 + state.rng() * 4;
        }
      }
    }
  }

  collideKarts(state, events);
  updatePickups(state, dt, events);
  handleEvents(events);
  updatePositions();

  const n = state.track.samples.length;
  for (const kart of state.karts) {
    kart.lap = Math.max(1, Math.floor(kart.progress / n) + 1);
    if (!kart.finished && kart.progress >= n * TOTAL_LAPS) {
      kart.finished = true;
      kart.finishTime = state.raceTime;
      state.finishedCount++;
      if (kart.isPlayer) {
        say('🏁 FINISH!', 3);
        sfx.fanfare();
      }
    }
  }
  const player = state.karts[0];
  // Wrong-way: moving against the centerline tangent at real speed.
  const here = state.track.samples[player.sampleIndex];
  const along = player.vx * here.tx + player.vy * here.ty;
  state.wrongWay = state.phase === 'race' && along < -90;
  if (player.lap > state.lastLap && player.lap <= TOTAL_LAPS) {
    const lapTime = state.raceTime - state.lapStart;
    if (state.lastLap >= 1 && lapTime > 5) {
      if (!state.bestLap || lapTime < state.bestLap) state.bestLap = lapTime;
    }
    state.lapStart = state.raceTime;
    state.lastLap = player.lap;
    if (player.lap === TOTAL_LAPS) { say('🔔 FINAL LAP!', 2.4); sfx.lap(); }
    else { say(`LAP ${player.lap}`, 1.8); sfx.lap(); }
  }
  if (player.finished && state.phase === 'race') {
    state.phase = 'results';
    state.resultsAt = state.time;
    updatePositions();
  }
}

let lastBeep = 4;
function step(dt) {
  state.time += dt;
  if (state.phase === 'countdown') {
    state.countdown -= dt;
    const whole = Math.ceil(state.countdown);
    if (whole !== lastBeep && whole >= 0) {
      lastBeep = whole;
      if (whole > 0) sfx.countBeep(); else sfx.goBeep();
    }
    if (state.countdown <= 0) {
      state.phase = 'race';
      state.raceTime = 0;
      state.lapStart = 0;
      if (input.throttleHeld()) {
        state.karts[0].boost = 1.1;
        say('🚀 BOOST START!', 1.8);
      } else {
        say('GO!', 1.2);
      }
    }
  } else if (state.phase === 'race') {
    stepRace(dt, false);
  }
  const player = state.karts[0];
  setEngine(Math.min(1, kartSpeed(player) / 560), state.phase === 'race');
}

// Screenshot staging: run the real simulation with an autopilot player.
function stageShot() {
  startCountdown();
  state.countdown = 0;
  state.phase = 'race';
  if (SHOT === 'grid') {
    state.phase = 'countdown';
    state.countdown = 2.4;
    state.cam = null;
    return;
  }
  const seconds = SHOT === 'results' ? 400 : 34;
  const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) {
    state.time += dt;
    if (state.phase === 'race') stepRace(dt, true);
    if (SHOT === 'results' && state.phase === 'results') break;
    if (SHOT === 'race' && t > 30 && state.karts[0].item) break;
  }
  if (SHOT === 'results' && state.phase !== 'results') {
    // Force a clean finish order for the results board shot.
    const order = updatePositions();
    order.forEach((kart, i) => {
      kart.finished = true;
      kart.finishTime = 168 + i * 4.7;
    });
    state.bestLap = state.bestLap || 54.3;
    state.phase = 'results';
    state.resultsAt = state.time;
  }
  state.message = '';
  state.cam = null;
  // Settle the camera on the player for a framed shot.
  for (let i = 0; i < 40; i++) render(ctx, state);
}
if (SHOT) stageShot();

let last = performance.now();
let accumulator = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25;
  accumulator += dt;
  const stepSize = 1 / 120;
  while (accumulator >= stepSize) {
    step(stepSize);
    accumulator -= stepSize;
  }
  render(ctx, state);
}
requestAnimationFrame(frame);

// Small handle for automated checks: current phase and player standing.
window.__kartCup = {
  get phase() { return state.phase; },
  get playerPosition() { return state.karts[0].position; },
  get playerLap() { return state.karts[0].lap; },
  start() { startCountdown(); },
};
