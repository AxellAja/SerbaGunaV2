#!/usr/bin/env node
'use strict';
/* Membuat ikon PWA (SVG + PNG 192/512) dari ikon piksel "start". Tanpa dependensi: PNG ditulis manual dengan zlib. */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const I = require('../public/js/icons.js');

const OUT = path.join(__dirname, '..', 'public', 'icons');
fs.mkdirSync(OUT, { recursive: true });

const GRID = 32; // kanvas 32x32 petak; ikon 16x16 di tengah
const TEAL = '#008080';
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

// Lapisan petak: latar teal, ubin abu-abu bergaya tombol 3D, lalu ikon di tengahnya.
const cells = Array.from({ length: GRID }, () => Array(GRID).fill(TEAL));
const tile = (r0, c0, r1, c1) => {
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    let col = '#c0c0c0';
    if (r === r0 || c === c0) col = '#ffffff';
    if (r === r1 || c === c1) col = '#404040';
    if ((r === r0 + 1 && c > c0 + 0 && c < c1) || (c === c0 + 1 && r > r0 && r < r1)) col = '#dfdfdf';
    if ((r === r1 - 1 && c > c0 && c < c1) || (c === c1 - 1 && r > r0 && r < r1)) col = '#808080';
    cells[r][c] = col;
  }
};
tile(2, 2, 29, 29);
const g = I.grid('start');
for (let r = 0; r < 16; r++) for (let c = 0; c < 16; c++) if (g[r][c] !== '.') cells[8 + r][8 + c] = I.PAL[g[r][c]];

// SVG
const rects = [];
for (let r = 0; r < GRID; r++) {
  for (let c = 0; c < GRID; ) {
    let e = c;
    while (e < GRID && cells[r][e] === cells[r][c]) e++;
    rects.push(`<rect x="${c}" y="${r}" width="${e - c}" height="1" fill="${cells[r][c]}"/>`);
    c = e;
  }
}
fs.writeFileSync(path.join(OUT, 'icon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${GRID} ${GRID}" shape-rendering="crispEdges">${rects.join('')}</svg>\n`);

// PNG
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
function png(size) {
  const k = size / GRID;
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, gg, b] = hex(cells[Math.floor(y / k)][Math.floor(x / k)]);
      const o = y * (size * 3 + 1) + 1 + x * 3;
      raw[o] = r; raw[o + 1] = gg; raw[o + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
for (const s of [192, 512]) fs.writeFileSync(path.join(OUT, `icon-${s}.png`), png(s));
console.log('✓ public/icons: icon.svg, icon-192.png, icon-512.png');
