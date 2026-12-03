// Exports a static 9:16 flyer frame (no light leak / bombo rings) at 1x and 2x.
const { chromium } = require('playwright'); const path = require('path');
const T = +(process.argv[2] || 14.0);
(async () => {
  const b = await chromium.launch();
  for (const [dsf, out] of [[1, 'flyer-pena-9x16.png'], [2, 'flyer-pena-9x16-HD.png']]) {
    const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: dsf });
    await p.goto('file://' + path.resolve(__dirname, 'index.html') + '?render=1');
    await p.evaluate(() => window.ready);
    await p.evaluate(t => { renderAt(t); for (const id of ['leak', 'rings', 'fxBack']) document.getElementById(id).style.display = 'none'; }, T);
    await p.screenshot({ path: out }); await p.close();
  }
  await b.close();
})();
