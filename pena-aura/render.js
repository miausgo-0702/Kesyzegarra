// Renders index.html frame-by-frame into an MP4 (1080x1920, 30fps).
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const FPS = +(process.env.FPS || 30), DUR = 15, OUT = process.argv[2] || 'pena-cena-show.mp4';
const only = process.env.FRAMES ? process.env.FRAMES.split(',').map(Number) : null;
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await page.goto('file://' + path.resolve(__dirname, 'index.html') + '?render=1');
  await page.evaluate(() => window.ready);
  if (only) {
    for (const t of only) { await page.evaluate(t => renderAt(t), t); await page.screenshot({ path: `frame-${t}.jpg`, type: 'jpeg', quality: 85 }); }
    await browser.close(); return;
  }
  const ff = spawn('ffmpeg', ['-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', OUT], { stdio: ['pipe', 'inherit', 'inherit'] });
  const N = DUR * FPS;
  for (let i = 0; i < N; i++) {
    await page.evaluate(t => renderAt(t), i / FPS);
    const buf = await page.screenshot({ type: 'jpeg', quality: 95 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 60 === 0) console.error(`frame ${i}/${N}`);
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); await browser.close();
})();
