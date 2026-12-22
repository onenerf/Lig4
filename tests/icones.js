const { chromium } = require('playwright'), fs = require('fs');
(async () => { const b = await chromium.launch(); for (const s of [192, 512]) { const p = await b.newPage({ viewport: { width: s, height: s } });
  await p.setContent('<style>body{margin:0}svg{display:block;width:100vw}</style>' + fs.readFileSync(__dirname + '/../docs/icon.svg', 'utf8')); await p.screenshot({ path: `${__dirname}/../docs/icon-${s}.png` }); } await b.close(); })();
