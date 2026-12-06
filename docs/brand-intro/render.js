// Renders intro.html into intro.mp4 (1920x1080, 60 fps, H.264) frame by
// frame, so the video is smooth regardless of machine speed.
// Needs Playwright and ffmpeg:  node docs/brand-intro/render.js
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const FPS = 60;

(async () => {
  const dir = __dirname;
  const frames = fs.mkdtempSync(path.join(os.tmpdir(), 'intro-frames-'));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.goto('file://' + path.join(dir, 'intro.html') + '?render');
  await page.evaluate(() => window.ready);
  const duration = await page.evaluate(() => window.DURATION);
  const count = Math.ceil((duration / 1000) * FPS) + 1;
  for (let i = 0; i < count; i++) {
    await page.evaluate((t) => window.renderAt(t), (i * 1000) / FPS);
    await page.screenshot({ path: path.join(frames, `f${String(i).padStart(4, '0')}.png`) });
  }
  await browser.close();
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error', '-framerate', String(FPS),
    '-i', path.join(frames, 'f%04d.png'),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '16', '-movflags', '+faststart',
    path.join(dir, 'intro.mp4'),
  ]);
  fs.rmSync(frames, { recursive: true });
  console.log(`intro.mp4: ${count} frames`);
})();
