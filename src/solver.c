// Motor do Lig 4 (7 colunas x 6 linhas): busca exata até o fim da partida.
// Bitboard de 7 bits por coluna; busca negamax de janela nula com tabela de transposição.
// O mesmo arquivo compila para WebAssembly (navegador) e nativo (gerador do livro).
// Nota do ponto de vista de quem joga: 0 = empate; +n = vence com n pedras de sobra; -n = perde.
typedef unsigned long long u64; typedef unsigned int u32; typedef signed char i8; typedef unsigned char u8;
#define W 7
#define H 6
#define CELLS 42
#define MINS (-18)
#define ABORT 1000
#define ODD (BOT * 20)  /* linhas 3 e 5: boas para quem começou */
#define EVEN (BOT * 42) /* linhas 2, 4 e 6: boas para o segundo */
#ifndef VAL
#define VAL (4*__builtin_popcountll(wc))
#endif
#ifndef SYM
#define SYM 16
#endif
#ifndef ETC
#define ETC 30
#endif
#ifdef __wasm__
#define EXPORT(n) __attribute__((export_name(#n)))
#define TLS
#else
#define EXPORT(n)
#define TLS __thread
#endif
#ifndef TTN
#define TTN 4194304u
#endif
static u64 tt[TTN]; // chave (49 bits) << 8 | valor
static inline u32 slot(u64 key) { return (u32)((((key * 0x9E3779B97F4A7C15ULL) >> 32) * TTN) >> 32); }
#define BOT 0x40810204081ULL       /* linha de baixo de cada coluna */
#define BOARD (BOT * 63)
static inline u64 colMask(int c) { return 63ULL << (c * 7); }
static u64 mirror(u64 x) { u64 r = 0; for (int c = 0; c < 7; c++) r |= ((x >> (c * 7)) & 127) << ((6 - c) * 7); return r; }
static inline u64 winCells(u64 p, u64 m) { // casas vazias que completam quatro para p
  u64 r = (p << 1) & (p << 2) & (p << 3), q;
  for (int s = 6; s <= 8; s++) {
    q = (p << s) & (p << 2 * s);
    r |= q & (p << 3 * s); r |= q & (p >> s);
    q = (p >> s) & (p >> 2 * s);
    r |= q & (p << s); r |= q & (p >> 3 * s);
  }
  return r & (BOARD ^ m);
}
static inline u64 possible(u64 m) { return (m + BOT) & BOARD; }
static TLS u64 nodes, limit, allNodes; static TLS int stop;
static const int ORDER[7] = {3, 2, 4, 1, 5, 0, 6};
// p = pedras de quem joga, m = todas; quem joga não tem vitória imediata
static int nega(u64 p, u64 m, int n, int a, int b) {
  if (++nodes >= limit) { stop = 1; return 0; }
  u64 poss = possible(m), opp = winCells(p ^ m, m), forced = poss & opp;
  if (forced) { if (forced & (forced - 1)) return -(CELLS - n) / 2; poss = forced; }
  poss &= ~(opp >> 1);              // não jogar embaixo de casa que dá a vitória ao outro
  if (!poss) return -(CELLS - n) / 2;
  if (n >= CELLS - 2) return 0;
  int lo = -(CELLS - 2 - n) / 2; if (a < lo) { a = lo; if (a >= b) return a; }
  int hi = (CELLS - 1 - n) / 2; if (b > hi) { b = hi; if (a >= b) return b; }
  u64 key = p + m, e;
  if (n < SYM) { u64 k2 = mirror(key); if (k2 < key) key = k2; }
  u32 h = slot(key); u8 v;
  e = tt[h];
  if (e >> 8 == key) {
    v = (u8)e;
    if (v > 18 - MINS + 1) { int l = v + 2 * MINS - 18 - 2; if (a < l) { a = l; if (a >= b) return a; } }
    else { int u = v + MINS - 1; if (b > u) { b = u; if (a >= b) return b; } }
  }
  u64 mv[7]; int sc[7], cnt = 0;
  for (int i = 6; i >= 0; i--) {
    u64 x = poss & colMask(ORDER[i]); if (!x) continue;
    u64 wc = winCells(p | x, m);
    int s = VAL, j = cnt++;
    for (; j && sc[j - 1] > s; j--) { mv[j] = mv[j - 1]; sc[j] = sc[j - 1]; }
    mv[j] = x; sc[j] = s;
  }
  if (n < ETC) for (int i = 0; i < cnt; i++) { // algum lance já garante o corte pela tabela?
    u64 ck = (p ^ m) + (m | mv[i]);
    if (n + 1 < SYM) { u64 k2 = mirror(ck); if (k2 < ck) ck = k2; }
    e = tt[slot(ck)]; int cv = (u8)e;
    if (e >> 8 == ck && cv <= 18 - MINS + 1 && -(cv + MINS - 1) >= b) return -(cv + MINS - 1);
  }
  while (cnt) {
    u64 x = mv[--cnt];
    int s = -nega(p ^ m, m | x, n + 1, -b, -a);
    if (stop) return 0;
    if (s >= b) { v = (u8)(s + 18 - 2 * MINS + 2); tt[h] = key << 8 | v; return s; }
    if (s > a) a = s;
  }
  v = (u8)(a - MINS + 1); tt[h] = key << 8 | v;
  return a;
}
// estado da resolução em fatias: a janela [lo,hi] é mantida entre chamadas
static TLS u64 P, M; static TLS int N, LO, HI, WEAK;
static int bookGet(u64 p, u64 m);
EXPORT(set) void set(u32 pl, u32 ph, u32 ml, u32 mh, int n, int weak) {
  P = (u64)ph << 32 | pl; M = (u64)mh << 32 | ml; N = n; WEAK = weak;
  if (winCells(P, M) & possible(M)) { LO = HI = (CELLS + 1 - n) / 2; return; }
  if (n <= 8) { int s = bookGet(P, M); if (s != -99) { LO = HI = s; return; } }
  LO = -(CELLS - n) / 2; HI = (CELLS + 1 - n) / 2;
  if (weak) { if (LO < -1) LO = -1; if (HI > 1) HI = 1; }
}
EXPORT(run) int run(u32 maxNodes) { // devolve a nota, ou ABORT se acabou a fatia
  allNodes += nodes; nodes = 0; limit = maxNodes; stop = 0;
  while (LO < HI) {
    int med = LO + (HI - LO) / 2;
    if (med <= 0 && LO / 2 < med) med = LO / 2; else if (med >= 0 && HI / 2 > med) med = HI / 2;
    int r = nega(P, M, N, med, med + 1);
    if (stop) return ABORT;
    if (r <= med) HI = r; else LO = r;
  }
  return WEAK ? (LO > 0) - (LO < 0) : LO;
}
EXPORT(nodeCount) u32 nodeCount(void) { return (u32)nodes; }
// ---------- livro: nota exata de todas as posições com até 8 pedras (espelhos contados uma vez) ----------
#define BPLY 8
#define BMAX 140000
#define BH 524288u
static u64 bp[BMAX], bm[BMAX]; static i8 bs[BMAX]; static int bh[BH], bstart[BPLY + 2], bready;
static int bfind(u64 p, u64 m, int add, int *n) {
  u64 a = mirror(p), b = mirror(m); if (a + b < p + m) { p = a; m = b; }
  u64 k = p + m; u32 h = (u32)((k * 0x9E3779B97F4A7C15ULL) >> 45);
  for (; bh[h]; h = (h + 1) & (BH - 1)) if (bp[bh[h] - 1] + bm[bh[h] - 1] == k) return bh[h] - 1;
  if (!add) return -1;
  bp[*n] = p; bm[*n] = m; bh[h] = ++*n; return *n - 1;
}
EXPORT(bookEnum) int bookEnum(void) { // lista as posições; devolve quantas há com 8 pedras
  int n = 0; bfind(0, 0, 1, &n); bstart[0] = 0; bstart[1] = n;
  for (int l = 0; l < BPLY; l++) {
    for (int i = bstart[l]; i < bstart[l + 1]; i++) {
      u64 poss = possible(bm[i]), win = winCells(bp[i], bm[i]);
      for (int c = 0; c < 7; c++) { u64 x = poss & colMask(c); if (x && !(x & win)) bfind(bp[i] ^ bm[i], bm[i] | x, 1, &n); }
    }
    bstart[l + 2 <= BPLY + 1 ? l + 2 : BPLY + 1] = n;
  }
  return bstart[BPLY + 1] - bstart[BPLY];
}
EXPORT(bookPut) void bookPut(int i, int s) { bs[bstart[BPLY] + i] = (i8)s; }
EXPORT(bookFinish) void bookFinish(void) { // das posições de 8 pedras para trás, até o tabuleiro vazio
  for (int l = BPLY - 1; l >= 0; l--) for (int i = bstart[l]; i < bstart[l + 1]; i++) {
    u64 poss = possible(bm[i]), win = winCells(bp[i], bm[i]); int best = -99;
    if (poss & win) best = (CELLS + 1 - l) / 2;
    else for (int c = 0; c < 7; c++) { u64 x = poss & colMask(c); if (!x) continue;
      int s = -bs[bfind(bp[i] ^ bm[i], bm[i] | x, 0, 0)]; if (s > best) best = s; }
    bs[i] = (i8)best;
  }
  bready = 1;
}
static int bookGet(u64 p, u64 m) { if (!bready) return -99; int i = bfind(p, m, 0, 0); return i < 0 ? -99 : bs[i]; }
// ---------- busca rápida: profundidade limitada + avaliação, para ter uma sugestão imediata ----------
static int evalq(u64 p, u64 m, int n) {
  u64 a = winCells(p, m), b = winCells(p ^ m, m), ga = n & 1 ? EVEN : ODD, gb = n & 1 ? ODD : EVEN, o = p ^ m;
  #define PC __builtin_popcountll
  return 6 * (PC(a) - PC(b)) + 8 * (PC(a & ga) - PC(b & gb)) + 3 * (PC(p & colMask(3)) - PC(o & colMask(3)))
    + PC(p & (colMask(2) | colMask(4))) - PC(o & (colMask(2) | colMask(4)));
}
static int qs(u64 p, u64 m, int n, int d, int a, int b) {
  if (++nodes >= limit) { stop = 1; return 0; }
  u64 poss = possible(m); if (!poss) return 0;
  if (poss & winCells(p, m)) return 1000 - n;
  u64 f = poss & winCells(p ^ m, m); if (f) poss = f;
  if (d <= 0) return evalq(p, m, n);
  for (int i = 0; i < 7; i++) {
    u64 x = poss & colMask(ORDER[i]); if (!x) continue;
    int s = -qs(p ^ m, m | x, n + 1, d - 1, -b, -a);
    if (stop) return 0;
    if (s >= b) return s;
    if (s > a) a = s;
  }
  return a;
}
static int qsc[7];
EXPORT(quick) int quick(int d, u32 maxNodes) { // nota de cada coluna em qscore(c); 0 se não coube no limite
  int t[7]; nodes = 0; limit = maxNodes; stop = 0;
  for (int c = 0; c < 7; c++) {
    u64 x = possible(M) & colMask(c);
    t[c] = !x ? -9999 : x & winCells(P, M) ? 2000 : -qs(P ^ M, M | x, N + 1, d - 1, -5000, 5000);
    if (stop) return 0;
  }
  for (int c = 0; c < 7; c++) qsc[c] = t[c];
  return 1;
}
EXPORT(qscore) int qscore(int c) { return qsc[c]; }
