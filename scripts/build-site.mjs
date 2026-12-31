import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const gamesRoot = resolve(root, 'games');
const outDir = resolve(root, 'dist');

const games = readdirSync(gamesRoot)
  .filter((name) => {
    const dir = resolve(gamesRoot, name);
    return statSync(dir).isDirectory() && existsSync(resolve(dir, 'package.json'));
  })
  .sort();

if (games.length === 0) {
  throw new Error('No buildable games found under games/');
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
cpSync(resolve(root, 'index.html'), resolve(outDir, 'index.html'));
cpSync(resolve(root, '404.html'), resolve(outDir, '404.html'));

const og = resolve(root, 'og.jpg');
if (existsSync(og)) cpSync(og, resolve(outDir, 'og.jpg'));

for (const name of games) {
  const gameDir = resolve(gamesRoot, name);
  const hasLock = existsSync(resolve(gameDir, 'package-lock.json'));
  if (process.env.CI && !hasLock) {
    throw new Error(`${name} is missing package-lock.json`);
  }
  const install = hasLock ? 'npm ci' : 'npm install';
  execSync(install, { cwd: gameDir, stdio: 'inherit' });
  execSync('npm run build', { cwd: gameDir, stdio: 'inherit' });

  const built = resolve(gameDir, 'dist');
  if (!existsSync(built)) {
    throw new Error(`${name} build did not produce dist/`);
  }
  const dest = resolve(outDir, 'games', name);
  mkdirSync(dest, { recursive: true });
  cpSync(built, dest, { recursive: true });
}

console.log(`Static site written to dist/ with ${games.length} game${games.length === 1 ? '' : 's'}`);
