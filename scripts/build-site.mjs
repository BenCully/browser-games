import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const gameDir = resolve(root, 'games/comedown');
const outDir = resolve(root, 'dist');

execSync('npm install', { cwd: gameDir, stdio: 'inherit' });
execSync('npm run build', { cwd: gameDir, stdio: 'inherit' });

rmSync(outDir, { recursive: true, force: true });
mkdirSync(resolve(outDir, 'games/comedown'), { recursive: true });
cpSync(resolve(root, 'index.html'), resolve(outDir, 'index.html'));
cpSync(resolve(gameDir, 'dist'), resolve(outDir, 'games/comedown'), { recursive: true });

const og = resolve(root, 'og.jpg');
if (existsSync(og)) cpSync(og, resolve(outDir, 'og.jpg'));

console.log('Static site written to dist/');
