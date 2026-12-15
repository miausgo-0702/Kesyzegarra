const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [, , dir, outDir, fps, dur, only] = process.argv;
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  await p.goto('file://' + dir + '/index.html?render');
  await p.waitForLoadState('networkidle');
  await p.evaluate(() => Promise.all([...document.images].map(i => i.decode())));
  fs.mkdirSync(outDir, { recursive: true });
  const times = only ? only.split(',').map(Number) : [...Array(Math.round(fps * dur)).keys()].map(i => i / fps);
  let i = 0;
  for (const t of times) {
    await p.evaluate(ms => window.seek(ms), t * 1000);
    await p.screenshot({ path: `${outDir}/f${String(i++).padStart(4, '0')}.png` });
  }
  await b.close();
})();
