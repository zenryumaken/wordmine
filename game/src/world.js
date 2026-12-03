// Wordmine's rules: dig, trace, claim, score. The world holds no input and
// no drawing — it takes a dig or a traced path and answers with events.
import { LONG_WORD_BONUS, LONG_WORD_LENGTH, PICK_SLACK, STREAK_BONUS, WRONG_TRACE_COST } from './config.js';
import { generateBoard } from './words.js';

export const EVENT_DIG = 1;
export const EVENT_CLAIM = 2;
export const EVENT_WRONG = 4;
export const EVENT_CLEAR = 8;
export const EVENT_OVER = 16;

export const PHASE_PLAY = 'play';
export const PHASE_CLEAR = 'clear';
export const PHASE_OVER = 'over';

/** Two cells touch when they share a side (words run straight, never diagonal). */
export function cellsAdjacent(a, b, size) {
  const ar = Math.floor(a / size);
  const ac = a % size;
  const br = Math.floor(b / size);
  const bc = b % size;
  return Math.abs(ar - br) + Math.abs(ac - bc) === 1;
}

/**
 * Shortest walk from `from` to `to` through revealed, unclaimed letters
 * that are not already traced — the cells a fast drag passed over. At most
 * 8 steps, so a wild drag never snakes across the board.
 */
function findTracePath(s, from, to) {
  const size = s.board.size;
  const prev = new Map([[from, -1]]);
  const queue = [from];
  while (queue.length > 0) {
    const at = queue.shift();
    if (at === to) break;
    const r = Math.floor(at / size);
    const c = at % size;
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
      const nb = nr * size + nc;
      if (prev.has(nb)) continue;
      if (nb !== to && (!s.revealed[nb] || s.claimed[nb] || s.trace.includes(nb))) continue;
      prev.set(nb, at);
      queue.push(nb);
    }
  }
  if (!prev.has(to)) return null;
  const path = [];
  let at = to;
  while (at !== from) {
    path.unshift(at);
    at = prev.get(at);
  }
  return path.length > 8 ? null : path;
}

