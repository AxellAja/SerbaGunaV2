'use strict';
/*
 * Inti proxy OezyLabsV2.
 * - Memilih endpoint dari katalog (data/catalog.json); browser TIDAK bisa meminta URL/host sembarang.
 * - Menambahkan apiKey di server dari environment variable <ID>_APIKEY; key tidak pernah dikirim ke browser.
 * - Mode "auto": kalau satu server gagal, coba server lain untuk fitur yang sama.
 * - Semua keluaran dibersihkan dari nilai key sebelum dikirim.
 */

let catalog = loadCatalog();
let index = null;

function loadCatalog() {
  try {
    return require('../../data/catalog.json');
  } catch (e) {
    return { providers: {}, endpoints: [] };
  }
}
function setCatalog(c) {
  catalog = c;
  index = null;
}
function getCatalog() {
  return catalog;
}

const envName = (id) => `${String(id).toUpperCase().replace(/[^A-Z0-9]/g, '_')}_APIKEY`;
const providerKey = (id) => (process.env[envName(id)] || '').trim();

const MAX_BYTES = 12 * 1024 * 1024; // batas baca respons upstream
const INLINE_MAX = 3 * 1024 * 1024; // batas media yang dikirim balik sebagai base64 (batas body Vercel 4,5 MB)

class RequestError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function buildIndex() {
  const byFeature = new Map();
  const provs = Object.keys(catalog.providers).sort();
  const rank = (e) => (e.tier === 'free' ? 0 : e.tier === 'unknown' ? 1 : 2) * 10 + (e.verified ? 0 : 5) + provs.indexOf(e.provider);
  for (const e of catalog.endpoints) {
    const id = `${e.category}/${e.slug}`;
    if (!byFeature.has(id)) byFeature.set(id, []);
    byFeature.get(id).push(e);
  }
  for (const list of byFeature.values()) list.sort((a, b) => rank(a) - rank(b));
  index = { byFeature };
}
function featureEndpoints(id) {
  if (!index) buildIndex();
  return index.byFeature.get(id) || [];
}

const isEmpty = (v) => v === undefined || v === null || v === '';
const toStr = (v) => (typeof v === 'boolean' ? (v ? 'true' : 'false') : String(v));

// Membangun request ke provider (fungsi murni: tidak memanggil jaringan).
function buildRequest(ep, provider, values = {}, files = {}) {
  const auth = provider.auth || { type: 'none' };
  const key = providerKey(provider.id);
  if (provider.keyRequired && !key) throw new RequestError('NOKEY', `API key ${provider.name} belum diatur di server`);

  const vals = {};
  for (const p of ep.params) {
    if (p.in === 'file') continue;
    let v = values[p.key];
    if (isEmpty(v)) v = p.default;
    if (isEmpty(v)) {
      if (p.required) throw new RequestError('MISSING', `Isian "${p.label}" wajib diisi untuk server ${provider.name}`);
      continue;
    }
    vals[p.name] = toStr(v).slice(0, 4000);
  }

  const path = ep.path.replace(/\{([^}]+)\}/g, (_, n) => {
    if (isEmpty(vals[n])) throw new RequestError('MISSING', `Parameter "${n}" wajib diisi`);
    // "." dan ".." tidak di-encode dan akan menggeser path di sisi penyedia.
    if (/^\s*\.{1,2}\s*$/.test(String(vals[n]))) throw new RequestError('MISSING', `Parameter "${n}" tidak valid`);
    return encodeURIComponent(vals[n]);
  });
  const url = new URL(provider.base + path);
  const headers = {
    'user-agent': 'OezyLabsV2/1.0',
    accept: 'application/json, image/*, audio/*, video/*, */*;q=0.8'
  };

  const jsonBody = {};
  const formPairs = [];
  const fileParts = [];
  for (const p of ep.params) {
    if (p.in === 'query') {
      if (p.name in vals) url.searchParams.set(p.name, vals[p.name]);
    } else if (p.in === 'json') {
      if (p.name in vals) jsonBody[p.name] = vals[p.name];
    } else if (p.in === 'form') {
      if (p.name in vals) formPairs.push([p.name, vals[p.name]]);
    } else if (p.in === 'file') {
      const f = files[p.key];
      if (!f || !f.data) {
        if (p.required) throw new RequestError('MISSING', `Berkas "${p.label}" wajib diunggah`);
        continue;
      }
      fileParts.push({ name: p.name, file: f });
    }
  }

  const method = ep.method;
  let body;
  if (method === 'POST') {
    const keyInBody = auth.type === 'query+body' && key;
    if (fileParts.length) {
      const fd = new FormData();
      for (const [k, v] of formPairs) fd.append(k, v);
      for (const [k, v] of Object.entries(jsonBody)) fd.append(k, v);
      for (const fp of fileParts) {
        const buf = Buffer.from(String(fp.file.data), 'base64');
        fd.append(fp.name, new Blob([buf], { type: fp.file.type || 'application/octet-stream' }), String(fp.file.name || 'upload').slice(0, 120));
      }
      if (keyInBody) fd.append(auth.name, key);
      body = fd;
    } else if (formPairs.length) {
      const sp = new URLSearchParams(formPairs);
      if (keyInBody) sp.set(auth.name, key);
      body = sp.toString();
      headers['content-type'] = 'application/x-www-form-urlencoded';
    } else if (Object.keys(jsonBody).length || keyInBody) {
      const o = { ...jsonBody };
      if (keyInBody) o[auth.name] = key;
      body = JSON.stringify(o);
      headers['content-type'] = 'application/json';
    }
  }

  if (key) {
    if (auth.type === 'query') url.searchParams.set(auth.name, key);
    else if (auth.type === 'header') headers[auth.name] = (auth.prefix || '') + key;
    else if (auth.type === 'query+body' && method === 'GET') url.searchParams.set(auth.name, key);
  }
  return { url: url.toString(), init: { method, headers, body } };
}

