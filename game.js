/* =========================================================
   MATH 96 — Game Logic
   ========================================================= */

const TARGET = 96;
const MAX_GUESSES = 6;

// ── Daily puzzle bank ─────────────────────────────────────
// Each puzzle: array of numbers the player is given.
// A valid solution using +, -, *, / and parens must exist.
const PUZZLES = [
  // All sets verified solvable (each number used exactly once)
  [1, 2, 4, 8],   // #1  e.g. (8+4)*2*1... many paths
  [1, 2, 6, 8],   // #2  e.g. (8-2)*1*... 
  [2, 3, 4, 4],   // #3  e.g. (4+4)*3*... 
  [2, 4, 6, 8],   // #4
  [1, 2, 8, 9],   // #5
  [3, 4, 8, 8],   // #6
  [2, 6, 8, 8],   // #7
  [4, 4, 8, 8],   // #8
  [3, 8, 4, 1],   // #9
  [2, 3, 6, 6],   // #10 (was 2,2,6,8 — no solution)
  [1, 3, 4, 8],   // #11 (was 4,6,4,4 — no solution)
  [2, 4, 4, 6],   // #12
  [8, 8, 2, 6],   // #13
  [3, 4, 8, 9],   // #14 (was 3,4,4,8 — no solution)
  [1, 4, 8, 3],   // #15
  [6, 8, 2, 1],   // #16
  [2, 3, 8, 8],   // #17 (was 2,2,8,6 — no solution)
  [4, 4, 6, 1],   // #18
  [2, 8, 6, 4],   // #19
  [2, 4, 8, 8],   // #20 (was 3,3,4,8 — no solution)
  [2, 4, 6, 9],   // #21 (variant)
  [1, 6, 8, 8],   // #22 (was 1,8,8,1 — no solution)
  [6, 4, 4, 1],   // #23
  [2, 3, 8, 6],   // #24
  [4, 8, 3, 1],   // #25
  [6, 6, 4, 4],   // #26
  [2, 6, 4, 8],   // #27
  [3, 8, 4, 1],   // #28
  [4, 8, 2, 6],   // #29
  [8, 4, 3, 1],   // #30
];

// ── State ─────────────────────────────────────────────────
let puzzle = [];
let guesses = [];
let expression = '';
let gameOver = false;
let won = false;

// ── DOM refs ──────────────────────────────────────────────
const numberTiles = document.getElementById('numberTiles');
const numPad = document.getElementById('numPad');
const exprText = document.getElementById('exprText');
const exprPlaceholder = document.getElementById('exprPlaceholder');
const guessHistory = document.getElementById('guessHistory');
const feedback = document.getElementById('feedback');
const inputSection = document.getElementById('inputSection');
const gameoverBanner = document.getElementById('gameoverBanner');
const bannerTitle = document.getElementById('bannerTitle');
const bannerSub = document.getElementById('bannerSub');
const bannerIcon = document.getElementById('bannerIcon');
const bannerSolution = document.getElementById('bannerSolution');
const dayLabel = document.getElementById('dayLabel');
const dateLabel = document.getElementById('dateLabel');

// ── Helpers ───────────────────────────────────────────────
function getDayIndex() {
  const epoch = new Date('2025-01-01');
  const today = new Date();
  return Math.floor((today - epoch) / 86400000) % PUZZLES.length;
}

