// Copies the outlines of the pilot wards (WARDS in firebase/functions/src/shared/schemas.ts) from the
// Geodha app's ward data into src/data/ward-boundaries.json, which the app draws on its maps.
//
// Usage: npm run functions:build && node scripts/import-wards.mjs [path/to/geodha-org]
//   The Geodha repository defaults to ../geodha-org next to this one.
// BBMP 198 wards are matched by number in bbmpLegacyWardBoundaries.json (2015 map). GBA 369 wards are
// matched by name in wardBoundaries.json (2025 map), because GBA numbers restart in each of the five
// corporations. Each match is checked by name, so a renumbered ward stops the import.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { WARDS } = require('../firebase/functions/lib/shared/schemas.js');

const geodha = process.argv[2] ?? fileURLToPath(new URL('../../geodha-org', import.meta.url));
const read = (name) => JSON.parse(readFileSync(join(geodha, 'src/data', name), 'utf8'));
const SOURCES = {
  'BBMP 198': { file: 'bbmpLegacyWardBoundaries.json', match: (b, w) => String(b.wardNumber) === w.number },
  'GBA 369': { file: 'wardBoundaries.json', match: (b, w) => b.wardName === w.name },
};

const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const out = {};
for (const w of WARDS) {
  const src = SOURCES[w.delimitation];
  if (!src) throw new Error(`No boundary source for delimitation "${w.delimitation}" (ward ${w.id})`);
  const found = read(src.file).filter((b) => src.match(b, w));
  if (found.length !== 1) throw new Error(`Expected one boundary for ${w.label} in ${src.file}, found ${found.length}`);
  const [b] = found;
  if (norm(b.wardName) !== norm(w.name)) throw new Error(`${w.label}: ${src.file} names ward ${b.wardNumber} "${b.wardName}"`);
  // Rings are [lat, lng] pairs, the order Leaflet takes.
  out[w.id] = { name: w.name, delimitation: w.delimitation, source: src.file, coordinates: b.coordinates };
  console.log(`${w.label}: ${b.coordinates.length} points from ${src.file} (ward ${b.wardNumber})`);
}

const dest = new URL('../src/data/ward-boundaries.json', import.meta.url);
writeFileSync(dest, `${JSON.stringify(out)}\n`);
console.log(`Wrote ${fileURLToPath(dest)}`);
