// node build.js — compila o motor (clang + wasm-ld) e monta docs/engine.js e docs/livro.js
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
process.chdir(__dirname);
const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lig4-')), 'm.wasm');
execFileSync('clang', ['--target=wasm32', '-O3', '-nostdlib', '-fno-builtin-memset', '-Wl,--no-entry', '-Wl,-z,stack-size=65536', '-o', out, 'src/solver.c'], { stdio: 'inherit' });
fs.writeFileSync('docs/engine.js', fs.readFileSync('src/engine.src.js', 'utf8').replace('__WASM__', fs.readFileSync(out).toString('base64')));
const l = fs.existsSync('src/livro.txt') ? fs.readFileSync('src/livro.txt', 'utf8') : '';
const ok = l && !l.includes('.');
fs.writeFileSync('docs/livro.js', '// nota exata das posições com 8 pedras, na ordem de bookEnum (solver.c); letra = nota + 83\nwindow.LIVRO = ' + JSON.stringify(ok ? l : '') + ';\n');
console.log('wasm', fs.statSync(out).size, 'livro', ok ? l.length : 'incompleto');