function messageOf(j) {
  if (!j || typeof j !== 'object') return '';
  const m = j.message ?? j.msg ?? j.error ?? j.err ?? j.detail ?? (typeof j.data === 'string' ? j.data : undefined);
  if (typeof m === 'string') return m.slice(0, 200);
  return m ? JSON.stringify(m).slice(0, 200) : '';
}

// Menentukan apakah respons provider sukses. Bentuk JSON tiap provider berbeda, jadi memakai heuristik aman.
function judge(r) {
  if (r.status < 200 || r.status >= 300) return { ok: false, message: messageOf(r.json) || (r.text || '').slice(0, 160) || `HTTP ${r.status}` };
  if (r.kind === 'html') return { ok: false, message: 'Server mengembalikan halaman HTML, bukan data' };
  if (r.kind === 'json' && r.json && typeof r.json === 'object' && !Array.isArray(r.json)) {
    const j = r.json;
    const st = j.status ?? j.success ?? j.ok;
    if (st === false || ['false', 'error', 'fail', 'failed'].includes(String(st).toLowerCase())) return { ok: false, message: messageOf(j) || 'Server melaporkan gagal' };
    if (typeof j.status === 'number' && j.status >= 400) return { ok: false, message: messageOf(j) || `Status ${j.status}` };
    if (typeof j.code === 'number' && j.code >= 400) return { ok: false, message: messageOf(j) || `Kode ${j.code}` };
    if (j.error && !('result' in j) && !('data' in j)) return { ok: false, message: messageOf(j) };
  }
  return { ok: true };
}

function parseBody(ct, buf) {
  const text = () => buf.toString('utf8');
  if (/json/.test(ct)) {
    try {
      return { kind: 'json', json: JSON.parse(text()) };
    } catch {
      return { kind: 'text', text: text().slice(0, 20000) };
    }
  }
  if (ct.startsWith('image/')) return { kind: 'image', base64: buf.toString('base64') };
  if (ct.startsWith('audio/')) return { kind: 'audio', base64: buf.toString('base64') };
  if (ct.startsWith('video/')) return { kind: 'video', base64: buf.toString('base64') };
  if (ct === 'text/html' || ct === 'application/xhtml+xml') return { kind: 'html', text: text().slice(0, 300) };
  if (ct.startsWith('text/') || ct === '') {
    const t = text();
    const s = t.trim();
    if (s[0] === '{' || s[0] === '[') {
      try {
        return { kind: 'json', json: JSON.parse(s) };
      } catch {
        /* bukan JSON */
      }
    }
    return { kind: 'text', text: t.slice(0, 20000) };
  }
  return { kind: 'binary', base64: buf.toString('base64') };
}

async function callEndpoint(ep, provider, values, files, opts = {}) {
  const timeoutMs = opts.timeoutMs || 25000;
  const t0 = Date.now();
  let built;
  try {
    built = buildRequest(ep, provider, values, files || {});
  } catch (e) {
    return { ok: false, code: e.code || 'BAD_REQUEST', message: e.message, ms: 0 };
  }
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const resp = await fetch(built.url, { ...built.init, signal: ac.signal, redirect: 'follow' });
    const ct = (resp.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const buf = Buffer.from(await resp.arrayBuffer());
    const r = { status: resp.status, contentType: ct, ms: Date.now() - t0 };
    if (buf.length > MAX_BYTES) return { ...r, ok: false, code: 'TOO_LARGE', message: 'Hasil terlalu besar untuk ditampilkan' };
    Object.assign(r, parseBody(ct, buf));
    const j = judge(r);
    if (!j.ok) return { ...r, ok: false, code: 'UPSTREAM', message: j.message };
    if (r.base64 && buf.length > INLINE_MAX) return { ...r, base64: undefined, ok: false, code: 'TOO_LARGE', message: 'Hasil terlalu besar untuk ditampilkan (maks 3 MB)' };
    return { ...r, ok: true };
  } catch (e) {
    const timeout = e && e.name === 'AbortError';
    return { ok: false, code: timeout ? 'TIMEOUT' : 'NETWORK', message: timeout ? 'Server terlalu lama merespons' : 'Gagal menghubungi server', ms: Date.now() - t0 };
  } finally {
    clearTimeout(timer);
  }
}

