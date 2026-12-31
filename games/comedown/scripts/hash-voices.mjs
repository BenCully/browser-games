import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const distVoices = resolve(import.meta.dirname, '..', 'dist', 'voices');
const manifestPath = resolve(distVoices, 'manifest.json');
const hashedDir = resolve(distVoices, 'h');

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
mkdirSync(hashedDir, { recursive: true });

const hashedBySource = new Map();

for (const clip of Object.values(manifest)) {
  const sourceRel = clip.file;
  if (typeof sourceRel !== 'string' || !sourceRel.startsWith('voices/')) {
    throw new Error(`Unexpected voice path: ${sourceRel}`);
  }
  if (hashedBySource.has(sourceRel)) {
    clip.file = hashedBySource.get(sourceRel);
    continue;
  }
  const sourceName = sourceRel.slice('voices/'.length);
  if (sourceName.includes('/')) {
    throw new Error(`Voice file must sit directly under voices/: ${sourceRel}`);
  }
  const bytes = readFileSync(resolve(distVoices, sourceName));
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
  const hashedRel = `voices/h/${hash}.mp3`;
  writeFileSync(resolve(hashedDir, `${hash}.mp3`), bytes);
  hashedBySource.set(sourceRel, hashedRel);
  clip.file = hashedRel;
}

for (const name of readdirSync(distVoices)) {
  if (name.endsWith('.mp3')) rmSync(resolve(distVoices, name));
}

writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Hashed ${hashedBySource.size} voice clips into voices/h/`);
