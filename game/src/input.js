import { pickBlock } from './iso.js';

// Keyboard and mouse, read every frame and reported as one-shot actions.
// Movement lives in `state` (the player controller reads it directly); mining,
// placing, restarting and the block cycle arrive through onAction callbacks.

const MOVE_KEYS = {
  w: ['forward', 1], arrowup: ['forward', 1],
  s: ['back', 1], arrowdown: ['back', 1],
  d: ['strafe', 1], arrowright: ['strafe', 1],
  a: ['strafeLeft', 1], arrowleft: ['strafeLeft', 1],
};

const BLOCK_KEYS = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4 };

export function createInput(canvas) {
  const state = {
    forward: 0,
    back: 0,
    strafe: 0,
    strafeLeft: 0,
    mx: 0,
    my: 0,
    inside: false,
    down: false,
  };

  const held = new Set();
  let handler = null;
  let picker = null;

  function emit(action) {
    if (handler) handler(action);
  }

  function refresh() {
    state.forward = held.has('w') || held.has('arrowup') ? 1 : 0;
    state.back = held.has('s') || held.has('arrowdown') ? 1 : 0;
    state.strafe = held.has('d') || held.has('arrowright') ? 1 : 0;
    state.strafeLeft = held.has('a') || held.has('arrowleft') ? 1 : 0;
  }

  function localPoint(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width ? canvas.clientWidth / rect.width : 1;
    const scaleY = rect.height ? canvas.clientHeight / rect.height : 1;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  function onKeyDown(e) {
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key.toLowerCase();
    if (MOVE_KEYS[key] || key === ' ') e.preventDefault();
    if (e.repeat) return;
    held.add(key);
    refresh();

    if (BLOCK_KEYS[key] !== undefined) emit({ type: 'select', index: BLOCK_KEYS[key], key });
    else if (key === 'r') emit({ type: 'restart', key });
    else if (key === 'm') emit({ type: 'mute', key });
    else if (key === 'e') emit({ type: 'place', px: state.mx, py: state.my, key });
    else emit({ type: 'key', key });
  }

  function onKeyUp(e) {
    held.delete(e.key.toLowerCase());
    refresh();
  }

  function onPointerMove(e) {
    const p = localPoint(e);
    state.mx = p.x;
    state.my = p.y;
    state.inside = true;
  }

  function onPointerDown(e) {
    e.preventDefault();
    const p = localPoint(e);
    state.mx = p.x;
    state.my = p.y;
    if (e.button === 0) {
      state.down = true;
      emit({ type: 'mine', px: p.x, py: p.y });
    } else if (e.button === 2) {
      emit({ type: 'place', px: p.x, py: p.y });
    }
  }

  function onPointerUp() {
    state.down = false;
  }

  function onWheel(e) {
    e.preventDefault();
    emit({ type: 'cycle', dir: Math.sign(e.deltaY) || 1 });
  }

  function onBlur() {
    held.clear();
    refresh();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointerleave', () => { state.inside = false; });
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    state,

    onAction(callback) {
      handler = callback;
      return () => { if (handler === callback) handler = null; };
    },

    // The world and its lift belong to main; it hands us a picker for the
    // current frame so a click and the block under it always agree.
    setPicker(fn) {
      picker = fn;
    },

    pickAt(px, py) {
      return picker ? picker(px, py) : null;
    },

    pickBlock(cam, order, px, py, lift) {
      return pickBlock(cam, order, px, py, lift);
    },
  };
}
