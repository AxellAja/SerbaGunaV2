'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const server = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'catalog.json'), 'utf8'));
const pub = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'catalog.json'), 'utf8'));

test('katalog server: endpoint punya provider, kunci isian unik, placeholder path lengkap', () => {
  assert.ok(server.endpoints.length > 0);
  for (const e of server.endpoints) {
    assert.ok(server.providers[e.provider], `provider ${e.provider}`);
    const keys = e.params.map((p) => p.key);
    assert.equal(new Set(keys).size, keys.length, `kunci ganda di ${e.id}`);
    assert.ok(e.params.every((p) => p.key), `param tanpa key di ${e.id}`);
    for (const m of e.path.matchAll(/\{([^}]+)\}/g)) assert.ok(e.params.some((p) => p.in === 'path' && p.name === m[1]), `${e.id}: {${m[1]}}`);
    assert.ok(!e.params.some((p) => /^(apikey|api_key|x-api-key|authorization)$/i.test(p.name)), `${e.id}: parameter key bocor ke katalog`);
  }
});

test('katalog publik: fitur konsisten dengan katalog server dan tidak membuka base URL', () => {
  assert.ok(pub.features.length > 0);
  const ids = new Set();
  for (const f of pub.features) {
    assert.ok(!ids.has(f.id), `fitur ganda ${f.id}`);
    ids.add(f.id);
    assert.ok(pub.categories.some((c) => c.id === f.category));
    assert.ok(f.servers.length > 0);
    for (const s of f.servers) assert.ok(pub.providers[s.provider]);
    const keys = f.fields.map((x) => x.key);
    assert.equal(new Set(keys).size, keys.length, `isian ganda di ${f.id}`);
  }
  assert.ok(!JSON.stringify(pub).includes('"base"'));
  const total = pub.features.reduce((n, f) => n + f.servers.length, 0);
  assert.equal(total, server.endpoints.length);
});

test('tidak ada rahasia di katalog, katalog sumber, maupun kode', () => {
  // Awalan kunci disusun dari potongan agar file tes ini tidak cocok dengan polanya sendiri.
  const prefixes = [['github', 'pat'].join('_') + '_', ['gencipta', 'live'].join('_') + '_', ['velyn', 'k'].join('-') + '-', ['fgsi', 'api'].join('') + '-'];
  const pattern = new RegExp('(' + prefixes.join('|') + '|[0-9a-f]{24})');
  const roots = ['catalog-src', 'data', 'public', 'api', 'scripts', 'test', 'docs'];
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]));
  for (const r of roots) {
    for (const f of walk(path.join(ROOT, r))) {
      if (/\.(woff2?|png|ico)$/.test(f)) continue;
      const text = fs.readFileSync(f, 'utf8');
      assert.ok(!pattern.test(text), `kemungkinan rahasia di ${path.relative(ROOT, f)}`);
    }
  }
});
