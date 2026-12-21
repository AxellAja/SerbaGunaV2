#!/usr/bin/env node
'use strict';
/*
 * Mengubah daftar mentah hasil membaca dokumentasi (catalog-src/raw/<provider>.psv)
 * menjadi catalog-src/<provider>.json sesuai docs/CATALOG_SCHEMA.md, lalu memvalidasinya.
 *
 * Format baris raw (header "@Kategori" menentukan kategori sumber untuk baris di bawahnya):
 *   lol : TIER|METHOD|PATH|PARAM,PARAM|JUDUL|KATEGORI        (kolom KATEGORI boleh dihilangkan bila ada header @)
 *   nex : METHOD|PATH|PARAM*,PARAM|JUDUL                     (* = wajib)
 * Hanya endpoint GET yang dipakai. Endpoint stateful / data pribadi dilewati (SKIP); validator menolak kata terlarang.
 */
const fs = require('fs');
const path = require('path');
const { validateFile } = require('./lib/schema');

const ROOT = path.join(__dirname, '..');
const RAW = path.join(ROOT, 'catalog-src', 'raw');
const OUT = path.join(ROOT, 'catalog-src');

const PROVIDERS = {
  lolhuman: {
    format: 'lol',
    provider: {
      id: 'lolhuman',
      name: 'LoL Human',
      base: 'https://api.lolhuman.xyz',
      auth: { type: 'query', name: 'apikey' },
      keyRequired: true,
      docs: 'https://api.lolhuman.xyz/feature/all',
      notes: 'Key wajib (parameter apikey). Sebagian endpoint Premium; kuota key terbatas.'
    },
    catmap: {
      downloader: 'downloader', 'image processing': 'image-ai', 'image creator': 'maker', 'textpro.me': 'maker', 'photo oxy': 'maker',
      ephoto360: 'maker', photofunia: 'maker', 'random image': 'random', 'random text': 'random', searcher: 'search', information: 'info',
      islami: 'islami', primbon: 'primbon', 'anime manga': 'anime', 'movie story': 'info', entertainment: 'fun', meme: 'fun', game: 'fun',
      news: 'news', education: 'info', converter: 'tools', other: 'tools'
    },
    family: { 'textpro.me': 'textpro', 'photo oxy': 'photooxy', ephoto360: 'ephoto' }
  },
  nexray: {
    format: 'nex',
    provider: {
      id: 'nexray',
      name: 'Nexray',
      base: 'https://api.nexray.eu.cc',
      auth: { type: 'none' },
      keyRequired: false,
      docs: 'https://api.nexray.eu.cc/category',
      notes: 'Dokumentasi tidak menyebut apiKey; kebutuhan key belum dipastikan. Base URL diambil dari domain dokumentasi.'
    },
    catmap: {
      ai: 'ai', anime: 'anime', berita: 'news', canvas: 'maker', downloader: 'downloader', editor: 'image-ai', ephoto: 'maker', fun: 'fun',
      games: 'fun', information: 'info', maker: 'maker', primbon: 'primbon', random: 'random', search: 'search', textpro: 'maker', tools: 'tools', uploader: 'tools'
    },
    family: { ephoto: 'ephoto', textpro: 'textpro' }
  },
  gencipta: {
    format: 'nex',
    provider: {
      id: 'gencipta',
      name: 'Gencipta',
      base: 'https://gateway.gencipta.com',
      auth: { type: 'header', name: 'Authorization', prefix: 'Bearer ' },
      keyRequired: true,
      docs: 'https://api.gencipta.com/id/docs',
      notes: 'Key wajib (header Authorization: Bearer). Baru satu endpoint yang terbaca dari dokumentasi.'
    },
    catmap: { downloader: 'downloader' }
  }
};

