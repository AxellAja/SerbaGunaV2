'use strict';

function send(res, status, obj, headers = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(obj));
}

// Membaca body JSON. Di Vercel `req.body` sudah di-parse; di server lokal dibaca dari stream.
async function readJson(req, limit = 4 * 1024 * 1024) {
  const b = req.body;
  if (b !== undefined && b !== null) {
    if (Buffer.isBuffer(b)) return b.length ? JSON.parse(b.toString('utf8')) : {};
    if (typeof b === 'string') return b ? JSON.parse(b) : {};
    if (typeof b === 'object') return b;
  }
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) {
      const e = new Error('Body terlalu besar');
      e.status = 413;
      throw e;
    }
    chunks.push(c);
  }
  const s = Buffer.concat(chunks).toString('utf8');
  return s ? JSON.parse(s) : {};
}

function queryOf(req) {
  return new URL(req.url, 'http://localhost').searchParams;
}

module.exports = { send, readJson, queryOf };
