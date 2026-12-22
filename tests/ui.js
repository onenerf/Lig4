// Teste da interface no navegador. Uso: node tests/ui.js [pasta das capturas]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const D = path.join(__dirname, '../docs'), OUT = process.argv[2] || '/tmp';
const T = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(D, q.url === '/' ? 'index.html' : q.url); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f)); });
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch();
  const mk = async o => { const c = await b.newContext({ viewport: { width: 412, height: 860 }, hasTouch: true, colorScheme: 'light', ...o }), p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(String(e))); return p; };
  const p = await mk(); await p.goto(url);
  const tap = n => p.click(`[data-c="${n - 1}"]`), ready = async (q = p) => { const t = Date.now(); await q.waitForFunction(() => __lig4.job && __lig4.job.done, null, { timeout: 60000 }); return Date.now() - t; };
  const load = (moves, x = {}) => p.evaluate(([m, x]) => { localStorage.setItem('lig4.atual.v1', JSON.stringify({ moves: m.split('').map(c => c - 1), notes: [], suggest: 'y', first: 'r', turnMs: 15000, gameId: 1766400000000, started: true, ...x })); }, [moves, x]).then(() => p.reload());
  const txt = id => p.textContent('#' + id);
  await p.screenshot({ path: OUT + '/u0.png' }); await p.click('#btnStart');
  const livro = await p.evaluate(() => LIVRO.length > 0);
  if (livro) { await tap(4); console.log('após 4:', await ready(), 'ms', await txt('eng')); }
  await load('133'); { const t = Date.now(); await p.waitForFunction(() => __lig4.st.arrow >= 0, null, { timeout: 5000 }); console.log('1ª seta com 3 pedras:', Date.now() - t, 'ms', await txt('eng')); await p.click('[data-c="4"]'); await p.waitForTimeout(700); await p.screenshot({ path: OUT + '/u5.png' }); }
  await load('325663212'); console.log('9 pedras:', await ready(), 'ms', await txt('eng'), '|', await txt('calc'), '| modo', await p.evaluate(() => __lig4.mode));
  await p.waitForTimeout(1100); await p.screenshot({ path: OUT + '/u1.png' });
  // conferência: a jogada sugerida é aceita e desfazer volta
  const a = await p.evaluate(() => __lig4.st.arrow); await tap(a + 1); assert.equal(await p.evaluate(() => __lig4.st.moves.length), 10);
  await p.click('#btnUndo'); console.log('desfazer (memória):', await ready(), 'ms'); assert.equal(await p.evaluate(() => __lig4.st.moves.length), 9);
  // interrupção: jogar rápido durante o cálculo
  await load('14253245'); await tap(6); await p.waitForTimeout(50); await tap(6); await tap(7); await ready(); console.log('troca rápida ok', await txt('eng'));
  // vitória
  await load('121212'); await tap(1); await p.waitForTimeout(900); assert.match(await txt('endMsg'), /vermelhas vencem/); await tap(5); assert.equal(await p.evaluate(() => __lig4.st.moves.length), 7);
  await p.screenshot({ path: OUT + '/u2.png' }); await p.click('#btnLog'); console.log(await p.inputValue('#logTxt')); await p.click('#logClose');
  await p.click('#btnLogs'); assert.match(await p.textContent('#logTitle'), /\(1\)/); await p.click('#logClose');
  // ameaça, tema escuro, tela cheia, vermelhas sugeridas começando pelas amarelas
  await load('121213', { suggest: 'a' }); await ready(); assert.match(await txt('msg'), /ligar quatro/); assert.match(await txt('eng'), /coluna 1 · vence em 1 jogada$/);
  await p.click('#btnTheme'); await load('5524367', { first: 'y', suggest: 'r' }); await ready(); await p.waitForTimeout(1100); await p.screenshot({ path: OUT + '/u3.png' });
  await p.click('#btnFs'); await p.waitForTimeout(300); await p.screenshot({ path: OUT + '/u4.png' });
  assert.deepEqual(p.errs, []);
  // sem Web Workers: plano B na página
  const q = await mk(); await q.addInitScript(() => { window.Worker = function () { throw new Error('x'); }; localStorage.setItem('lig4.atual.v1', JSON.stringify({ moves: [2, 1, 4, 5, 5, 2, 1, 0, 1], notes: [], suggest: 'y', first: 'r', turnMs: 15000, started: true })); });
  await q.goto(url); console.log('sem worker:', await ready(q), 'ms, modo', await q.evaluate(() => __lig4.mode)); assert.deepEqual(q.errs, []);
  const s = await mk({ viewport: { width: 360, height: 640 } }); await s.goto(url); assert(await s.evaluate(() => document.documentElement.scrollWidth <= 360));
  console.log('OK'); await b.close(); srv.close();
});
