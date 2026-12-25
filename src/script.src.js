// ==UserScript==
// @name         Lig 4 — sugestão na tela
// @namespace    https://github.com/onenerf/Lig4
// @version      1.0
// @description  Lê o tabuleiro de Lig 4 da página e mostra a melhor coluna. Para partidas contra robô, sem dinheiro.
// @match        *://*/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @run-at       document-idle
// @downloadURL  https://raw.githubusercontent.com/onenerf/Lig4/main/docs/lig4.user.js
// @updateURL    https://raw.githubusercontent.com/onenerf/Lig4/main/docs/lig4.user.js
// ==/UserScript==
/* Só funciona nos sites em que você ligar (menu da extensão → "Lig 4: ligar/desligar neste site").
   Não joga por você, não envia nada para a internet: só lê o tabuleiro e desenha a seta. */
(function () {
'use strict';
const HOST = location.hostname || 'arquivo', KON = 'site:' + HOST, KCAL = 'cal:' + HOST, KME = 'eu:' + HOST;
const get = (k, d) => { try { return GM_getValue(k, d); } catch (e) { return d; } }, put = (k, v) => { try { GM_setValue(k, v); } catch (e) {} };
const TOP = (() => { try { return window.top === window; } catch (e) { return false; } })();
GM_registerMenuCommand('Lig 4: ligar/desligar neste site' + (TOP ? '' : ' (quadro ' + HOST + ')'), () => { const on = !get(KON, false); put(KON, on); if (on) start(); else stop(); });

function MOTOR(self) {
/*__MOTOR__*/
self.motorJS = motorJS;
return self.Lig4;
}
const LIVRO = '__LIVRO__';
const X = MOTOR({});
const ORDER = [3, 2, 4, 1, 5, 0, 6], NAME = { r: 'vermelhas', y: 'amarelas' }, HEX = { r: '#e23b32', y: '#ffc61a' }, EDGE = { r: '#7d1510', y: '#7a5800' };

// ---------- cores ----------
function kind(r, g, b) { // 'r' vermelha, 'y' amarela, null outra
  const M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m; if (M < 100 || d / M < .5) return null;
  let h = M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60;
  return h >= 335 || h < 24 ? 'r' : h >= 32 && h <= 68 ? 'y' : null;
}
function kindCss(s) { // primeira cor reconhecida num texto de CSS (cor, gradiente)
  for (const m of (s || '').matchAll(/rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?/g)) {
    if (m[4] !== undefined && +m[4] / (m[5] ? 100 : 1) < .5) continue;
    const k = kind(+m[1], +m[2], +m[3]); if (k) return k;
  }
  return null;
}
const tmp = document.createElement('canvas'); tmp.width = tmp.height = 24; const tctx = tmp.getContext('2d', { willReadFrequently: true });
function vote(data) { let r = 0, y = 0, n = 0; for (let i = 0; i < data.length; i += 4) { if (data[i + 3] < 128) continue; n++; const k = kind(data[i], data[i + 1], data[i + 2]); if (k === 'r') r++; else if (k === 'y') y++; } return Math.max(r, y) > n * .4 && n > 4 ? (r > y ? 'r' : 'y') : null; }
const imgMemo = new Map();
function kindImg(e) {
  const src = e.currentSrc || e.src || (e.href && e.href.baseVal) || '';
  if (imgMemo.has(src)) return imgMemo.get(src);
  if (e.tagName === 'IMG' && !e.complete) return null;
  let k = null; try { tctx.clearRect(0, 0, 24, 24); tctx.drawImage(e, 0, 0, 24, 24); k = vote(tctx.getImageData(4, 4, 16, 16).data); } catch (x) {}
  k = k || kindName(src.slice(0, 300)); imgMemo.set(src, k); return k;
}
function kindName(s) { const r = /(^|[^a-z])(red|vermelh[ao]s?)([^a-z]|$)/i.test(s), y = /(^|[^a-z])(yellow|amarel[ao]s?)([^a-z]|$)/i.test(s); return r === y ? null : r ? 'r' : 'y'; }
function kindEl(e) {
  const c = getComputedStyle(e); if (c.visibility === 'hidden' || +c.opacity < .5) return null;
  if (e instanceof SVGElement) {
    if (e.tagName === 'image') return kindImg(e);
    if (!/^(circle|ellipse|path|rect|polygon|use)$/.test(e.tagName)) return null;
    const g = /url\("?#([^")]+)/.exec(c.fill); if (g) { const d = document.getElementById(g[1]); for (const s of d ? d.querySelectorAll('stop') : []) { const k = kindCss(getComputedStyle(s).stopColor); if (k) return k; } return null; }
    return +c.fillOpacity < .5 ? null : kindCss(c.fill);
  }
  if (e.tagName === 'IMG') return kindImg(e);
  const own = kindCss(c.backgroundColor) || kindCss(c.backgroundImage) || kindName(c.backgroundImage); if (own) return own;
  for (const p of ['::before', '::after']) { const q = getComputedStyle(e, p); if (q.content && q.content !== 'none' && q.content !== 'normal') { const k = kindCss(q.backgroundColor) || kindCss(q.backgroundImage); if (k) return k; } }
  const t = (e.childElementCount === 0 && e.textContent || '').trim(); if (/^(🔴|🟥)$/u.test(t)) return 'r'; if (/^(🟡|🟨)$/u.test(t)) return 'y';
  return kindName([e.className, e.dataset.color, e.dataset.player, e.getAttribute('aria-label')].join(' ').replace(/[-_]/g, ' '));
}

