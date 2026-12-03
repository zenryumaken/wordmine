// The screenshot scenes behind ?shot=start|play|claim|end. Each one plays
// the real rules forward from a fresh board — digs, traces and claims, no
// hand-placed pixels — so the frame is what a short game really looks like
// and the same seed always gives the same frame.
import { PHASE_OVER, PHASE_PLAY } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Dig every cell of a word, then trace it to claim it. */
function claimWord(world, word) {
  for (const at of word.cells) world.dig(at);
  world.beginTrace(word.cells[0]);
  for (let i = 1; i < word.cells.length; i += 1) world.extendTrace(word.cells[i]);
  world.submitTrace();
}

/** Dig cells that hold no hidden word, in a shuffled order. */
function digDecoys(world, count, rng) {
  const s = world.state;
  const decoys = [];
  for (let at = 0; at < s.revealed.length; at += 1) {
    if (!s.board.isWordCell[at]) decoys.push(at);
  }
  rng.shuffle(decoys);
  let dug = 0;
  for (const at of decoys) {
    if (dug >= count || s.phase !== PHASE_PLAY) break;
    if (world.dig(at) !== 0) dug += 1;
  }
  return dug;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  const s = world.state;
  if (name !== 'play' && name !== 'claim' && name !== 'end') {
    return { screen: SCREEN_TITLE, best: 0 };
  }
  // Claim the first two words, with a few wasted decoy digs between them,
  // so the board reads as a game already in progress.
  claimWord(world, s.board.words[0]);
  digDecoys(world, 3, world.rng);
  claimWord(world, s.board.words[1]);
  if (name === 'play') {
    // A third word half-dug, mid-trace, so the play shot shows the act of
    // spelling: the trace is left open for the renderer to draw.
    const third = s.board.words[2];
    for (let i = 0; i < third.cells.length - 1; i += 1) world.dig(third.cells[i]);
    world.beginTrace(third.cells[0]);
    for (let i = 1; i < third.cells.length - 1; i += 1) world.extendTrace(third.cells[i]);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'claim') {
    // The second claim's popup is still up: gold word, +score, feedback.
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  // End: keep digging decoys until the picks run out.
  while (s.phase === PHASE_PLAY) {
    const before = s.picks;
    digDecoys(world, 100, world.rng);
    if (s.picks === before) {
      // No decoys left to waste picks on: dig the buried letters themselves.
      for (let at = 0; at < s.revealed.length && s.phase === PHASE_PLAY; at += 1) {
        if (!s.revealed[at]) world.dig(at);
      }
    }
  }
  return { screen: s.phase === PHASE_OVER ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
