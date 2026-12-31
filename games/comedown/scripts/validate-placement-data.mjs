import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'comedown-placement-'));
const outfile = join(dir, 'check.mjs');

try {
  await build({
    stdin: {
      contents: `
        import { layoutPlacementSnapshot } from './src/game/layout-snapshot.ts';
        import { validatePlacement } from './src/game/placement.ts';
        const snapshot = layoutPlacementSnapshot();
        const errors = validatePlacement(snapshot);
        console.log('checked ' + snapshot.points.length + ' static spawns/props/homes against ' + snapshot.colliders.length + ' colliders');
        if (errors.length) {
          for (const err of errors) console.error('FAIL ' + err);
          process.exit(1);
        }
        console.log('static placement validation passed');
      `,
      resolveDir: new URL('..', import.meta.url).pathname,
      sourcefile: 'validate-placement-data-entry.ts',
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