// ---------- achar o tabuleiro: 7 colunas x 6 linhas de casas iguais ----------
let host = null; // elemento da nossa interface
function uniq(v) { const o = []; for (const x of v.sort((a, b) => a - b)) if (!o.length || x - o[o.length - 1] > 4) o.push(x); return o; }
function run(v, n, last) { // n valores igualmente espaçados
  const L = []; for (let i = 0; i + n <= v.length; i++) { const s = v.slice(i, i + n), p = (s[n - 1] - s[0]) / (n - 1); if (s.every((x, k) => Math.abs(x - s[0] - k * p) < p * .08 + 1.5)) L.push(s); } return last ? L.pop() : L[0];
}
let grid = null; // { xs, ys, root, a, b } — a e b: casas do canto, para acompanhar rolagem e mudança de tamanho
function findGrid() {
  const groups = new Map(); let n = 0;
  for (const e of document.body.querySelectorAll('*')) {
    if (e === host || ++n > 8000) continue;
    const q = e.getBoundingClientRect(); if (q.width < 14 || q.width > 220 || q.height < 14 || q.width / q.height > 1.45 || q.height / q.width > 1.45) continue;
    const k = Math.round(q.width / 3); for (const j of [k, k + 1]) { if (!groups.has(j)) groups.set(j, []); groups.get(j).push([q.left + q.width / 2, q.top + q.height / 2, e, q.width]); }
  }
  for (const [, L] of [...groups].sort((a, b) => b[0] - a[0])) {
    if (L.length < 42) continue;
    const xs = run(uniq(L.map(p => p[0])), 7), ys = run(uniq(L.map(p => p[1])), 6, true); if (!xs || !ys) continue;
    const px = xs[1] - xs[0], py = ys[1] - ys[0]; if (px / py > 1.4 || py / px > 1.4 || L[0][3] < px * .45) continue;
    const at = (c, r) => (L.find(p => Math.abs(p[0] - xs[c]) < 5 && Math.abs(p[1] - ys[r]) < 5) || [])[2];
    let ok = true; for (let c = 0; c < 7 && ok; c++) for (let r = 0; r < 6 && ok; r++) ok = !!at(c, r);
    if (!ok) continue;
    const a = at(0, 0), b = at(6, 5); let root = a; while (root && !root.contains(b)) root = root.parentElement;
    return { xs, ys, root: root || document.body, a, b };
  }
  return null;
}
const mid = e => { const q = e.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2, q.width]; };
const span = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));
function locate() {
  const cal = get(KCAL, null);
  if (cal) { let e = null; try { e = document.querySelector(cal.path); } catch (x) {} if (!e) return null; const q = e.getBoundingClientRect(); if (q.width < 50) return null; return { xs: span(q.left + cal.x0 * q.width, q.left + cal.x1 * q.width, 7), ys: span(q.top + cal.y0 * q.height, q.top + cal.y1 * q.height, 6), root: e }; }
  if (grid && grid.a.isConnected && grid.b.isConnected) {
    const [x0, y0, w] = mid(grid.a), [x1, y1] = mid(grid.b);
    if (w > 10 && x1 > x0 && y1 > y0) { grid.xs = span(x0, x1, 7); grid.ys = span(y0, y1, 6); return grid; }
  }
  return grid = findGrid();
}

