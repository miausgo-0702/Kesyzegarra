const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  await p.goto('file:///home/user/Kesyzegarra/aura-bar/index.html?render');
  await p.waitForLoadState('networkidle');
  for (let i = 0; i < 360; i++) {
    await p.evaluate(t => seek(t), i * 1000 / 30);
    await p.screenshot({ path: `vf/f${String(i).padStart(4,'0')}.jpg`, type: 'jpeg', quality: 95 });
  }
  await b.close();
})();
