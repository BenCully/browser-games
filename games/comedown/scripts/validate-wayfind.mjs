import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'comedown-wayfind-'));
const outfile = join(dir, 'check.mjs');

try {
  await build({
    stdin: {
      contents: `
        import {
          headingFromYaw,
          relativeBearing,
          wrapAngle,
          compassSlot,
          tickOnboarding,
          shouldShowOnboarding,
          spreadCompassSlots,
          visibleCompassMarks,
          compassMarks,
          DAWN_PLAY_SEC,
        } from './src/game/wayfind.ts';
        import { DEFAULT_SAVE } from './src/game/types.ts';
        import { loadSave, writeSave, freshSave } from './src/game/Save.ts';
        import {
          NIGHT_REAL_SEC,
          formatNightClock,
          reachedDawn,
          heatDecayPerSec,
          copHeatThreshold,
          nightHeatFloor,
          crimeHeatMul,
          readQaNightScale,
        } from './src/game/night.ts';

        const errors: string[] = [];
        const assert = (cond: boolean, msg: string) => { if (!cond) errors.push(msg); };

        assert(Math.abs(headingFromYaw(Math.PI) - 0) < 1e-6, 'yaw PI should face north');
        assert(Math.abs(headingFromYaw(Math.PI / 2) - Math.PI / 2) < 1e-6, 'yaw PI/2 should face east');
        assert(Math.abs(wrapAngle(Math.PI * 3) - Math.PI) < 1e-6, 'wrapAngle should fold past PI');

        const eastOfOwl = relativeBearing(0, -8.8, 10.6, -42.2, 22.4);
        assert(eastOfOwl < -0.4 && eastOfOwl > -2.2, 'Owl Mart should sit west/southwest of spawn, got ' + eastOfOwl);
        const owlSlot = compassSlot(eastOfOwl);
        assert(owlSlot.edge && owlSlot.left < 12, 'off-FOV Owl Mart should pin to the left compass edge');
        const ahead = compassSlot(0);
        assert(!ahead.edge && Math.abs(ahead.left - 50) < 1e-6, 'dead-ahead marks sit at compass center');

        const fresh = tickOnboarding(DEFAULT_SAVE.onboarding, {
          talkedDealer: false,
          cashGained: false,
          openedOwlMart: false,
          playTime: 0,
          reachedDawn: false,
        });
        assert(!fresh.dealer && !fresh.money && !fresh.owl && !fresh.dawn, 'fresh night starts unchecked');

        const timed = tickOnboarding(fresh, {
          talkedDealer: false,
          cashGained: false,
          openedOwlMart: false,
          playTime: DAWN_PLAY_SEC,
          reachedDawn: false,
        });
        assert(!timed.dawn, 'survive-till-dawn must wait for 6 AM, not a 3-minute timer');

        const ticked = tickOnboarding(fresh, {
          talkedDealer: true,
          cashGained: true,
          openedOwlMart: true,
          playTime: DAWN_PLAY_SEC,
          reachedDawn: true,
        });
        assert(ticked.dealer && ticked.money && ticked.owl && ticked.dawn, 'real events should tick every box');
        assert(formatNightClock(0) === '11:00 PM', 'night starts at 11:00 PM');
        assert(formatNightClock(NIGHT_REAL_SEC) === '6:00 AM', 'night ends at 6:00 AM');
        assert(!reachedDawn(NIGHT_REAL_SEC - 1) && reachedDawn(NIGHT_REAL_SEC), 'dawn hits at the night length');
        assert(heatDecayPerSec(1) < heatDecayPerSec(0), 'late night heat sticks longer');
        assert(copHeatThreshold(1) < copHeatThreshold(0), 'late night cops notice sooner');
        assert(nightHeatFloor(0) === 0 && nightHeatFloor(1) > nightHeatFloor(0.4), 'street heat floor rises toward dawn');
        assert(nightHeatFloor(1, 1) + 6 <= copHeatThreshold(1, 1), 'innocent late-night heat stays below chase');
        assert(nightHeatFloor(1, 4) + 4 <= copHeatThreshold(1, 4), 'later nights still keep passive heat below chase');
        assert(crimeHeatMul(1, 2) > crimeHeatMul(0, 1), 'crime heat scales with night and clock');
        assert(copHeatThreshold(0.5, 2) < copHeatThreshold(0.5, 1), 'night 2 cops notice sooner');
        assert(readQaNightScale('example.com', '?qaNight=40', true) === 1, 'live hosts ignore qaNight');
        assert(readQaNightScale('127.0.0.1', '?qaNight=40', false) === 1, 'production builds ignore qaNight');
        assert(readQaNightScale('[::1]', '?qaNight=8', true) === 8, 'IPv6 localhost can use qaNight in dev');
        assert(NIGHT_REAL_SEC >= 12 * 60 && NIGHT_REAL_SEC <= 15 * 60, 'night length stays in the 12-15 minute window');

        const kept = tickOnboarding(ticked, {
          talkedDealer: false,
          cashGained: false,
          openedOwlMart: false,
          playTime: 0,
        });
        assert(kept.dealer && kept.money && kept.owl && kept.dawn, 'ticks must stick once earned');

        assert(shouldShowOnboarding({ dismissed: false, ticks: fresh }), 'new night shows checklist');
        assert(!shouldShowOnboarding({ dismissed: true, ticks: fresh }), 'dismiss hides checklist');
        assert(!shouldShowOnboarding({ dismissed: false, ticks: ticked }), 'completed checklist hides');
        assert(!shouldShowOnboarding({ dismissed: true, ticks: fresh }), 'returning dismissed save stays quiet');
        assert(shouldShowOnboarding({ dismissed: false, ticks: fresh }), 'in-progress continue can keep checklist');

        const carry = compassMarks({ stashOpen: true, questCarry: true, stash: { x: 19.4, z: 16 } });
        assert(!carry.some((m) => m.id === 'owl') && carry.some((m) => m.id === 'quest'), 'DROP replaces OWL while carrying');
        const nearOwl = visibleCompassMarks(carry, -42.2, 22.4);
        assert(!nearOwl.some((m) => m.id === 'quest'), 'nearby shop marks hide indoors');
        const stacked = spreadCompassSlots([
          { id: 'clip', label: 'CLIP', kind: 'shop', left: 4, edge: true },
          { id: 'fade', label: 'FADE', kind: 'shop', left: 4, edge: true },
          { id: 'stash', label: 'STASH', kind: 'stash', left: 4, edge: true },
        ]);
        assert(stacked[1].left - stacked[0].left >= 8.9 && stacked[2].left - stacked[1].left >= 8.9, 'edge marks keep separation');

        const store = new Map<string, string>();
        (globalThis as unknown as { localStorage: Storage }).localStorage = {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => { store.set(k, v); },
          removeItem: (k: string) => { store.delete(k); },
          clear: () => store.clear(),
          key: () => null,
          length: 0,
        };

        store.set('comedown_save_v1', JSON.stringify({ version: 1, cash: 12, playTime: 40 }));
        const legacy = loadSave();
        assert(!!legacy, 'legacy save should load');
        assert(legacy!.onboardingDismissed === true, 'legacy saves must not nag returning players');
        assert(legacy!.cash === 12, 'legacy cash must survive');
        assert(legacy!.nightIndex === 1, 'legacy saves start on night 1');
        assert(legacy!.nightClock === 40, 'legacy playTime seeds the night clock');
        assert(legacy!.atDawn === false, 'legacy saves are not already at dawn');
        assert(legacy!.nightCash0 === 12, 'legacy cash seeds the night cash baseline');
        assert(legacy!.nightXp0 === 0, 'legacy xp seeds the night xp baseline');
        assert(legacy!.nightCashEarned === 0, 'legacy saves start with zero night earnings');

        const next = freshSave();
        next.onboarding.dealer = true;
        next.onboardingDismissed = false;
        next.nightClock = 120;
        next.nightIndex = 2;
        next.nightBags = 3;
        next.nightFights = 4;
        assert(writeSave(next), 'writeSave should accept onboarding fields');
        const round = loadSave();
        assert(round?.onboarding.dealer === true, 'onboarding ticks persist');
        assert(round?.onboardingDismissed === false, 'dismiss flag persists');
        assert(round?.version === 1, 'save version stays 1');
        assert(round?.nightClock === 120, 'night clock persists');
        assert(round?.nightIndex === 2, 'night index persists');
        assert(round?.nightBags === 3 && round?.nightFights === 4, 'night stats persist');

        if (errors.length) {
          for (const err of errors) console.error('FAIL ' + err);
          process.exit(1);
        }
        console.log('wayfind validation passed');
      `,
      resolveDir: new URL('..', import.meta.url).pathname,
      sourcefile: 'validate-wayfind-entry.ts',
      loader: 'ts',
    },
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile,
    logLevel: 'silent',
  });
  await import(pathToFileURL(outfile).href);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
