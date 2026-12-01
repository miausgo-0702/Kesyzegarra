// Renderiza index.html cuadro a cuadro y genera MP4 1080x1920 con ffmpeg.
// Uso: node render.js [fps] [salida.mp4] [--stills]
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fps = +(process.argv[2] || 30);
const out = process.argv[3] || path.join(__dirname, 'aura-vianda-martes.mp4');
const stills = process.argv.includes('--stills');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await page.goto('file://' + path.join(__dirname, 'src/index.html') + '?capture');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => document.getElementById('tray').complete);
  const dur = await page.evaluate(() => 10);
  if (stills) {
    for (const t of [0.6, 1.3, 2.0, 2.8, 3.3, 4.5, 6.5, 9.0]) {
      await page.evaluate(t => render(t), t);
      await page.screenshot({ path: path.join(process.env.SHOTS || '.', `still-${t}.png`) });
    }
    await browser.close(); return;
  }
  const ff = spawn('ffmpeg', ['-y', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out],
    { stdio: ['pipe', 'ignore', 'inherit'] });
  const N = Math.round(dur * fps);
  for (let i = 0; i < N; i++) {
    await page.evaluate(t => render(t), i / fps);
    const buf = await page.screenshot({ type: 'png' });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 60 === 0) console.log(`frame ${i}/${N}`);
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  await browser.close();
  console.log('listo:', out);
})();
