'use strict';
const { send, readJson } = require('./_lib/http');
const auth = require('./_lib/auth');
const core = require('./_lib/core');

const MAX_VALUES = 24;

module.exports = async function run(req, res) {
  try {
    if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'Method not allowed' }, { Allow: 'POST' });
    if (!auth.sameOrigin(req)) return send(res, 403, { ok: false, error: 'Asal permintaan ditolak' });
    if (!auth.configured()) return send(res, 500, { ok: false, error: 'Server belum dikonfigurasi' });
    if (!auth.isAuthed(req)) return send(res, 401, { ok: false, error: 'Belum login', needLogin: true });
    if (!auth.rateLimit(`run:${auth.clientIp(req)}`, 40, 60000)) {
      return send(res, 429, { ok: false, error: 'Terlalu banyak permintaan, tunggu sebentar' }, { 'Retry-After': '30' });
    }

    let body;
    try {
      body = await readJson(req);
    } catch (e) {
      return send(res, e.status || 400, { ok: false, error: 'Body tidak valid atau terlalu besar' });
    }
    if (!body || typeof body !== 'object' || typeof body.feature !== 'string' || body.feature.length > 80) {
      return send(res, 400, { ok: false, error: 'Fitur tidak valid' });
    }

    // Hanya nilai skalar yang diterima; panjang dibatasi.
    const values = {};
    const entries = Object.entries(body.values && typeof body.values === 'object' ? body.values : {}).slice(0, MAX_VALUES);
    for (const [k, v] of entries) {
      if (typeof k !== 'string' || k.length > 60) continue;
      if (['string', 'number', 'boolean'].includes(typeof v)) values[k] = typeof v === 'string' ? v.slice(0, 4000) : v;
    }
    const files = {};
    const fe = Object.entries(body.files && typeof body.files === 'object' ? body.files : {}).slice(0, 3);
    for (const [k, f] of fe) {
      if (f && typeof f.data === 'string' && f.data.length < 4 * 1024 * 1024) files[k] = { name: String(f.name || 'upload'), type: String(f.type || ''), data: f.data };
    }

    const server = typeof body.server === 'string' && body.server.length < 40 ? body.server : 'auto';
    const out = await core.runFeature({ feature: body.feature, server, values, files });
    return send(res, out.status, out.body);
  } catch (e) {
    console.error('run error:', e.message);
    return send(res, 500, { ok: false, error: 'Kesalahan server' });
  }
};
