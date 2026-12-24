'use strict';
/*
 * Skema & validasi katalog endpoint OezyLabsV2.
 * Dipakai oleh: scripts/validate-catalog.js, scripts/build-catalog.js, dan test.
 * Format lengkap: docs/CATALOG_SCHEMA.md
 */

const CATEGORIES = ['downloader', 'ai', 'image-ai', 'maker', 'tools', 'info', 'news', 'search', 'islami', 'primbon', 'anime', 'random', 'fun', 'music'];
const ROLES = ['url', 'imageurl', 'query', 'text', 'prompt', 'number', 'lang', 'id', 'name', 'city', 'other'];
const PARAM_IN = ['query', 'path', 'json', 'form', 'file'];
const PARAM_TYPES = ['text', 'textarea', 'url', 'number', 'select', 'file', 'boolean'];
const TIERS = ['free', 'premium', 'vip', 'unknown'];
const AUTH_TYPES = ['none', 'query', 'header', 'query+body'];
const FAMILIES = ['textpro', 'photooxy', 'ephoto'];
const RESULTS = ['json', 'image', 'audio', 'video', 'text'];

// Nama parameter yang dipakai untuk API key: proxy yang menambahkannya, jadi tidak boleh ada di katalog.
const RESERVED_PARAM_NAMES = /^(apikey|api_key|api-key|x-api-key|access_token|authorization)$/i;

// Fitur yang sengaja tidak dimasukkan (18+, data pribadi orang, dokumen/bukti palsu, bypass, akun/lisensi).
const DENY = new RegExp(
  '(nsfw|porn|hentai|xxx|\\bsex|lewd|ecchi|nude|18\\+|bokep|\\bktp\\b|\\bnik\\b|getcontact|stalk|osint|doxx|\\botp\\b|' +
    'captcha|turnstile|geetest|clearance|bypass|skip[\\s_-]?short|alight[\\s_-]?motion|payment|receipt|struk|' +
    'bukti[\\s_-]?transfer|saldo|wallet|\\bqris\\b|\\bim3\\b|indosat|keylog|ddos|spam[\\s_-]?sms|phishing|deface|' +
    'fake[\\s_-]?chat|qc[\\s_-]?whatsapp|account[\\s_-]?gen|gen[\\s_-]?account)',
  'i'
);

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string' && v.trim().length > 0;

