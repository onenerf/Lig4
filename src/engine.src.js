// Lig 4: regras + motor exato (WebAssembly). O mesmo arquivo roda na página, em Web Worker e no Node.
(function (G) {
'use strict';
const WASM = '__WASM__';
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
