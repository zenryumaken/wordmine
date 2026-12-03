// Canvas drawing: the board, the panel, the HUD and every screen. Nothing
// here changes the rules — it only paints what the world already holds.
import { BOARD, BUTTONS, FEEDBACK, PALETTE, PANEL, TOPBAR, VIEW, wordLengthsForBoard } from './config.js';
import { PHASE_CLEAR, PHASE_OVER, PHASE_PLAY } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_HELP = 'help';
export const SCREEN_CLEAR = 'clear';
export const SCREEN_OVER = 'over';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function cellRect(at, size) {
  const row = Math.floor(at / size);
  const col = at % size;
  return {
    x: BOARD.x + col * (BOARD.cell + BOARD.gap),
    y: BOARD.y + row * (BOARD.cell + BOARD.gap),
    w: BOARD.cell,
    h: BOARD.cell,
  };
}

export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const ctx = canvas.getContext('2d');

  function text(str, x, y, size, color, align = 'left', weight = 700) {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, x, y);
  }

  function drawTile(state, at, dimmed) {
    const s = state.board;
    const r = cellRect(at, s.size);
    let dx = 0;
    if (state.shakeCells.includes(at) && state.now < state.shakeUntil) {
      dx = Math.sin(state.now * 55) * 4;
    }
    const x = r.x + dx;
    const clue = s.clues[at];
    ctx.globalAlpha = dimmed ? 0.35 : 1;
    if (state.claimed[at]) {
      ctx.fillStyle = PALETTE.claimed;
      roundRect(ctx, x, r.y, r.w, r.h, 9);
      ctx.fill();
      ctx.strokeStyle = PALETTE.claimedEdge;
      ctx.lineWidth = 2;
      ctx.stroke();
      text(s.letters[at], x + r.w / 2, r.y + 43, 30, PALETTE.claimedInk, 'center', 800);
    } else if (state.revealed[at]) {
      ctx.fillStyle = PALETTE.revealed;
      roundRect(ctx, x, r.y, r.w, r.h, 9);
      ctx.fill();
      text(s.letters[at], x + r.w / 2, r.y + 43, 30, PALETTE.letter, 'center', 800);
    } else {
      ctx.fillStyle = PALETTE.covered;
      roundRect(ctx, x, r.y, r.w, r.h, 9);
      ctx.fill();
      ctx.strokeStyle = PALETTE.coveredEdge;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // The clue: how many hidden-word letters sit beside this tile.
      if (clue > 0) {
        const color = clue === 1 ? PALETTE.clue : clue === 2 ? '#ff9a3d' : PALETTE.clueHigh;
        text(String(clue), x + 11, r.y + 20, 15, color, 'left', 800);
      }
      // A pick mark, so a covered tile reads as something to dig.
      ctx.fillStyle = PALETTE.faint;
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('·', x + r.w - 10, r.y + 20);
    }
    // The trace being drawn: a bright ring and its order in the word.
    const traceAt = state.trace.indexOf(at);
    if (traceAt >= 0) {
      ctx.strokeStyle = PALETTE.trace;
      ctx.lineWidth = 3;
      roundRect(ctx, x + 2, r.y + 2, r.w - 4, r.h - 4, 8);
      ctx.stroke();
      text(String(traceAt + 1), x + r.w - 8, r.y + 18, 12, PALETTE.trace, 'right', 800);
    }
    ctx.globalAlpha = 1;
  }

  function drawBoard(state, dimmed) {
    for (let at = 0; at < state.board.size * state.board.size; at += 1) {
      drawTile(state, at, dimmed);
    }
  }

  function drawTopbar(state, screen) {
    text('⛏ WORDMINE', 24, 46, 28, PALETTE.ink, 'left', 800);
    const stats = [
      ['SCORE', String(state.score), PALETTE.ink],
      ['PICKS', String(state.picks), state.picks <= 5 ? PALETTE.danger : PALETTE.good],
      ['BOARD', String(state.boardIndex + 1), PALETTE.ink],
      ['STREAK', state.streak > 1 ? `×${state.streak}` : '—', PALETTE.trace],
    ];
    let x = VIEW.width - 24;
    for (let i = stats.length - 1; i >= 0; i -= 1) {
      const [label, value, color] = stats[i];
      ctx.textAlign = 'right';
      text(value, x, 46, 26, color, 'right', 800);
      const w = ctx.measureText(value).width;
      text(label, x - w - 10, 42, 12, PALETTE.faint, 'right', 700);
      x -= w + ctx.measureText(label).width + 34;
    }
    if (screen === SCREEN_PLAY) {
      ctx.fillStyle = PALETTE.panelEdge;
      ctx.fillRect(24, TOPBAR.y + TOPBAR.height - 2, VIEW.width - 48, 1);
    }
  }

  function drawPanel(state, muted) {
    const s = state;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, PANEL.x, PANEL.y, PANEL.width, 512, 14);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
    text(`WORDS TO FIND — ${s.foundCount}/${s.board.words.length}`, PANEL.x + 22, PANEL.y + 36, 16, PALETTE.accent, 'left', 800);
    s.board.words.forEach((w, i) => {
      const y = PANEL.y + 70 + i * 30;
      if (w.found) {
        text(w.text, PANEL.x + 22, y, 22, PALETTE.claimed, 'left', 800);
        text(`+${w.text.length * 20}${w.text.length >= 6 ? ' +40 long' : ''}`, PANEL.x + 230, y, 13, PALETTE.good, 'left', 700);
      } else {
        text('＿'.repeat(w.text.length), PANEL.x + 22, y, 22, PALETTE.dim, 'left', 700);
        text(`${w.text.length} letters`, PANEL.x + 230, y, 13, PALETTE.faint, 'left', 700);
      }
    });
    const afterList = PANEL.y + 70 + s.board.words.length * 30 + 6;
    ctx.fillStyle = PALETTE.panelEdge;
    ctx.fillRect(PANEL.x + 22, afterList, PANEL.width - 44, 1);
    text('BEST WORD', PANEL.x + 22, afterList + 28, 13, PALETTE.faint, 'left', 700);
    text(s.bestWord === '' ? '— none yet —' : s.bestWord, PANEL.x + 130, afterList + 28, 18, PALETTE.ink, 'left', 800);
    text('HOW IT WORKS', PANEL.x + 22, afterList + 58, 13, PALETTE.faint, 'left', 700);
    const rules = [
      'A number counts hidden-word letters beside that tile.',
      'Click to dig (1 pick). Drag across revealed letters to spell a word.',
      'A wrong word costs 2 picks. Clear the board to dig deeper.',
    ];
    rules.forEach((line, i) => text(line, PANEL.x + 22, afterList + 80 + i * 19, 13, PALETTE.dim, 'left', 400));
    // Buttons.
    const labels = [
      ['help', 'How to play  (H)'],
      ['sound', muted ? 'Sound: off  (M)' : 'Sound: on  (M)'],
      ['restart', 'Restart  (R)'],
    ];
    for (const [name, label] of labels) {
      const b = BUTTONS[name];
      ctx.fillStyle = '#33291d';
      roundRect(ctx, b.x, b.y, b.w, b.h, 9);
      ctx.fill();
      ctx.strokeStyle = PALETTE.panelEdge;
      ctx.lineWidth = 1;
      ctx.stroke();
      text(label, b.x + b.w / 2, b.y + 26, 14, PALETTE.ink, 'center', 700);
    }
  }

  function drawFeedback(state, tracingWord) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    roundRect(ctx, FEEDBACK.x, FEEDBACK.y, FEEDBACK.width, FEEDBACK.height, 9);
    ctx.fill();
    if (tracingWord) {
      text(`Tracing: ${tracingWord}  —  release (or Enter) to claim it`, FEEDBACK.x + 16, FEEDBACK.y + 24, 15, PALETTE.trace, 'left', 700);
      return;
    }
    const color = state.messageKind === 'good' ? PALETTE.good : state.messageKind === 'bad' ? PALETTE.danger : PALETTE.dim;
    text(state.message, FEEDBACK.x + 16, FEEDBACK.y + 24, 15, color, 'left', 700);
  }

  function drawPopups(state) {
    for (const p of state.popups) {
      const age = 1.6 - (p.until - state.now);
      const rise = age * 26;
      const alpha = Math.max(0, 1 - age / 1.6);
      const r = cellRect(p.x + p.y * state.board.size, state.board.size);
      const x = r.x + r.w / 2;
      const y = r.y - 6 - rise;
      ctx.globalAlpha = alpha;
      // A dark outline first, so gold text reads over gold tiles too.
      ctx.font = '800 20px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(20,12,6,0.9)';
      ctx.strokeText(p.text, x, y);
      ctx.fillStyle = PALETTE.claimed;
      ctx.fillText(p.text, x, y);
      ctx.globalAlpha = 1;
    }
  }

  function drawCursor(input, screen) {
    if (!input || !input.cursorVisible || screen !== SCREEN_PLAY) return;
    const r = cellRect(input.cursor, 8);
    ctx.strokeStyle = 'rgba(244,234,214,0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    roundRect(ctx, r.x - 2, r.y - 2, r.w + 4, r.h + 4, 10);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function overlay(title, lines, accent, foot) {
    ctx.fillStyle = 'rgba(12,9,7,0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const w = 760;
    const h = 150 + lines.length * 30 + (foot ? 46 : 0);
    const x = (VIEW.width - w) / 2;
    const y = (VIEW.height - h) / 2;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 16);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.stroke();
    text(title, x + 36, y + 58, 34, accent, 'left', 800);
    lines.forEach((line, i) => {
      const [str, color] = Array.isArray(line) ? line : [line, PALETTE.ink];
      text(str, x + 36, y + 104 + i * 30, 17, color, 'left', 400);
    });
    if (foot) text(foot, x + 36, y + h - 26, 15, PALETTE.dim, 'left', 700);
  }

  function drawTitle(state, best) {
    drawBoard(state, true);
    ctx.fillStyle = 'rgba(12,9,7,0.66)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const x = 240;
    const y = 92;
    text('⛏ WORDMINE', x, y + 64, 64, PALETTE.accent, 'left', 800);
    text('A Minesweeper word hunt — dig letters, spell what is buried.', x, y + 104, 20, PALETTE.ink, 'left', 400);
    const lines = [
      '1.  Every covered tile shows a number: hidden-word letters beside it.',
      '2.  Click a tile to dig it up — one pick per dig.',
      '3.  Drag across revealed neighbours to spell a word, forwards or backwards.',
      '4.  A hidden word locks in gold and scores. A wrong word costs 2 picks.',
      '5.  Find every buried word before the picks run out — then dig deeper.',
    ];
    lines.forEach((line, i) => text(line, x, y + 158 + i * 32, 18, PALETTE.dim, 'left', 400));
    text('Mouse to dig and trace  ·  Arrow keys + Space to dig  ·  Enter traces  ·  M mutes  ·  H help', x, y + 158 + 5 * 32 + 18, 15, PALETTE.faint, 'left', 700);
    text('PRESS SPACE OR CLICK TO START DIGGING', x, y + 158 + 5 * 32 + 58, 19, PALETTE.good, 'left', 800);
    if (best > 0) text(`Best score so far: ${best}`, x, y + 158 + 5 * 32 + 92, 16, PALETTE.claimed, 'left', 700);
  }

  function drawHelp(state) {
    drawBoard(state, true);
    overlay('HOW TO PLAY', [
      'The mine hides 6 words (later boards hide 7, then 8).',
      'A tile\'s number counts hidden-word letters among its 8 neighbours.',
      'Dig where the numbers point. A revealed letter is a clue, not a prize:',
      'only a full hidden word, traced across neighbouring letters, scores.',
      'Trace forwards or backwards — PLANET and TENALP are the same word.',
      'A wrong trace costs 2 picks. Long words (6+) pay +40. Streaks pay +10 each.',
      'Clear the board and the next one hides more words. Picks run out: game over.',
    ], PALETTE.trace, 'Press H or Esc to go back to digging.');
  }

  function drawClear(state) {
    const bonus = state.picks * 10;
    const nextWords = wordLengthsForBoard(state.boardIndex + 1).length;
    overlay('BOARD CLEARED!', [
      [`All ${state.board.words.length} words found — ${state.picks} picks left, +${bonus} bonus.`, PALETTE.good],
      [`Score: ${state.score}   ·   Best word: ${state.bestWord || '—'}`, PALETTE.ink],
      `Board ${state.boardIndex + 2} hides ${nextWords} words. The mine gets deeper.`,
    ], PALETTE.claimed, 'Press SPACE or click for the next dig.');
  }

  function drawOver(state, best) {
    const missed = state.board.words.filter((w) => !w.found).map((w) => w.text);
    overlay('OUT OF PICKS', [
      [`Final score: ${state.score}   ·   Best: ${best}`, PALETTE.ink],
      [`Words found: ${state.foundCount}/${state.board.words.length}   ·   Best word: ${state.bestWord || '—'}`, PALETTE.ink],
      [missed.length > 0 ? `Still buried: ${missed.join(', ')}` : 'Every word was found.', PALETTE.dim],
    ], PALETTE.danger, 'Press SPACE or click to dig a fresh mine.');
  }

  function drawPaused() {
    overlay('PAUSED', ['The mine waits. Nothing is being dug while you are away.'], PALETTE.dim, 'Press P or Space to keep digging.');
  }

  return {
    draw(state, screen, best, input, muted, tracingWord) {
      ctx.fillStyle = PALETTE.bg;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      // A faint warm glow behind the board, so the tiles sit on something.
      ctx.fillStyle = PALETTE.bgWarm;
      roundRect(ctx, BOARD.x - 18, BOARD.y - 18, BOARD.cell * 8 + BOARD.gap * 7 + 36, BOARD.cell * 8 + BOARD.gap * 7 + 36, 16);
      ctx.fill();
      if (screen === SCREEN_TITLE) {
        drawTitle(state, best);
        return;
      }
      drawTopbar(state, screen);
      drawPanel(state, muted);
      drawBoard(state, screen !== SCREEN_PLAY && screen !== SCREEN_CLEAR && screen !== SCREEN_OVER);
      drawPopups(state);
      drawCursor(input, screen);
      drawFeedback(state, screen === SCREEN_PLAY ? tracingWord : null);
      if (screen === SCREEN_PAUSED) drawPaused();
      else if (screen === SCREEN_HELP) drawHelp(state);
      else if (screen === SCREEN_CLEAR) drawClear(state);
      else if (screen === SCREEN_OVER) drawOver(state, best);
    },
  };
}
