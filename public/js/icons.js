/*
 * Ikon piksel 16x16 bergaya retro, digambar sendiri (bukan aset Microsoft).
 * Setiap ikon = grid karakter berpalet; garis tepi hitam dan penengahan dibuat otomatis.
 * Dipakai browser (window.SGIcons) dan skrip pembuat ikon PWA (require).
 */
(function (root) {
  'use strict';

  const PAL = {
    k: '#000000', w: '#ffffff', l: '#c0c0c0', d: '#808080', y: '#ffff00', u: '#b89800', r: '#ff0000', R: '#800000',
    b: '#0000ff', B: '#000080', c: '#00ffff', C: '#008080', g: '#00ff00', G: '#008000', m: '#ff00ff', M: '#800080',
    t: '#ffc080', n: '#804000', o: '#ff8000', p: '#ffa0c0'
  };

  const blank = () => Array.from({ length: 16 }, () => Array(16).fill('.'));
  const put = (g, r, c, ch) => { if (r >= 0 && r < 16 && c >= 0 && c < 16) g[r][c] = ch; };
  const rect = (g, r, c, h, w, ch) => { for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) put(g, r + i, c + j, ch); };
  const each = (fn) => { for (let r = 0; r < 16; r++) for (let c = 0; c < 16; c++) fn(r, c); };
  const disc = (g, cr, cc, rad, ch) => each((r, c) => { if (Math.hypot(r - cr, c - cc) <= rad) put(g, r, c, ch); });
  const line = (g, r0, c0, r1, c1, ch, th = 1) => {
    const n = Math.max(Math.abs(r1 - r0), Math.abs(c1 - c0), 1);
    for (let i = 0; i <= n; i++) rect(g, Math.round(r0 + ((r1 - r0) * i) / n), Math.round(c0 + ((c1 - c0) * i) / n), th, th, ch);
  };
  const rows = (list) => list.map((s) => s.split(''));
  const sprinkle = (g, pts, ch) => pts.forEach(([r, c]) => put(g, r, c, ch));

  const A = {};

  A.downloader = rows([
    '................', '......cbbB......', '......cbbB......', '......cbbB......', '......cbbB......', '..cbbbbbbbbbbB..',
    '...cbbbbbbbbB...', '....cbbbbbbB....', '.....cbbbbB.....', '......cbbB......', '.......bB.......', '................',
    '.ll..........ll.', '.llllllllllllll.', '.dddddddddddddd.', '................'
  ]);

  A.ai = rows([
    '................', '..wwwwwwwwwwww..', '.wwwwwwwwwwwwww.', '.wwwwwwwwwwwwwl.', '.wwBBwwBBwwBBwl.', '.wwBBwwBBwwBBwl.',
    '.wwwwwwwwwwwwwl.', '.wwwwwwwwwwwwwl.', '..wwwwwwwwwwll..', '...wwwlllll.....', '...wwl..........', '...wl...........',
    '...l............', '................', '................', '................'
  ]);

  A.imageai = rows([
    '................', '.wwwwwwwwwwwwww.', '.wccccccccccccw.', '.wcmcccccccyycw.', '.wmmmccccccyycw.', '.wcmccgcccccccw.',
    '.wcccgggcccgccw.', '.wccgggggcgggcw.', '.wcgggggggggggw.', '.wGGGGGGGGGGGGw.', '.wGGGGGGGGGGGGw.', '.wwwwwwwwwwwwww.',
    '................', '................', '................', '................'
  ]);

  A.maker = (() => {
    const g = blank();
    line(g, 13, 2, 9, 6, 'n', 2);
    line(g, 8, 7, 5, 10, 'w', 2);
    sprinkle(g, [[1, 12], [2, 11], [2, 12], [2, 13], [3, 10], [3, 11], [3, 12], [3, 13], [3, 14], [4, 11], [4, 12], [4, 13], [5, 12]], 'y');
    sprinkle(g, [[3, 2], [4, 1], [4, 2], [4, 3], [5, 2]], 'm');
    sprinkle(g, [[10, 12], [11, 11], [11, 12], [11, 13], [12, 12]], 'c');
    return g;
  })();

  A.tools = rows([
    '................', '................', '................', '.....dddddd.....', '.....d....d.....', '.....d....d.....',
    '..RRRRRRRRRRRR..', '..rrrrrrrrrrrr..', '..rrrrrrrrrrrr..', '..llllyyyyllll..', '..rrrrrrrrrrrr..', '..rrrrrrrrrrrr..',
    '..RRRRRRRRRRRR..', '................', '................', '................'
  ]);

  A.info = (() => {
    const g = blank();
    disc(g, 7.5, 7.5, 6.4, 'b');
    [[2, 4, 2, 4], [3, 6, 2, 3], [4, 3, 3, 3], [5, 9, 2, 3], [8, 9, 4, 3], [9, 4, 3, 4], [11, 6, 2, 3], [3, 10, 2, 2]].forEach(([r, c, h, w]) => rect(g, r, c, h, w, 'g'));
    each((r, c) => { if (Math.hypot(r - 7.5, c - 7.5) > 6.4) g[r][c] = '.'; });
    sprinkle(g, [[2, 6], [3, 5], [4, 4]], 'c');
    return g;
  })();

  A.news = rows([
    '................', '.wwwwwwwwwwwwww.', '.wBBBBBBBBBBBBw.', '.wBBBBBBBBBBBBw.', '.wwwwwwwwwwwwww.', '.wllllwwddddddw.',
    '.wllllwwwwwwwww.', '.wllllwddddddww.', '.wllllwwwwwwwww.', '.wwwwwwwwwwwwww.', '.wdddddwddddddw.', '.wwwwwwwwwwwwww.',
    '.wdddddwddddddw.', '.wwwwwwwwwwwwww.', '................', '................'
  ]);

  A.search = (() => {
    const g = blank();
    disc(g, 6, 6, 5.2, 'd');
    disc(g, 6, 6, 3.7, 'c');
    sprinkle(g, [[3, 4], [3, 5], [4, 3], [4, 4]], 'w');
    line(g, 10, 10, 13, 13, 'n', 2);
    return g;
  })();

  A.islami = (() => {
    const g = blank();
    rect(g, 1, 1, 14, 14, 'G');
    each((r, c) => { if (Math.hypot(r - 8, c - 6.5) <= 4.8 && Math.hypot(r - 8, c - 8.6) > 3.9) put(g, r, c, 'y'); });
    sprinkle(g, [[4, 11], [5, 10], [5, 11], [5, 12], [6, 11]], 'y');
    return g;
  })();

  A.primbon = (() => {
    const g = blank();
    rect(g, 2, 3, 12, 10, 'M');
    rect(g, 2, 3, 12, 2, 'B');
    rect(g, 3, 13, 10, 1, 'w');
    rect(g, 14, 4, 1, 10, 'w');
    sprinkle(g, [[5, 8], [6, 7], [6, 8], [6, 9], [7, 6], [7, 7], [7, 8], [7, 9], [7, 10], [8, 7], [8, 8], [8, 9], [9, 8]], 'y');
    return g;
  })();

  A.anime = (() => {
    const g = blank();
    disc(g, 8.5, 7.5, 6, 't');
    each((r, c) => { if (g[r][c] === 't' && (r <= 5 || (r <= 9 && (c <= 3 || c >= 12)))) g[r][c] = 'B'; });
    sprinkle(g, [[6, 4], [6, 5], [6, 7], [6, 8], [6, 10], [6, 11]], 'B');
    sprinkle(g, [[2, 4], [2, 5], [1, 5], [1, 7], [1, 8], [2, 7], [2, 8], [2, 10], [2, 11], [1, 10]], 'B');
    rect(g, 8, 4, 3, 2, 'w'); rect(g, 8, 10, 3, 2, 'w');
    rect(g, 8, 4, 3, 1, 'b'); rect(g, 8, 10, 3, 1, 'b');
    sprinkle(g, [[12, 7], [12, 8]], 'r');
    sprinkle(g, [[11, 3], [11, 12]], 'p');
    return g;
  })();

  A.random = (() => {
    const g = blank();
    rect(g, 2, 2, 12, 12, 'w');
    rect(g, 2, 13, 12, 1, 'l');
    rect(g, 13, 2, 1, 12, 'l');
    [[4, 4], [4, 10], [10, 4], [10, 10]].forEach(([r, c]) => rect(g, r, c, 2, 2, 'k'));
    rect(g, 7, 7, 2, 2, 'r');
    return g;
  })();

  A.fun = (() => {
    const g = blank();
    disc(g, 7.5, 7.5, 6.4, 'y');
    each((r, c) => { if (g[r][c] === 'y' && Math.hypot(r - 7.5, c - 7.5) > 5.3 && r + c > 15) g[r][c] = 'u'; });
    rect(g, 4, 5, 3, 2, 'k'); rect(g, 4, 9, 3, 2, 'k');
    sprinkle(g, [[9, 3], [10, 4], [11, 5], [12, 6], [12, 7], [12, 8], [12, 9], [11, 10], [10, 11], [9, 12]], 'k');
    return g;
  })();

  A.music = rows([
    '................', '................', '....bbbbbbbbb...', '....BBBBBBBBB...', '....BB.....BB...', '....BB.....BB...',
    '....BB.....BB...', '....BB.....BB...', '....BB.....BB...', '..BBBB...BBBB...', '.BBBBBB.BBBBBB..', '.BBBBBB.BBBBBB..',
    '..BBBB...BBBB...', '................', '................', '................'
  ]);

  A.status = (() => {
    const g = blank();
    rect(g, 1, 1, 11, 14, 'l');
    rect(g, 1, 1, 1, 14, 'w'); rect(g, 1, 1, 11, 1, 'w'); rect(g, 11, 1, 1, 14, 'd'); rect(g, 1, 14, 11, 1, 'd');
    rect(g, 3, 3, 7, 10, 'C');
    rect(g, 7, 4, 3, 2, 'g'); rect(g, 5, 7, 5, 2, 'g'); rect(g, 6, 10, 4, 2, 'g');
    rect(g, 12, 6, 1, 4, 'd'); rect(g, 13, 4, 1, 8, 'l'); rect(g, 14, 4, 1, 8, 'd');
    return g;
  })();

  A.folder = (() => {
    const g = blank();
    rect(g, 4, 1, 10, 14, 'u');
    rect(g, 3, 2, 1, 5, 'u');
    rect(g, 6, 1, 8, 14, 'y');
    rect(g, 6, 1, 1, 14, 'w');
    rect(g, 13, 1, 1, 14, 'u');
    return g;
  })();

  A.doc = (() => {
    const g = blank();
    rect(g, 1, 3, 14, 10, 'w');
    sprinkle(g, [[1, 10], [1, 11], [1, 12], [2, 11], [2, 12], [3, 12]], '.');
    sprinkle(g, [[2, 10], [3, 10], [3, 11]], 'l');
    rect(g, 6, 5, 1, 6, 'd'); rect(g, 8, 5, 1, 6, 'd'); rect(g, 10, 5, 1, 6, 'd'); rect(g, 12, 5, 1, 4, 'd');
    return g;
  })();

  A.key = (() => {
    const g = blank();
    rect(g, 2, 5, 1, 6, 'd'); rect(g, 3, 4, 5, 2, 'd'); rect(g, 3, 10, 5, 2, 'd');
    rect(g, 7, 2, 7, 12, 'y'); rect(g, 13, 2, 1, 12, 'u'); rect(g, 7, 13, 7, 1, 'u');
    rect(g, 9, 7, 4, 2, 'k');
    return g;
  })();

  A.about = (() => {
    const g = blank();
    disc(g, 7.5, 7.5, 6.4, 'b');
    rect(g, 3, 7, 2, 2, 'w'); rect(g, 6, 7, 5, 2, 'w'); put(g, 6, 6, 'w'); rect(g, 11, 6, 1, 4, 'w');
    return g;
  })();

  A.err = (() => {
    const g = blank();
    disc(g, 7.5, 7.5, 6.4, 'r');
    each((r, c) => { if (g[r][c] === 'r' && Math.hypot(r - 7.5, c - 7.5) > 5.3 && r + c > 15) g[r][c] = 'R'; });
    line(g, 4, 4, 10, 10, 'w', 2); line(g, 4, 10, 10, 4, 'w', 2);
    return g;
  })();

  A.warn = (() => {
    const g = blank();
    for (let r = 1; r <= 13; r++) { const half = Math.floor((r - 1) * 0.55); rect(g, r, 7 - half, 1, 2 + half * 2, 'y'); }
    rect(g, 5, 7, 5, 2, 'k'); rect(g, 11, 7, 2, 2, 'k');
    return g;
  })();

  // Bintang warna-warni (bukan logo Windows): empat garis bersilang.
  A.start = (() => {
    const g = blank();
    for (let i = 2; i <= 13; i++) { put(g, i, i, 'y'); put(g, i, i + 1, 'y'); put(g, i, 15 - i, 'g'); put(g, i, 14 - i, 'g'); }
    rect(g, 1, 7, 14, 2, 'r');
    rect(g, 7, 1, 2, 14, 'b');
    rect(g, 7, 7, 2, 2, 'w');
    return g;
  })();

  function center(g) {
    let r0 = 16, r1 = -1, c0 = 16, c1 = -1;
    each((r, c) => { if (g[r][c] !== '.') { r0 = Math.min(r0, r); r1 = Math.max(r1, r); c0 = Math.min(c0, c); c1 = Math.max(c1, c); } });
    if (r1 < 0) return g;
    const dr = Math.round((15 - (r0 + r1)) / 2);
    const dc = Math.round((15 - (c0 + c1)) / 2);
    const out = blank();
    each((r, c) => { if (g[r][c] !== '.') put(out, r + dr, c + dc, g[r][c]); });
    return out;
  }

  function outline(g) {
    const out = g.map((row) => row.slice());
    each((r, c) => {
      if (g[r][c] !== '.') return;
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const rr = r + dr, cc = c + dc;
        if (rr >= 0 && rr < 16 && cc >= 0 && cc < 16 && g[rr][cc] !== '.') { out[r][c] = 'k'; return; }
      }
    });
    return out;
  }

  const cache = {};
  const names = Object.keys(A);
  const grid = (name) => outline(center(A[name] || A.doc));

  function svg(name) {
    const g = grid(name);
    const paths = {};
    for (let r = 0; r < 16; r++) {
      let c = 0;
      while (c < 16) {
        const ch = g[r][c];
        if (ch === '.') { c++; continue; }
        let e = c;
        while (e < 16 && g[r][e] === ch) e++;
        (paths[ch] = paths[ch] || []).push(`M${c} ${r}h${e - c}v1h-${e - c}z`);
        c = e;
      }
    }
    const body = Object.entries(paths).map(([ch, d]) => `<path fill="${PAL[ch]}" d="${d.join('')}"/>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">${body}</svg>`;
  }

  function dataURL(name) {
    if (!cache[name]) cache[name] = 'data:image/svg+xml,' + encodeURIComponent(svg(name));
    return cache[name];
  }

  const api = { PAL, names, grid, svg, dataURL, raw: A };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SGIcons = api;
})(typeof window !== 'undefined' ? window : globalThis);
