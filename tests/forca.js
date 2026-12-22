// Força do motor. node tests/forca.js provisoria <pedras> | partidas <prof. adversário> <segundos do app>
// Partidas: o app joga como no aparelho (busca rápida de 250 ms, depois conta exata até acabar o tempo; 1 núcleo).
delete globalThis.MessageChannel; // no Node ela impede o setTimeout de disparar durante a conta
const X = require('../docs/engine.js'), fs = require('fs');
const [, , modo, A, S] = process.argv, ORD = [3, 2, 4, 1, 5, 0, 6], LIM = 70000, t0 = Date.now();
const rnd = n => { const m = []; while (m.length < n) { m.push(Math.random() * 7 | 0); const b = X.board(m); if (!b) m.pop(); else if (b.win) m.length = 0; } return m; };
const legal = b => ORD.filter(c => b.h[c] < 6);
const best = (q, L) => { const m = Math.max(...L.map(c => q.scores[c])), v = L.filter(c => q.scores[c] === m); return v; };
(async () => {
  const s = await X.createSolver(modo === 'partidas' ? fs.readFileSync(__dirname + '/../src/livro.txt', 'utf8') : ''), o = await X.createSolver('');
  if (modo === 'provisoria') {
    let n = 0, ok = 0, tt = [], d = 0;
    while (Date.now() - t0 < LIM) {
      const m = rnd(+A), b = X.board(m), L = legal(b); if (L.some(c => X.winsAt(b, c, b.side))) continue;
      const q = s.quick(X.bits(b), 250), pick = best(q, L)[0], cl = {}, t = Date.now();
      for (const c of L) cl[c] = -(await s.solve(X.bits(X.board([...m, c])), true)).score;
      tt.push(Date.now() - t); const v = Object.values(cl), mx = Math.max(...v);
      if (Math.min(...v) === mx) continue; // sem erro possível: não conta
      n++; d += q.depth; if (cl[pick] === mx) ok++;
    }
    tt.sort((a, b) => a - b); console.log(`${A} pedras: provisória certa ${ok}/${n} (prof ${(d / n).toFixed(1)}); prova (classe, 1 núcleo): mediana ${tt[tt.length >> 1]} ms, pior ${tt.at(-1)} ms`);
  } else {
    const app = async m => {
      const b = X.board(m), L = legal(b), w = L.find(c => X.winsAt(b, c, b.side)); if (w !== undefined) return w;
      const q = s.quick(X.bits(b), 250), end = Date.now() + S * 1000, cl = {}; let dead = [];
      for (const c of L) { const left = end - Date.now(); if (left <= 0) break;
        const tm = setTimeout(() => s.cancel(), left), r = await s.solve(X.bits(X.board([...m, c])), true); clearTimeout(tm); if (!r) break;
        cl[c] = -r.score; if (cl[c] === 1) return c; if (cl[c] === -1) dead.push(c); }
      const known = L.every(c => c in cl), mx = Math.max(...L.map(c => cl[c] ?? -2));
      const pool = known ? L.filter(c => cl[c] === mx) : L.filter(c => !dead.includes(c)); return best(q, pool.length ? pool : L)[0];
    };
    const adv = m => { const b = X.board(m), L = legal(b); const q = o.quickDepth(X.bits(b), +A), v = best(q, L); return v[Math.random() * v.length | 0]; };
    const R = { 'começando': [0, 0, 0], 'segundo': [0, 0, 0] }; let g = 0;
    while (Date.now() - t0 < LIM) { const side = g++ & 1, m = []; let b;
      while (!(b = X.board(m)).win && b.n < 42) m.push(b.side === side ? await app(m) : adv(m));
      R[side ? 'segundo' : 'começando'][!b.win ? 1 : (1 - b.side) === side ? 0 : 2]++; }
    console.log(`adversário prof ${A}, app ${S}s/lance (vitórias/empates/derrotas)`, JSON.stringify(R));
  }
  process.exit();
})();
