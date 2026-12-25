// يولّد أيقونات PNG من icons/icon.svg (يتطلب playwright)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
(async () => {
  const dir = path.join(__dirname, '..', 'icons');
  const svg = fs.readFileSync(path.join(dir, 'icon.svg'), 'utf8');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const n of [180, 192, 512]) {
    await page.setViewportSize({ width: n, height: n });
    await page.setContent(`<style>body{margin:0}svg{width:${n}px;height:${n}px;display:block}</style>${svg}`);
    await page.screenshot({ path: path.join(dir, `icon-${n}.png`) });
  }
  await browser.close();
})();
