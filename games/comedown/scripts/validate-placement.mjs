import { chromium } from 'playwright';

const url = process.env.COMEDOWN_URL ?? 'http://127.0.0.1:5173/';

const launch = {
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox'],
};
if (process.env.CHROME_PATH) launch.executablePath = process.env.CHROME_PATH;

const browser = await chromium.launch(launch);
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const pageErrors = [];
page.on('pageerror', (err) => pageErrors.push(String(err)));
await page.goto(url, { waitUntil: 'networkidle' });
await page.click('#btn-new');
await page.waitForFunction(() => window.__COMEDOWN__?.state()?.mode === 'play');
const spawn = await page.evaluate(() => {
  const state = window.__COMEDOWN__.state();
  return {
    x: state.x,
    z: state.z,
    npcs: state.npcs.map((n) => ({ name: n.name, x: n.x, z: n.z, homeX: n.homeX, homeZ: n.homeZ })),
  };
});
// Sample soon after spawn. NPCs wander at full speed now that the sim is no longer capped.
await page.waitForTimeout(80);
const settled = await page.evaluate(() => {
  const state = window.__COMEDOWN__.state();
  return {
    x: state.x,
    z: state.z,
    npcs: state.npcs.map((n) => ({ name: n.name, x: n.x, z: n.z, homeX: n.homeX, homeZ: n.homeZ })),
  };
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
// Wanderers can bump the idle player a few centimeters on a cold start.
if (drift > 0.25) {
  console.error(
    `FAIL player spawn drifted from (${spawn.x.toFixed(2)}, ${spawn.z.toFixed(2)}) to (${settled.x.toFixed(2)}, ${settled.z.toFixed(2)})`,
  );
  process.exit(1);
}

let npcDriftFail = false;
for (const npc of spawn.npcs) {
  const frame1 = Math.hypot(npc.x - npc.homeX, npc.z - npc.homeZ);
  const later = settled.npcs.find((n) => n.name === npc.name);
  const settledDrift = later ? Math.hypot(later.x - npc.homeX, later.z - npc.homeZ) : frame1;
  if (frame1 > 0.08) {
    console.error(
      `FAIL ${npc.name} spawn drifted ${frame1.toFixed(2)}m on frame 1 from home (${npc.homeX.toFixed(2)}, ${npc.homeZ.toFixed(2)})`,
    );
    npcDriftFail = true;
  } else if (settledDrift > 0.35) {
    console.error(
      `FAIL ${npc.name} drifted ${settledDrift.toFixed(2)}m from home within 80ms`,
    );
    npcDriftFail = true;
  }
}
if (npcDriftFail) process.exit(1);

console.log(
  `checked ${report.snapshot.points.length} spawns/props/homes, ${report.snapshot.colliders.length} colliders, alley vines ${report.snapshot.alleyVines}, vine gap ${report.snapshot.alleyVineGap.toFixed(2)}, foliage FrontSide ${report.snapshot.foliageFrontOnly}`,
);
if (report.errors.length) {
  for (const err of report.errors) console.error(`FAIL ${err}`);
  process.exit(1);
}
console.log('placement validation passed');
