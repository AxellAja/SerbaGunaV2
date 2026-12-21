'use strict';
const { send } = require('./_lib/http');
const auth = require('./_lib/auth');
const core = require('./_lib/core');

module.exports = async function session(req, res) {
  try {
    if (req.method !== 'GET') return send(res, 405, { ok: false, error: 'Method not allowed' }, { Allow: 'GET' });
    if (!auth.configured()) return send(res, 200, { authed: false, configured: false });
    if (!auth.isAuthed(req)) return send(res, 200, { authed: false, configured: true });
    return send(res, 200, { authed: true, configured: true, providers: core.providerStatus() });
  } catch (e) {
    console.error('session error:', e.message);
    return send(res, 500, { ok: false, error: 'Kesalahan server' });
  }
};
