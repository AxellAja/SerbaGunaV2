'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

process.env.ALPHA_APIKEY = 'alpha-secret-111';
process.env.BETA_APIKEY = 'beta-secret-222';
process.env.DELTA_APIKEY = 'delta-secret-444';
delete process.env.GAMMA_APIKEY;

const core = require('../api/_lib/core');

const prm = (name, role, key, extra = {}) => ({ name, in: 'query', type: 'text', role, key, required: true, label: name, ...extra });
const catalog = {
  providers: {
    alpha: { id: 'alpha', name: 'Alpha', base: 'https://alpha.test', auth: { type: 'query', name: 'apikey' }, keyRequired: true },
    beta: { id: 'beta', name: 'Beta', base: 'https://beta.test', auth: { type: 'header', name: 'Authorization', prefix: 'Bearer ' }, keyRequired: true },
    gamma: { id: 'gamma', name: 'Gamma', base: 'https://gamma.test', auth: { type: 'none' }, keyRequired: false },
    delta: { id: 'delta', name: 'Delta', base: 'https://delta.test', auth: { type: 'query+body', name: 'apikey' }, keyRequired: true }
  },
  endpoints: [
    { id: 'alpha:GET:/api/hi/{nama}', provider: 'alpha', category: 'fun', slug: 'hi', tier: 'free', verified: true, method: 'GET', path: '/api/hi/{nama}', params: [prm('nama', 'name', 'name', { in: 'path' }), prm('q', 'query', 'query')] },
    { id: 'beta:GET:/v1/hi', provider: 'beta', category: 'fun', slug: 'hi', tier: 'free', verified: true, method: 'GET', path: '/v1/hi', params: [prm('nama', 'name', 'name')] },
    { id: 'gamma:GET:/hi', provider: 'gamma', category: 'fun', slug: 'hi', tier: 'unknown', verified: true, method: 'GET', path: '/hi', params: [prm('n', 'name', 'name')] },
    { id: 'delta:POST:/post', provider: 'delta', category: 'tools', slug: 'post', tier: 'free', verified: true, method: 'POST', path: '/post', params: [{ name: 'text', in: 'json', type: 'text', role: 'text', key: 'text', required: true, label: 'Teks' }] }
  ]
};
core.setCatalog(catalog);
const json = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } });
const withFetch = async (fn, impl) => {
  const real = globalThis.fetch;
  globalThis.fetch = impl;
  try {
    return await fn();
  } finally {
    globalThis.fetch = real;
  }
};

test('buildRequest: parameter path di-encode, query, apiKey di query', () => {
  const r = core.buildRequest(catalog.endpoints[0], catalog.providers.alpha, { name: 'a b/c', query: 'x y' });
  const u = new URL(r.url);
  assert.equal(u.origin, 'https://alpha.test');
  assert.equal(u.pathname, '/api/hi/a%20b%2Fc');
  assert.equal(u.searchParams.get('q'), 'x y');
  assert.equal(u.searchParams.get('apikey'), 'alpha-secret-111');
  assert.equal(r.init.method, 'GET');
});

test('buildRequest: auth header Bearer tidak masuk URL', () => {
  const r = core.buildRequest(catalog.endpoints[1], catalog.providers.beta, { name: 'Budi' });
  assert.equal(r.init.headers.Authorization, 'Bearer beta-secret-222');
  assert.ok(!r.url.includes('beta-secret-222'));
  assert.equal(new URL(r.url).searchParams.get('nama'), 'Budi');
});

test('buildRequest: POST query+body menaruh key di body JSON', () => {
  const r = core.buildRequest(catalog.endpoints[3], catalog.providers.delta, { text: 'halo' });
  assert.equal(r.init.method, 'POST');
  assert.deepEqual(JSON.parse(r.init.body), { text: 'halo', apikey: 'delta-secret-444' });
  assert.equal(r.init.headers['content-type'], 'application/json');
  assert.ok(!r.url.includes('delta-secret'));
});

test('buildRequest: isian wajib kosong → MISSING; key hilang → NOKEY', () => {
  assert.throws(() => core.buildRequest(catalog.endpoints[0], catalog.providers.alpha, { query: 'x' }), (e) => e.code === 'MISSING');
  const saved = process.env.ALPHA_APIKEY;
  delete process.env.ALPHA_APIKEY;
  try {
    assert.throws(() => core.buildRequest(catalog.endpoints[0], catalog.providers.alpha, { name: 'a', query: 'b' }), (e) => e.code === 'NOKEY');
  } finally {
    process.env.ALPHA_APIKEY = saved;
  }
});

test('judge: mengenali gagal/sukses dari berbagai bentuk respons', () => {
  assert.equal(core.judge({ status: 200, kind: 'json', json: { status: false, message: 'limit' } }).ok, false);
  assert.equal(core.judge({ status: 200, kind: 'json', json: { status: 429, message: 'x' } }).ok, false);
  assert.equal(core.judge({ status: 200, kind: 'json', json: { status: 200, result: {} } }).ok, true);
  assert.equal(core.judge({ status: 200, kind: 'json', json: { status: true, data: {} } }).ok, true);
  assert.equal(core.judge({ status: 200, kind: 'html', text: '<html' }).ok, false);
  assert.equal(core.judge({ status: 500, kind: 'text', text: 'boom' }).ok, false);
});

test('runFeature (auto): server pertama gagal → pindah ke server berikutnya, key dibersihkan', async () => {
  await withFetch(async () => {
    const out = await core.runFeature({ feature: 'fun/hi', values: { name: 'Budi', query: 'x' } });
    assert.equal(out.status, 200);
    assert.equal(out.body.provider, 'beta');
    assert.equal(out.body.attempts.length, 2);
    assert.equal(out.body.attempts[0].ok, false);
    assert.ok(!JSON.stringify(out.body).includes('alpha-secret-111'));
    assert.deepEqual(out.body.result.json, { status: true, result: { hai: 'Budi' } });
  }, async (url) => (String(url).startsWith('https://alpha.test') ? json({ status: false, message: 'kuota habis alpha-secret-111' }) : json({ status: true, result: { hai: 'Budi' } })));
});

test('runFeature: server dipilih manual tidak berpindah; fitur tak dikenal → 404', async () => {
  await withFetch(async () => {
    const out = await core.runFeature({ feature: 'fun/hi', server: 'alpha', values: { name: 'Budi', query: 'x' } });
    assert.equal(out.status, 502);
    assert.equal(out.body.attempts.length, 1);
    assert.equal((await core.runFeature({ feature: 'fun/tidak-ada' })).status, 404);
  }, async () => json({ status: false, message: 'gagal' }));
});

test('runFeature: hasil gambar dikembalikan sebagai base64', async () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64');
  await withFetch(async () => {
    const out = await core.runFeature({ feature: 'fun/hi', server: 'gamma', values: { name: 'x' } });
    assert.equal(out.status, 200);
    assert.equal(out.body.result.kind, 'image');
    assert.equal(out.body.result.base64, png.toString('base64'));
  }, async () => new Response(png, { status: 200, headers: { 'content-type': 'image/png' } }));
});
