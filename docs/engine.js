// Lig 4: regras + motor exato (WebAssembly). O mesmo arquivo roda na página, em Web Worker e no Node.
(function (G) {
'use strict';
const WASM = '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';
const COLS = 7, ROWS = 6, CELLS = 42, ABORT = 1000;

// ---------- regras: a partida é a lista de colunas jogadas (0 a 6); quem começa é o lado 0 ----------
function board(moves) { // null se a sequência for inválida
  const cell = new Int8Array(CELLS).fill(-1), h = new Array(COLS).fill(0);
  let win = null;
  for (let k = 0; k < moves.length; k++) {
    const c = moves[k];
    if (win || !(c >= 0 && c < COLS) || h[c] >= ROWS) return null;
    const r = h[c]++; cell[c * ROWS + r] = k & 1;
    win = four(cell, c, r);
  }
  return { cell, h, win, n: moves.length, side: moves.length & 1 };
}
function four(cell, c, r) { // casas alinhadas que passam por (c,r), se forem quatro ou mais
  const s = cell[c * ROWS + r], all = [];
  const at = (x, y) => x >= 0 && x < COLS && y >= 0 && y < ROWS && cell[x * ROWS + y] === s;
  for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const L = [[c, r]];
    for (let i = 1; at(c + i * dc, r + i * dr); i++) L.push([c + i * dc, r + i * dr]);
    for (let i = 1; at(c - i * dc, r - i * dr); i++) L.push([c - i * dc, r - i * dr]);
    if (L.length >= 4) all.push(...L);
  }
  return all.length ? all : null;
}
function winsAt(b, c, side) { // o lado completaria quatro jogando agora na coluna c?
  if (b.h[c] >= ROWS) return false;
  const r = b.h[c], i = c * ROWS + r; b.cell[i] = side;
  const w = !!four(b.cell, c, r); b.cell[i] = -1; return w;
}
// posição em bits para o motor: [pedras de quem joga (32 baixos, altos), todas (baixos, altos), nº de pedras]
function bits(b) {
  const v = [0, 0, 0, 0];
  for (let c = 0; c < COLS; c++) for (let r = 0; r < b.h[c]; r++) {
    const i = c * 7 + r, k = i >> 5, m = 1 << (i & 31);
    v[2 + k] |= m; if (b.cell[c * ROWS + r] === b.side) v[k] |= m;
  }
  return [v[0] >>> 0, v[1] >>> 0, v[2] >>> 0, v[3] >>> 0, b.n];
}
// chave única da posição (a mesma para a posição espelhada)
function key(b) {
  const f = mir => { let k = 0; for (let c = COLS - 1; c >= 0; c--) { const x = mir ? 6 - c : c; let v = 1; for (let r = 0; r < b.h[x]; r++) v += (b.cell[x * ROWS + r] === b.side ? 2 : 1) * (1 << r); k = k * 128 + v; } return k; };
  return Math.min(f(false), f(true));
}
// nota -> quantas jogadas o vencedor ainda precisa fazer (s é do ponto de vista de quem joga, com n pedras)
function movesToWin(s, n) { const winnerPlayed = s > 0 ? n >> 1 : (n + 1) >> 1; return 22 - Math.abs(s) - winnerPlayed; }

// ---------- motor ----------
let compiled = null;
function bytes() { const s = atob(WASM), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }
async function createSolver(livro) {
  let x;
  try { compiled = compiled || WebAssembly.compile(bytes()); x = (await WebAssembly.instantiate(await compiled, {})).exports; }
  catch (e) { if (!G.motorJS) throw e; x = G.motorJS(); } // sem WebAssembly: motor em JavaScript, mais lento
  if (livro) {
    const n = x.bookEnum();
    if (livro.length === n) { for (let i = 0; i < n; i++) x.bookPut(i, livro.charCodeAt(i) - 83); x.bookFinish(); }
  }
  let run = 0;
  const pause = typeof MessageChannel === 'undefined' ? () => new Promise(r => setTimeout(r, 0))
    : (() => { const ch = new MessageChannel(); let f = null; ch.port1.onmessage = () => f && f(); return () => new Promise(r => { f = r; ch.port2.postMessage(0); }); })();
  return {
    cancel() { run++; },
    quickDepth(pos, d) { x.set(pos[0], pos[1], pos[2], pos[3], pos[4], 0); x.quick(d, 4e9); return { depth: d, scores: [0, 1, 2, 3, 4, 5, 6].map(c => x.qscore(c)) }; },
    // sugestão imediata: aprofunda até acabar o tempo; devolve { depth, scores } da última profundidade completa
    quick(pos, ms) {
      const t0 = Date.now(); let out = null;
      x.set(pos[0], pos[1], pos[2], pos[3], pos[4], 0);
      for (let d = 2; d <= CELLS - pos[4] && Date.now() - t0 < ms; d++) {
        if (!x.quick(d, d <= 4 ? 4e9 : 1.2e7)) break;
        out = { depth: d, scores: [0, 1, 2, 3, 4, 5, 6].map(c => x.qscore(c)) };
      }
      return out;
    },
    // resolve em fatias, para poder ser interrompido; devolve null se cancelado
    async solve(pos, weak, maxSlice = 1e9) {
      const id = ++run; let slice = 1.5e6, nodes = 0;
      x.set(pos[0], pos[1], pos[2], pos[3], pos[4], weak ? 1 : 0);
      for (;;) {
        const s = x.run(slice); nodes += x.nodeCount();
        if (s !== ABORT) return { score: s, nodes };
        await pause(); if (id !== run) return null;
        slice = Math.min(slice * 1.3, maxSlice);
      }
    },
  };
}
G.Lig4 = { COLS, ROWS, CELLS, board, winsAt, bits, key, movesToWin, createSolver };

// ---------- modo Web Worker ----------
if (typeof WorkerGlobalScope !== 'undefined' && G instanceof WorkerGlobalScope) {
  let ready = null;
  G.onmessage = async ev => {
    const m = ev.data;
    try {
      if (m.cmd === 'init') { ready = createSolver(m.livro); await ready; G.postMessage({ type: 'ready' }); return; }
      const s = await ready;
      if (m.cmd === 'solve') { const r = await s.solve(m.pos, m.weak); if (r) G.postMessage({ type: 'result', id: m.id, task: m.task, score: r.score, nodes: r.nodes }); }
      else if (m.cmd === 'quick') G.postMessage({ type: 'quick', id: m.id, q: s.quick(m.pos, m.ms) });
      else if (m.cmd === 'cancel') s.cancel();
    } catch (e) { G.postMessage({ type: 'fail', error: String(e) }); }
  };
}
if (typeof module !== 'undefined') module.exports = G.Lig4;
})(typeof self !== 'undefined' ? self : globalThis);
