// Tela ajustável: em cada tamanho nada pode sair da tela, e o tabuleiro deve ficar o maior possível.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const D = path.join(__dirname, '../docs'), OUT = process.argv[2] || '/tmp';
const srv = http.createServer((q, r) => { const f = path.join(D, q.url === '/' ? 'index.html' : q.url); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript' }[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f)); });
srv.listen(0, async () => {
  const b = await chromium.launch(), p = await b.newPage(); let bad = 0; const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(`http://localhost:${srv.address().port}/`);
  for (const over of [false, true]) {
    await p.evaluate(o => localStorage.setItem('lig4.atual.v1', JSON.stringify({ moves: o ? [0, 1, 0, 1, 0, 1, 0] : [2, 1, 4, 5, 5, 2, 1, 0, 1], notes: [], suggest: 'y', first: 'r', turnMs: 15000, started: true })), over);
    await p.reload();
    for (const [w, h] of [[412, 860], [412, 780], [360, 640], [412, 560], [412, 430], [412, 330], [412, 220], [320, 480], [860, 412], [600, 330], [800, 1200], [1280, 720]]) {
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150);
      const r = await p.evaluate(() => { const out = []; for (const e of document.querySelectorAll('#app button, #app .clock, #app .mini, #boardWrap, .info, #endMsg')) { const q = e.getBoundingClientRect(); if (q.width && (q.left < -1 || q.top < -1 || q.right > innerWidth + 1 || q.bottom > innerHeight + 1)) out.push(e.id || e.className); } const B = document.getElementById('boardWrap').getBoundingClientRect(); for (const id of ['top', 'bottom']) { const q = document.getElementById(id).getBoundingClientRect(); if (q.height && q.left < B.right - 1 && q.right > B.left + 1 && q.top < B.bottom - 1 && q.bottom > B.top + 1) out.push('sobrepõe ' + id); } for (const e of document.querySelectorAll('.clock, .bar button')) if (e.offsetWidth && e.scrollWidth > e.clientWidth + 1) out.push('texto ' + e.id); return { c: document.documentElement.className, bs: Math.round(B.width), out }; });
      if (r.out.length) bad++; console.log(`${w}x${h}${over ? ' fim' : ''}`, r.c, 'tabuleiro', r.bs, r.out.join(', '));
      await p.screenshot({ path: `${OUT}/t${over ? 'f' : ''}_${w}x${h}.png` });
    }
  }
  await p.setViewportSize({ width: 412, height: 330 }); await p.click('#btnNewFs').catch(() => bad++); await p.screenshot({ path: OUT + '/t_modal.png' }); await p.click('#btnStart').catch(() => bad++);
  await p.click('[data-c="3"]'); if (await p.evaluate(() => __lig4.st.moves.length) !== 1) bad++;
  console.log(bad || errs.length ? 'FALHOU ' + errs : 'OK'); await b.close(); srv.close();
});
