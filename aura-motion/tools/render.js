// Exporta la animación a MP4 1080x1920: node tools/render.js [fps] [salida] [--frames t1,t2,...]
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
(async () => {
  const args = process.argv.slice(2);
  const fps = +(args[0] || 30), out = args[1] || 'aura-partido.mp4';
  const fi = args.indexOf('--frames');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  await page.goto('file://' + path.resolve(__dirname, '../index.html') + '?capture');
  await page.evaluate(() => window.__ready);
  if (fi >= 0) {
    for (const t of args[fi + 1].split(',')) {
      await page.evaluate(t => window.__seek(t), +t);
      await page.screenshot({ path: `${out}-${t}.jpg`, quality: 85 });
    }
    return browser.close();
  }
  const dur = await page.evaluate(() => window.__DUR);
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const n = Math.round(dur * fps);
  for (let i = 0; i < n; i++) {
    await page.evaluate(t => window.__seek(t), i / fps);
    const buf = await page.screenshot({ type: 'jpeg', quality: 95 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 60 === 0) process.stdout.write(`frame ${i}/${n}\n`);
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  await browser.close();
  console.log('listo:', out);
})();