// ---------- ler as pedras: devolve 42 casas ('r', 'y' ou null), coluna*6 + linha de baixo para cima ----------
let canvasFail = false;
function read(g) {
  const px = g.xs[1] - g.xs[0], cell = Array(42).fill(null); canvasFail = false;
  const els = [g.root, ...g.root.querySelectorAll('*')]; // na ordem do desenho: o último por cima
  for (const e of els.length > 6000 ? els.slice(0, 6000) : els) {
    if (e === host || (e instanceof SVGElement && e.closest('defs,clipPath,mask'))) continue;
    const q = e.getBoundingClientRect(); if (!q.width || !q.height) continue;
    if (e.tagName === 'CANVAS' && q.width > px * 1.5) {
      let ctx = null; try { ctx = e.getContext('2d'); } catch (x) {} if (!ctx) { canvasFail = true; continue; }
      const kx = e.width / q.width, ky = e.height / q.height, s = Math.max(6, Math.round(px * .5 * kx));
      try { for (let c = 0; c < 7; c++) for (let r = 0; r < 6; r++) { const k = vote(ctx.getImageData(Math.round((g.xs[c] - q.left) * kx - s / 2), Math.round((g.ys[5 - r] - q.top) * ky - s / 2), s, s).data); if (k) cell[c * 6 + r] = k; } } catch (x) { canvasFail = true; }
      continue;
    }
    if (q.width > px * 1.35 || q.height > px * 1.5 || q.width < px * .4) continue;
    const x = q.left + q.width / 2, y = q.top + q.height / 2;
    const c = Math.round((x - g.xs[0]) / px), r = 5 - Math.round((y - g.ys[0]) / (g.ys[1] - g.ys[0]));
    if (c < 0 || c > 6 || r < 0 || r > 5 || Math.abs(x - g.xs[c]) > px * .2 || Math.abs(y - g.ys[5 - r]) > px * .2) continue;
    const k = kindEl(e); if (k) cell[c * 6 + r] = k;
  }
  return cell;
}
function valid(cell) { // sem pedra flutuando e com as quantidades certas
  let r = 0, y = 0;
  for (let c = 0; c < 7; c++) { let gap = false; for (let i = 0; i < 6; i++) { const v = cell[c * 6 + i]; if (!v) gap = true; else { if (gap) return null; if (v === 'r') r++; else y++; } } }
  return Math.abs(r - y) > 1 ? null : { r, y, n: r + y };
}