export function createWorld(rng) {
  const world = {
    rng,
    state: null,
  };

  function freshBoard(boardIndex, score, streak, bestWord) {
    let board = null;
    for (let attempt = 0; attempt < 50 && board === null; attempt += 1) {
      board = generateBoard(world.rng, boardIndex);
    }
    if (board === null) throw new Error('no board fits');
    const wordLetters = board.words.reduce((sum, w) => sum + w.text.length, 0);
    world.state = {
      board,
      boardIndex,
      picks: wordLetters + PICK_SLACK,
      picksStart: wordLetters + PICK_SLACK,
      score,
      streak,
      bestWord,
      foundCount: 0,
      revealed: new Array(board.size * board.size).fill(false),
      claimed: new Array(board.size * board.size).fill(false),
      trace: [],
      phase: PHASE_PLAY,
      message: 'Dig a tile: its number counts hidden-word letters beside it.',
      messageKind: 'info',
      popups: [],
      shakeCells: [],
      shakeUntil: 0,
      now: 0,
    };
  }

  world.reset = function reset() {
    freshBoard(0, 0, 0, '');
  };

  world.step = function step(dt) {
    if (!world.state) return;
    world.state.now += dt;
    world.state.popups = world.state.popups.filter((p) => p.until > world.state.now);
    if (world.state.shakeCells.length > 0 && world.state.now > world.state.shakeUntil) {
      world.state.shakeCells = [];
    }
  };

  function addPopup(text, x, y) {
    world.state.popups.push({ text, x, y, until: world.state.now + 1.6 });
  }

  function endIfOutOfPicks() {
    if (world.state.picks <= 0 && world.state.foundCount < world.state.board.words.length) {
      world.state.phase = PHASE_OVER;
      world.state.message = 'Out of picks. The mine keeps its words.';
      return EVENT_OVER;
    }
    return 0;
  }

  /** Dig one covered tile: reveal its letter for one pick. */
  world.dig = function dig(at) {
    const s = world.state;
    if (!s || s.phase !== PHASE_PLAY) return 0;
    if (at < 0 || at >= s.revealed.length || s.revealed[at]) return 0;
    if (s.picks <= 0) return 0;
    s.revealed[at] = true;
    s.picks -= 1;
    s.message = s.board.isWordCell[at]
      ? `A letter surfaces: ${s.board.letters[at]}. Keep digging along it.`
      : `Just a decoy ${s.board.letters[at]} — the numbers never lie, though.`;
    s.messageKind = 'info';
    return EVENT_DIG | endIfOutOfPicks();
  };

  /** Begin a trace on a revealed letter. */
  world.beginTrace = function beginTrace(at) {
    const s = world.state;
    if (!s || s.phase !== PHASE_PLAY) return false;
    if (!s.revealed[at] || s.claimed[at]) return false;
    s.trace = [at];
    return true;
  };

  /** Extend the trace to a neighbouring revealed, unclaimed letter. */
  world.extendTrace = function extendTrace(at) {
    const s = world.state;
    if (!s || s.trace.length === 0) return false;
    if (!s.revealed[at] || s.claimed[at]) return false;
    if (s.trace.includes(at)) return false;
    // Fill the path: a fast drag can skip a cell (and the first move can
    // land before the press was applied), so walk from the last traced cell
    // to the target through revealed, unclaimed letters.
    const path = findTracePath(s, s.trace[s.trace.length - 1], at);
    if (path === null) return false;
    for (const step of path) s.trace.push(step);
    return true;
  };

  world.cancelTrace = function cancelTrace() {
    if (world.state) world.state.trace = [];
  };

  world.traceWord = function traceWord() {
    const s = world.state;
    if (!s) return '';
    return s.trace.map((at) => s.board.letters[at]).join('');
  };

  /**
   * Submit the traced path: it must spell a hidden word, forwards or
   * backwards. A hit locks the word in gold and scores; a miss costs picks
   * and shakes the letters. A one-letter trace is just cancelled.
   */
  world.submitTrace = function submitTrace() {
    const s = world.state;
    if (!s || s.phase !== PHASE_PLAY) return 0;
    const path = s.trace;
    s.trace = [];
    if (path.length < 2) return 0;
    const spelled = path.map((at) => s.board.letters[at]).join('');
    const reversed = [...spelled].reverse().join('');
    const hit = s.board.words.find((w) => !w.found && (w.text === spelled || w.text === reversed));
    if (!hit) {
      s.picks -= WRONG_TRACE_COST;
      s.streak = 0;
      s.shakeCells = [...path];
      s.shakeUntil = s.now + 0.5;
      s.message = `"${spelled}" is not one of the hidden words. −${WRONG_TRACE_COST} picks.`;
      s.messageKind = 'bad';
      return EVENT_WRONG | endIfOutOfPicks();
    }
    hit.found = true;
    for (const at of hit.cells) s.claimed[at] = true;
    s.foundCount += 1;
    s.streak += 1;
    const longBonus = hit.text.length >= LONG_WORD_LENGTH ? LONG_WORD_BONUS : 0;
    const streakBonus = STREAK_BONUS * (s.streak - 1);
    const gained = hit.text.length * 20 + longBonus + streakBonus;
    s.score += gained;
    if (hit.text.length > s.bestWord.length) s.bestWord = hit.text;
    const first = hit.cells[0];
    const col = first % s.board.size;
    const row = Math.floor(first / s.board.size);
    addPopup(`+${gained}  ${hit.text}`, col, row);
    s.message = s.streak > 1
      ? `${hit.text}! +${gained} — streak ×${s.streak}, the mine is talking now.`
      : `${hit.text}! +${gained} — ${s.board.words.length - s.foundCount} word${s.board.words.length - s.foundCount === 1 ? '' : 's'} still buried.`;
    s.messageKind = 'good';
    if (s.foundCount === s.board.words.length) {
      const bonus = s.picks * 10;
      s.score += bonus;
      s.phase = PHASE_CLEAR;
      s.message = `Board cleared! ${s.picks} picks left: +${bonus} bonus.`;
      return EVENT_CLAIM | EVENT_CLEAR;
    }
    return EVENT_CLAIM;
  };

  /** Next board: one more word hides, the score and streak carry over. */
  world.nextBoard = function nextBoard() {
    const s = world.state;
    if (!s || s.phase !== PHASE_CLEAR) return;
    freshBoard(s.boardIndex + 1, s.score, s.streak, s.bestWord);
    world.state.message = `Board ${world.state.boardIndex + 1}: ${world.state.board.words.length} words buried. Dig where the numbers point.`;
  };

  world.reset();
  return world;
}
