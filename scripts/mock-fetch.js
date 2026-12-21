'use strict';
/* Respons tiruan untuk host provider, supaya aplikasi bisa dicoba offline (MOCK=1 npm run dev). */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64');
const json = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } });

module.exports = function installMock() {
  const real = globalThis.fetch;
  const core = require('../api/_lib/core');
  const hosts = new Set(Object.values(core.getCatalog().providers).map((p) => new URL(p.base).host));
  globalThis.fetch = async (url, init) => {
    const u = new URL(String(url));
    if (!hosts.has(u.host)) return real(url, init);
    const p = u.pathname;
    await new Promise((r) => setTimeout(r, 250));
    if (u.searchParams.get('q') === 'gagal' || u.searchParams.get('text') === 'gagal') return json({ status: false, message: 'mock: sengaja gagal' });
    if (/(attp|ttp|brat|amongus|ephoto|textpro|photooxy|canvas|random\/art)/.test(p)) return new Response(PNG, { status: 200, headers: { 'content-type': 'image/png' } });
    const local = `http://localhost:${process.env.PORT || 3000}/icons/icon-192.png`;
    return json({
      status: 200,
      message: 'success (mock)',
      result: {
        title: `Contoh judul untuk ${p}`,
        author: 'mock',
        thumbnail: local,
        medias: [{ url: `${local}?f=contoh.mp4`, quality: '720p' }, { url: `${local}?f=contoh.mp3`, quality: 'mp3' }],
        text: `Halo dari respons tiruan untuk ${p}`
      }
    });
  };
};