function validateProvider(p, out) {
  const err = (m) => out.errors.push(`provider: ${m}`);
  if (!isObj(p)) return err('wajib berupa object');
  if (!/^[a-z0-9_-]+$/.test(p.id || '')) err(`id "${p.id}" harus [a-z0-9_-]+`);
  if (!isStr(p.name)) err('name wajib diisi');
  if (!/^https:\/\/[a-z0-9.-]+(:\d+)?(\/[^\s?#]*[^\s?#/])?$/i.test(p.base || '')) err(`base "${p.base}" harus https://host[/path] tanpa slash di akhir`);
  if (!isObj(p.auth)) err('auth wajib object');
  else {
    if (!AUTH_TYPES.includes(p.auth.type)) err(`auth.type "${p.auth.type}" tidak valid`);
    if (p.auth.type !== 'none' && !isStr(p.auth.name)) err('auth.name wajib untuk auth selain none');
    if (p.auth.prefix !== undefined && typeof p.auth.prefix !== 'string') err('auth.prefix harus string');
    if (p.auth.type === 'header' || p.auth.type === 'none') {
      /* ok */
    }
  }
  if (typeof p.keyRequired !== 'boolean') err('keyRequired wajib boolean');
  if (p.keyRequired === false && isObj(p.auth) && p.auth.type !== 'none') out.warnings.push('provider: keyRequired=false tapi auth.type bukan none (key opsional?)');
  if (!isStr(p.docs) || !/^https?:\/\//.test(p.docs)) err('docs wajib URL');
  if (p.notes !== undefined && typeof p.notes !== 'string') err('notes harus string');
}

function validateParam(pr, pi, e, err, warn) {
  const w = `params[${pi}]`;
  if (!isObj(pr)) return err(`${w} bukan object`);
  if (!/^[A-Za-z0-9_.\-]+$/.test(pr.name || '')) err(`${w}.name "${pr.name}" tidak valid`);
  if (RESERVED_PARAM_NAMES.test(pr.name || '')) err(`${w}.name "${pr.name}" adalah parameter API key — jangan dimasukkan (proxy yang menambahkan)`);
  if (!PARAM_IN.includes(pr.in)) err(`${w}.in "${pr.in}" tidak valid`);
  if (!PARAM_TYPES.includes(pr.type)) err(`${w}.type "${pr.type}" tidak valid`);
  if (!ROLES.includes(pr.role)) err(`${w}.role "${pr.role}" tidak valid`);
  if (typeof pr.required !== 'boolean') err(`${w}.required wajib boolean`);
  if (!isStr(pr.label)) err(`${w}.label wajib diisi`);
  if (pr.type === 'select') {
    if (!Array.isArray(pr.options) || pr.options.length === 0) err(`${w}.options wajib untuk type select`);
    else {
      for (const o of pr.options) {
        if (!(typeof o === 'string' || (isObj(o) && 'value' in o && 'label' in o))) err(`${w}.options berisi item tidak valid`);
      }
    }
  }
  if (pr.type === 'file' && pr.in !== 'file') err(`${w}: type file harus in "file"`);
  if (pr.in === 'file' && pr.type !== 'file') err(`${w}: in "file" harus type file`);
  if (pr.in === 'path' && pr.required !== true) err(`${w}: parameter path harus required`);
  if ((pr.in === 'json' || pr.in === 'form' || pr.in === 'file') && e.method !== 'POST') err(`${w}: in "${pr.in}" hanya untuk method POST`);
  if (pr.default !== undefined && !['string', 'number', 'boolean'].includes(typeof pr.default)) err(`${w}.default harus string/number/boolean`);
  for (const k of ['placeholder']) if (pr[k] !== undefined && typeof pr[k] !== 'string') err(`${w}.${k} harus string`);
  if (pr.type === 'file' && pr.role !== 'imageurl' && pr.role !== 'other') warn(`${w}: file biasanya role "other"/"imageurl"`);
}

function validateEndpoint(e, i, out) {
  const where = `endpoints[${i}]${e && e.title ? ` (${e.title})` : ''}`;
  const err = (m) => out.errors.push(`${where}: ${m}`);
  const warn = (m) => out.warnings.push(`${where}: ${m}`);
  if (!isObj(e)) return out.errors.push(`${where}: bukan object`);

  if (!CATEGORIES.includes(e.category)) err(`category "${e.category}" tidak valid`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(e.slug || '')) err(`slug "${e.slug}" harus lowercase-hyphen`);
  if (!isStr(e.title) || e.title.length > 60) err('title wajib (maks 60 karakter)');
  if (!isStr(e.desc) || e.desc.length > 120) err('desc wajib (maks 120 karakter)');
  if (!['GET', 'POST'].includes(e.method)) err(`method "${e.method}" harus GET/POST`);
  if (!isStr(e.path) || !e.path.startsWith('/') || /[\s?#]/.test(e.path) || e.path.includes('..') || e.path.includes('://')) err(`path "${e.path}" tidak valid (harus diawali "/", tanpa spasi/query)`);
  if (!TIERS.includes(e.tier)) err(`tier "${e.tier}" tidak valid`);
  if (typeof e.verified !== 'boolean') err('verified wajib boolean');
  if (e.result !== undefined && !RESULTS.includes(e.result)) err(`result "${e.result}" tidak valid`);
  if (e.family !== undefined && e.family !== null && !FAMILIES.includes(e.family)) err(`family "${e.family}" tidak valid`);
  if (e.note !== undefined && typeof e.note !== 'string') err('note harus string');

  const text = [e.path, e.title, e.slug].join(' ').toLowerCase();
  if (DENY.test(text)) err(`terkena daftar larangan (${text.match(DENY)[0]}) — jangan dimasukkan`);

  if (!Array.isArray(e.params)) return err('params wajib array');
  const names = new Set();
  e.params.forEach((pr, pi) => {
    validateParam(pr, pi, e, err, warn);
    if (isObj(pr)) {
      if (names.has(pr.name)) err(`parameter ganda "${pr.name}"`);
      names.add(pr.name);
    }
  });

  // placeholder {x} di path harus punya parameter in:path, dan sebaliknya
  const ph = [...(e.path || '').matchAll(/\{([A-Za-z0-9_.\-]+)\}/g)].map((m) => m[1]);
  const pathParams = e.params.filter((p) => isObj(p) && p.in === 'path').map((p) => p.name);
  for (const x of ph) if (!pathParams.includes(x)) err(`path memakai {${x}} tapi tidak ada parameter in:"path" bernama ${x}`);
  for (const x of pathParams) if (!ph.includes(x)) err(`parameter path "${x}" tidak ada di path`);

  if (e.example !== undefined) {
    if (!isObj(e.example)) err('example harus object');
    else {
      for (const k of Object.keys(e.example)) if (!names.has(k)) err(`example.${k} bukan parameter yang dideklarasikan`);
      for (const pr of e.params) {
        if (isObj(pr) && pr.required && pr.type !== 'file' && !(pr.name in e.example) && pr.default === undefined) warn(`example belum mengisi parameter wajib "${pr.name}"`);
      }
    }
  } else if (e.tier === 'free' && e.params.some((p) => isObj(p) && p.required && p.type !== 'file')) {
    warn('tidak ada example (dibutuhkan untuk selftest)');
  }
}

function validateFile(data) {
  const out = { errors: [], warnings: [] };
  if (!isObj(data)) {
    out.errors.push('file harus berupa object {provider, endpoints}');
    return out;
  }
  validateProvider(data.provider, out);
  if (!Array.isArray(data.endpoints)) {
    out.errors.push('endpoints wajib array');
    return out;
  }
  const seen = new Set();
  data.endpoints.forEach((e, i) => {
    validateEndpoint(e, i, out);
    if (isObj(e)) {
      const k = `${e.method} ${e.path}`;
      if (seen.has(k)) out.errors.push(`endpoints[${i}]: duplikat ${k}`);
      seen.add(k);
    }
  });
  return out;
}

module.exports = { CATEGORIES, ROLES, PARAM_IN, PARAM_TYPES, TIERS, AUTH_TYPES, FAMILIES, RESULTS, DENY, validateFile };
