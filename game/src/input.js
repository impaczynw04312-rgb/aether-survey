// Keyboard and pointer input. Held keys give steering, thrust and Shift boost;
// Digit1/Digit2 answer a signal event; one-shot presses (start,
// restart, pause, scan) are queued as bit flags and taken once by the loop, so a press between
// two frames is never lost and never counted twice. A click on the canvas is reported with its
// field coordinates so the game can set a nav target or press the scan button.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SCAN = 4;
export const ACTION_MUTE = 8;
export const ACTION_MAP = 16;
export const ACTION_CHOICE_1 = 32;
export const ACTION_CHOICE_2 = 64;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const THRUST = new Set(['ArrowUp', 'KeyW']);
const BRAKE = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const SCAN = new Set(['KeyE', 'KeyF']); // F strikes the resonance tuner mid-scan
const MUTE = new Set(['KeyM']);
const MAP = new Set(['Tab', 'KeyC']);
const BOOST = new Set(['ShiftLeft', 'ShiftRight']);
const CHOICE_1 = new Set(['Digit1', 'Numpad1']);
const CHOICE_2 = new Set(['Digit2', 'Numpad2']);

export function createInput(canvas, toField) {
  let left = false;
  let right = false;
  let thrust = false;
  let brake = false;
  let boost = false;
  let actions = 0;
  let click = null;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (THRUST.has(event.code)) thrust = true;
    else if (BRAKE.has(event.code)) brake = true;
    else if (BOOST.has(event.code)) boost = true;
    else if (CHOICE_1.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CHOICE_1;
    } else if (CHOICE_2.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CHOICE_2;
    }
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (SCAN.has(event.code)) {
      if (!event.repeat) actions |= ACTION_SCAN;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (MAP.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MAP;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (THRUST.has(event.code)) thrust = false;
    else if (BRAKE.has(event.code)) brake = false;
    else if (BOOST.has(event.code)) boost = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    thrust = false;
    brake = false;
    boost = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    click = toField(event.clientX - rect.left, event.clientY - rect.top, rect.width, rect.height);
  });

  return {
    /** -1 for left, 1 for right, 0 for neither or both. */
    turn() {
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    thrusting() {
      return thrust;
    },
    braking() {
      return brake;
    },
    /** Shift held: boost thrust, at a much heavier fuel burn. */
    boosting() {
      return boost;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The last click's field coordinates, taken once. */
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
  };
}
