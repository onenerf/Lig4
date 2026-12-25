{
'use strict';
const X = window.Lig4, $ = id => document.getElementById(id);
const NAME = { r: 'vermelhas', y: 'amarelas' }, CAP = { r: 'Vermelhas', y: 'Amarelas' };
const ORDER = [3, 2, 4, 1, 5, 0, 6];

// ---------- preferências ----------
const prefs = (() => { try { return JSON.parse(localStorage.getItem('lig4.prefs') || '{}') || {}; } catch (e) { return {}; } })();
function savePrefs() { try { localStorage.setItem('lig4.prefs', JSON.stringify(prefs)); } catch (e) {} }
if (prefs.dark === undefined) { const t = document.documentElement.getAttribute('data-theme'); if (t) prefs.dark = t === 'dark'; else { try { prefs.dark = matchMedia('(prefers-color-scheme: dark)').matches; } catch (e) { prefs.dark = false; } } }
if (prefs.evals === undefined) prefs.evals = true;
document.documentElement.classList.toggle('dark', !!prefs.dark);

// ---------- estado ----------
const st = {
  started: false, moves: [], notes: [], suggest: prefs.suggest || 'y', first: prefs.first || 'r', turnMs: (prefs.turnS || 15) * 1000,
  over: null, gameId: Date.now(), turnStart: 0, clockZero: false, arrow: -1, pulse: false, drop: false,
};
let B = X.board([]);
const colorOf = side => (side === 0) === (st.first === 'r') ? 'r' : 'y'; // lado 0 = quem começou
const turn = () => colorOf(B.side);
const suggests = () => st.suggest === 'a' || st.suggest === turn();

// ---------- memória: posições já resolvidas (fica no aparelho) ----------
const MEM_KEY = 'lig4.memoria.v1', MEM_MAX = 20000, mem = new Map();
(() => { try { const a = JSON.parse(localStorage.getItem(MEM_KEY) || '[]'); for (let i = 0; i + 1 < a.length; i += 2) mem.set(a[i], a[i + 1]); } catch (e) {} })();
let memT = 0;
function memAdd(k, s) {
  if (mem.has(k)) return;
  mem.set(k, s); $('memv').textContent = mem.size;
  clearTimeout(memT);
  memT = setTimeout(() => {
    while (mem.size > MEM_MAX) mem.delete(mem.keys().next().value);
    try { const a = []; mem.forEach((v, q) => a.push(q, v)); localStorage.setItem(MEM_KEY, JSON.stringify(a)); } catch (e) {}
  }, 800);
}

// ---------- motor: cada Web Worker resolve uma coluna por vez; plano B na própria página ----------
const QUICK_MS = 250;
const NW = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
let pool = null, mode = 'worker', workerUrl = 'engine.js', triedBlob = false;
let job = null, jobId = 0; // cálculo da posição atual
function makeWorker() {
  const w = { busy: false, ready: false, col: -1, t: 0 };
  w.p = new Worker(workerUrl);
  w.p.onmessage = ev => onWorker(w, ev.data);
  w.p.onerror = ev => { try { ev.preventDefault(); } catch (e) {} workerFailed(); };
  w.p.postMessage({ cmd: 'init', livro: window.LIVRO || '' });
  return w;
}
function pageWorker() { // mesmo formato, sem Web Worker (calcula em fatias curtas)
  const w = { busy: false, ready: false, col: -1, t: 0 };
  let s = null;
  X.createSolver(window.LIVRO || '').then(x => { s = x; onWorker(w, { type: 'ready' }); }, () => onWorker(w, { type: 'fail' }));
  w.p = { terminate() { if (s) s.cancel(); }, postMessage(m) { if (m.cmd === 'cancel') s.cancel(); else if (m.cmd === 'quick') setTimeout(() => onWorker(w, { type: 'quick', id: m.id, q: s.quick(m.pos, m.ms) })); else s.solve(m.pos, m.weak).then(r => { if (r) onWorker(w, { type: 'result', id: m.id, task: m.task, score: r.score, nodes: r.nodes }); }); } };
  return w;
}
function ensurePool() {
  if (pool || mode === 'falhou') return;
  if (mode === 'pagina') { pool = [pageWorker()]; return; }
  try { pool = Array.from({ length: NW }, makeWorker); } catch (e) { workerFailed(); }
}
function workerFailed() {
  if (pool) pool.forEach(w => w.p.terminate());
  pool = null;
  if (mode !== 'worker') { mode = 'falhou'; $('calc').textContent = 'este navegador não conseguiu iniciar o motor.'; return; }
  if (!triedBlob) {
    triedBlob = true;
    fetch('engine.js').then(r => r.text()).then(t => { workerUrl = URL.createObjectURL(new Blob([t], { type: 'text/javascript' })); }, () => { mode = 'pagina'; })
      .then(() => { ensurePool(); pump(); });
    return;
  }
  mode = 'pagina'; ensurePool(); pump();
}
function onWorker(w, m) {
  if (!pool || !pool.includes(w)) return;
  if (m.type === 'fail') { workerFailed(); return; }
  if (m.type === 'ready') { w.ready = true; pump(); return; }
  if (m.id === w.id) w.busy = false;
  if (m.type === 'quick') { if (job && m.id === job.id) { job.quick = m.q; show(); } pump(); return; }
  if (job && m.id === job.id) { job.nodes += m.nodes; m.task.run = false; settle(m.task, m.score); advance(); }
  pump();
}
function stopJob() {
  job = null; if (!pool) return;
  for (let i = 0; i < pool.length; i++) {
    const w = pool[i]; if (!w.busy) continue;
    w.busy = false;
    if (mode === 'worker' && performance.now() - w.t > 1500) { w.p.terminate(); pool[i] = makeWorker(); } // conta longa: troca o worker para liberar já
    else w.p.postMessage({ cmd: 'cancel' });
  }
}
// Etapas: 1) classe de cada coluna (vence/empata/perde); 2) distância exata; 3) desempate: a jogada que
// deixa menos respostas certas ao adversário.
function startThinking() {
  stopJob();
  if (!st.started || st.over || !suggests()) { $('eng').textContent = '—'; $('calc').textContent = '—'; return; }
  ensurePool();
  job = { id: ++jobId, n: B.n, t0: performance.now(), nodes: 0, tasks: [], cls: Array(7).fill(null), ex: Array(7).fill(null), reply: null, done: false, ms: 0, quick: null, quickSent: false };
  for (const c of ORDER) {
    if (B.h[c] >= X.ROWS) continue;
    if (X.winsAt(B, c, B.side)) { job.cls[c] = 1; job.ex[c] = (X.CELLS + 1 - B.n) >> 1; continue; }
    addTask([...st.moves, c], c, 'cls');
  }
  advance(); pump();
}
function addTask(moves, col, kind) {
  const b = X.board(moves), t = { moves, col, kind, k: X.key(b), n: b.n };
  if (b.n === X.CELLS) { settle(t, 0); return; }
  const known = mem.get(t.k);
  if (known !== undefined) { settle(t, kind === 'ex' ? known : Math.sign(known)); return; }
  t.pos = X.bits(b); job.tasks.push(t);
}
function settle(t, s) { // s é a nota de quem joga depois do lance
  if (t.kind === 'cls') { job.cls[t.col] = -s; if (s === 0) { job.ex[t.col] = 0; memAdd(t.k, 0); } }
  else if (t.kind === 'ex') { job.ex[t.col] = -s; memAdd(t.k, s); }
  else { // resposta do adversário: s é a nossa nota depois dela
    const R = job.reply[t.col]; R.left--; if (Math.sign(-s) === R.keep) R.good++;
    if (s === 0) memAdd(t.k, 0);
  }
}
function advance() {
  const J = job; if (!J || J.done) return;
  const legal = ORDER.filter(c => B.h[c] < X.ROWS);
  if (!J.exStarted && legal.every(c => J.cls[c] !== null)) {
    J.exStarted = true;
    const m = Math.max(...legal.map(c => J.cls[c])); // primeiro as colunas da melhor classe
    for (const c of [...legal].sort((a, b) => (J.cls[b] === m) - (J.cls[a] === m))) if (J.ex[c] === null) addTask([...st.moves, c], c, 'ex');
  }
  if (J.exStarted && !J.reply && legal.every(c => J.ex[c] !== null)) {
    const m = Math.max(...legal.map(c => J.ex[c])), tied = legal.filter(c => J.ex[c] === m);
    J.reply = {};
    if (m <= 0 && tied.length > 1) for (const c of tied) {
      const R = J.reply[c] = { left: 0, good: 0, keep: -Math.sign(m) }, mv = [...st.moves, c], b = X.board(mv);
      for (let d = 0; d < 7; d++) {
        if (b.h[d] >= X.ROWS) continue;
        if (X.winsAt(b, d, b.side)) { if (R.keep === 1) R.good++; continue; }
        R.left++; addTask([...mv, d], c, 'rep');
      }
    }
  }
  if (J.reply && legal.every(c => !J.reply[c] || J.reply[c].left === 0)) { J.done = true; J.ms = performance.now() - J.t0; }
  show();
}
function pump() {
  if (!pool || !job) return;
  for (const w of pool) {
    if (w.busy || !w.ready) continue;
    if (!job.quickSent && !job.done) { // antes de tudo, uma sugestão provisória
      job.quickSent = true; w.busy = true; w.id = job.id; w.t = performance.now();
      w.p.postMessage({ cmd: 'quick', id: job.id, pos: X.bits(B), ms: QUICK_MS }); continue;
    }
    if (!job.tasks.length) continue;
    let i = job.tasks.findIndex(t => t.col === w.col); if (i < 0) i = 0; // aproveita a tabela já aquecida
    const t = job.tasks.splice(i, 1)[0];
    w.busy = true; w.col = t.col; w.id = job.id; w.t = performance.now();
    w.p.postMessage({ cmd: 'solve', id: job.id, task: { col: t.col, kind: t.kind, k: t.k }, pos: t.pos, weak: t.kind !== 'ex' });
  }
}
function bestCol() { // melhor coluna conhecida até agora, ou -1
  const J = job, legal = ORDER.filter(c => B.h[c] < X.ROWS);
  if (!legal.every(c => J.cls[c] !== null)) { const w = legal.filter(c => J.cls[c] === 1);
    if (w.length) return w[0];
    if (!J.quick) return -1;
    // provisória: a melhor da busca rápida que ainda não foi provada perdida
    const live = legal.filter(c => J.cls[c] !== -1), q = c => J.quick.scores[c];
    const m = Math.max(...live.map(q)), v = live.filter(c => q(c) === m);
    return v.includes(st.arrow) ? st.arrow : v[0];
  }
  const m = Math.max(...legal.map(c => J.cls[c]));
  let v = legal.filter(c => J.cls[c] === m);
  const ex = v.filter(c => J.ex[c] !== null);
  if (ex.length) { const e = Math.max(...ex.map(c => J.ex[c])); v = ex.filter(c => J.ex[c] === e); }
  if (J.done && v.length > 1 && J.reply[v[0]]) { const g = Math.min(...v.map(c => J.reply[c].good)); v = v.filter(c => J.reply[c].good === g); }
  return v.includes(st.arrow) ? st.arrow : v[0];
}
function plural(n) { return n + (n === 1 ? ' jogada' : ' jogadas'); }
function evalText(c) {
  if (job.cls[c] === null) return 'provisória, calculando…';
  if (job.ex[c] === null) return ['perde', 'empate', 'vence'][job.cls[c] + 1];
  const s = job.ex[c]; if (!s) return 'empate';
  return (s > 0 ? 'vence em ' : 'perde em ') + plural(X.movesToWin(s, B.n));
}
function show() {
  const c = bestCol(), J = job;
  if (c >= 0) {
    if (st.arrow >= 0 && st.arrow !== c) { st.pulse = true; const e = $('changed'); e.classList.add('on'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('on'), 1000); }
    st.arrow = c;
    $('eng').textContent = `coluna ${c + 1} · ${evalText(c)}`;
  } else $('eng').textContent = 'calculando…';
  const nn = J.nodes >= 1e6 ? (J.nodes / 1e6).toFixed(1).replace('.', ',') + ' M' : J.nodes >= 1e3 ? Math.round(J.nodes / 1e3) + ' mil' : J.nodes;
  $('calc').textContent = J.done ? `completo até o fim · ${(J.ms / 1000).toFixed(1).replace('.', ',')} s` + (J.nodes > 100 ? ` · ${nn} posições` : ' · livro/memória') : `calculando… ${nn} posições`;
  render();
}

// ---------- desenho ----------
const svg = $('board'), TOP = 100;
const cx = c => c * 100 + 50, cy = r => TOP + (5 - r) * 100 + 50;
const COLOR = { r: ['#e23b32', '#a8231c'], y: ['#ffc61a', '#c08a00'] };
const STAR = Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5 - Math.PI / 2, q = i & 1 ? 9 : 22; return (Math.cos(a) * q).toFixed(1) + ',' + (Math.sin(a) * q).toFixed(1); }).join(' ');
function stone(col, x, y, extra) {
  const [f, d] = COLOR[col];
  return `<g transform="translate(${x} ${y})"><g ${extra || ''}><circle r="44" fill="${f}"/><circle r="33" fill="none" stroke="${d}" stroke-width="4"/>` +
    (col === 'y' ? `<polygon points="${STAR}" fill="${d}"/>` : `<circle r="17" fill="none" stroke="${d}" stroke-width="5"/>`) + '</g></g>';
}
let holes = '';
for (let c = 0; c < 7; c++) for (let r = 0; r < 6; r++) holes += `M${cx(c) - 41} ${cy(r)}a41 41 0 1 0 82 0a41 41 0 1 0 -82 0Z`;
const PLATE = `M14 ${TOP}H686Q700 ${TOP} 700 ${TOP + 14}V686Q700 700 686 700H14Q0 700 0 686V${TOP + 14}Q0 ${TOP} 14 ${TOP}Z`;
function render() {
  let s = `<rect x="4" y="${TOP + 4}" width="692" height="592" rx="12" fill="var(--hole)"/>`;
  const last = st.moves[st.moves.length - 1];
  for (let c = 0; c < 7; c++) for (let r = 0; r < B.h[c]; r++) {
    const fall = st.drop && c === last && r === B.h[c] - 1, d = 6 - r;
    s += stone(colorOf(B.cell[c * 6 + r]), cx(c), cy(r), fall ? `class="drop" style="--from:${-d * 100}px;--t:${(Math.sqrt(d) * .14).toFixed(2)}s"` : '');
  }
  st.drop = false;
  s += `<path d="${PLATE}${holes}" fill="var(--board)" fill-rule="evenodd"/><path d="${holes}" fill="none" stroke="var(--board2)" stroke-width="4"/>`;
  if (last !== undefined && !B.win) s += `<circle cx="${cx(last)}" cy="${cy(B.h[last] - 1)}" r="45" fill="none" stroke="#fff" stroke-width="5" opacity=".9"/>`;
  if (B.win) for (const [c, r] of B.win) s += `<circle cx="${cx(c)}" cy="${cy(r)}" r="43" fill="none" stroke="#fff" stroke-width="10"/>`;
  if (job && !st.over) {
    if (prefs.evals) for (let c = 0; c < 7; c++) {
      if (job.cls[c] === null || B.h[c] >= 6) continue;
      const v = job.cls[c], e = job.ex[c], t = v === 0 ? 'E' : (v > 0 ? 'V' : 'D') + (e === null ? '' : X.movesToWin(e, B.n));
      s += `<text x="${cx(c)}" y="92" font-size="27" text-anchor="middle" fill="var(--${v > 0 ? 'good' : v < 0 ? 'cap' : 'even'})">${t}</text>`;
    }
    if (st.arrow >= 0) {
      const c = st.arrow, [f, d] = COLOR[turn()], x = cx(c);
      s += `<g class="arrow${st.pulse ? ' pulse' : ''}" pointer-events="none"><path d="M${x - 11} 5H${x + 11}V32H${x + 28}L${x} 64L${x - 28} 32H${x - 11}Z" fill="${f}" stroke="${d}" stroke-width="4" stroke-linejoin="round"/></g>` +
        `<circle pointer-events="none" cx="${x}" cy="${cy(B.h[c])}" r="33" fill="${f}" fill-opacity=".3" stroke="${f}" stroke-width="8" stroke-dasharray="17 9"/>`;
    }
  }
  st.pulse = false;
  for (let c = 0; c < 7; c++) s += `<rect data-c="${c}" x="${c * 100}" y="0" width="100" height="700" fill="transparent"${st.over || B.h[c] >= 6 ? '' : ` role="button" tabindex="0" aria-label="Jogar na coluna ${c + 1}"`}/>`;
  const f = document.activeElement, keep = f && svg.contains(f) && f.matches(':focus-visible') ? f.dataset.c : null;
  svg.innerHTML = s;
  if (keep !== null) svg.querySelector(`[data-c="${keep}"]`).focus();
}

