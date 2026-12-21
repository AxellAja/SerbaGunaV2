#!/usr/bin/env node
'use strict';
/* Server lokal: menyajikan public/ dan menjalankan fungsi api/ seperti di Vercel. MOCK=1 → respons provider tiruan. */
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PUB = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT) || 3000;

if (!process.env.APP_PASSWORD) {
  process.env.APP_PASSWORD = 'dev';
  console.log('! APP_PASSWORD belum diatur → memakai "dev" (hanya untuk lokal)');
}
if (!process.env.SESSION_SECRET) process.env.SESSION_SECRET = 'dev-secret-only-for-local-use-0123456789';

const core = require('../api/_lib/core');
if (process.env.MOCK === '1') {
  for (const p of Object.values(core.getCatalog().providers)) {
    const n = core.envName(p.id);
    if (!process.env[n]) process.env[n] = `mock-key-${p.id}`;
  }
  require('./mock-fetch')();
  console.log('! MOCK=1 → respons provider tiruan');
}

const handlers = {
  '/api/login': require('../api/login'),
  '/api/logout': require('../api/logout'),
  '/api/session': require('../api/session'),
  '/api/run': require('../api/run'),
  '/api/selftest': require('../api/selftest')
};
const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
const secHeaders = ((vercel.headers || []).find((h) => h.source === '/(.*)') || { headers: [] }).headers;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff': 'font/woff', '.woff2': 'font/woff2', '.txt': 'text/plain'
};

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost');
  for (const h of secHeaders) res.setHeader(h.key, h.value);
  const h = handlers[u.pathname];
  if (h) return h(req, res);
  const rel = u.pathname === '/' ? '/index.html' : u.pathname;
  const file = path.join(PUB, path.normalize(rel));
  if (!file.startsWith(PUB)) {
    res.statusCode = 403;
    return res.end('Forbidden');
  }
  fs.readFile(file, (err, buf) => {
    if (err) {
      res.statusCode = 404;
      return res.end('Not found');
    }
    res.setHeader('Content-Type', MIME[path.extname(file)] || 'application/octet-stream');
    res.end(buf);
  });
});
server.listen(PORT, () => console.log(`SerbaGuna 98 → http://localhost:${PORT}`));
