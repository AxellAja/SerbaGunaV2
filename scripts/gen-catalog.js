#!/usr/bin/env node
'use strict';
/*
 * Mengubah daftar mentah dari dokumentasi (catalog-src/raw/<provider>.psv)
 * menjadi catalog-src/<provider>.json sesuai docs/CATALOG_SCHEMA.md.
 *
 * Format baris raw (header "@Kategori" menentukan kategori sumber untuk baris di bawahnya):
 *   lol : TIER|METHOD|PATH|PARAM,PARAM|JUDUL[|KATEGORI]
 *   nex : METHOD|PATH|PARAM*,PARAM|JUDUL            (* = wajib)
 * Hanya endpoint GET tanpa unggah file yang dipakai. Yang termasuk SKIP atau daftar larangan validator dilewati.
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
      id: 'lolhuman', name: 'LoL Human', base: 'https://api.lolhuman.xyz', auth: { type: 'query', name: 'apikey' }, keyRequired: true,
      docs: 'https://api.lolhuman.xyz/feature/all', notes: 'Key wajib (parameter apikey). Sebagian endpoint Premium; kuota key terbatas.'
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
      id: 'nexray', name: 'Nexray', base: 'https://api.nexray.eu.cc', auth: { type: 'none' }, keyRequired: false,
      docs: 'https://api.nexray.eu.cc/category', notes: 'Tidak memerlukan API key.'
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
      id: 'gencipta', name: 'Gencipta', base: 'https://gateway.gencipta.com', auth: { type: 'header', name: 'Authorization', prefix: 'Bearer ' }, keyRequired: true,
      docs: 'https://api.gencipta.com/id/docs', notes: 'Key wajib (header Authorization: Bearer). Baru satu endpoint yang terbaca dari dokumentasi.'
    },
    catmap: { downloader: 'downloader' }
  }
};

// Dilewati: butuh state, data pribadi/pelacakan orang, rekening/tagihan, penipuan/OTP, spam, bypass, konten tidak aman, wajah/deepfake.
const SKIP = [
  /akinator/i, /(age|face|gender)[ -]?detect/i, /faceswap/i, /reverse/i, /konachan|pixiv/i, /happymod|happymood|moddroid/i,
  /groupwhatsapp|groupsor|group whatsapp/i, /tiktokuser|igstory|ig-highlights|facebook\?|\/search\/facebook/i, /\/search\/terabox/i,
  /cektagihan|check-rekening|nikparse|trackip|subdomain|tiktokearnings/i, /temp-nexray|virtual-number|\/vcc\b|webphishing|webtozip|spamngl/i,
  /nsfw|bypass|\/skip\//i, /\/ai\/(dgaf|dolphin|venice|hammer)\b/i, /urdict|html2img/i,
  // membobol paywall, membuang watermark, foto orang jadi video bebas, situs yang lekat dengan video dewasa
  /\/downloader\/(scribd|videy)$/i, /dewatermark/i, /\/ai\/veo3$/i,
  // pembuat bukti/percakapan/unggahan palsu atau kutipan atas nama orang
  /fake|\/maker\/(v\d+\/)?iqc$|\/maker\/(qc|ustadz)$/i,
  // foto orang sungguhan acak, data diri buatan, karakter anak, kategori dewasa
  /\/random2?\/(cecan|cogan|pap|people|loli|shota|kanna|sagiri|elf|ba|anime)(\/|$)|\/random2\/|\/sfw\/megumin$/i,
  // situs anime/komik bajakan, efek yang merendahkan, merek situs dewasa, humor gelap
  /\/anime\/(anichin|samehadaku|komiku)|kusonime|otakudesu|neonime|storynime/i, /\/ephoto\/hitam$|pornhub|darkjoke|kannagen/i
];
// Varian versi lama dilewati, kecuali yang tidak punya versi tanpa nomor.
const VERSIONED_OK = ['/tools/v1/youtube-summarize', '/ai/v1/flux', '/ai/v1/text2image', '/ephoto/v2/figure', '/textpro/v5/graffiti'];
const isOldVersion = (p) => /\/v\d+\//.test(p) && !VERSIONED_OK.includes(p);

// Path contoh di dokumentasi → pola dengan parameter. null = dilewati (parameternya tidak jelas / menyasar akun orang).
const REWRITE = {
  '/api/translate/auto/id': { path: '/api/translate/{dari}/{ke}', example: { dari: 'auto', ke: 'id', text: 'Good morning' }, defaults: { dari: 'auto', ke: 'id' }, roles: { ke: 'lang' } },
  '/api/kodepos': { example: { query: 'Menteng' } },
  '/api/jadian/20/12/2020': { path: '/api/jadian/{tanggal}/{bulan}/{tahun}', title: 'Tanggal jadian', example: { tanggal: '20', bulan: '12', tahun: '2020' } },
  '/api/jodoh/nama1/nama2': { path: '/api/jodoh/{nama1}/{nama2}', example: { nama1: 'Budi', nama2: 'Ani' } },
  '/api/weton/11/11/2011': { path: '/api/weton/{tanggal}/{bulan}/{tahun}', example: { tanggal: '11', bulan: '11', tahun: '2011' } },
  '/api/zodiak/leo': { path: '/api/zodiak/{zodiak}', example: { zodiak: 'leo' } },
  '/primbon/tafsirmimpi': { title: 'Arti Mimpi', roles: { mimpi: 'query' } },
  '/api/simi': { title: 'Simi Simi', defaults: { badword: 'false' } },
  '/api/openai': { title: 'OpenAI', defaults: { user: 'oezylabs' } },
  '/api/openai-turbo': { title: 'GPT-3.5 Turbo', defaults: { system: 'Kamu asisten yang membantu.' } },
  '/api/searchplace': { example: { query: 'Monas' } },
  '/api/superhero': { example: { query: 'batman' } },
  '/api/callingcode/62': { path: '/api/callingcode/{kode}', example: { kode: '62' } },
  '/api/countdown/12/12/2025': { path: '/api/countdown/{tanggal}/{bulan}/{tahun}', example: { tanggal: '12', bulan: '12', tahun: '2027' } },
  '/api/cuaca/yogyakarta': { path: '/api/cuaca/{kota}', title: 'Cuaca', example: { kota: 'yogyakarta' } },
  '/api/cuaca': { title: 'Cuaca (koordinat)', example: { latitude: '-7.80', longitude: '110.37' } },
  '/api/jadwaltv/antv': { path: '/api/jadwaltv/{channel}', title: 'Jadwal TV', example: { channel: 'antv' } },
  '/api/jadwaltv/now': { title: 'Jadwal TV sekarang' },
  '/api/quran/18': { path: '/api/quran/{surah}', title: 'Surah', example: { surah: '18' } },
  '/api/quran/18/1': { path: '/api/quran/{surah}/{ayat}', title: 'Ayat', example: { surah: '18', ayat: '1' } },
  '/api/quran/18/1-10': null,
  '/api/quran/audio/18/1': { path: '/api/quran/audio/{surah}/{ayat}', example: { surah: '1', ayat: '1' } },
  '/api/quran/audio/18': { path: '/api/quran/audio/{surah}', example: { surah: '1' } },
  '/api/hadits/detail/Sunan_Tirmidzi/1769': { path: '/api/hadits/detail/{kitab}/{nomor}', example: { kitab: 'Sunan_Tirmidzi', nomor: '1769' } },
  '/api/hadits/search': null,
  '/api/sholat/yogyakarta': { path: '/api/sholat/{kota}', example: { kota: 'yogyakarta' } },
  '/api/kisahnabi/muhammad': { path: '/api/kisahnabi/{nabi}', example: { nabi: 'muhammad' } },
  '/api/niatsholat/subuh': { path: '/api/niatsholat/{waktu}', example: { waktu: 'subuh' } },
  '/api/joox/842NlZjc2r8yMBy9xZqXgA==': null,
  '/api/pixivdl/63456028': null,
  '/api/igstory/jeromepolin': null,
  '/api/ig-highlights': null,
  '/api/chord': null
};

// Kategori khusus per path (menimpa kategori halaman dokumentasi).
const CAT_BY_PATH = [
  [/^\/ai\/(deepimg|magicstudio|ideogram|sologo|v1\/flux|v1\/text2image|writecreamimg|image2prompt|veo2|veo3|vider)$/, 'image-ai'],
  [/^\/ai\/suno$/, 'music'],
  [/^\/ai\/(gemini-tts|dracin-tts|screnapp|grammarcheck)$/, 'tools'],
  [/^\/tools\/(blurface|colorize|dewatermark|enhancer|hdvideo|remini|removebg|unblur|upscale|wink)$/, 'image-ai'],
  [/^\/tools\/(removevokal|whatsmusic)$/, 'music'],
  [/^\/tools\/winrate-mlbb$/, 'fun'],
  [/^\/tools\/(alightmotion|telegram-sticker)$/, 'downloader'],
  [/^\/information\/jadwalsholat$|^\/api\/sholat\//, 'islami'],
  [/^\/api\/translate\//, 'tools'],
  [/^\/api\/(ytsearch|spotifysearch|ighashtag)$/, 'search'],
  [/^\/ephoto\//, 'image-ai'],
  [/^\/api\/(openai|openai-turbo|simi)$/, 'ai'],
  [/^\/api\/(meme\d+|memecreator|memegen|stickermeme|creator\/)/, 'maker']
];

const CANON = [
  [/^youtube[- ]?(mp3|audio)$|^ytmp3$/i, 'youtube-mp3'], [/^youtube[- ]?(mp4|video)$|^ytmp4$/i, 'youtube-mp4'], [/^(yt|youtube)[- ]?play$/i, 'youtube-play'],
  [/^yt[- ]?playvid$/i, 'youtube-playvid'], [/^tiktok( no wm)?$/i, 'tiktok'], [/^instagram$/i, 'instagram'], [/^facebook$/i, 'facebook'],
  [/^twitter$/i, 'twitter'], [/^spotify( search)?$/i, 'spotify'], [/^soundcloud$/i, 'soundcloud'], [/^pinterest( search)?$/i, 'pinterest'],
  [/^media ?fire$/i, 'mediafire'], [/^mega$/i, 'mega'], [/^cap ?cut$/i, 'capcut'], [/^threads$/i, 'threads'], [/^google ?drive$/i, 'gdrive'],
  [/^github$/i, 'github'], [/^apk downloader$/i, 'apk'], [/^douyin$/i, 'douyin'], [/^bilibili$/i, 'bilibili'], [/^likee$/i, 'likee'],
  [/^terabox$/i, 'terabox'], [/^s ?file$/i, 'sfile'], [/^snack ?video$/i, 'snackvideo'], [/^telegram stickers?$/i, 'telegram-sticker'],
  [/^youtube( search)?$/i, 'youtube'], [/^(google ?)?play ?store$/i, 'playstore'], [/^(lirik|lyrics)$/i, 'lirik'], [/^google( image( search)?)?$/i, 'google-image'],
  [/^arti mimpi$/i, 'arti-mimpi'], [/^arti nama$/i, 'arti-nama'], [/^asmaul husna$/i, 'asmaul-husna'], [/^anime search$/i, 'anime-search'],
  [/^jadwal[- ]?sholat$/i, 'jadwal-sholat'], [/^jadwal[- ]?(bola|sepak ?bola)$/i, 'jadwal-bola'], [/^jadwal[- ]?tv$/i, 'jadwal-tv'], [/gempa$/i, 'gempa'],
  [/^chat ?gpt$/i, 'chat-gpt'], [/^gemini$/i, 'chat-gemini'], [/^claude$/i, 'chat-claude'], [/^deepseek$/i, 'chat-deepseek'], [/^copilot$/i, 'chat-copilot'],
  [/^audio (surah|ayat)$/i, (m) => `quran-audio-${m[1].toLowerCase()}`]
];

const TITLES = {
  '/search/googleimage': 'Google Image', '/information/curs': 'Kurs mata uang', '/information/gempa': 'Info Gempa',
  '/search/resep': 'Resep masakan', '/tools/tts-google': 'Teks ke suara (Google)', '/ai/gemini-tts': 'Teks ke suara (Gemini)',
  '/ai/image2prompt': 'Gambar ke prompt', '/ai/screnapp': 'Tanya tentang gambar', '/ai/dracin-tts': 'Teks ke suara (Dracin)',
  '/tools/emojigif': 'Emoji GIF', '/tools/emojimix': 'Emoji Mix', '/tools/blurface': 'Blur wajah', '/tools/ocr': 'Baca teks di gambar',
  '/tools/whatsmusic': 'Kenali lagu', '/search/npmjs': 'NPM Package', '/tools/v1/youtube-summarize': 'Ringkas video YouTube',
  '/downloader/ytplayvid': 'Youtube Play (video)', '/ephoto/v2/figure': 'Figure', '/textpro/v5/graffiti': 'Graffiti',
  '/maker/attp': 'ATTP', '/maker/ttp': 'TTP (teks jadi gambar)', '/maker/balogo': 'Logo ala Blue Archive', '/maker/codesnap': 'Gambar potongan kode',
  '/maker/msg': 'Kotak pesan Windows', '/maker/nulis': 'Tulisan tangan', '/maker/smeme': 'Meme dari gambar latar',
  '/api/memecreator': 'Meme dari gambar', '/api/memegen': 'Meme teks atas-bawah', '/api/stickermeme': 'Stiker meme', '/api/onecak': 'Meme 1cak',
  '/api/wait': 'Kenali anime dari gambar', '/api/wmit': 'Kenali manga dari gambar', '/games/islamic': 'Kuis Islami',
  '/games/tebakkimia': 'Tebak Unsur Kimia', '/games/tebaklirik': 'Tebak Lirik Lagu', '/games/tebaktebakan': 'Tebak Tebakan Jenaka',
  '/primbon/penyakit': 'Potensi penyakit (primbon)'
};

const slugify = (s) =>
  String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/g, '') || 'fitur';

function canonSlug(title, family) {
  for (const [re, out] of CANON) {
    const m = title.match(re);
    if (m) return typeof out === 'function' ? out(m) : out;
  }
  return family ? `${family}-${slugify(title)}` : slugify(title);
}

const LABELS = {
  package: 'Nama paket', quality: 'Kualitas', resolusi: 'Resolusi', type: 'Tipe', format: 'Format', emoji: 'Emoji', emoji1: 'Emoji 1', emoji2: 'Emoji 2',
  noresi: 'Nomor resi', ekspedisi: 'Ekspedisi (mis. jne)', amount: 'Jumlah', source: 'Mata uang asal (mis. USD)', target: 'Mata uang tujuan (mis. IDR)',
  kota: 'Kota', kota1: 'Kota asal', kota2: 'Kota tujuan', from: 'Asal', to: 'Tujuan', channel: 'Channel TV', latitude: 'Latitude', longitude: 'Longitude',
  total_match: 'Total pertandingan', wr_now: 'Win rate sekarang (%)', wr_target: 'Win rate target (%)', logic: 'Instruksi / peran AI',
  session_id: 'ID sesi', model: 'Model', mode: 'Mode', template: 'Template', speed: 'Kecepatan', volume: 'Volume', music: 'Musik latar',
  ratio: 'Rasio', length: 'Panjang', creative: 'Kreativitas', page: 'Halaman', theme: 'Tema', kode: 'Kode negara', tanggal: 'Tanggal', bulan: 'Bulan',
  tahun: 'Tahun', zodiak: 'Zodiak (mis. leo)', mimpi: 'Mimpi kamu', phone_number: 'Nomor HP', nama1: 'Nama pertama', nama2: 'Nama kedua',
  tanggal1: 'Tanggal lahir 1', bulan1: 'Bulan lahir 1', tahun1: 'Tahun lahir 1', tanggal2: 'Tanggal lahir 2', bulan2: 'Bulan lahir 2', tahun2: 'Tahun lahir 2',
  texttop: 'Teks atas', textbottom: 'Teks bawah', text_atas: 'Teks atas', text_bawah: 'Teks bawah', background: 'Latar (URL gambar)', color: 'Warna (mis. white)',
  title: 'Judul', icon: 'Ikon', likes: 'Jumlah like', nickname: 'Nickname', style: 'Gaya', system: 'Instruksi / peran AI', user: 'ID pengguna', badword: 'Kata kasar (true/false)', dari: 'Bahasa asal (auto/en/id)', ke: 'Bahasa tujuan (id/en)', kitab: 'Nama kitab', nomor: 'Nomor', nabi: 'Nama nabi', waktu: 'Waktu sholat'
};
function paramMeta(name, category) {
  const n = name.toLowerCase();
  if (['url', 'link', 'urls'].includes(n)) return { type: 'url', role: 'url', label: 'Link', placeholder: 'https://…' };
  if (['img', 'image', 'imageurl', 'image_url', 'url_image', 'gambar'].includes(n)) return { type: 'url', role: 'imageurl', label: 'URL gambar', placeholder: 'https://…/gambar.jpg' };
  if (n === 'avatar') return { type: 'url', role: 'imageurl', label: 'URL foto', placeholder: 'https://…' };
  if (n === 'code') return { type: 'textarea', role: 'other', label: 'Kode' };
  if (n === 'text' || n === 'teks') return category === 'ai' ? { type: 'textarea', role: 'prompt', label: 'Pesan' } : { type: 'textarea', role: 'text', label: 'Teks' };
  if (/^text\d$/.test(n)) return { type: 'text', role: 'text', label: `Teks ${n.slice(4)}` };
  if (['query', 'q', 'search', 'keyword'].includes(n)) return { type: 'text', role: 'query', label: 'Kata kunci' };
  if (['prompt', 'message', 'msg', 'content', 'pesan', 'question'].includes(n)) return { type: 'textarea', role: 'prompt', label: 'Pesan / prompt' };
  if (['nama', 'name'].includes(n)) return { type: 'text', role: 'name', label: 'Nama' };
  if (['lang', 'language', 'bahasa'].includes(n)) return { type: 'text', role: 'lang', label: 'Kode bahasa', placeholder: 'id' };
  if (['surah', 'ayat', 'id'].includes(n)) return { type: 'number', role: 'id', label: n === 'surah' ? 'Nomor surah' : n === 'ayat' ? 'Nomor ayat' : 'Nomor' };
  return { type: 'text', role: 'other', label: LABELS[n] || n.charAt(0).toUpperCase() + n.slice(1) };
}

const DESC = {
  downloader: (t) => `Unduh dari ${t.replace(/ downloader$/i, '')} lewat tautan.`,
  ai: (t) => `Ngobrol dengan ${t}.`,
  'image-ai': (t) => `Gambar dan video AI: ${t}.`,
  maker: (t) => `Buat gambar atau teks dengan efek ${t}.`,
  tools: (t) => `Alat bantu: ${t}.`,
  info: (t) => `Info: ${t}.`,
  news: (t) => `Berita terbaru dari ${t}.`,
  search: (t) => `Cari di ${t}.`,
  islami: (t) => `Islami: ${t}.`,
  primbon: (t) => `Primbon: ${t}.`,
  anime: (t) => `Anime dan manga: ${t}.`,
  random: (t) => `Hasil acak: ${t}.`,
  fun: (t) => `Hiburan: ${t}.`,
  music: (t) => `Musik: ${t}.`
};

const SAMPLE_IMG = 'https://upload.wikimedia.org/wikipedia/commons/4/47/PNG_transparency_demonstration_1.png';
function exampleFor(ep, preset) {
  const ex = { ...(preset || {}) };
  for (const p of ep.params) {
    if (!p.required || ex[p.name] !== undefined) continue;
    let v;
    if (p.role === 'url') v = ep.slug.startsWith('youtube') ? 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' : ep.slug === 'tiktok' ? 'https://vt.tiktok.com/ZS5Qg6VKa/' : undefined;
    else if (p.role === 'imageurl') v = SAMPLE_IMG;
    else if (p.role === 'text') v = 'OezyLabs';
    else if (p.role === 'prompt') v = 'Halo, apa kabar?';
    else if (p.role === 'query') v = ep.category === 'downloader' ? 'lofi' : 'naruto';
    else if (p.role === 'name') v = 'Budi';
    else if (p.role === 'id') v = 1;
    else if (p.role === 'lang') v = 'id';
    else if (p.name === 'package') v = 'com.whatsapp';
    else if (p.name === 'kota') v = 'Jakarta';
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
    .map((x) => ({ name: x.replace(/\(file\)|\*/g, '').trim(), file: /\(file\)/.test(x), req: x.includes('*') }))
    .filter((x) => x.name && x.name.toLowerCase() !== 'apikey')
    .map((x) => ({ ...x, file: x.file || x.name.toLowerCase() === 'file' }));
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
  const seen = new Set();
  const endpoints = [];
  const dropped = [];
  let skipped = 0;
  for (const r of rows) {
    const rw = REWRITE[r.path];
    if (rw === null) { skipped++; continue; }
    const epPath = (rw && rw.path) || r.path;
    const catKey = String(r.cat || '').toLowerCase();
    let category = cfg.catmap[catKey];
    for (const [re, c] of CAT_BY_PATH) if (re.test(r.path)) category = c;
    const id = `${r.method}:${epPath}`;
    if (!category || !/^GET/i.test(r.method) || SKIP.some((re) => re.test(r.path) || re.test(r.title || '')) || isOldVersion(r.path) || r.params.some((p) => p.file) || seen.has(id)) {
      skipped++;
      continue;
    }
    seen.add(id);
    let title = ((rw && rw.title) || TITLES[r.path] || r.title.replace(/[.\s]+$/, '')).replace(/-/g, (m, i, s) => (/^[A-Za-z]+-[A-Za-z]+(-[A-Za-z]+)+$/.test(s) ? ' ' : m)).slice(0, 60);
    const family = (cfg.family || {})[catKey] || null;
    if (r.path.startsWith('/ephoto/')) title = `Efek ${title}`;
    if (r.path.startsWith('/api/random/sfw/')) title = `Anime ${title}`;
    let slug = canonSlug(title, family);
    const key = `${category}/${slug}`;
    if (used.has(key)) {
      let n = 2;
      while (used.has(`${key}-${n}`)) n++;
      slug = `${slug}-${n}`;
    }
    used.add(`${category}/${slug}`);

    const params = [];
    const inPath = new Set();
    for (const m of epPath.matchAll(/\{([^}]+)\}/g)) {
      const meta = paramMeta(m[1], category);
      inPath.add(m[1]);
      params.push({ name: m[1], in: 'path', type: meta.type === 'textarea' ? 'text' : meta.type, role: meta.role, required: true, label: meta.label });
    }
    for (const p of r.params) {
      if (inPath.has(p.name)) continue;
      const meta = paramMeta(p.name, category);
      const prm = { name: p.name, in: 'query', type: meta.type, role: meta.role, required: cfg.format === 'lol' ? true : p.req, label: meta.label };
      if (meta.placeholder) prm.placeholder = meta.placeholder;
      // id di sini kode wilayah, bukan nomor
      if (r.path === '/search/tiktoktrend') Object.assign(prm, { type: 'text', role: 'other', label: 'Kode wilayah (mis. ID)' });
      params.push(prm);
    }
    for (const prm of params) {
      if (rw && rw.defaults && rw.defaults[prm.name] !== undefined) prm.default = rw.defaults[prm.name];
      // peran yang sama = satu isian bersama antar-server, sehingga server cadangan ikut terisi
      if (rw && rw.roles && rw.roles[prm.name]) prm.role = rw.roles[prm.name];
    }
    const ep = { category, slug, title, desc: DESC[category](title).slice(0, 120), method: 'GET', path: epPath, params, tier: r.tier, verified: true };
    if (family) ep.family = family;
    const ex = exampleFor(ep, rw && rw.example);
    if (ex) ep.example = ex;
    // Saring per endpoint dengan aturan validator (termasuk daftar larangan).
    const check = validateFile({ provider: cfg.provider, endpoints: [ep] });
    if (check.errors.length) { dropped.push(`${epPath}: ${check.errors[0]}`); continue; }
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
  console.log(`✓ ${pid}.json: ${endpoints.length} endpoint (${skipped} dilewati, ${dropped.length} ditolak validator, ${warnings.length} peringatan)`);
  dropped.slice(0, 8).forEach((m) => console.log('   - ' + m));
}
process.exit(bad ? 1 : 0);