// ---------- jogada por toque ou teclado (teclas 1 a 7) ----------
function play(c) {
  if (!st.started || st.over || B.h[c] >= X.ROWS) return;
  const n = { c: turn(), t: Math.round((performance.now() - st.turnStart) / 100) / 10 };
  if (job && st.arrow >= 0) { n.s = st.arrow; n.e = evalText(st.arrow); if (job.cls[c] !== null) n.p = evalText(c); }
  st.notes[st.moves.length] = n; st.moves.push(c); st.drop = true;
  onPosition();
}
svg.addEventListener('mousedown', ev => ev.preventDefault()); // toque não deixa contorno de foco na coluna
svg.addEventListener('click', ev => { const e = ev.target.closest('[data-c]'); if (e) play(+e.dataset.c); });
svg.addEventListener('keydown', ev => { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.dataset.c) { ev.preventDefault(); play(+ev.target.dataset.c); } });
addEventListener('keydown', ev => { if (/^[1-7]$/.test(ev.key) && !document.querySelector('.modal.on')) play(+ev.key - 1); });

// ---------- fluxo da partida ----------
function onPosition() {
  B = X.board(st.moves);
  st.over = B.win ? { winner: colorOf(1 - B.side) } : B.n === X.CELLS ? { winner: null } : null;
  st.arrow = -1; st.turnStart = performance.now(); st.clockZero = false;
  updatePanel(); fit(); startThinking(); if (!job) render();
  saveCurrent();
  if (st.over) saveGame();
}
function updatePanel() {
  $('title').textContent = st.suggest === 'a' ? 'Lig 4 · as duas' : 'Lig 4 · ' + NAME[st.suggest];
  const box = $('moves'); box.textContent = st.moves.length ? 'Colunas jogadas: ' + st.moves.map(c => c + 1).join(' ') : ''; box.scrollLeft = box.scrollWidth;
  root.classList.toggle('over', !!st.over);
  const msg = $('msg'), end = $('endMsg');
  msg.classList.remove('chk'); end.classList.remove('on');
  if (!st.started) { msg.textContent = 'Comece uma nova partida.'; return; }
  if (st.over) { end.textContent = st.over.winner ? `Quatro em linha — ${NAME[st.over.winner]} vencem` : 'Empate — tabuleiro cheio'; end.classList.add('on'); msg.textContent = 'Fim de partida.'; return; }
  const cols = [0, 1, 2, 3, 4, 5, 6], w = cols.some(c => X.winsAt(B, c, B.side)), a = cols.filter(c => X.winsAt(B, c, 1 - B.side));
  msg.textContent = 'Vez das ' + NAME[turn()] + (w ? ' — podem ligar quatro agora!' : a.length ? ` — ameaça na coluna ${a.map(c => c + 1).join(' e ')}!` : '');
  if (!w && a.length) msg.classList.add('chk');
}

