import { readFileSync } from 'node:fs';
import { validateAdvisory } from '../src/lib/catalog.mjs';

validateAdvisory(JSON.parse(readFileSync(0, 'utf8')), process.argv[2]);
