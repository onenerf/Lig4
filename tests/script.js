// Script do Firefox em sites de mentira com robô: vários jeitos de desenhar o tabuleiro, as duas cores, e página que proíbe Worker/WebAssembly.
const { chromium } = require('playwright'), fs = require('fs'), http = require('http'), X = require('../docs/engine.js');
const US = fs.readFileSync(__dirname + '/../docs/lig4.user.js', 'utf8'), OUT = process.argv[3] || '/tmp';
const page = (kind, me, texto) => `<!DOCTYPE html><meta name=viewport content="width=device-width"><style>body{margin:0;font:16px sans-serif;background:#4a1010;color:#fff}#b{position:relative;margin:60px auto 0;width:364px;height:312px;background:#1d4ed8}
.c{position:absolute;width:44px;height:44px;border-radius:50%;background:#0f172a}.c.red{background:#ef4444}.c.yel{background:radial-gradient(circle at 30% 30%,#fde047,#eab308)}.d{position:absolute;width:44px;height:44px;border-radius:50%;pointer-events:none;transition:top .3s}</style>
<h3 id=t></h3><p>Vermelhas x Amarelas <i style="display:inline-block;width:20px;height:20px;border-radius:50%;background:red"></i></p><div id=b></div><script src="/g.js?${kind},${me},${texto}"></script>`;
const game = (kind, me, texto) => `const kind='${kind}',me=${me},K=['#ef4444','#eab308'],mv=[],b=document.getElementById('b'),B=()=>Lig4.board(mv);
let cv;if(kind==='canvas'){cv=document.createElement('canvas');cv.width=728;cv.height=624;cv.style.cssText='width:364px;height:312px';b.append(cv)}
function draw(){const s=B(),x=c=>c*52+26,y=r=>(5-r)*52+26;document.getElementById('t').textContent=${texto}?(s.win?'Fim':s.side===me?'Sua vez':'Vez do adversário • aguarde'):'Jogo';
 if(kind==='div'){b.innerHTML='';for(let r=5;r>=0;r--)for(let c=0;c<7;c++){const e=document.createElement('div'),v=s.cell[c*6+r];e.className='c '+(v<0?'':['red','yel'][v]);e.style.left=x(c)-22+'px';e.style.top=y(r)-22+'px';b.append(e)}}
 if(kind==='svg')b.innerHTML='<svg viewBox="0 0 364 312" width=364 height=312><rect width=364 height=312 fill="#1d4ed8"/>'+[...s.cell].map((v,i)=>'<circle r=22 cx='+x(i/6|0)+' cy='+y(i%6)+' fill="'+(v<0?'#111':K[v])+'"/>').join('')+'</svg>';
 if(kind==='solta'){if(!b.children.length)for(let c=0;c<7;c++)for(let r=0;r<6;r++){const e=document.createElement('div');e.className='c';e.style.left=x(c)-22+'px';e.style.top=y(r)-22+'px';b.append(e)}
  while(b.children.length-42<mv.length){const k=b.children.length-42,c=mv[k],r=mv.slice(0,k).filter(q=>q===c).length,e=document.createElement('div');e.className='d';e.style.background=K[k&1];e.style.left=x(c)-22+'px';e.style.top='-60px';b.append(e);e.offsetTop;e.style.top=y(r)-22+'px'}}
 if(cv){const g=cv.getContext('2d');g.fillStyle='#1d4ed8';g.fillRect(0,0,728,624);[...s.cell].forEach((v,i)=>{g.beginPath();g.arc(2*x(i/6|0),2*y(i%6),44,0,7);g.fillStyle=v<0?'#111':K[v];g.fill()})}}
function robo(){const s=B();if(s.win||s.n===42||s.side===me)return;setTimeout(()=>{const s=B(),L=[0,1,2,3,4,5,6].filter(c=>s.h[c]<6),w=L.find(c=>Lig4.winsAt(s,c,s.side)),d=L.find(c=>Lig4.winsAt(s,c,1-s.side));mv.push(w??d??L[Math.random()*L.length|0]);draw()},900)}
b.onclick=e=>{const s=B(),c=Math.floor((e.clientX-b.getBoundingClientRect().left)/52);if(s.win||s.side!==me||s.h[c]>5)return;mv.push(c);draw();robo()};window.J={mv,me};draw();robo();`;
const srv = http.createServer((q, r) => {
  const [p, a] = q.url.split('?'), [kind, me, texto, csp] = (a || '').split(',');
  const h = { 'content-type': p === '/g.js' ? 'text/javascript' : 'text/html; charset=utf-8' }; if (csp) h['content-security-policy'] = "default-src 'self'; style-src 'unsafe-inline'; script-src 'self'; worker-src 'none'";
  r.writeHead(200, h); r.end(p === '/g.js' ? fs.readFileSync(__dirname + '/../docs/engine.js', 'utf8') + '\n' + game(kind, me, texto) : page(kind, me, texto));
});
srv.listen(0, async () => {
  const b = await chromium.launch(), port = srv.address().port; let bad = 0;
  const one = async (kind, me, texto, csp) => {
    const nome = `${kind} ${me ? 'amarelas(2º)' : 'vermelhas(1º)'}${texto ? '' : ' sem-texto'}${csp ? ' CSP' : ''}`, c = await b.newContext({ viewport: { width: 412, height: 700 } }), p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(String(e)));
    try {
      await p.goto(`http://localhost:${port}/?${kind},${me},${texto}${csp ? ',1' : ''}`);
      await p.evaluate(US.replace(/^\(function \(\) \{\n'use strict';/m, `(function () { const S = { 'site:localhost': true }, GM_getValue = (k, d) => k in S ? S[k] : d, GM_setValue = (k, v) => { S[k] = v; }, GM_registerMenuCommand = () => {};`));
      const ui = () => p.evaluate(() => { const s = document.querySelector('lig4-ajuda').shadowRoot, a = [...s.querySelectorAll('svg path')][0]; return { t: s.querySelector('div span + span').textContent, on: a.style.display !== 'none', x: +(s.querySelector('circle').getAttribute('cx') || 0), n: J.mv.length, side: J.mv.length & 1, mv: J.mv.slice() }; });
      if (kind === 'canvas') { await p.evaluate(() => { const s = document.querySelector('lig4-ajuda').shadowRoot; [...s.querySelectorAll('button')].find(e => /Mostrar/.test(e.textContent)).click(); }); await p.mouse.click(50, 0 + await p.evaluate(() => b.getBoundingClientRect().top + 26)); await p.mouse.click(50 + 312, await p.evaluate(() => b.getBoundingClientRect().top + 286)); }
      let worst = 0, errado = 0, cor = null, shot = false;
      for (;;) {
        const s0 = X.board(await p.evaluate(() => J.mv.slice())); if (s0.win || s0.n === 42) { const v = s0.win && 1 - s0.side === me; if (!v && s0.win) bad++; console.log(nome, '→', !s0.win ? 'empate' : v ? 'venceu' : 'PERDEU', s0.n, 'pedras; seta em até', worst, 'ms; cor', cor, errado ? `; seta na vez errada ${errado}x` : '', errs.join()); if (errado || errs.length) bad++; break; }
        if (s0.side !== me) { await p.waitForTimeout(120); const u = await ui(); if (u.on && u.side !== me && s0.n > 2 && u.n === s0.n) { await p.waitForTimeout(800); const v = await ui(); if (v.on && v.n === u.n) errado++; } continue; }
        const t = Date.now(); let u; do { await p.waitForTimeout(80); u = await ui(); } while ((!u.on || /calculando|robô/.test(u.t)) && Date.now() - t < 20000);
        if (!u.on) throw new Error('sem seta: ' + u.t); worst = Math.max(worst, Date.now() - t); await p.waitForTimeout(250); u = await ui();
        const m = /Você: (\w+)/.exec(u.t); if (m) { cor = m[1]; if (cor !== ['vermelhas', 'amarelas'][me]) throw new Error('cor errada: ' + u.t); }
        if (!shot && s0.n > 7) { shot = true; await p.screenshot({ path: `${OUT}/s_${kind}${me}.png` }); }
        await p.mouse.click(u.x, 250);
        await p.waitForFunction(n => J.mv.length > n, u.n, { timeout: 5000 });
      }
    } catch (e) { bad++; console.log(nome, 'FALHOU', e.message.slice(0, 200), errs.join()); }
    await c.close();
  };
  const all = [['div', 0, 1], ['div', 1, 1], ['svg', 1, 0], ['svg', 0, 0], ['solta', 0, 1], ['solta', 1, 0], ['canvas', 1, 1], ['canvas', 0, 0], ['div', 1, 1, 1]];
  const parte = process.argv[2]; if (parte === 'solta') { for (let i = 0; i < 4; i++) await one('solta', i & 1, 1); } else for (const a of parte ? all.filter((_, i) => i % 3 === +parte) : all) await one(...a);
  console.log(bad ? 'FALHOU' : 'OK'); await b.close(); srv.close(); process.exit(bad ? 1 : 0);
});
