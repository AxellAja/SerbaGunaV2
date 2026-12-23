'use strict';
/*
 * Login password + sesi cookie bertanda tangan (HMAC). Tidak ada database.
 * Env: APP_PASSWORD (password), SESSION_SECRET (>= 16 karakter), SESSION_DAYS (opsional, default 7).
 * Mengganti APP_PASSWORD otomatis membatalkan semua sesi lama.
 */
const crypto = require('crypto');

const COOKIE = 'oz_session';

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error('SESSION_SECRET belum diatur (minimal 16 karakter)');
  return s;
}
const hmac = (data) => crypto.createHmac('sha256', secret()).update(data).digest('base64url');
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();

// Perbandingan waktu-konstan lewat hash sehingga panjang input tidak bocor.
function safeEqual(a, b) {
  return crypto.timingSafeEqual(sha(a), sha(b));
}

function configured() {
  return Boolean(process.env.APP_PASSWORD) && Boolean(process.env.SESSION_SECRET) && process.env.SESSION_SECRET.length >= 16;
}

function pwTag() {
  return hmac('pw:' + (process.env.APP_PASSWORD || '')).slice(0, 12);
}

function checkPassword(input) {
  const pw = process.env.APP_PASSWORD;
  if (!pw || typeof input !== 'string' || !input || input.length > 200) return false;
  return safeEqual(input, pw);
}

function sessionDays() {
  const d = Number(process.env.SESSION_DAYS);
  return d > 0 && d <= 90 ? d : 7;
}

function makeToken(days = sessionDays()) {
  const exp = Math.floor(Date.now() / 1000) + Math.round(days * 86400);
  const body = `${exp}.${crypto.randomBytes(9).toString('base64url')}.${pwTag()}`;
  return `${body}.${hmac(body)}`;
}

function verifyToken(token) {
  if (typeof token !== 'string' || token.length > 300) return false;
  const parts = token.split('.');
  if (parts.length !== 4) return false;
  const [exp, nonce, tag, sig] = parts;
  const body = `${exp}.${nonce}.${tag}`;
  if (!safeEqual(sig, hmac(body))) return false;
  if (!safeEqual(tag, pwTag())) return false;
  return Number(exp) > Date.now() / 1000;
}

function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

function isAuthed(req) {
  return verifyToken(parseCookies(req.headers.cookie)[COOKIE]);
}

function isHttps(req) {
  return req.headers['x-forwarded-proto'] === 'https' || Boolean(req.socket && req.socket.encrypted);
}

function sessionCookie(token, days, secureFlag) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${Math.round(days * 86400)}${secureFlag ? '; Secure' : ''}`;
}
function clearCookie(secureFlag) {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secureFlag ? '; Secure' : ''}`;
}

function clientIp(req) {
  const xf = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return xf || (req.socket && req.socket.remoteAddress) || 'unknown';
}

// Tolak permintaan lintas-situs (CSRF). Cookie sudah SameSite=Strict; ini lapisan kedua.
function sameOrigin(req) {
  const site = req.headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none') return false;
  const origin = req.headers.origin;
  if (origin) {
    try {
      return new URL(origin).host === req.headers.host;
    } catch {
      return false;
    }
  }
  return true;
}

// Pembatas sederhana di memori (per instance serverless; cukup sebagai lapisan tambahan).
const buckets = new Map();
function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  const arr = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length >= limit) {
    buckets.set(key, arr);
    return false;
  }
  arr.push(now);
  buckets.set(key, arr);
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (!v.length || now - v[v.length - 1] > windowMs) buckets.delete(k);
  }
  return true;
}

// Kunci sementara setelah 5 kali salah password dalam 15 menit.
const fails = new Map();
function isLocked(ip) {
  const f = fails.get(ip);
  return Boolean(f && f.until > Date.now());
}
function recordFail(ip) {
  const now = Date.now();
  const f = fails.get(ip) || { n: 0, first: now, until: 0 };
  if (now - f.first > 15 * 60000) {
    f.n = 0;
    f.first = now;
  }
  f.n += 1;
  if (f.n >= 5) f.until = now + 15 * 60000;
  fails.set(ip, f);
}
function clearFails(ip) {
  fails.delete(ip);
}

module.exports = {
  COOKIE, configured, checkPassword, sessionDays, makeToken, verifyToken, parseCookies, isAuthed, isHttps,
  sessionCookie, clearCookie, clientIp, sameOrigin, rateLimit, isLocked, recordFail, clearFails, safeEqual
};
