import { chromium } from 'playwright';

const url = process.env.COMEDOWN_URL ?? 'http://127.0.0.1:5173/';

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const pageErrors = [];
page.on('pageerror', (err) => pageErrors.push(String(err)));
await page.goto(url, { waitUntil: 'networkidle' });
await page.click('#btn-new');
await page.waitForFunction(() => window.__COMEDOWN__?.state()?.mode === 'play');
const spawn = await page.evaluate(() => {
  const state = window.__COMEDOWN__.state();
  return { x: state.x, z: state.z };
});
await page.waitForTimeout(500);
const settled = await page.evaluate(() => {
  const state = window.__COMEDOWN__.state();
  return { x: state.x, z: state.z };
});
const report = await page.evaluate(() => window.__COMEDOWN__.placement());
await browser.close();

if (pageErrors.length) {
  console.error('page errors:', pageErrors);
  process.exit(1);
}

if (!report?.snapshot) {
  console.error('placement() missing from debug API');
  process.exit(1);
}

const drift = Math.hypot(settled.x - spawn.x, settled.z - spawn.z);
if (drift > 0.08) {
  console.error(
    `FAIL player spawn drifted from (${spawn.x.toFixed(2)}, ${spawn.z.toFixed(2)}) to (${settled.x.toFixed(2)}, ${settled.z.toFixed(2)})`,
  );
  process.exit(1);
}

console.log(
  `checked ${report.snapshot.points.length} spawns/props/homes, alley vines ${report.snapshot.alleyVines}, foliage FrontSide ${report.snapshot.foliageFrontOnly}`,
);
if (report.errors.length) {
  for (const err of report.errors) console.error(`FAIL ${err}`);
  process.exit(1);
}
console.log('placement validation passed');
