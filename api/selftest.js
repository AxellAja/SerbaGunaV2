'use strict';
/*
 * Uji endpoint memakai contoh di katalog.
 *   GET /api/selftest?provider=<id>&offset=0&limit=6
 *   &only=kategori/slug,... menguji fitur tertentu saja (maks. 10)
 * Akses: sesi login, atau ?token=<SELFTEST_TOKEN> bila env SELFTEST_TOKEN diatur (untuk uji sementara).
 * Hanya mengembalikan ringkasan; saat gagal disertakan potongan pesan penyedia. apiKey selalu disamarkan.
 */
const { send, queryOf } = require('./_lib/http');
const auth = require('./_lib/auth');
const core = require('./_lib/core');

module.exports = async function selftest(req, res) {
  try {
    if (req.method !== 'GET') return send(res, 405, { ok: false, error: 'Method not allowed' }, { Allow: 'GET' });
    const q = queryOf(req);
    const t = process.env.SELFTEST_TOKEN;
    const tokenOk = Boolean(t) && t.length >= 16 && auth.configured() && auth.safeEqual(q.get('token') || '', t);
    if (!tokenOk) {
      if (!auth.sameOrigin(req)) return send(res, 403, { ok: false, error: 'Asal permintaan ditolak' });
      if (!auth.configured() || !auth.isAuthed(req)) return send(res, 401, { ok: false, error: 'Belum login' });
    }
    const provider = q.get('provider') || '';
    const offset = Math.max(0, parseInt(q.get('offset') || '0', 10) || 0);
    const limit = Math.min(10, Math.max(1, parseInt(q.get('limit') || '6', 10) || 6));
    const list = (q.get('only') || '').split(',').filter(Boolean).slice(0, 10);
    const out = await core.selftest({ provider, offset, limit, only: list.length ? list : undefined });
    return send(res, out.status, out.body);
  } catch (e) {
    console.error('selftest error:', e.message);
    return send(res, 500, { ok: false, error: 'Kesalahan server' });
  }
};