// ---------- de quem é a vez e qual é a minha cor ----------
const st = { on: false, key: '', cell: null, cnt: null, first: null, me: null, tap: null, cue: null, cueN: 0, turn: null, arrow: -1, text: '', timer: 0, last: '', open: false };
const other = c => c === 'r' ? 'y' : 'r';
function pageCue() { // o que o site escreve: 'eu', 'ele' ou null
  const t = (document.body.innerText || '').slice(0, 20000);
  const eu = /\b(é )?(a )?sua vez\b|\byour turn\b|\bvocê joga\b/i.test(t), ele = /\bvez d[oae] (advers|rob|oponente|computador|bot\b|máquina)|\baguarde\b|opponent'?s turn|\b(robô|adversário|computador) (está )?(pensando|jogando)/i.test(t);
  return eu === ele ? null : eu ? 'eu' : 'ele';
}
function newBoard(cell, cnt) {
  const old = st.cell, oldCnt = st.cnt;
  if (!old || cnt.n < oldCnt.n) { st.first = null; st.me = null; } // começou outra partida
  else if (st.tap && Date.now() - st.tap.t < 6000 && (st.tap.turn || st.tap.empty)) { // a pedra caiu na coluna que toquei: é a minha cor
    const nova = [0, 1, 2, 3, 4, 5].map(r => st.tap.c * 6 + r).filter(i => !old[i] && cell[i]).map(i => cell[i]);
    if (nova.length === 1 && (st.tap.empty || nova[0] === st.tap.turn)) { st.me = nova[0]; st.tap = null; } // duas de uma vez: não dá para saber qual é a minha
  }
  if (cnt.r !== cnt.y) st.first = cnt.r > cnt.y ? 'r' : 'y';
  st.cell = cell; st.cnt = cnt; st.cueN = 0;
}
function whoseTurn() {
  const { r, y, n } = st.cnt, me = get(KME, 'auto') !== 'auto' ? get(KME) : st.me;
  if (r !== y) return r < y ? 'r' : 'y';
  if (st.first) return st.first;
  if (me) return st.cue === 'ele' ? other(me) : me;
  return n === 0 ? 'r' : null; // tabuleiro vazio: a melhor coluna é a mesma para as duas cores
}
function winner(cell) {
  for (let c = 0; c < 7; c++) for (let r = 0; r < 6; r++) { const v = cell[c * 6 + r]; if (v) for (const [a, b] of [[1, 0], [0, 1], [1, 1], [1, -1]]) { let k = 1; while (k < 4 && c + a * k < 7 && r + b * k < 6 && r + b * k >= 0 && cell[(c + a * k) * 6 + r + b * k] === v) k++; if (k === 4) return v; } }
  return null;
}