// Endpoint yang sengaja dilewati: butuh state antar-panggilan, analisis wajah orang, atau varian versi lama.
const SKIP = [/akinator/i, /agedetect|age detection/i, /\/v\d+\//];

const CANON = [
  [/^youtube[- ]?mp3$|^ytmp3$/i, 'youtube-mp3'], [/^youtube[- ]?mp4$|^ytmp4$/i, 'youtube-mp4'], [/^yt[- ]?play$/i, 'youtube-play'],
  [/^yt[- ]?playvid$/i, 'youtube-playvid'], [/^tiktok$/i, 'tiktok'], [/^instagram$/i, 'instagram'], [/^facebook$/i, 'facebook'],
  [/^twitter$/i, 'twitter'], [/^spotify$/i, 'spotify'], [/^soundcloud$/i, 'soundcloud'], [/^pinterest$/i, 'pinterest'],
  [/^media ?fire$/i, 'mediafire'], [/^mega$/i, 'mega'], [/^cap ?cut$/i, 'capcut'], [/^threads$/i, 'threads'], [/^google ?drive$/i, 'gdrive'],
  [/^github$/i, 'github'], [/^apk downloader$/i, 'apk'], [/^douyin$/i, 'douyin'], [/^bilibili$/i, 'bilibili'], [/^likee$/i, 'likee'],
  [/^terabox$/i, 'terabox'], [/^s ?file$/i, 'sfile'], [/^arti mimpi$/i, 'arti-mimpi'], [/^arti nama$/i, 'arti-nama'],
  [/^asmaul husna$/i, 'asmaul-husna'], [/^anime search$/i, 'anime-search'], [/^audio (surah|ayat)$/i, (m) => `quran-audio-${m[1].toLowerCase()}`]
];

const slugify = (s) =>
  String(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/g, '') || 'fitur';

function canonSlug(title, family) {
  for (const [re, out] of CANON) {
    const m = title.match(re);
    if (m) return typeof out === 'function' ? out(m) : out;
  }
  return family ? `${family}-${slugify(title)}` : slugify(title);
}

const LABELS = {
  url: 'Link', link: 'Link', img: 'URL gambar', image: 'URL gambar', text: 'Teks', teks: 'Teks', query: 'Kata kunci', q: 'Kata kunci',
  nama: 'Nama', name: 'Nama', surah: 'Nomor surah', ayat: 'Nomor ayat', package: 'Nama paket', quality: 'Kualitas', resolusi: 'Resolusi'
};
function paramMeta(name) {
  const n = name.toLowerCase();
  if (['url', 'link', 'urls'].includes(n)) return { type: 'url', role: 'url', label: 'Link', placeholder: 'https://…' };
  if (['img', 'image', 'imageurl', 'image_url', 'gambar'].includes(n)) return { type: 'url', role: 'imageurl', label: 'URL gambar', placeholder: 'https://…/gambar.jpg' };
  if (n === 'text' || n === 'teks') return { type: 'textarea', role: 'text', label: 'Teks' };
  if (/^text\d$/.test(n)) return { type: 'text', role: 'text', label: `Teks ${n.slice(4)}` };
  if (['query', 'q', 'search', 'keyword'].includes(n)) return { type: 'text', role: 'query', label: 'Kata kunci' };
  if (['prompt', 'message', 'msg', 'content', 'pesan', 'question'].includes(n)) return { type: 'textarea', role: 'prompt', label: 'Pesan / prompt' };
  if (['nama', 'name', 'username'].includes(n)) return { type: 'text', role: 'name', label: 'Nama' };
  if (['lang', 'language', 'bahasa'].includes(n)) return { type: 'text', role: 'lang', label: 'Kode bahasa', placeholder: 'id' };
  if (['surah', 'ayat', 'id', 'nomor', 'number'].includes(n)) return { type: 'number', role: 'id', label: LABELS[n] || 'Nomor' };
  return { type: 'text', role: 'other', label: LABELS[n] || n.charAt(0).toUpperCase() + n.slice(1) };
}

const DESC = {
  downloader: (t) => `Unduh media dari ${t.replace(/ downloader$/i, '')} lewat tautan.`,
  ai: (t) => `Ngobrol dengan ${t}.`,
  'image-ai': (t) => `Olah gambar: ${t}.`,
  maker: (t) => `Buat gambar/teks dengan efek ${t}.`,
  tools: (t) => `Alat bantu: ${t}.`,
  info: (t) => `Info: ${t}.`,
  news: (t) => `Berita: ${t}.`,
  search: (t) => `Cari lewat ${t}.`,
  islami: (t) => `Islami: ${t}.`,
  primbon: (t) => `Primbon: ${t}.`,
  anime: (t) => `Anime dan manga: ${t}.`,
  random: (t) => `Hasil acak: ${t}.`,
  fun: (t) => `Hiburan: ${t}.`,
  music: (t) => `Musik: ${t}.`
};

const SAMPLE_IMG = 'https://upload.wikimedia.org/wikipedia/commons/4/47/PNG_transparency_demonstration_1.png';
function exampleFor(ep) {
  const ex = {};
  for (const p of ep.params) {
    if (!p.required) continue;
    let v;
    if (p.role === 'url') v = ep.slug.startsWith('youtube') ? 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' : ep.slug === 'tiktok' ? 'https://vt.tiktok.com/ZS5Qg6VKa/' : undefined;
    else if (p.role === 'imageurl') v = SAMPLE_IMG;
    else if (p.role === 'text') v = 'SerbaGuna';
    else if (p.role === 'query') v = 'naruto';
    else if (p.role === 'name') v = 'Budi';
    else if (p.role === 'id') v = 1;
    else if (p.role === 'lang') v = 'id';
    else if (p.name === 'package') v = 'com.whatsapp';
    if (v === undefined) return undefined;
    ex[p.name] = v;
  }
  return ex;
}

function splitParams(s) {
  return (s || '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => ({ name: x.replace(/\(file\)|\*/g, '').trim(), file: /\(file\)/.test(x), req: x.includes('*') }));
}

function parseRaw(text, fmt) {
  const rows = [];
  let cat = null;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('@')) {
      cat = line.slice(1).trim();
      continue;
    }
    const f = line.split('|').map((s) => s.trim());
    if (fmt === 'lol') {
      const [tier, method, p, params, title, c] = f;
      rows.push({ tier: /premium/i.test(tier) ? 'premium' : 'free', method, path: p, params: splitParams(params), title, cat: c || cat });
    } else {
      const [method, p, params, title] = f;
      rows.push({ tier: 'unknown', method, path: p, params: splitParams(params), title, cat });
    }
  }
  return rows;
}

