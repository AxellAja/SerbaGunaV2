#!/usr/bin/env node
'use strict';
/*
 * Menggabungkan catalog-src/*.json menjadi:
 *   data/catalog.json   → dibaca proxy (api/_lib/core.js): provider lengkap + endpoint + parameter
 *   public/catalog.json → dibaca browser: daftar fitur + isian form (tanpa base URL, tanpa API key)
 * Opsional: catalog-src/_overrides.json  { "disable": ["<id endpoint>"], "patch": { "<id endpoint>": { ...field } } }
 */
const fs = require('fs');
const path = require('path');
const { validateFile, CATEGORIES } = require('./lib/schema');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'catalog-src');

const CAT_META = {
  downloader: { title: 'Downloader', icon: 'downloader' },
  ai: { title: 'AI Chat', icon: 'ai' },
  'image-ai': { title: 'Gambar AI', icon: 'imageai' },
  maker: { title: 'Maker', icon: 'maker' },
  tools: { title: 'Alat', icon: 'tools' },
  info: { title: 'Info', icon: 'info' },
  news: { title: 'Berita', icon: 'news' },
  search: { title: 'Pencarian', icon: 'search' },
  islami: { title: 'Islami', icon: 'islami' },
  primbon: { title: 'Primbon', icon: 'primbon' },
  anime: { title: 'Anime', icon: 'anime' },
  random: { title: 'Acak', icon: 'random' },
  fun: { title: 'Hiburan', icon: 'fun' },
  music: { title: 'Musik', icon: 'music' }
};

const files = fs.readdirSync(SRC).filter((f) => f.endsWith('.json') && !f.startsWith('_')).sort();
const providers = {};
const endpoints = [];
const ids = new Set();
let failed = false;

for (const f of files) {
  const data = JSON.parse(fs.readFileSync(path.join(SRC, f), 'utf8'));
  const { errors, warnings } = validateFile(data);
  if (errors.length) {
    failed = true;
    console.error(`✗ ${f}: ${errors.length} error`);
    errors.slice(0, 20).forEach((m) => console.error('   ' + m));
    continue;
  }
  const p = data.provider;
  if (!providers[p.id]) providers[p.id] = { ...p };
  for (const e of data.endpoints) {
    const id = `${p.id}:${e.method}:${e.path}`;
    if (ids.has(id)) {
      console.warn(`! duplikat ${id} (${f}) dilewati`);
      continue;
    }
    ids.add(id);
    endpoints.push({ id, provider: p.id, ...JSON.parse(JSON.stringify(e)) });
  }
  if (warnings.length) console.log(`  ${f}: ${warnings.length} peringatan`);
}
if (failed) {
  console.error('\nBuild dibatalkan: perbaiki file di atas dulu.');
  process.exit(1);
}

// overrides
let overrides = { disable: [], patch: {} };
const ovPath = path.join(SRC, '_overrides.json');
if (fs.existsSync(ovPath)) overrides = { disable: [], patch: {}, ...JSON.parse(fs.readFileSync(ovPath, 'utf8')) };
const disabled = new Set(overrides.disable || []);
const out = endpoints.filter((e) => !disabled.has(e.id));
for (const e of out) if (overrides.patch && overrides.patch[e.id]) Object.assign(e, overrides.patch[e.id]);

// Kunci isian: dipakai browser & proxy untuk memetakan nilai antar-server (lewat `role`).
function assignKeys(e) {
  const counts = {};
  for (const p of e.params) {
    if (p.in === 'file') p.key = `file:${p.name}`;
    else if (p.role === 'other') p.key = `p:${p.name}`;
    else {
      counts[p.role] = (counts[p.role] || 0) + 1;
      p.key = counts[p.role] === 1 ? p.role : `${p.role}#${counts[p.role]}`;
    }
  }
}
for (const e of out) assignKeys(e);

const catOrder = Object.fromEntries(CATEGORIES.map((c, i) => [c, i]));
out.sort((a, b) => catOrder[a.category] - catOrder[b.category] || a.slug.localeCompare(b.slug) || a.provider.localeCompare(b.provider) || a.path.localeCompare(b.path));

const usedProviders = {};
for (const e of out) usedProviders[e.provider] = providers[e.provider];

