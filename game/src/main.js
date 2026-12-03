// Boot and the one loop: pointer and keyboard events are applied to the
// world, the world advances in fixed 1/60 s steps, and the renderer paints
// what is there. The game moves between title, play, paused, help, board
// clear and game over.
//
// ?seed=N fixes the board. ?shot=start|play|claim|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_CLAIM, EVENT_CLEAR, EVENT_DIG, EVENT_OVER, EVENT_WRONG, PHASE_CLEAR, PHASE_OVER } from './world.js';
import { ACTION_CONFIRM, ACTION_HELP, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_CLEAR, SCREEN_HELP, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  // A play shot leaves a trace open; a claim shot keeps its popup.
  const tracingWord = name === 'play' ? world.traceWord() : null;
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, null, true, tracingWord);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      window.__shotReady = true;
      window.__shotInfo = {
        screen: scene.screen,
        score: world.state.score,
        picks: world.state.picks,
        found: world.state.foundCount,
        words: world.state.board.words.length,
        phase: world.state.phase,
      };
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let last = performance.now();
  let accumulator = 0;

  // Screen readers (and anyone watching the page's text) hear the changes.
  function announce(message) {
    status.textContent = message;
  }

  function startRun() {
    world.reset();
    screen = SCREEN_PLAY;
    announce(`Digging. ${world.state.board.words.length} words buried, ${world.state.picks} picks.`);
  }

  function endRun() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Out of picks. Final score ${world.state.score}. Best ${best}.`);
  }

  function playEvents(events) {
    if (events & EVENT_DIG) audio.dig();
    if (events & EVENT_WRONG) audio.wrong();
    if (events & EVENT_CLAIM) audio.claim(world.state.streak);
    if (events & EVENT_CLEAR) {
      audio.clear();
      screen = SCREEN_CLEAR;
      announce(`Board cleared. Score ${world.state.score}. Press Space for the next dig.`);
    }
    if (events & EVENT_OVER) endRun();
  }

  /** Apply one input event to the world while playing. */
  function applyEvent(event) {
    const s = world.state;
    if (screen !== SCREEN_PLAY) return;
    if (event.kind === 'pointerCell') {
      if (!s.revealed[event.cell]) {
        playEvents(world.dig(event.cell));
        input.dragging = false; // it was a dig, not a trace (see input.js)
      } else if (world.beginTrace(event.cell)) {
        input.dragging = true;
      } else {
        input.dragging = false;
      }
    } else if (event.kind === 'keyCell') {
      if (!s.revealed[event.cell]) {
        playEvents(world.dig(event.cell));
      } else if (world.beginTrace(event.cell)) {
        input.beginKeyboardTrace();
      }
    } else if (event.kind === 'traceAdd') {
      world.extendTrace(event.cell);
    } else if (event.kind === 'traceEnd') {
      playEvents(world.submitTrace());
    } else if (event.kind === 'traceCancel') {
      world.cancelTrace();
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      audio.muted = !audio.muted;
      announce(audio.muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART) {
      audio.click();
      startRun();
      input.drainEvents();
      return;
    }
    if (actions & ACTION_HELP) {
      if (screen === SCREEN_HELP) screen = SCREEN_PLAY;
      else if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) screen = SCREEN_HELP;
      return;
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      if (actions & ACTION_CONFIRM) {
        audio.unlock();
        audio.click();
        startRun();
        input.drainEvents();
      }
      return;
    }
    if (screen === SCREEN_CLEAR) {
      if (actions & ACTION_CONFIRM) {
        audio.click();
        world.nextBoard();
        screen = SCREEN_PLAY;
        input.drainEvents();
        announce(`Board ${world.state.boardIndex + 1}. ${world.state.board.words.length} words buried.`);
      }
      return;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        input.drainEvents();
        announce('Playing.');
      }
      return;
    }
    if (actions & ACTION_CONFIRM && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      input.drainEvents();
      announce('Playing.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    for (const event of input.drainEvents()) applyEvent(event);
    while (accumulator >= STEP) {
      world.step(STEP);
      accumulator -= STEP;
      if (world.state.phase === PHASE_OVER && screen === SCREEN_PLAY) endRun();
      if (world.state.phase === PHASE_CLEAR && screen === SCREEN_PLAY) screen = SCREEN_CLEAR;
    }
    const tracingWord = screen === SCREEN_PLAY && world.state.trace.length > 0 ? world.traceWord() : null;
    renderer.draw(world.state, screen, best, input, audio.muted, tracingWord);
  }

  // Leaving the tab pauses a running game rather than letting it sit.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // For play-testing: the live state, readable from the console.
  window.__wordmine = {
    get state() {
      return world.state;
    },
    get screen() {
      return screen;
    },
    input,
  };

  announce('Wordmine. Press Space or click to start digging.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
