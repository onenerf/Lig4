// Confere o livro: valores conhecidos do jogo e amostra recalculada sem livro.
const X = require('../docs/engine.js'), fs = require('fs'), assert = require('assert');
(async () => {
  const livro = fs.readFileSync(__dirname + '/../src/livro.txt', 'utf8'); assert(!livro.includes('.'));
  const a = await X.createSolver(livro), z = await X.createSolver('');
  const v = async (s, m) => (await s.solve(X.bits(X.board(m)), false)).score;
  const first = []; for (let c = 0; c < 7; c++) first.push(-await v(a, [c]));
  console.log('vazio', await v(a, []), 'primeira jogada', first.join(' '));
  assert.equal(await v(a, []), 1); assert.deepEqual(first, [-2, -1, 0, 1, 0, -1, -2]); // resultado clássico: só o centro vence
  let n = 0; const t = Date.now();
  while (Date.now() - t < 40000) {
    const m = []; while (m.length < 8) { m.push(Math.random() * 7 | 0); const b = X.board(m); if (!b) m.pop(); else if (b.win) m.length = 0; }
    assert.equal(await v(a, m), await v(z, m), m.join()); n++;
  }
  console.log(n, 'posições do livro recalculadas, todas iguais'); process.exit(0);
})();