// ---------- motor: Web Workers; se a página não deixar, calcula em fatias curtas na própria página ----------
let pool = null, seq = 0, inline = false;
const wait = new Map();
function engine() {
  if (pool) return;
  if (!inline) try {
    const url = URL.createObjectURL(new Blob([`(${MOTOR})(self)`], { type: 'text/javascript' }));
    pool = Array.from({ length: Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1)) }, () => {
      const w = new Worker(url), o = { w, busy: false };
      const fail = () => { if (inline) return; inline = true; drop(); if (st.on) think(); };
      w.onerror = e => { e.preventDefault(); fail(); };
      w.onmessage = e => { const m = e.data; if (m.type === 'fail') fail(); else if (m.type !== 'ready') { o.busy = false; const f = wait.get(m.id); wait.delete(m.id); if (f) f(m.type === 'quick' ? m.q : m.score); } };
      w.postMessage({ cmd: 'init', livro: LIVRO }); return o;
    });
    return;
  } catch (e) { inline = true; }
  const s = X.createSolver(LIVRO);
  pool = [{ busy: false, local: s, w: { terminate() { s.then(x => x.cancel()); }, postMessage() {} } }];
}
function drop() { if (pool) pool.forEach(o => o.w.terminate()); pool = null; wait.clear(); }
function ask(o, m) {
  o.busy = true; const id = ++seq;
  if (o.local) return o.local.then(async s => { await new Promise(r => setTimeout(r, 30)); const v = m.cmd === 'quick' ? s.quick(m.pos, m.ms) : await s.solve(m.pos, m.weak, 4e6); o.busy = false; return v === null ? new Promise(() => {}) : m.cmd === 'quick' ? v : v.score; });
  return new Promise(r => { wait.set(id, r); o.w.postMessage({ ...m, id }); });
}
const mem = new Map();
function pos(cell, turn) { // no formato do motor: 0 = turn, 1 = o outro
  const b = { cell: new Int8Array(42).fill(-1), h: Array(7).fill(0), side: 0, n: 0 };
  for (let c = 0; c < 7; c++) for (let r = 0; r < 6; r++) { const v = cell[c * 6 + r]; if (v) { b.cell[c * 6 + r] = v === turn ? 0 : 1; b.h[c]++; b.n++; } }
  return b;
}
const after = (b, c) => { const d = { cell: b.cell.slice(), h: b.h.slice(), side: 1, n: b.n + 1 }; d.cell[c * 6 + d.h[c]++] = 0; return d; };
let job = 0;
async function think() {
  const id = ++job, turn = st.turn;
  if (pool && pool.some(o => o.busy)) drop(); // a conta anterior não serve mais
  engine();
  const b = pos(st.cell, turn), legal = ORDER.filter(c => b.h[c] < 6), cls = {}, ex = {};
  let quick = null, alive = () => id === job && st.on;
  const show = () => {
    if (!alive()) return;
    let v, txt; const known = legal.every(c => c in cls), win = legal.filter(c => cls[c] === 1);
    if (!known && !win.length) { if (!quick) return; const live = legal.filter(c => cls[c] !== -1), m = Math.max(...live.map(c => quick.scores[c])); v = live.filter(c => quick.scores[c] === m); txt = 'provisória…'; }
    else { const m = Math.max(...legal.map(c => c in cls ? cls[c] : -2)); v = legal.filter(c => cls[c] === m); const e = v.filter(c => c in ex); if (e.length) { const q = Math.max(...e.map(c => ex[c])); v = e.filter(c => ex[c] === q); } txt = m === 0 ? 'empate' : (m > 0 ? 'vence' : 'perde') + (v[0] in ex ? ' em ' + X.movesToWin(ex[v[0]], b.n) : ''); }
    st.arrow = v.includes(st.arrow) ? st.arrow : v[0]; st.text = `coluna ${st.arrow + 1} · ${txt}`; paint();
  };
  const w = legal.find(c => X.winsAt(b, c, 0));
  if (w !== undefined) { cls[w] = 1; ex[w] = (43 - b.n) >> 1; for (const c of legal) if (!(c in cls)) cls[c] = -1; show(); return; }
  const runAll = (cols, weak, into) => new Promise(done => {
    const todo = cols.slice(); let left = 0;
    const next = () => {
      if (!alive()) return;
      for (const o of pool || []) {
        if (o.busy) continue; const c = todo.shift(); if (c === undefined) break;
        const d = after(b, c), k = X.key(d), hit = mem.get(k); if (d.n === 42 || hit !== undefined) { const s = d.n === 42 ? 0 : hit; into[c] = weak ? -Math.sign(s) : -s; show(); next(); return; }
        left++; ask(o, { cmd: 'solve', pos: X.bits(d), weak }).then(s => { left--; if (!alive()) return; if (!weak || s === 0) mem.set(k, s); into[c] = -s; show(); next(); });
      }
      if (!left && !todo.length) done();
    };
    next();
  });
  if (b.n > 7) { const o = pool[0]; quick = await ask(o, { cmd: 'quick', pos: X.bits(b), ms: 250 }); if (!alive()) return; show(); }
  await runAll(legal, true, cls);
  const m = Math.max(...legal.map(c => cls[c]));
  if (m !== 0) await runAll(legal.filter(c => cls[c] === m), false, ex);
}

