// Mouse and keyboard: clicks dig, drags trace, arrows steer a cursor.
// The input layer only reports what happened; the main loop applies it.
import { BOARD, BUTTONS, VIEW } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_HELP = 8;
export const ACTION_RESTART = 16;

function cellAt(clientX, clientY, canvas) {
  const rect = canvas.getBoundingClientRect();
  const x = ((clientX - rect.left) / rect.width) * VIEW.width;
  const y = ((clientY - rect.top) / rect.height) * VIEW.height;
  const col = Math.floor((x - BOARD.x) / (BOARD.cell + BOARD.gap));
  const row = Math.floor((y - BOARD.y) / (BOARD.cell + BOARD.gap));
  if (col < 0 || col >= 8 || row < 0 || row >= 8) return -1;
  const inCellX = x - BOARD.x - col * (BOARD.cell + BOARD.gap);
  const inCellY = y - BOARD.y - row * (BOARD.cell + BOARD.gap);
  if (inCellX < 0 || inCellX > BOARD.cell || inCellY < 0 || inCellY > BOARD.cell) return -1;
  return row * 8 + col;
}

function buttonAt(clientX, clientY, canvas) {
  const rect = canvas.getBoundingClientRect();
  const x = ((clientX - rect.left) / rect.width) * VIEW.width;
  const y = ((clientY - rect.top) / rect.height) * VIEW.height;
  for (const [name, b] of Object.entries(BUTTONS)) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return name;
  }
  return null;
}

export function createInput(canvas) {
  const input = {
    // Keyboard cursor: the cell arrows move; Space digs it, Enter traces from it.
    cursor: 0,
    cursorVisible: false,
    tracing: false, // keyboard trace mode: arrows extend, Enter submits
    dragging: false, // mouse trace in progress
  };
  let actions = 0;
  const events = [];

  function queue(kind, cell) {
    events.push({ kind, cell });
  }

  canvas.addEventListener('pointerdown', (e) => {
    const button = buttonAt(e.clientX, e.clientY, canvas);
    if (button === 'help') {
      actions |= ACTION_HELP;
      return;
    }
    if (button === 'sound') {
      actions |= ACTION_MUTE;
      return;
    }
    if (button === 'restart') {
      actions |= ACTION_RESTART;
      return;
    }
    const cell = cellAt(e.clientX, e.clientY, canvas);
    if (cell < 0) {
      actions |= ACTION_CONFIRM;
      return;
    }
    // A click also confirms (starts the game from the title, resumes from
    // pause); the main loop flushes this turn's cell event after any
    // screen change, so the same click never also digs.
    actions |= ACTION_CONFIRM;
    input.cursor = cell;
    input.cursorVisible = false;
    // Optimistic: a drag may move before the next frame applies this press,
    // so the drag starts now and the main loop cancels it if the tile was
    // covered (a dig, not a trace).
    input.dragging = true;
    queue('pointerCell', cell);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!input.dragging) return;
    const cell = cellAt(e.clientX, e.clientY, canvas);
    if (cell >= 0) queue('traceAdd', cell);
  });

  canvas.addEventListener('pointerup', () => {
    if (input.dragging) {
      input.dragging = false;
      queue('traceEnd', -1);
    }
  });

  canvas.addEventListener('pointercancel', () => {
    if (input.dragging) {
      input.dragging = false;
      queue('traceCancel', -1);
    }
  });

  // The browser must not scroll or jump on the keys the game owns.
  const HANDLED = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter']);
  window.addEventListener('keydown', (e) => {
    if (HANDLED.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    switch (e.code) {
      case 'ArrowUp':
        moveCursor(-8);
        break;
      case 'ArrowDown':
        moveCursor(8);
        break;
      case 'ArrowLeft':
        moveCursor(-1);
        break;
      case 'ArrowRight':
        moveCursor(1);
        break;
      case 'Space':
      case 'Enter':
        // A key press also confirms (starts the game, resumes, advances);
        // the main loop flushes this turn's cell event after any screen
        // change, so the same press never also digs.
        actions |= ACTION_CONFIRM;
        if (input.tracing) {
          input.tracing = false;
          queue('traceEnd', -1);
        } else {
          queue('keyCell', input.cursor);
        }
        break;
      case 'KeyP':
      case 'Escape':
        if (input.tracing) {
          input.tracing = false;
          queue('traceCancel', -1);
        } else {
          actions |= ACTION_PAUSE;
        }
        break;
      case 'KeyM':
        actions |= ACTION_MUTE;
        break;
      case 'KeyH':
        actions |= ACTION_HELP;
        break;
      case 'KeyR':
        actions |= ACTION_RESTART;
        break;
      default:
        break;
    }
  });

  function moveCursor(delta) {
    input.cursorVisible = true;
    if (input.tracing) {
      const next = input.cursor + delta;
      if (next >= 0 && next < 64) {
        // Never wrap across the board's edge on a sideways step.
        if (delta === -1 && input.cursor % 8 === 0) return;
        if (delta === 1 && input.cursor % 8 === 7) return;
        input.cursor = next;
        queue('traceAdd', next);
      }
      return;
    }
    const next = input.cursor + delta;
    if (next < 0 || next >= 64) return;
    if (delta === -1 && input.cursor % 8 === 0) return;
    if (delta === 1 && input.cursor % 8 === 7) return;
    input.cursor = next;
  }

  input.takeActions = function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  };

  input.drainEvents = function drainEvents() {
    return events.splice(0, events.length);
  };

  input.beginKeyboardTrace = function beginKeyboardTrace() {
    input.tracing = true;
  };

  input.isTracing = function isTracing() {
    return input.tracing || input.dragging;
  };

  return input;
}