// Fitur = gabungan endpoint dengan category+slug sama (satu fitur, beberapa "server").
const provIds = Object.keys(usedProviders).sort();
const rank = (e) => (e.tier === 'free' ? 0 : e.tier === 'unknown' ? 1 : 2) * 10 + (e.verified ? 0 : 5) + provIds.indexOf(e.provider);
const groups = new Map();
for (const e of out) {
  const id = `${e.category}/${e.slug}`;
  if (!groups.has(id)) groups.set(id, []);
  groups.get(id).push(e);
}
// Server cadangan yang butuh isian di luar isian server utama dijadikan fitur sendiri,
// supaya mode "Otomatis" tidak gagal karena isian kosong. Urutan server sama dengan di proxy.
const needs = (e) => e.params.filter((p) => p.required && p.default === undefined).map((p) => p.key);
for (const [id, list] of [...groups]) {
  list.sort((a, b) => rank(a) - rank(b));
  const known = new Set(list[0].params.map((p) => p.key));
  const rest = list.filter((e, i) => i > 0 && !needs(e).every((k) => known.has(k)));
  groups.set(id, list.filter((e) => !rest.includes(e)));
  for (const e of rest) {
    const altId = `${id}-${e.provider}`;
    const alt = { ...e, slug: `${e.slug}-${e.provider}`, title: `${e.title} (${providers[e.provider].name})` };
    if (!groups.has(altId)) groups.set(altId, []);
    groups.get(altId).push(alt);
    out[out.indexOf(e)] = alt;
  }
}

const features = [];
for (const [id, list] of groups) {
  const primary = list[0];
  const fields = [];
  const byKey = new Map();
  list.forEach((e, idx) => {
    for (const p of e.params) {
      let fld = byKey.get(p.key);
      if (!fld) {
        fld = { key: p.key, label: p.label, type: p.type, required: idx === 0 && p.required === true };
        if (p.placeholder) fld.placeholder = p.placeholder;
        if (p.options) fld.options = p.options;
        if (idx > 0) fld.extra = true;
        byKey.set(p.key, fld);
        fields.push(fld);
      }
      if (p.default !== undefined && fld.default === undefined) fld.default = p.default;
      if (p.required && p.default === undefined) fld.required = true;
    }
  });
  // yang wajib diisi pengguna tampil lebih dulu, yang sudah punya nilai bawaan menyusul
  fields.sort((a, b) => (a.default !== undefined) - (b.default !== undefined));
  const feat = {
    id,
    category: primary.category,
    slug: primary.slug,
    title: primary.title,
    desc: primary.desc,
    fields,
    servers: list.map((e) => ({ provider: e.provider, tier: e.tier, verified: e.verified }))
  };
  if (primary.family) feat.family = primary.family;
  if (primary.note) feat.note = primary.note;
  features.push(feat);
}
// Judul kembar antar kelompok efek diberi nama kelompoknya.
const FAMILY_LABEL = { textpro: 'TextPro', photooxy: 'PhotoOxy', ephoto: 'Ephoto' };
const titleKey = (f) => `${f.category}|${f.title.toLowerCase()}`;
const titleCount = {};
for (const f of features) titleCount[titleKey(f)] = (titleCount[titleKey(f)] || 0) + 1;
const dup = features.filter((f) => titleCount[titleKey(f)] > 1 && f.family);
for (const f of dup) f.title = `${f.title} (${FAMILY_LABEL[f.family]})`;

features.sort((a, b) => catOrder[a.category] - catOrder[b.category] || a.title.localeCompare(b.title, 'id'));

const generatedAt = new Date().toISOString();
const serverCatalog = { version: 1, generatedAt, providers: usedProviders, endpoints: out };

const countByCat = {};
for (const f of features) countByCat[f.category] = (countByCat[f.category] || 0) + 1;
const publicCatalog = {
  version: 1,
  generatedAt,
  categories: CATEGORIES.filter((c) => countByCat[c]).map((c) => ({ id: c, title: CAT_META[c].title, icon: CAT_META[c].icon, count: countByCat[c] })),
  providers: Object.fromEntries(Object.values(usedProviders).map((p) => [p.id, { id: p.id, name: p.name, keyRequired: p.keyRequired, notes: p.notes || '' }])),
  features
};

fs.mkdirSync(path.join(ROOT, 'data'), { recursive: true });
fs.mkdirSync(path.join(ROOT, 'public'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'data', 'catalog.json'), JSON.stringify(serverCatalog) + '\n');
fs.writeFileSync(path.join(ROOT, 'public', 'catalog.json'), JSON.stringify(publicCatalog) + '\n');

const byProv = {};
for (const e of out) byProv[e.provider] = (byProv[e.provider] || 0) + 1;
console.log(`✓ catalog: ${out.length} endpoint → ${features.length} fitur, ${Object.keys(usedProviders).length} provider (${disabled.size} dinonaktifkan)`);
console.log('  provider : ' + Object.entries(byProv).map(([k, v]) => `${k}=${v}`).join(', '));
console.log('  kategori : ' + Object.entries(countByCat).map(([k, v]) => `${k}=${v}`).join(', '));