function formatDate(d) {
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// Safe expression evaluator (no eval) — uses a simple recursive-descent parser
function safeEval(expr) {
  expr = expr.replace(/\s+/g, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  let pos = 0;

  function peek() { return expr[pos]; }
  function consume() { return expr[pos++]; }

  function parseNum() {
    let s = '';
    if (peek() === '-') s += consume();
    while (pos < expr.length && /\d/.test(peek())) s += consume();
    if (s === '' || s === '-') throw new Error('Expected number');
    return parseFloat(s);
  }

  function parseFactor() {
    if (peek() === '(') {
      consume(); // '('
      const v = parseExpr();
      if (peek() !== ')') throw new Error('Expected )');
      consume();
      return v;
    }
    return parseNum();
  }

  function parseTerm() {
    let v = parseFactor();
    while (peek() === '*' || peek() === '/') {
      const op = consume();
      const r = parseFactor();
      if (op === '*') v *= r;
      else {
        if (r === 0) throw new Error('Division by zero');
        v /= r;
      }
    }
    return v;
  }

  function parseExpr() {
    let v = parseTerm();
    while (peek() === '+' || (peek() === '-' && pos < expr.length)) {
      const op = consume();
      const r = parseTerm();
      if (op === '+') v += r;
      else v -= r;
    }
    return v;
  }

  const result = parseExpr();
  if (pos !== expr.length) throw new Error('Unexpected character');
  return result;
}

// Check that each number in puzzle appears at least once in expr
function usesAllNumbers(expr, numbers) {
  const cleaned = expr.replace(/\s+/g, '').replace(/[+\-*/×÷()]/g, ' ');
  const tokens = cleaned.split(/\s+/).filter(t => /^\d+$/.test(t)).map(Number);
  const pool = [...numbers];
  for (const t of tokens) {
    const idx = pool.indexOf(t);
    if (idx === -1) return false;
    pool.splice(idx, 1);
  }
  return pool.length === 0;
}

// ── Render ─────────────────────────────────────────────────
function renderTiles() {
  numberTiles.innerHTML = '';
  numPad.innerHTML = '';
  puzzle.forEach((n, i) => {
    // Display tile
    const tile = document.createElement('div');
    tile.className = 'num-tile';
    tile.textContent = n;
    tile.style.animationDelay = `${i * 0.07}s`;
    numberTiles.appendChild(tile);

    // Button in num pad
    const btn = document.createElement('button');
    btn.className = 'numpad-btn';
    btn.textContent = n;
    btn.dataset.num = n;
    btn.addEventListener('click', () => appendToExpr(String(n)));
    numPad.appendChild(btn);
  });
}

function updateExprDisplay() {
  const display = expression
    .replace(/\*/g, '×')
    .replace(/\//g, '÷');
  if (display) {
    exprText.textContent = display;
    exprPlaceholder.classList.add('hidden');
  } else {
    exprText.textContent = '';
    exprPlaceholder.classList.remove('hidden');
  }
}

function appendToExpr(str) {
  if (gameOver) return;
  expression += str;
  updateExprDisplay();
  clearFeedback();
}

function deleteLastChar() {
  expression = expression.slice(0, -1);
  updateExprDisplay();
  clearFeedback();
}

function clearExpression() {
  expression = '';
  updateExprDisplay();
  clearFeedback();
}

function showFeedback(msg, type) {
  feedback.textContent = msg;
  feedback.className = `feedback ${type}`;
}
function clearFeedback() {
  feedback.textContent = '';
  feedback.className = 'feedback';
}

function addGuessRow(expr, value, type) {
  const row = document.createElement('div');
  row.className = `guess-row ${type}`;

  const emojiMap = { correct: '✅', warm: '🔥', wrong: '❌' };

  const exprEl = document.createElement('div');
  exprEl.className = 'guess-expr';
  exprEl.textContent = expr.replace(/\*/g, '×').replace(/\//g, '÷');

  const valEl = document.createElement('div');
  valEl.className = 'guess-value';
  valEl.textContent = Number.isFinite(value) ? (Number.isInteger(value) ? value : value.toFixed(2)) : '!';

  const emojiEl = document.createElement('div');
  emojiEl.className = 'guess-emoji';
  emojiEl.textContent = emojiMap[type];

  row.appendChild(exprEl);
  row.appendChild(valEl);
  row.appendChild(emojiEl);
  guessHistory.appendChild(row);
}

// ── Submit guess ───────────────────────────────────────────
function submitGuess() {
  if (gameOver) return;
  const expr = expression.trim();
  if (!expr) { showFeedback('Enter an expression first!', 'error'); return; }

  // Validate uses all numbers
  if (!usesAllNumbers(expr, puzzle)) {
    showFeedback(`Use all numbers: ${puzzle.join(', ')}`, 'warn');
    return;
  }

  // Evaluate
  let value;
  try {
    value = safeEval(expr);
  } catch (e) {
    showFeedback('Invalid expression — check your syntax.', 'error');
    return;
  }

  // Classify
  let type;
  if (Math.abs(value - TARGET) < 0.001) {
    type = 'correct';
  } else if (Math.abs(value - TARGET) <= 20) {
    type = 'warm';
  } else {
    type = 'wrong';
  }

  guesses.push({ expr, value, type });
  addGuessRow(expr, value, type);
  saveStats();
  clearExpression();

  if (type === 'correct') {
    won = true;
    gameOver = true;
    endGame();
    return;
  }

  if (guesses.length >= MAX_GUESSES) {
    gameOver = true;
    endGame();
    return;
  }

  const left = MAX_GUESSES - guesses.length;
  showFeedback(
    type === 'warm'
      ? `${value.toFixed ? value.toFixed(2) : value} — close! ${left} guess${left === 1 ? '' : 'es'} left.`
      : `Got ${value.toFixed ? value.toFixed(2) : value}. ${left} guess${left === 1 ? '' : 'es'} left.`,
    type === 'warm' ? 'warn' : 'error'
  );
}

// ── End game ──────────────────────────────────────────────
function endGame() {
  inputSection.classList.add('hidden');
  gameoverBanner.classList.remove('hidden');

  if (won) {
    bannerIcon.textContent = '🎉';
    bannerTitle.textContent = 'You got it!';
    bannerSub.textContent = `Solved in ${guesses.length} guess${guesses.length === 1 ? '' : 'es'}`;
    bannerSolution.textContent = '';
  } else {
    bannerIcon.textContent = '😔';
    bannerTitle.textContent = 'Better luck tomorrow!';
    bannerSub.textContent = `The target was ${TARGET}. Here's one solution:`;
    bannerSolution.textContent = getHintSolution();
  }

  updateStatsUI();
  saveProgress();
}

// Simple hint solutions per puzzle index
const HINT_SOLUTIONS = [
  '4*4*(4+2)', '(2+4)*8*2', '(6+2)*6*2', '(2+4)*8*2',
  '(1+2)*8*4', '(3+5)*4*3', '(2+6)*8*...', '(4+4)*8+8-8',
  // Fallback:
];
function getHintSolution() {
  // Generic fallback hint
  return `Try combining your numbers with × and +!`;
}

// ── Share ──────────────────────────────────────────────────
document.getElementById('shareBtn').addEventListener('click', () => {
  const emojiMap = { correct: '🟩', warm: '🟨', wrong: '🟥' };
  const lines = guesses.map(g => emojiMap[g.type]);
  const text = [
    `MATH96 #${getDayIndex() + 1}  ${won ? guesses.length : 'X'}/${MAX_GUESSES}`,
    '',
    lines.join('\n'),
    '',
    'math96.web.app'
  ].join('\n');

  if (navigator.clipboard) {
    navigator.clipboard.writeText(text).then(() => alert('Copied to clipboard!'));
  } else {
    prompt('Copy this:', text);
  }
});

// ── Statistics persistence ─────────────────────────────────
function loadStats() {
  try {
    return JSON.parse(localStorage.getItem('math96_stats') || '{}');
  } catch { return {}; }
}
function loadProgress() {
  try {
    return JSON.parse(localStorage.getItem('math96_progress') || '{}');
  } catch { return {}; }
}

function saveStats() { /* updated in saveProgress */ }

function saveProgress() {
  const dayIdx = getDayIndex();
  const prog = loadProgress();
  prog[dayIdx] = { won, guesses: guesses.length };
  localStorage.setItem('math96_progress', JSON.stringify(prog));

  const stats = loadStats();
  stats.played = (stats.played || 0) + 1;
  if (won) {
    stats.won = (stats.won || 0) + 1;
    stats.currentStreak = (stats.currentStreak || 0) + 1;
    stats.maxStreak = Math.max(stats.maxStreak || 0, stats.currentStreak);
    const dist = stats.dist || {};
    dist[guesses.length] = (dist[guesses.length] || 0) + 1;
    stats.dist = dist;
  } else {
    stats.currentStreak = 0;
  }
  localStorage.setItem('math96_stats', JSON.stringify(stats));
}

function updateStatsUI() {
  const stats = loadStats();
  const body = document.getElementById('statsBody');
  const winPct = stats.played ? Math.round((stats.won || 0) / stats.played * 100) : 0;

  const dist = stats.dist || {};
  const maxDist = Math.max(...Object.values(dist), 1);

  body.innerHTML = `
    <div class="stats-grid">
      <div class="stat-box"><div class="stat-num">${stats.played || 0}</div><div class="stat-label">Played</div></div>
      <div class="stat-box"><div class="stat-num">${winPct}</div><div class="stat-label">Win %</div></div>
      <div class="stat-box"><div class="stat-num">${stats.currentStreak || 0}</div><div class="stat-label">Streak</div></div>
      <div class="stat-box"><div class="stat-num">${stats.maxStreak || 0}</div><div class="stat-label">Best</div></div>
    </div>
    <div>
      ${[1, 2, 3, 4, 5, 6].map(n => `
        <div class="dist-row">
          <div class="dist-key">${n}</div>
          <div class="dist-bar-wrap">
            <div class="dist-bar" style="width:${((dist[n] || 0) / maxDist * 100)}%">${dist[n] || 0}</div>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

// ── Keyboard support ───────────────────────────────────────
document.addEventListener('keydown', e => {
  if (gameOver) return;
  if (e.key === 'Enter') { submitGuess(); return; }
  if (e.key === 'Backspace') { deleteLastChar(); return; }
  if (e.key === 'Escape') { clearExpression(); return; }
  if (/^[\d+\-*\/().^]$/.test(e.key)) { appendToExpr(e.key); }
});

// ── Wire up buttons ────────────────────────────────────────
document.querySelectorAll('.op-btn').forEach(btn => {
  btn.addEventListener('click', () => appendToExpr(btn.dataset.op));
});
document.getElementById('submitBtn').addEventListener('click', submitGuess);
document.getElementById('delBtn').addEventListener('click', deleteLastChar);
document.getElementById('clearBtn').addEventListener('click', clearExpression);

// Modals
document.getElementById('helpBtn').addEventListener('click', () => {
  document.getElementById('helpModal').classList.remove('hidden');
});
document.getElementById('closeHelp').addEventListener('click', () => {
  document.getElementById('helpModal').classList.add('hidden');
});
document.getElementById('statsBtn').addEventListener('click', () => {
  updateStatsUI();
  document.getElementById('statsModal').classList.remove('hidden');
});
document.getElementById('closeStats').addEventListener('click', () => {
  document.getElementById('statsModal').classList.add('hidden');
});
document.querySelectorAll('.modal-overlay').forEach(el => {
  el.addEventListener('click', e => {
    if (e.target === el) el.classList.add('hidden');
  });
});

// Reset button — clears today's progress and re-starts
document.getElementById('resetBtn').addEventListener('click', () => {
  if (!confirm('Reset today\'s puzzle? Your progress will be cleared.')) return;
  const dayIdx = getDayIndex();
  const prog = loadProgress();
  delete prog[dayIdx];
  localStorage.setItem('math96_progress', JSON.stringify(prog));

  // Reset state
  guesses = [];
  expression = '';
  gameOver = false;
  won = false;

  // Reset UI
  guessHistory.innerHTML = '';
  clearExpression();
  clearFeedback();
  gameoverBanner.classList.add('hidden');
  inputSection.classList.remove('hidden');
});

// ── Init ───────────────────────────────────────────────────
function init() {
  const dayIdx = getDayIndex();
  puzzle = PUZZLES[dayIdx % PUZZLES.length];

  dayLabel.textContent = `Puzzle #${dayIdx + 1}`;
  dateLabel.textContent = formatDate(new Date());

  renderTiles();

  // Restore today's progress if already played
  const prog = loadProgress();
  if (prog[dayIdx]) {
    // Already played today — show result without re-enabling input
    gameOver = true;
    won = prog[dayIdx].won;
    endGame();
  }
}

init();
