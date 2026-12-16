// Renders intro.html frame by frame (so the video is smooth regardless of
// machine speed) into H.264 videos at 60 fps:
//   node docs/brand-intro/render.js           -> intro.mp4 (1920x1080)
//   node docs/brand-intro/render.js portrait  -> intro-portrait.mp4
//     (1080x1920; the logo stays on screen for HOLD_SECONDS after it stops)
// Needs Playwright and ffmpeg.
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const FPS = 60;
const HOLD_SECONDS = 20;

(async () => {
  const portrait = process.argv[2] === 'portrait';
  const dir = __dirname;
  const out = path.join(dir, portrait ? 'intro-portrait.mp4' : 'intro.mp4');
  const frames = fs.mkdtempSync(path.join(os.tmpdir(), 'intro-frames-'));
  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: portrait ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 },
  });
  await page.goto('file://' + path.join(dir, 'intro.html') + (portrait ? '?render&portrait' : '?render'));
  await page.evaluate(() => window.ready);
  // The portrait version renders only up to the moment the logo stops; the
  // still hold after it is added by ffmpeg instead of rendering every frame.
  const end = await page.evaluate((p) => (p ? window.REVEAL_END : window.DURATION), portrait);
  const count = Math.ceil((end / 1000) * FPS) + 1;
  for (let i = 0; i < count; i++) {
    await page.evaluate((t) => window.renderAt(t), Math.min(end, (i * 1000) / FPS));
    await page.screenshot({ path: path.join(frames, `f${String(i).padStart(4, '0')}.png`) });
  }
  await browser.close();
  const hold = portrait ? ['-vf', `tpad=stop_mode=clone:stop_duration=${HOLD_SECONDS}`] : [];
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error', '-framerate', String(FPS),
    '-i', path.join(frames, 'f%04d.png'),
    ...hold,
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '16', '-movflags', '+faststart',
    out,
  ]);
  fs.rmSync(frames, { recursive: true });
  console.log(`${path.basename(out)}: ${count} rendered frames`);
})();
