'use strict';
const { send, readJson } = require('./_lib/http');
const auth = require('./_lib/auth');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = async function login(req, res) {
  try {
    if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'Method not allowed' }, { Allow: 'POST' });
    if (!auth.sameOrigin(req)) return send(res, 403, { ok: false, error: 'Asal permintaan ditolak' });
    if (!auth.configured()) return send(res, 500, { ok: false, error: 'Server belum dikonfigurasi (APP_PASSWORD / SESSION_SECRET)' });
    const ip = auth.clientIp(req);
    if (auth.isLocked(ip)) return send(res, 429, { ok: false, error: 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.' }, { 'Retry-After': '900' });
    let body = {};
    try {
      body = await readJson(req, 10 * 1024);
    } catch {
      return send(res, 400, { ok: false, error: 'Permintaan tidak valid' });
    }
    if (!auth.checkPassword(body.password)) {
      auth.recordFail(ip);
      await sleep(600);
      return send(res, 401, { ok: false, error: 'Password salah' });
    }
    auth.clearFails(ip);
    res.setHeader('Set-Cookie', auth.sessionCookie(auth.makeToken(), auth.sessionDays(), auth.isHttps(req)));
    return send(res, 200, { ok: true });
  } catch (e) {
    console.error('login error:', e.message);
    return send(res, 500, { ok: false, error: 'Kesalahan server' });
  }
};
