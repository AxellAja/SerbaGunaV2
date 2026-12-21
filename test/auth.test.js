'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

process.env.SESSION_SECRET = 'x'.repeat(32);
process.env.APP_PASSWORD = 'kuda-hijau-77';
const auth = require('../api/_lib/auth');

test('password: benar diterima, salah/kosong/terlalu panjang ditolak', () => {
  assert.equal(auth.checkPassword('kuda-hijau-77'), true);
  assert.equal(auth.checkPassword('kuda-hijau-78'), false);
  assert.equal(auth.checkPassword(''), false);
  assert.equal(auth.checkPassword('x'.repeat(500)), false);
  assert.equal(auth.checkPassword(undefined), false);
});

test('token sesi: valid, dimodifikasi, kedaluwarsa, dan ganti password', () => {
  const t = auth.makeToken(1);
  assert.equal(auth.verifyToken(t), true);
  assert.equal(auth.verifyToken(t.slice(0, -2) + 'xx'), false);
  assert.equal(auth.verifyToken(auth.makeToken(-1)), false);
  assert.equal(auth.verifyToken('ngawur'), false);
  const old = process.env.APP_PASSWORD;
  process.env.APP_PASSWORD = 'password-baru-123';
  try {
    assert.equal(auth.verifyToken(t), false);
  } finally {
    process.env.APP_PASSWORD = old;
  }
});

test('cookie: dibaca dari header dan atribut keamanan terpasang', () => {
  const t = auth.makeToken(1);
  assert.equal(auth.isAuthed({ headers: { cookie: `a=1; ${auth.COOKIE}=${t}; b=2` } }), true);
  assert.equal(auth.isAuthed({ headers: {} }), false);
  const c = auth.sessionCookie(t, 1, true);
  for (const part of ['HttpOnly', 'SameSite=Strict', 'Secure', 'Path=/']) assert.ok(c.includes(part), part);
});

test('sameOrigin: menolak lintas-situs', () => {
  assert.equal(auth.sameOrigin({ headers: { host: 'a.test', origin: 'https://a.test' } }), true);
  assert.equal(auth.sameOrigin({ headers: { host: 'a.test', origin: 'https://evil.test' } }), false);
  assert.equal(auth.sameOrigin({ headers: { host: 'a.test', 'sec-fetch-site': 'cross-site' } }), false);
  assert.equal(auth.sameOrigin({ headers: { host: 'a.test', 'sec-fetch-site': 'same-origin' } }), true);
  assert.equal(auth.sameOrigin({ headers: { host: 'a.test' } }), true);
});

test('rateLimit dan penguncian login', () => {
  assert.equal(auth.rateLimit('t1', 2, 1000), true);
  assert.equal(auth.rateLimit('t1', 2, 1000), true);
  assert.equal(auth.rateLimit('t1', 2, 1000), false);
  for (let i = 0; i < 5; i++) auth.recordFail('9.9.9.9');
  assert.equal(auth.isLocked('9.9.9.9'), true);
  auth.clearFails('9.9.9.9');
  assert.equal(auth.isLocked('9.9.9.9'), false);
});
