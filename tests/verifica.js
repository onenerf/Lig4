// Compara o motor com uma busca independente e ingênua (sem poda por ameaças), em posições de fim de partida.
const X = require('../docs/engine.js');
const memo = new Map();
function brute(mv) { // nota exata de quem joga
  const b = X.board(mv); if (b.n === 42) return 0;
  const k = X.key(b); if (memo.has(k)) return memo.get(k);
  let best = -99;
  for (let c = 0; c < 7 && best < 99; c++) if (b.h[c] < 6 && X.winsAt(b, c, b.side)) best = (43 - b.n) >> 1;
  if (best === -99) for (let c = 0; c < 7; c++) if (b.h[c] < 6) best = Math.max(best, -brute([...mv, c]));
  memo.set(k, best); return best;
}
(async () => {
  const s = await X.createSolver(''), t0 = Date.now(); let n = 0, bad = 0, dist = {};
  while (Date.now() - t0 < 25000) {
    const mv = [], len = 24 + Math.floor(Math.random() * 16);
    while (mv.length < len) { const b = X.board(mv), L = [0, 1, 2, 3, 4, 5, 6].filter(c => b.h[c] < 6 && !X.winsAt(b, c, b.side)); if (!L.length) break; mv.push(L[Math.floor(Math.random() * L.length)]); }
    if (mv.length < len) continue;
    memo.clear(); const e = brute(mv), b = X.board(mv), g = (await s.solve(X.bits(b), false)).score, w = (await s.solve(X.bits(b), true)).score;
    n++; dist[e] = (dist[e] || 0) + 1; if (g !== e || w !== Math.sign(e)) { bad++; if (bad < 5) console.log('DIFERENTE', mv.map(c => c + 1).join(''), { e, g, w }); }
  }
  console.log(`${n} posições, ${bad} diferenças`, JSON.stringify(dist)); process.exit(bad ? 1 : 0);
})();