let bad = 0;
for (const [pid, cfg] of Object.entries(PROVIDERS)) {
  const file = path.join(RAW, `${pid}.psv`);
  if (!fs.existsSync(file)) continue;
  const rows = parseRaw(fs.readFileSync(file, 'utf8'), cfg.format);
  const used = new Set();
  const endpoints = [];
  let skipped = 0;
  for (const r of rows) {
    const catKey = String(r.cat || '').toLowerCase();
    const category = cfg.catmap[catKey];
    if (!category || !/GET/i.test(r.method) || SKIP.some((re) => re.test(r.path) || re.test(r.title)) || r.params.some((p) => p.file)) {
      skipped++;
      continue;
    }
    const family = (cfg.family || {})[catKey] || null;
    let slug = canonSlug(r.title, family);
    if (used.has(slug)) {
      let n = 2;
      while (used.has(`${slug}-${n}`)) n++;
      slug = `${slug}-${n}`;
    }
    used.add(slug);

    const params = [];
    const inPath = new Set();
    for (const m of r.path.matchAll(/\{([^}]+)\}/g)) {
      const meta = paramMeta(m[1]);
      inPath.add(m[1]);
      params.push({ name: m[1], in: 'path', type: meta.type === 'textarea' ? 'text' : meta.type, role: meta.role, required: true, label: meta.label });
    }
    for (const p of r.params) {
      if (inPath.has(p.name)) continue;
      const meta = paramMeta(p.name);
      const prm = { name: p.name, in: 'query', type: meta.type, role: meta.role, required: cfg.format === 'lol' ? true : p.req, label: meta.label };
      if (meta.placeholder) prm.placeholder = meta.placeholder;
      params.push(prm);
    }
    const ep = {
      category,
      slug,
      title: r.title.slice(0, 60),
      desc: DESC[category](r.title).slice(0, 120),
      method: 'GET',
      path: r.path,
      params,
      tier: r.tier,
      verified: true
    };
    if (family) ep.family = family;
    const ex = exampleFor(ep);
    if (ex) ep.example = ex;
    endpoints.push(ep);
  }
  const data = { provider: cfg.provider, endpoints };
  const { errors, warnings } = validateFile(data);
  if (errors.length) {
    bad++;
    console.error(`✗ ${pid}: ${errors.length} error`);
    errors.slice(0, 15).forEach((m) => console.error('   ' + m));
    continue;
  }
  fs.writeFileSync(path.join(OUT, `${pid}.json`), JSON.stringify(data, null, 1) + '\n');
  console.log(`✓ ${pid}.json: ${endpoints.length} endpoint (${skipped} dilewati, ${warnings.length} peringatan)`);
}
process.exit(bad ? 1 : 0);
