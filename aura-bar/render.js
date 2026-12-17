// Exporta la animación a MP4: node render.js [fps] [salida]
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const FPS = +(process.argv[2] || 30), OUT = process.argv[3] || 'aura-copeo-de-autor.mp4';
const W = 1080, H = 1920, DUR = 12000;
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.goto('file://' + path.join(__dirname, 'index.html') + '?render');
  await page.evaluate(() => window.__ready);
  const only = process.env.SNAP; // e.g. SNAP=1000,5000,11000 -> PNG stills
  if (only) {
    for (const t of only.split(',').map(Number)) {
      await page.evaluate(t => window.__seek(t), t);
      await page.screenshot({ path: `snap_${t}.png` });
    }
    return browser.close();
  }
  const ff = spawn('ffmpeg', ['-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '16', '-preset', 'slow', '-movflags', '+faststart', OUT],
    { stdio: ['pipe', 'inherit', 'inherit'] });
  const n = Math.round(DUR / 1000 * FPS);
  for (let i = 0; i < n; i++) {
    await page.evaluate(t => window.__seek(t), i * 1000 / FPS);
    ff.stdin.write(await page.screenshot({ type: 'png' }));
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  await browser.close();
})();
