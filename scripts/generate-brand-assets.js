// Renders the app icons, splash image and favicon from the SVG sources in
// assets/brand/. Run from the repo root after changing a source SVG:
//   node scripts/generate-brand-assets.js
// Uses Playwright's Chromium to rasterize (needs `playwright` available, e.g.
// `npx -y playwright@1 install chromium` once). The generated PNGs are
// committed, so the app build itself never needs this script.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const brand = (name) => fs.readFileSync(path.join(ROOT, 'assets', 'brand', name), 'utf8');
const out = (name) => path.join(ROOT, 'assets', 'images', name);

// Each output: canvas size, which SVG, and how large the SVG is drawn,
// centered. Android's adaptive icon shows only the middle 66/108 of its
// layers, so the foreground/monochrome mark stays well inside that.
const OUTPUTS = [
  { file: 'icon.png', size: 1024, svg: 'menoluotsi-icon.svg', draw: 1024 },
  { file: 'favicon.png', size: 48, svg: 'menoluotsi-icon.svg', draw: 48 },
  { file: 'android-icon-foreground.png', size: 1024, svg: 'menoluotsi-mark.svg', draw: 560 },
  { file: 'android-icon-monochrome.png', size: 1024, svg: 'menoluotsi-mark-mono.svg', draw: 560 },
  { file: 'splash-icon.png', size: 512, svg: 'menoluotsi-mark.svg', draw: 512 },
];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const { file, size, svg, draw } of OUTPUTS) {
    await page.setViewportSize({ width: size, height: size });
    const sized = brand(svg).replace(/width="\d+" height="\d+"/, `width="${draw}" height="${draw}"`);
    await page.setContent(
      `<html><body style="margin:0;width:${size}px;height:${size}px;display:grid;place-items:center;background:transparent">${sized}</body></html>`,
    );
    await page.screenshot({ path: out(file), omitBackground: true });
    console.log(`${file} ${size}x${size}`);
  }
  await browser.close();
})();