// ---------- relógio ----------
function tick() {
  const T = st.turnMs, active = st.started && !st.over, who = active ? turn() : null;
  const left = Math.max(0, T - (performance.now() - st.turnStart));
  if (active && left === 0) st.clockZero = true;
  for (const k of ['r', 'y']) {
    const U = k.toUpperCase(), v = k === who ? left : T;
    $('t' + U).textContent = (v / 1000).toFixed(1); $('f' + U + 't').textContent = Math.ceil(v / 1000);
    for (const id of ['clk' + U, 'f' + U]) { $(id).classList.toggle('active', k === who); $(id).classList.toggle('zero', k === who && st.clockZero); }
  }
  requestAnimationFrame(tick);
}

// ---------- partida atual e partidas salvas ----------
const CUR_KEY = 'lig4.atual.v1', LOG_KEY = 'lig4.partidas.v1', LOG_MAX = 30;
function curState() { return { moves: st.moves.slice(), notes: st.notes.slice(0, st.moves.length), suggest: st.suggest, first: st.first, turnMs: st.turnMs, gameId: st.gameId, started: st.started }; }
function saveCurrent() { try { localStorage.setItem(CUR_KEY, JSON.stringify(curState())); } catch (e) {} }
function loadGames() { try { return JSON.parse(localStorage.getItem(LOG_KEY) || '[]') || []; } catch (e) { return []; } }
function gameRecord() { return { id: st.gameId, first: st.first, suggest: st.suggest, moves: st.moves.slice(), notes: st.notes.slice(0, st.moves.length), result: st.over ? (st.over.winner ? NAME[st.over.winner] + ' vencem' : 'empate') : 'em andamento' }; }
function saveGame() {
  const all = loadGames().filter(g => g.id !== st.gameId); all.push(gameRecord());
  while (all.length > LOG_MAX) all.shift();
  try { localStorage.setItem(LOG_KEY, JSON.stringify(all)); } catch (e) {}
}
function gameText(g) {
  const L = [`Lig 4 — ${new Date(g.id).toLocaleString('pt-BR')}`, `Começam: ${NAME[g.first]} · Sugestão: ${g.suggest === 'a' ? 'ambas' : NAME[g.suggest]} · Resultado: ${g.result}`, `Colunas: ${g.moves.map(c => c + 1).join('')}`];
  g.moves.forEach((c, k) => {
    const n = g.notes[k]; if (!n) return;
    let x = `${k + 1}. ${CAP[n.c]}: coluna ${c + 1} (${n.t}s)`;
    if (n.s !== undefined) x += n.s === c ? ` = sugestão, ${n.e}` : ` · sugestão: coluna ${n.s + 1}, ${n.e}` + (n.p ? ` · a jogada feita: ${n.p}` : '');
    L.push(x);
  });
  return L.join('\n');
}
function showLog(title, text) {
  $('logTitle').textContent = title; $('logTxt').value = text;
  $('logHint').textContent = 'Copie e cole na conversa com o Claude para analisar a partida.';
  $('logBox').classList.add('on');
}
$('btnLog').onclick = () => { if (!st.moves.length) { $('msg').textContent = 'Ainda não há jogadas nesta partida.'; return; } showLog('Partida atual', gameText(gameRecord())); };
$('btnLogs').onclick = () => { const all = loadGames(); showLog(`Partidas salvas (${all.length})`, all.length ? all.slice().reverse().map(gameText).join('\n\n') : 'Nenhuma partida terminada ainda.'); };
$('logCopy').onclick = () => {
  const t = $('logTxt'), done = ok => { $('logHint').textContent = ok ? 'Copiado ✓ — agora é só colar na conversa.' : 'Selecione o texto e copie manualmente.'; };
  const fallback = () => { t.focus(); t.select(); try { done(document.execCommand('copy')); } catch (e) { done(false); } };
  try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t.value).then(() => done(true), fallback); return; } } catch (e) {}
  fallback();
};
$('logClose').onclick = () => $('logBox').classList.remove('on');

