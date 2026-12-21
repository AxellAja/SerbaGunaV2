'use strict';
const { send } = require('./_lib/http');
const auth = require('./_lib/auth');

module.exports = async function logout(req, res) {
  if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'Method not allowed' }, { Allow: 'POST' });
  if (!auth.sameOrigin(req)) return send(res, 403, { ok: false, error: 'Asal permintaan ditolak' });
  res.setHeader('Set-Cookie', auth.clearCookie(auth.isHttps(req)));
  return send(res, 200, { ok: true });
};