// ---------- laço principal ----------
let ticks = 0;
function tick() {
  if (!st.on) return;
  ticks++;
  const g = (grid || get(KCAL, null) || ticks % 4 === 1) ? locate() : null; st.g = g;
  if (!g) { if (st.cell) { st.cell = null; st.key = st.last = ''; job++; } st.arrow = -1; st.text = 'procurando o tabuleiro…'; paint(); return; }
  const cell = read(g), key = cell.map(v => v || '.').join(''), cnt = valid(cell);
  if (key !== st.last || !cnt) { st.last = key; if (!cnt) { st.text = canvasFail ? 'este jogo não deixa ler o desenho' : 'lendo…'; st.arrow = -1; } paint(); return; } // espera a pedra parar de cair
  let changed = key !== st.key;
  if (changed) { newBoard(cell, cnt); st.key = key; }
  // o texto da página confirma a minha cor (duas leituras iguais, com o tabuleiro parado)
  if (ticks % 2 === 0) {
    const cue = pageCue(); st.cueN = cue && cue === st.cue ? st.cueN + 1 : 0; st.cue = cue;
    const t = cnt.r !== cnt.y ? (cnt.r < cnt.y ? 'r' : 'y') : st.first, m = t && cue && (cue === 'eu' ? t : other(t));
    // o texto costuma mudar antes de a pedra terminar de cair: só vale se durar, e mais ainda para trocar uma cor já conhecida
    if (m && m !== st.me && st.cueN >= (st.me ? 4 : 2)) st.me = m;
  }
  const turn = whoseTurn(), man = get(KME, 'auto'), me = man === 'auto' ? st.me : man, w = winner(cell);
  if (w || cnt.n === 42) { job++; st.turn = null; st.arrow = -1; st.text = w ? `as ${NAME[w]} venceram` : 'empate'; paint(); return; }
  const mine = turn && (!me || turn === me) && !(cnt.n === 0 && st.cue === 'ele');
  if (!mine) { if (st.turn) job++; st.turn = null; st.arrow = -1; st.text = turn ? 'vez do robô' : 'escolha sua cor (toque aqui)'; }
  else if (changed || st.turn !== turn) { st.turn = turn; st.arrow = -1; st.text = 'calculando…'; think(); }
  paint();
}
function onTap(e) { // guarda a coluna em que toquei
  if (!st.g || !st.cnt || e.composedPath().includes(host)) return;
  const { xs, ys } = st.g, p = xs[1] - xs[0]; if (e.clientX < xs[0] - p / 2 || e.clientX > xs[6] + p / 2 || e.clientY < ys[0] - p * 2 || e.clientY > ys[5] + p) return;
  st.tap = { c: Math.round((e.clientX - xs[0]) / p), t: Date.now(), turn: whoseTurn() };
  if (st.cnt.n === 0) st.tap.turn = null, st.tap.empty = true;
}