// ---------- botões ----------
function undo() { if (!st.moves.length) return; st.moves.pop(); st.notes.length = st.moves.length; onPosition(); }
$('btnNewFs').onclick = () => $('btnNew').onclick();
$('btnUndo').onclick = undo; $('btnUndoFs').onclick = undo;
function segSet(id, v) { for (const b of $(id).children) b.classList.toggle('on', b.dataset.v === String(v)); }
function segVal(id) { return $(id).querySelector('.on').dataset.v; }
for (const id of ['segSide', 'segFirst', 'segTime']) $(id).onclick = e => { const b = e.target.closest('button'); if (b) segSet(id, b.dataset.v); };
$('btnNew').onclick = () => { segSet('segSide', st.suggest); segSet('segFirst', st.first); segSet('segTime', st.turnMs / 1000); $('btnCancel').style.display = st.started ? '' : 'none'; $('overlay').classList.add('on'); };
$('btnCancel').onclick = () => $('overlay').classList.remove('on');
$('btnStart').onclick = () => {
  st.suggest = segVal('segSide'); st.first = segVal('segFirst'); st.turnMs = +segVal('segTime') * 1000;
  Object.assign(prefs, { suggest: st.suggest, first: st.first, turnS: st.turnMs / 1000 }); savePrefs();
  st.moves = []; st.notes = []; st.gameId = Date.now(); st.started = true;
  $('overlay').classList.remove('on');
  onPosition();
};
function evalBtn() { $('btnEval').setAttribute('aria-pressed', prefs.evals); $('btnEval').style.opacity = prefs.evals ? 1 : .5; $('legend').style.display = prefs.evals ? '' : 'none'; fit(); }
$('btnEval').onclick = () => { prefs.evals = !prefs.evals; savePrefs(); evalBtn(); render(); };
$('btnTheme').onclick = () => { prefs.dark = !prefs.dark; document.documentElement.classList.toggle('dark', prefs.dark); savePrefs(); };

