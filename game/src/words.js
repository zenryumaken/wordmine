// The word list and the board builder. Hidden words are plain, common
// English words (no names, no brands), grouped by length so a board can
// ask for a 4, a 5, a 6 and a 7 and always get one.
import { BOARD_SIZE, wordLengthsForBoard } from './config.js';

const WORDS = {
  4: ['BEAR', 'CAKE', 'DUSK', 'ECHO', 'FERN', 'GLOW', 'HARP', 'IRON', 'JADE', 'KITE', 'LION', 'MIST', 'NEST', 'OATH', 'PINE', 'RAIN', 'SONG', 'TIDE', 'VINE', 'WOLF', 'YARN', 'ZINC', 'BEAM', 'COIN', 'DART', 'FROG', 'GOLD', 'HILL', 'KING', 'LAKE', 'MOON', 'PEAR', 'RING', 'STAR'],
  5: ['APPLE', 'BRAVE', 'CLOUD', 'DANCE', 'EAGLE', 'FLAME', 'GRAPE', 'HEART', 'IVORY', 'JELLY', 'KNIFE', 'LEMON', 'MAGIC', 'NIGHT', 'OCEAN', 'PIANO', 'QUEEN', 'RIVER', 'STONE', 'TIGER', 'UNCLE', 'VIVID', 'WATER', 'YOUTH', 'ZEBRA', 'BREAD', 'CHAIR', 'DREAM', 'EARTH', 'FROST', 'GHOST', 'HORSE'],
  6: ['BANANA', 'CASTLE', 'DRAGON', 'EMBER', 'FALCON', 'GARDEN', 'HARBOR', 'ISLAND', 'JUNGLE', 'KITTEN', 'MEADOW', 'NATURE', 'ORANGE', 'PIRATE', 'QUIVER', 'ROCKET', 'SADDLE', 'TEMPLE', 'VALLEY', 'WALNUT', 'YELLOW', 'ZIPPER', 'BRIDGE', 'CANDLE', 'DESERT', 'ENGINE', 'FOREST', 'GUITAR', 'HAMMER', 'INSECT', 'LADDER'],
  7: ['PLANET', 'RAINBOW', 'MYSTERY', 'JOURNEY', 'CAPTAIN', 'DIAMOND', 'FREEDOM', 'HARMONY', 'IMAGINE', 'JUPITER', 'KINGDOM', 'LEOPARD', 'MAGNET', 'NETWORK', 'OCTOBER', 'PENGUIN', 'QUALITY', 'SUNRISE', 'THUNDER', 'VICTORY', 'WHISPER', 'ZODIAC', 'BALLOON', 'COMPASS', 'DOLPHIN', 'ECLIPSE', 'FORTUNE', 'GIRAFFE', 'HORIZON', 'LANTERN'],
};

// Roughly English letter frequency, so the decoy letters look like words.
const FILLER = 'EEEEEEEEAAAAAAAIIIIOOOOUUUUNNNNRRRRTTTTLLLLSSSSDDDDGGGBBCCMMPPFFHHVVWWYYKJXQZ';

const indexOf = (row, col) => row * BOARD_SIZE + col;
const inBoard = (row, col) => row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;

/** Lay one word flat on the board without sharing a cell: enumerate every
 * placement that fits and is free, then pick one at random. */
function tryPlace(word, occupied, rng) {
  const options = [];
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      for (const horizontal of [true, false]) {
        const endRow = horizontal ? row : row + word.length - 1;
        const endCol = horizontal ? col + word.length - 1 : col;
        if (endRow >= BOARD_SIZE || endCol >= BOARD_SIZE) continue;
        const cells = [];
        let blocked = false;
        for (let i = 0; i < word.length; i += 1) {
          const at = indexOf(horizontal ? row : row + i, horizontal ? col + i : col);
          if (occupied.has(at)) {
            blocked = true;
            break;
          }
          cells.push(at);
        }
        if (!blocked) options.push(cells);
      }
    }
  }
  if (options.length === 0) return null;
  return rng.pick(options);
}

/**
 * Build one board: hidden words placed flat (across or down, never sharing
 * a cell), every other cell a decoy letter, and each cell's clue — how many
 * hidden-word letters sit among its eight neighbours, Minesweeper-style.
 * Returns null when the words would not fit (the caller rebuilds).
 */
export function generateBoard(rng, boardIndex) {
  const lengths = wordLengthsForBoard(boardIndex);
  // Place longest first: a 7-letter word needs a long free run, and the
  // board fragments as words land. A full build that cannot fit a word is
  // retried from scratch (the rng has moved on, so each try differs).
  const ordered = [...lengths].sort((a, b) => b - a);
  for (let build = 0; build < 30; build += 1) {
    const board = tryBuild(rng, ordered);
    if (board !== null) return board;
  }
  return null;
}

function tryBuild(rng, lengths) {
  const occupied = new Set();
  const words = [];
  for (const length of lengths) {
    const pool = WORDS[length].filter((w) => !words.some((placed) => placed.text === w));
    const text = rng.pick(pool);
    const cells = tryPlace(text, occupied, rng);
    if (cells === null) return null;
    for (const at of cells) occupied.add(at);
    words.push({ text, cells, found: false });
  }
  const letters = new Array(BOARD_SIZE * BOARD_SIZE);
  const isWordCell = new Array(BOARD_SIZE * BOARD_SIZE).fill(false);
  for (const word of words) {
    word.cells.forEach((at, i) => {
      letters[at] = word.text[i];
      isWordCell[at] = true;
    });
  }
  for (let at = 0; at < letters.length; at += 1) {
    if (letters[at] === undefined) letters[at] = FILLER[rng.int(FILLER.length)];
  }
  // Clue numbers: neighbours that belong to a hidden word.
  const clues = new Array(BOARD_SIZE * BOARD_SIZE).fill(0);
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      let count = 0;
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          if (dr === 0 && dc === 0) continue;
          const r = row + dr;
          const c = col + dc;
          if (inBoard(r, c) && isWordCell[indexOf(r, c)]) count += 1;
        }
      }
      clues[indexOf(row, col)] = count;
    }
  }
  return { size: BOARD_SIZE, letters, isWordCell, words, clues };
}
