# Lig 4 — motor sugere as amarelas

App de Lig 4 (quatro em linha) para celular, irmão dos apps de Dama e Xadrez: você joga com as duas cores e o motor mostra com uma seta a melhor coluna das amarelas (ou das vermelhas, ou das duas). O motor calcula até o fim da partida: a nota de cada coluna (vence, empata ou perde, e em quantas jogadas) é exata.

- App instalável (PWA, funciona offline): pasta `docs/`, pronta para o GitHub Pages
- Motor: `src/solver.c` (WebAssembly) e `src/engine.src.js`; gerar com `node build.js` (precisa de clang e wasm-ld)
- Tela ajustável: o app ocupa exatamente o espaço disponível (tela dividida, em pé ou de lado) e mostra menos itens conforme encolhe; função `fit()` em `docs/app.js`
- Livro com a nota exata de todas as posições de 8 pedras: `src/livro.txt`, gerado por `tests/genbook.c`
- Testes: `node tests/verifica.js` (motor x busca independente), `node tests/livro.js` (livro), `node tests/ui.js` (interface), `node tests/ui_tela.js` (tamanhos de tela)

## Script para o Firefox (partidas contra robô, sem dinheiro)
`docs/lig4.user.js` lê o tabuleiro de Lig 4 da própria página e desenha a seta nela, sem tela dividida. Descobre a sua cor e a vez, não joga por você e não envia nada para a internet. Só funciona nos sites em que você ligar.

1. Instale a extensão Tampermonkey (ou Violentmonkey) no Firefox.
2. Abra https://raw.githubusercontent.com/onenerf/Lig4/main/docs/lig4.user.js e confirme a instalação.
3. No site do jogo, abra o menu da extensão e escolha “Lig 4: ligar/desligar neste site”.

Fonte: `src/script.src.js` (gerado por `node build.js`) · Teste: `node tests/script.js`