// ---------- tela ajustável: maior tabuleiro que couber, com o máximo de informação que ainda deixa ele grande ----------
const root = document.documentElement;
function setLayout(level, side, bs, cw) {
  for (let i = 0; i < 5; i++) root.classList.toggle('l' + i, i === level);
  root.classList.toggle('side', side);
  root.style.setProperty('--bs', bs + 'px'); root.style.setProperty('--cw', cw + 'px');
}
function measure(level, side) { // tamanho do tabuleiro nesse arranjo
  setLayout(level, side, 100, 100);
  const app = $('app'), cs = getComputedStyle(app), gap = parseFloat(cs.rowGap) || 0;
  const W = app.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), H = app.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const minCol = level < 3 ? 250 : 150;
  let bs, cw;
  if (side) { bs = Math.floor(Math.min(H, W - gap - minCol)); cw = Math.min(420, W - gap - bs); } else { bs = 0; cw = Math.min(W, Math.max(520, H * .7)); }
  root.style.setProperty('--cw', cw + 'px');
  const hid = getComputedStyle($('bottom')).display === 'none', h = $('top').offsetHeight + (hid ? 0 : $('bottom').offsetHeight);
  if (side) { if (h + gap > H) bs = 0; } else bs = Math.floor(Math.min(cw, H - h - gap * (hid ? 1 : 2)));
  return { level, side, bs, cw };
}
function fit() {
  const fs = document.body.classList.contains('fs'), all = [];
  for (let l = fs ? 4 : 0; l < 5; l++) for (const side of [false, true]) all.push(measure(l, side));
  const max = Math.max(...all.map(o => o.bs));
  let pick = null;
  for (let l = 0; l < 5 && !pick; l++) {
    const o = all.filter(x => x.level === l).sort((a, b) => b.bs - a.bs)[0];
    if (o && o.bs > 0 && o.bs >= max * (l < 3 ? .88 : l === 3 ? .7 : 0)) pick = o;
  }
  pick = pick || all[all.length - 1];
  setLayout(pick.level, pick.side, Math.max(pick.bs, 60), pick.cw);
}
function enterFs() {
  document.body.classList.add('fs'); fit();
  try { const r = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen({ navigationUI: 'hide' }); if (r && r.catch) r.catch(() => {}); } catch (e) {}
}
function exitFs() {
  document.body.classList.remove('fs');
  try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {}); } catch (e) {}
}
$('btnFs').onclick = enterFs; $('btnFsExit').onclick = exitFs;
let wasFs = false;
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && wasFs && document.body.classList.contains('fs')) exitFs(); wasFs = !!document.fullscreenElement; fit(); });
addEventListener('resize', fit);

// ---------- início ----------
function boot(data) {
  let saved = data && data.moves ? data : null;
  if (!saved) { try { saved = JSON.parse(localStorage.getItem(CUR_KEY) || 'null'); } catch (e) {} }
  evalBtn(); $('memv').textContent = mem.size;
  if (saved && saved.started && Array.isArray(saved.moves) && X.board(saved.moves)) {
    Object.assign(st, { moves: saved.moves, notes: saved.notes || [], suggest: saved.suggest || 'y', first: saved.first || 'r', turnMs: saved.turnMs || 15000, gameId: saved.gameId || Date.now(), started: true });
    onPosition();
  } else { render(); updatePanel(); ensurePool(); $('btnNew').onclick(); }
  requestAnimationFrame(tick);
}
window.claude?.hot?.snapshot?.(curState);
const hot = window.claude?.hot;
if (hot?.ready) hot.ready(boot); else boot(hot?.data || null);
window.__lig4 = { st, mem, get job() { return job; }, get mode() { return mode; } };
}
