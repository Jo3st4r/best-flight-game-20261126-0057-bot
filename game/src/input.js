// Keyboard and pointer input. Held keys give a steering direction in two axes and hold
// the afterburner; one-shot presses (start or restart, pause) are queued as bit flags
// and taken once by the loop, so a press between two frames is never lost and never
// counted twice. The mouse steers too: the jet chases the pointer's place in the field.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const BOOST = new Set(['ShiftLeft', 'ShiftRight', 'Space']);
const CONFIRM = new Set(['Enter', 'Space']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target) {
  let left = false;
  let right = false;
  let up = false;
  let down = false;
  let boost = false;
  let actions = 0;
  /** Pointer steering target in field units (-1..1), or null when the mouse is idle. */
  let pointer = null;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (event.code === 'Space') {
      // Space is both the afterburner (held, in play) and the start/restart key
      // (pressed once, on the title and end screens): the loop only acts on the
      // confirm while it is on those screens, so holding it in play is harmless.
      boost = true;
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (BOOST.has(event.code)) boost = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (BOOST.has(event.code)) boost = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    up = false;
    down = false;
    boost = false;
    pointer = null;
  });
  target.addEventListener('pointerdown', (event) => {
    actions |= ACTION_CONFIRM;
    pointer = pointerTarget(event);
  });
  target.addEventListener('pointermove', (event) => {
    if (event.buttons > 0) pointer = pointerTarget(event);
  });
  target.addEventListener('pointerup', () => {
    pointer = null;
  });

  /** Map a pointer event onto the jet's steering plane. */
  function pointerTarget(event) {
    const rect = target.getBoundingClientRect();
    const scale = Math.min(rect.width / 1280, rect.height / 720);
    const offsetX = (rect.width - 1280 * scale) / 2;
    const offsetY = (rect.height - 720 * scale) / 2;
    const fieldX = (event.clientX - rect.left - offsetX) / scale;
    const fieldY = (event.clientY - rect.top - offsetY) / scale;
    return {
      x: Math.max(-1, Math.min(1, (fieldX - 640) / 175)),
      y: Math.max(-1, Math.min(1, (fieldY - 440) / 100)),
    };
  }

  return {
    /** Steering in -1..1 on each axis: keys, or the pointer target when one is held. */
    steering(jet) {
      if (pointer !== null) {
        return {
          x: Math.max(-1, Math.min(1, (pointer.x - jet.x) * 2.5)),
          y: Math.max(-1, Math.min(1, (pointer.y - jet.y) * 2.5)),
        };
      }
      return {
        x: (right ? 1 : 0) - (left ? 1 : 0),
        y: (down ? 1 : 0) - (up ? 1 : 0),
      };
    },
    /** True while the afterburner key is held. */
    boosting() {
      return boost;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
