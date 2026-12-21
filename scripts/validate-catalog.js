#!/usr/bin/env node
'use strict';
/* Pemakaian: node scripts/validate-catalog.js catalog-src/<file>.json [...]  → exit 0 jika valid */
const fs = require('fs');
const path = require('path');
const { validateFile } = require('./lib/schema');

const files = process.argv.slice(2);
if (!files.length) {
  console.error('Pemakaian: node scripts/validate-catalog.js <file.json> [...]');
  process.exit(2);
}

let bad = 0;
for (const f of files) {
  let data;
  try {
    data = JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch (e) {
    console.error(`✗ ${f}: JSON tidak valid — ${e.message}`);
    bad++;
    continue;
  }
  const { errors, warnings } = validateFile(data);
  const n = Array.isArray(data.endpoints) ? data.endpoints.length : 0;
  if (errors.length) {
    bad++;
    console.error(`✗ ${path.basename(f)}: ${errors.length} error, ${warnings.length} peringatan, ${n} endpoint`);
    errors.slice(0, 40).forEach((m) => console.error('  ERROR  ' + m));
    if (errors.length > 40) console.error(`  … dan ${errors.length - 40} error lain`);
  } else {
    console.log(`✓ ${path.basename(f)}: valid — ${n} endpoint, ${warnings.length} peringatan`);
  }
  warnings.slice(0, 15).forEach((m) => console.log('  warn   ' + m));
  if (warnings.length > 15) console.log(`  … dan ${warnings.length - 15} peringatan lain`);
  if (!errors.length) {
    const byCat = {};
    for (const e of data.endpoints) byCat[e.category] = (byCat[e.category] || 0) + 1;
    console.log('  per kategori: ' + Object.entries(byCat).map(([k, v]) => `${k}=${v}`).join(', '));
  }
}
process.exit(bad ? 1 : 0);