function makeRedactor() {
  const secrets = Object.keys(catalog.providers).map(providerKey).filter((k) => k.length >= 6);
  return (obj) => {
    if (!secrets.length) return obj;
    // Data biner (base64) dikecualikan: kecocokan kebetulan dengan key pendek bisa merusak gambar.
    const b64 = obj && obj.result && obj.result.base64;
    const clone = b64 ? { ...obj, result: { ...obj.result, base64: undefined } } : obj;
    let s = JSON.stringify(clone);
    for (const k of secrets) s = s.split(k).join('***');
    const out = JSON.parse(s);
    if (b64) out.result.base64 = b64;
    return out;
  };
}

const attemptOf = (provider, r) => ({ provider: provider.id, name: provider.name, ok: Boolean(r.ok), code: r.code, status: r.status, ms: r.ms, message: r.ok ? undefined : String(r.message || '').slice(0, 160) });

async function runFeature({ feature, server = 'auto', values = {}, files = {}, budgetMs = 52000 }) {
  const redact = makeRedactor();
  const eps = featureEndpoints(feature);
  if (!eps.length) return { status: 404, body: { ok: false, error: 'Fitur tidak dikenal' } };
  const auto = !server || server === 'auto';
  const cands = auto ? eps : eps.filter((e) => e.provider === server);
  if (!cands.length) return { status: 400, body: { ok: false, error: 'Server tidak tersedia untuk fitur ini' } };

  const start = Date.now();
  const attempts = [];
  let last = '';
  for (const ep of cands) {
    const provider = catalog.providers[ep.provider];
    const left = budgetMs - (Date.now() - start);
    if (left < 3000) break;
    const r = await callEndpoint(ep, provider, values, files, { timeoutMs: Math.min(25000, left) });
    attempts.push(attemptOf(provider, r));
    if (r.ok) {
      const result = { kind: r.kind, contentType: r.contentType };
      if (r.kind === 'json') result.json = r.json;
      else if (r.kind === 'text') result.text = r.text;
      else result.base64 = r.base64;
      return { status: 200, body: redact({ ok: true, feature, provider: provider.id, providerName: provider.name, tier: ep.tier, ms: r.ms, result, attempts }) };
    }
    last = r.message || last;
    if (!auto || attempts.length >= 3) break;
  }
  return { status: 502, body: redact({ ok: false, error: last || 'Semua server gagal atau tidak punya key', attempts }) };
}

function providerStatus() {
  return Object.values(catalog.providers).map((p) => ({
    id: p.id,
    name: p.name,
    keyRequired: Boolean(p.keyRequired),
    keyConfigured: Boolean(providerKey(p.id)),
    endpoints: catalog.endpoints.filter((e) => e.provider === p.id).length,
    notes: p.notes || ''
  }));
}

// Uji otomatis memakai `example` di katalog. Hanya mengembalikan ringkasan; saat gagal, potongan pesan penyedia (key disamarkan).
async function selftest({ provider, offset = 0, limit = 6, timeoutMs = 12000, only }) {
  const redact = makeRedactor();
  const p = catalog.providers[provider];
  if (!p) return { status: 404, body: { ok: false, error: 'Provider tidak dikenal' } };
  // Cukup contoh per kategori: menguji semuanya menghabiskan kuota key dan kena batas laju penyedia.
  const perCat = p.keyRequired ? 1 : 2;
  const used = {};
  const all = catalog.endpoints
    .filter((e) => e.provider === provider && e.example && e.tier !== 'premium' && e.tier !== 'vip')
    .filter((e) => (only ? only.includes(`${e.category}/${e.slug}`) : (used[e.category] = (used[e.category] || 0) + 1) <= perCat));
  const slice = all.slice(offset, offset + limit);
  const out = [];
  for (const ep of slice) {
    const values = {};
    for (const prm of ep.params) if (ep.example && prm.name in ep.example) values[prm.key] = ep.example[prm.name];
    const r = await callEndpoint(ep, p, values, {}, { timeoutMs });
    out.push({ id: ep.id, feature: `${ep.category}/${ep.slug}`, ok: Boolean(r.ok), status: r.status, kind: r.kind, code: r.code, ms: r.ms, message: r.ok ? undefined : String(r.message || '').slice(0, 120), detail: r.ok || !(r.json || r.text) ? undefined : JSON.stringify(r.json || r.text).slice(0, 200) });
  }
  return { status: 200, body: redact({ ok: true, provider, total: all.length, offset, results: out }) };
}

module.exports = { setCatalog, getCatalog, envName, providerKey, featureEndpoints, buildRequest, callEndpoint, judge, parseBody, runFeature, providerStatus, selftest, RequestError };