// ---------- interface ----------
let ui = null;
function build() {
  host = document.createElement('lig4-ajuda'); host.style.cssText = 'all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483647';
  const sh = host.attachShadow({ mode: 'open' }), el = (tag, css, par) => { const e = document.createElement(tag); e.style.cssText = css; (par || sh).appendChild(e); return e; };
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'); svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'; sh.appendChild(svg);
  const mk = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); svg.appendChild(e); return e; };
  const ring = mk('circle', { fill: 'none', 'stroke-dasharray': '10 6' }), ring0 = mk('circle', { fill: 'none' }), arrow = mk('path', { 'stroke-linejoin': 'round' }); svg.insertBefore(ring0, ring);
  const box = el('div', 'position:absolute;right:8px;bottom:8px;max-width:calc(100vw - 16px);pointer-events:auto;font:600 14px/1.3 system-ui,sans-serif;color:#fff;background:#1d1f23f2;border:1px solid #555;border-radius:12px;overflow:hidden');
  const pill = el('div', 'padding:10px 12px;display:flex;gap:8px;align-items:center;cursor:pointer', box); pill.setAttribute('role', 'button');
  const dot = el('span', 'width:14px;height:14px;border-radius:50%;flex:none;border:1px solid #888', pill), txt = el('span', '', pill);
  const menu = el('div', 'display:none;padding:0 8px 8px;flex-direction:column;gap:6px;width:250px;max-width:100%;box-sizing:border-box', box);
  const btn = (t, f, par) => { const b = el('button', 'font:600 14px system-ui,sans-serif;color:#fff;background:#3a3e45;border:1px solid #666;border-radius:8px;min-height:44px;padding:0 8px;flex:1', par || menu); b.textContent = t; b.onclick = f; return b; };
  const lab = el('div', 'font-weight:400;font-size:13px;color:#bbb', menu); lab.textContent = 'Minha cor';
  const row = el('div', 'display:flex;gap:6px', menu), cor = {};
  for (const [v, t] of [['auto', 'Auto'], ['r', 'Verm.'], ['y', 'Amar.']]) cor[v] = btn(t, () => { put(KME, v); st.turn = null; mark(); tick(); }, row);
  const mark = () => { for (const v in cor) cor[v].style.background = get(KME, 'auto') === v ? '#1e88e5' : '#3a3e45'; };
  btn('Mostrar onde está o tabuleiro', calibrate); const auto = btn('Voltar a procurar sozinho', () => { put(KCAL, null); grid = null; st.key = ''; tick(); });
  btn('Copiar estrutura (para o Claude)', copyStruct); btn('Desligar neste site', () => { put(KON, false); stop(); });
  const out = el('textarea', 'display:none;width:100%;height:120px;box-sizing:border-box;font:11px monospace', menu); out.readOnly = true;
  pill.onclick = () => { st.open = !st.open; menu.style.display = st.open ? 'flex' : 'none'; mark(); };
  document.documentElement.appendChild(host); ui = { sh, el, box, dot, txt, ring, ring0, arrow, out, auto };
}
function paint() {
  if (!ui) return;
  if (!host.isConnected) document.documentElement.appendChild(host);
  const g = st.g, man = get(KME, 'auto'), me = man === 'auto' ? st.me : man;
  ui.box.style.display = TOP || g ? '' : 'none'; ui.auto.style.display = get(KCAL, null) ? '' : 'none';
  ui.dot.style.background = me ? HEX[me] : '#555'; ui.txt.textContent = (me ? 'Você: ' + NAME[me] + ' · ' : '') + st.text;
  const on = g && st.arrow >= 0 && st.cell; for (const e of [ui.ring, ui.ring0, ui.arrow]) e.style.display = on ? '' : 'none';
  if (!on) return;
  const c = st.arrow, x = g.xs[c], p = g.xs[1] - g.xs[0], h = st.cell.slice(c * 6, c * 6 + 6).filter(Boolean).length, y = g.ys[5 - h], k = st.cnt.n === 0 && !me ? 'y' : st.turn || 'y';
  for (const [e, w, col] of [[ui.ring0, p * .15, '#000'], [ui.ring, p * .09, HEX[k]]]) { e.setAttribute('cx', x); e.setAttribute('cy', y); e.setAttribute('r', p * .33); e.setAttribute('stroke', col); e.setAttribute('stroke-width', w); }
  const s = p * .3, b = Math.max(g.ys[0] - p * .5, s * 2);
  ui.arrow.setAttribute('d', `M${x - s * .4} ${b - s * 2}H${x + s * .4}V${b - s}H${x + s}L${x} ${b}L${x - s} ${b - s}H${x - s * .4}Z`); ui.arrow.setAttribute('fill', HEX[k]); ui.arrow.setAttribute('stroke', EDGE[k]); ui.arrow.setAttribute('stroke-width', 2);
}
function cssPath(e) { const p = []; for (; e && e !== document.documentElement; e = e.parentElement) { if (e.id && !/\d{3,}/.test(e.id)) { p.unshift('#' + CSS.escape(e.id)); return p.join('>'); } if (e === document.body) { p.unshift('body'); break; } p.unshift(`${CSS.escape(e.tagName.toLowerCase())}:nth-child(${[...e.parentElement.children].indexOf(e) + 1})`); } return p.join('>'); }
function calibrate() { // dois toques: centro da casa de cima à esquerda e da casa de baixo à direita
  const cover = ui.el('div', 'position:absolute;inset:0;pointer-events:auto;background:#0004;touch-action:none'), tip = ui.el('div', 'position:absolute;left:8px;right:8px;top:8px;padding:12px;border-radius:10px;background:#1d1f23;color:#fff;font:600 16px/1.3 system-ui,sans-serif;pointer-events:none;text-align:center', cover);
  const say = ['1 de 2: toque no meio da casa de CIMA, à ESQUERDA', '2 de 2: toque no meio da casa de BAIXO, à DIREITA'], pts = []; tip.textContent = say[0]; ui.box.style.visibility = 'hidden';
  cover.onclick = e => {
    e.stopPropagation(); pts.push([e.clientX, e.clientY]); if (pts.length < 2) { tip.textContent = say[1]; return; }
    cover.remove(); ui.box.style.visibility = '';
    const [[x0, y0], [x1, y1]] = pts; if (x1 - x0 < 60 || y1 - y0 < 50) { st.text = 'toques muito próximos; tente de novo'; paint(); return; }
    host.style.display = 'none'; const L = document.elementsFromPoint((x0 + x1) / 2, (y0 + y1) / 2); host.style.display = '';
    const e2 = L.find(v => { const q = v.getBoundingClientRect(); return q.left <= x0 && q.right >= x1 && q.top <= y0 && q.bottom >= y1; }) || document.body, q = e2.getBoundingClientRect();
    put(KCAL, { path: cssPath(e2), x0: (x0 - q.left) / q.width, x1: (x1 - q.left) / q.width, y0: (y0 - q.top) / q.height, y1: (y1 - q.top) / q.height }); st.key = ''; st.cell = null; tick();
  };
}
function copyStruct() { // só o desenho do tabuleiro: nomes de elementos, classes, cores e tamanhos; nenhum texto da página
  const g = st.g, root = g ? g.root : document.body, L = [`v1 ${innerWidth}x${innerHeight} achou:${!!g} cal:${!!get(KCAL, null)} canvasFail:${canvasFail} leitura:${st.last}`]; let n = 0;
  (function walk(e, d) {
    if (n++ > 260 || e === host || /^(SCRIPT|STYLE|INPUT|TEXTAREA|NOSCRIPT)$/.test(e.tagName)) return;
    const q = e.getBoundingClientRect(), c = getComputedStyle(e), bg = c.backgroundColor !== 'rgba(0, 0, 0, 0)' ? c.backgroundColor : '', bi = c.backgroundImage !== 'none' ? c.backgroundImage.replace(/url\([^)]*\)/g, 'url()').slice(0, 80) : '';
    if (q.width && q.height) L.push(' '.repeat(d) + e.tagName.toLowerCase() + '.' + String(e.getAttribute('class') || '').slice(0, 90) + ` ${Math.round(q.left)},${Math.round(q.top)} ${Math.round(q.width)}x${Math.round(q.height)} ${bg}${bi}${e instanceof SVGElement ? ' fill:' + c.fill : ''}`);
    for (const k of e.children) walk(k, Math.min(d + 1, 12));
  })(root, 0);
  const o = ui.out; o.style.display = 'block'; o.value = L.join('\n'); o.focus(); o.select();
  const ok = () => { st.text = 'copiado: cole na conversa'; paint(); }; try { if (document.execCommand('copy')) ok(); else navigator.clipboard.writeText(o.value).then(ok, () => {}); } catch (e) {}
}
const redraw = () => { if (st.on && st.g) { st.g = locate(); paint(); } };
function start() {
  if (st.on) return; st.on = true; st.text = 'procurando o tabuleiro…'; if (!ui) build(); host.style.display = '';
  addEventListener('pointerdown', onTap, true); addEventListener('scroll', redraw, true); addEventListener('resize', redraw);
  st.timer = setInterval(tick, 300); tick();
}
function stop() {
  st.on = false; job++; clearInterval(st.timer); drop(); if (host) host.style.display = 'none'; st.key = st.last = ''; st.cell = null;
  removeEventListener('pointerdown', onTap, true); removeEventListener('scroll', redraw, true); removeEventListener('resize', redraw);
}
if (get(KON, false)) start();
})();
