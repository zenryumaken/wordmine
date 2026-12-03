// Wordmine: tuning, layout and palette. One job: every number the game
// and its renderer agree on lives here, so a tweak never drifts apart.
export const BOARD_SIZE = 8;
export const STEP = 1 / 60;
export const BEST_KEY = 'wordmine.best';

// Picks are the whole pressure of a board: you must dig every letter of
// every hidden word, so the budget is exactly that many digs plus slack.
export const PICK_SLACK = 8;
export const WRONG_TRACE_COST = 2;
export const LONG_WORD_LENGTH = 6;
export const LONG_WORD_BONUS = 40;
export const STREAK_BONUS = 10;

// Word lengths by board (0-based): board 1 hides 6 words, later boards 7, then 8.
export function wordLengthsForBoard(boardIndex) {
  const base = [4, 5, 5, 6, 6, 7];
  if (boardIndex === 0) return base;
  if (boardIndex === 1) return [...base, 5];
  return [...base, 5, 6];
}

// Canvas is a fixed 1280x720 stage. The board sits right, the panel left.
export const VIEW = { width: 1280, height: 720 };
export const BOARD = { x: 660, y: 92, cell: 64, gap: 6 };
export const PANEL = { x: 24, y: 88, width: 612 };
export const TOPBAR = { y: 14, height: 56 };
export const FEEDBACK = { x: 24, y: 668, width: 1232, height: 36 };

// Clickable buttons drawn in the left panel (x, y, width, height).
export const BUTTONS = {
  help: { x: 24, y: 560, w: 190, h: 40 },
  sound: { x: 226, y: 560, w: 190, h: 40 },
  restart: { x: 428, y: 560, w: 190, h: 40 },
};

export const PALETTE = {
  bg: '#171310',
  bgWarm: '#241c15',
  panel: '#221a13',
  panelEdge: '#4a3a28',
  ink: '#f4ead6',
  dim: '#b8a888',
  faint: '#7d6f58',
  covered: '#3d3125',
  coveredEdge: '#5d4b36',
  clue: '#e8b34b',
  clueHigh: '#ff7a59',
  revealed: '#e9dcc0',
  letter: '#2b2118',
  claimed: '#f2b705',
  claimedEdge: '#ffe08a',
  claimedInk: '#3a2a00',
  trace: '#58c4dc',
  traceInk: '#062a33',
  danger: '#ff6b5e',
  good: '#7ddc8a',
  accent: '#e8b34b',
  shadow: 'rgba(0,0,0,0.45)',
};
