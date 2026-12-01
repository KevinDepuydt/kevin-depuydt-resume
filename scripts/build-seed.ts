import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fromTranslations, SEED_TIMESTAMP } from '../src/core/seed/fromTranslations';
import type { LegacyTranslations, SeedFile } from '../src/core/seed/fromTranslations';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (lang: string): LegacyTranslations =>
  JSON.parse(readFileSync(resolve(root, `src/i18n/translations/${lang}.json`), 'utf8'));

const { library, cv } = fromTranslations(read('fr'), read('en'));
const seed: SeedFile = {
  schemaVersion: 1,
  exportedAt: SEED_TIMESTAMP,
  profile: library.profile,
  entries: library.entries,
  cvs: [cv],
  offers: [],
};

const out = resolve(root, 'src/data/seed.json');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(seed, null, 2)}\n`);
console.log(`Seed written to ${out}`);
