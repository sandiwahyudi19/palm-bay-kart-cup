// Keyboard and touch input. Held keys feed the drive input each frame;
// one-shot actions (item, pause, restart, confirm) arrive as callbacks.

export function createInput(canvas, actions) {
  const held = new Set();
  const touch = { left: false, right: false, gas: false, brake: false, drift: false };

  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ShiftLeft: 'drift', ShiftRight: 'drift',
  };

  window.addEventListener('keydown', (e) => {
    if (KEYMAP[e.code]) { held.add(KEYMAP[e.code]); e.preventDefault(); }
    if (e.repeat) return;
    if (e.code === 'Space') { actions.item(); e.preventDefault(); }
    if (e.code === 'Enter') actions.confirm();
    if (e.code === 'KeyP' || e.code === 'Escape') actions.pause();
    if (e.code === 'KeyR') actions.restart();
  });
  window.addEventListener('keyup', (e) => {
    if (KEYMAP[e.code]) held.delete(KEYMAP[e.code]);
  });
  window.addEventListener('blur', () => held.clear());

  // Touch zones: left/right steer bottom-left, gas/brake bottom-right,
  // item button above gas. A tap anywhere confirms on menu/results.
  function zone(x, y, w, h) {
    const rect = canvas.getBoundingClientRect();
    const px = (x - rect.left) / rect.width * 1280;
    const py = (y - rect.top) / rect.height * 720;
    return { px, py, inside: px >= 0 && px <= 1280 && py >= 0 && py <= 720 };
  }
  function applyTouches(list) {
    touch.left = touch.right = touch.gas = touch.brake = touch.drift = false;
    for (const t of list) {
      const { px, py, inside } = zone(t.clientX, t.clientY);
      if (!inside) continue;
      if (px < 190 && py > 470) touch.left = true;
      else if (px < 380 && py > 470) touch.right = true;
      else if (px > 1090 && py > 470) touch.gas = true;
      else if (px > 900 && px <= 1090 && py > 470) touch.brake = true;
      else if (px > 1090 && py > 300 && py <= 470) touch.drift = true;
    }
  }
  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    applyTouches(e.touches);
    for (const t of e.changedTouches) {
      const { px, py } = zone(t.clientX, t.clientY);
      if (px > 900 && px <= 1090 && py > 300 && py <= 470) actions.item();
      else if (py <= 470) actions.confirm();
    }
  }, { passive: false });
  canvas.addEventListener('touchmove', (e) => { e.preventDefault(); applyTouches(e.touches); }, { passive: false });
  canvas.addEventListener('touchend', (e) => { e.preventDefault(); applyTouches(e.touches); }, { passive: false });
  canvas.addEventListener('mousedown', () => actions.confirm());

  return {
    drive() {
      const throttle = (held.has('up') || touch.gas ? 1 : 0) + (held.has('down') || touch.brake ? -1 : 0);
      const steer = (held.has('right') || touch.right ? 1 : 0) + (held.has('left') || touch.left ? -1 : 0);
      return { throttle, steer, drift: held.has('drift') || touch.drift };
    },
    throttleHeld() {
      return held.has('up') || touch.gas;
    },
  };
}
