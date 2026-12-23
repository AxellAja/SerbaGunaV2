/* OezyLabsV2: antarmuka desktop retro. Semua konten dibuat lewat DOM/textContent (tanpa innerHTML). */
(() => {
  'use strict';
  const IC = window.SGIcons;

  // ---------- util ----------
  const $ = (s, el = document) => el.querySelector(s);
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : String(v));
    }
    for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return el;
  }
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const mq = (q) => window.matchMedia(q).matches;
  const isMobile = () => mq('(max-width: 720px)');
  const isCoarse = () => mq('(pointer: coarse)');
  const icon = (name, size = 16) => h('img', { class: 'px', src: IC.dataURL(name), width: size, height: size, alt: '', draggable: 'false' });
  const short = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

  async function api(path, opts = {}) {
    let res;
    try {
      res = await fetch(path, { credentials: 'same-origin', cache: 'no-store', ...opts });
    } catch (e) {
      const aborted = e && e.name === 'AbortError';
      return { ok: false, httpStatus: 0, error: aborted ? 'Permintaan terlalu lama. Coba lagi.' : 'Tidak bisa menghubungi server. Cek koneksi internet.' };
    }
    let data;
    try { data = await res.json(); } catch { data = { ok: false, error: `Respons tidak valid (HTTP ${res.status})` }; }
    if (data && typeof data === 'object') data.httpStatus = res.status;
    return data;
  }
  const post = (path, body, signal) => api(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}), signal });

  function safeUrl(u) {
    if (typeof u !== 'string' || u.length > 2000 || !/^https?:\/\/\S+$/i.test(u)) return null;
    try { return new URL(u).href; } catch { return null; }
  }
  const linkEl = (url, text) => h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', text });

  function b64ToBlob(b64, type) {
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: type || 'application/octet-stream' });
  }
  const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'video/mp4': 'mp4', 'video/webm': 'webm', 'application/pdf': 'pdf', 'application/zip': 'zip' };
  const extOf = (type) => EXT[(type || '').toLowerCase()] || 'bin';
  const fmtSize = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
  function saveUrl(url, name) {
    const a = h('a', { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* lanjut ke cadangan */ }
    const ta = h('textarea', { style: 'position:fixed;left:-9999px' });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    return ok;
  }
  const readB64 = (file) => new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result).split(',')[1] || '');
    fr.onerror = () => reject(new Error('Gagal membaca file'));
    fr.readAsDataURL(file);
  });

  // ---------- state ----------
  const S = { cat: null, providers: [], wins: new Map(), z: 100, n: 0, uid: 0, active: null };
  const work = () => $('#work');

  // ---------- kotak pesan ----------
  function msgBox({ title = 'OezyLabsV2', text, kind = 'info' }) {
    return new Promise((resolve) => {
      const prev = document.activeElement;
      let closed = false;
      const done = () => {
        if (closed) return;
        closed = true;
        document.removeEventListener('keydown', onKey, true);
        ov.remove();
        if (prev && prev.focus) prev.focus();
        resolve();
      };
      const onKey = (e) => {
        if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); done(); }
      };
      const ok = h('button', { type: 'button', class: 'default', text: 'OK', onclick: done });
      const ov = h('div', { class: 'overlay' },
        h('div', { class: 'window', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': title },
          h('div', { class: 'title-bar' }, h('div', { class: 'title-bar-text', text: title }), h('div', { class: 'title-bar-controls' }, h('button', { 'aria-label': 'Close', onclick: done }))),
          h('div', { class: 'window-body' },
            h('div', { class: 'msg' }, icon(kind === 'error' ? 'err' : kind === 'warn' ? 'warn' : 'about', 32), h('p', { text })),
            h('div', { class: 'msg-btn' }, ok))));
      document.addEventListener('keydown', onKey, true);
      document.body.append(ov);
      ok.focus();
    });
  }

  // ---------- jendela ----------
  function normalizeZ() {
    [...S.wins.values()].sort((a, b) => Number(a.el.style.zIndex) - Number(b.el.style.zIndex)).forEach((w, i) => { w.el.style.zIndex = String(100 + i); });
    S.z = 100 + S.wins.size;
  }
  function syncTasks() {
    for (const W of S.wins.values()) {
      const active = S.active === W && !W.el.classList.contains('min');
      W.bar.classList.toggle('inactive', !active);
      W.task.classList.toggle('on', active);
      W.task.setAttribute('aria-pressed', String(active));
    }
  }
  function focusWin(W) {
    if (!W) return;
    if (S.z > 8000) normalizeZ();
    W.el.style.zIndex = String(++S.z);
    S.active = W;
    syncTasks();
    if (!W.el.contains(document.activeElement)) W.el.focus({ preventScroll: true });
  }
  function nextActive() {
    const vis = [...S.wins.values()].filter((w) => !w.el.classList.contains('min')).sort((a, b) => Number(b.el.style.zIndex) - Number(a.el.style.zIndex));
    S.active = vis[0] || null;
    syncTasks();
  }
  function minimize(W) {
    W.el.classList.add('min');
    if (S.active === W) nextActive(); else syncTasks();
  }
  function restore(W) {
    W.el.classList.remove('min');
    syncTasks();
  }
  function closeWin(W) {
    for (const fn of W.cleanups) { try { fn(); } catch { /* abaikan */ } }
    W.el.remove();
    W.task.remove();
    S.wins.delete(W.id);
    if (S.active === W) nextActive();
  }
  function toggleMax(W) {
    const on = W.el.classList.toggle('max');
    const b = W.bar.querySelector('.title-bar-controls button:nth-child(2)');
    b.setAttribute('aria-label', on ? 'Restore' : 'Maximize');
    b.title = on ? 'Pulihkan' : 'Besarkan';
  }

  function openWindow(id, o) {
    const old = S.wins.get(id);
    if (old) { restore(old); focusWin(old); return old; }
    closeStart();
    const W = { id, cleanups: [] };
    const wk = work();
    const btn = (label, title, fn) => h('button', { 'aria-label': label, title, onclick: (e) => { e.stopPropagation(); fn(); } });
    W.bar = h('div', { class: 'title-bar' },
      h('div', { class: 'title-bar-text' }, icon(o.icon, 16), h('span', { class: 'tt', text: o.title })),
      h('div', { class: 'title-bar-controls' }, btn('Minimize', 'Kecilkan', () => minimize(W)), btn('Maximize', 'Besarkan', () => toggleMax(W)), btn('Close', 'Tutup', () => closeWin(W))));
    W.body = h('div', { class: 'window-body win-body' });
    W.el = h('div', { class: 'window win', role: 'dialog', 'aria-label': o.title, tabindex: '-1' }, W.bar, W.body);
    W.task = h('button', {
      type: 'button', class: 'task', title: o.title, 'aria-pressed': 'false',
      onclick: () => { if (S.active === W && !W.el.classList.contains('min')) minimize(W); else { restore(W); focusWin(W); } }
    }, icon(o.icon, 16), h('span', { text: o.title }));

    const w = Math.min(o.width || 480, wk.clientWidth - 8);
    const hh = Math.min(o.height || 420, wk.clientHeight - 8);
    const k = S.n++ % 8;
    Object.assign(W.el.style, {
      width: w + 'px', height: hh + 'px',
      left: clamp(40 + k * 28, 0, Math.max(0, wk.clientWidth - w)) + 'px',
      top: clamp(20 + k * 28, 0, Math.max(0, wk.clientHeight - hh)) + 'px',
      zIndex: String(++S.z)
    });

    W.el.addEventListener('pointerdown', () => { if (S.active !== W || W.el.classList.contains('min')) focusWin(W); }, true);
    W.bar.addEventListener('dblclick', (e) => { if (!e.target.closest('button') && !isMobile()) toggleMax(W); });
    W.bar.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button') || W.el.classList.contains('max') || isMobile()) return;
      const r = W.el.getBoundingClientRect();
      const wr = wk.getBoundingClientRect();
      const dx = e.clientX - r.left;
      const dy = e.clientY - r.top;
      W.bar.setPointerCapture(e.pointerId);
      const move = (ev) => {
        W.el.style.left = clamp(ev.clientX - dx - wr.left, 90 - r.width, wr.width - 90) + 'px';
        W.el.style.top = clamp(ev.clientY - dy - wr.top, 0, wr.height - 26) + 'px';
      };
      const up = () => {
        W.bar.removeEventListener('pointermove', move);
        W.bar.removeEventListener('pointerup', up);
        W.bar.removeEventListener('pointercancel', up);
      };
      W.bar.addEventListener('pointermove', move);
      W.bar.addEventListener('pointerup', up);
      W.bar.addEventListener('pointercancel', up);
    });

    S.wins.set(id, W);
    wk.append(W.el);
    $('#tasks').append(W.task);
    o.build(W);
    focusWin(W);
    return W;
  }

  // ---------- menu Start ----------
  function closeStart() {
    const m = $('#startmenu');
    if (!m || m.hidden) return;
    m.hidden = true;
    $('#start').setAttribute('aria-expanded', 'false');
  }
  function toggleStart() {
    const m = $('#startmenu');
    if (m.hidden) { m.hidden = false; $('#start').setAttribute('aria-expanded', 'true'); const first = $('.mi', m); if (first) first.focus(); } else closeStart();
  }
  function buildStart() {
    const ul = h('ul');
    const add = (iconName, label, fn) => ul.append(h('li', {}, h('button', { type: 'button', class: 'mi', role: 'menuitem', onclick: () => { closeStart(); fn(); } }, icon(iconName, 16), label)));
    for (const c of S.cat.categories) add(c.icon, c.title, () => openCategory(c));
    ul.append(h('li', {}, h('hr')));
    add('folder', 'Semua Fitur…', openAll);
    add('status', 'Status Server', openStatus);
    add('about', 'Tentang OezyLabsV2', openAbout);
    ul.append(h('li', {}, h('hr')));
    add('key', 'Log Off…', logoff);
    $('#startmenu').replaceChildren(h('div', { class: 'band' }, h('b', {}, 'OezyLabs', h('i', { text: 'V2' }))), ul);
  }

  // ---------- desktop ----------
  function buildIcons() {
    const box = $('#icons');
    const items = [
      ...S.cat.categories.map((c) => ({ icon: c.icon, label: c.title, open: () => openCategory(c) })),
      { icon: 'folder', label: 'Semua Fitur', open: openAll },
      { icon: 'status', label: 'Status Server', open: openStatus },
      { icon: 'about', label: 'Tentang', open: openAbout }
    ];
    const els = items.map((it) => {
      const el = h('button', { type: 'button', class: 'dicon', title: it.label }, icon(it.icon, 32), h('span', { text: it.label }));
      el.addEventListener('click', () => {
        els.forEach((x) => x.classList.toggle('sel', x === el));
        if (isCoarse()) it.open();
      });
      el.addEventListener('dblclick', () => it.open());
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); it.open(); } });
      return el;
    });
    box.replaceChildren(...els);
    work().addEventListener('pointerdown', (e) => { if (e.target === work()) els.forEach((x) => x.classList.remove('sel')); });
  }

  // ---------- daftar fitur ----------
  const FAMILY = { textpro: 'TextPro', photooxy: 'Photo Oxy', ephoto: 'Ephoto360' };
  const catIcon = (id) => (S.cat.categories.find((c) => c.id === id) || { icon: 'doc' }).icon;

  function openCategory(c) {
    openList({ id: 'cat:' + c.id, title: c.title, iconName: c.icon, features: S.cat.features.filter((f) => f.category === c.id) });
  }
  function openAll() {
    openList({ id: 'all', title: 'Semua Fitur', iconName: 'folder', features: S.cat.features, withCat: true });
  }

  function openList({ id, title, iconName, features, withCat }) {
    openWindow(id, {
      title, icon: iconName, width: 540, height: 470,
      build(W) {
        const q = h('input', { type: 'search', placeholder: 'Cari fitur…', 'aria-label': 'Cari fitur', autocomplete: 'off', spellcheck: 'false' });
        const families = [...new Set(features.map((f) => f.family).filter(Boolean))].sort();
        const fam = families.length ? h('select', { 'aria-label': 'Jenis' }, h('option', { value: '', text: 'Semua jenis' }), families.map((x) => h('option', { value: x, text: FAMILY[x] || x }))) : null;
        const cat = withCat ? h('select', { 'aria-label': 'Kategori' }, h('option', { value: '', text: 'Semua kategori' }), S.cat.categories.map((c) => h('option', { value: c.id, text: c.title }))) : null;
        const list = h('ul', { class: 'items' });
        const count = h('p', { class: 'status-bar-field' });
        let selected = null;

        const itemEl = (f) => {
          const premiumOnly = f.servers.every((s) => s.tier === 'premium' || s.tier === 'vip');
          const tag = premiumOnly ? 'Premium' : f.servers.length > 1 ? `${f.servers.length} server` : '';
          const el = h('button', { type: 'button', class: 'item' },
            icon(withCat ? catIcon(f.category) : 'doc', 16), h('span', { class: 't', text: f.title }), tag ? h('span', { class: 'tag', text: tag }) : null, h('span', { class: 'd', text: f.desc }));
          el.addEventListener('click', () => {
            if (selected) selected.classList.remove('sel');
            selected = el;
            el.classList.add('sel');
            if (isCoarse()) openFeature(f);
          });
          el.addEventListener('dblclick', () => openFeature(f));
          el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); openFeature(f); } });
          return h('li', {}, el);
        };
        const render = () => {
          const term = q.value.trim().toLowerCase();
          const fv = fam ? fam.value : '';
          const cv = cat ? cat.value : '';
          const rows = features.filter((f) => (!fv || f.family === fv) && (!cv || f.category === cv) && (!term || `${f.title} ${f.desc} ${f.slug}`.toLowerCase().includes(term)));
          selected = null;
          list.replaceChildren(...rows.map(itemEl));
          if (!rows.length) list.append(h('li', { class: 'empty', text: 'Tidak ada fitur yang cocok.' }));
          count.textContent = `${rows.length} fitur`;
        };
        q.addEventListener('input', render);
        if (fam) fam.addEventListener('change', render);
        if (cat) cat.addEventListener('change', render);

        W.body.append(
          h('div', { class: 'toolbar' }, h('div', { class: 'grow' }, q), cat, fam),
          h('div', { class: 'list' }, list),
          h('div', { class: 'status-bar' }, count, h('p', { class: 'status-bar-field', text: isCoarse() ? 'Ketuk untuk membuka' : 'Klik dua kali untuk membuka' })));
        render();
        if (!isCoarse()) q.focus();
      }
    });
  }

  // ---------- hasil ----------
  const IMG_RE = /\.(png|jpe?g|gif|webp|bmp|avif|svg)(?:[?#].*)?$/i;
  const VID_RE = /\.(mp4|webm|mov|m4v|mkv)(?:[?#].*)?$/i;
  const AUD_RE = /\.(mp3|m4a|ogg|oga|wav|aac|opus|flac)(?:[?#].*)?$/i;
  function kindOfUrl(u, key) {
    if (VID_RE.test(u)) return 'video';
    if (AUD_RE.test(u)) return 'audio';
    if (IMG_RE.test(u)) return 'image';
    if (/(thumb|image|img|cover|photo|poster|avatar|pic|banner|icon)/i.test(key)) return 'image';
    if (/(audio|mp3|music|sound)/i.test(key)) return 'audio';
    if (/(video|mp4|nowm|hdplay|playurl|play_url)/i.test(key)) return 'video';
    return 'link';
  }
  function collectMedia(node) {
    const out = [];
    const seen = new Set();
    const walk = (v, key, depth) => {
      if (out.length >= 60 || depth > 7) return;
      if (typeof v === 'string') {
        if (v.length < 2000 && /^https?:\/\/\S+$/i.test(v) && !seen.has(v)) {
          seen.add(v);
          const kind = kindOfUrl(v, key);
          if (kind !== 'link') out.push({ url: v, kind, key });
        }
      } else if (Array.isArray(v)) v.slice(0, 40).forEach((x) => walk(x, key, depth + 1));
      else if (v && typeof v === 'object') Object.entries(v).slice(0, 80).forEach(([k, x]) => walk(x, k, depth + 1));
    };
    walk(node, '', 0);
    return out;
  }
  function unwrap(j) {
    if (j && typeof j === 'object' && !Array.isArray(j)) {
      for (const k of ['result', 'results', 'data', 'response']) if (k in j && j[k] != null && (typeof j[k] === 'object' || typeof j[k] === 'string')) return j[k];
    }
    return j;
  }
  function cell(v, depth) {
    if (v == null) return document.createTextNode('—');
    if (typeof v === 'string') { const u = safeUrl(v); return u ? linkEl(u, short(v, 90)) : document.createTextNode(short(v, 3000)); }
    if (typeof v !== 'object') return document.createTextNode(String(v));
    if (Array.isArray(v)) {
      if (!v.length) return document.createTextNode('(kosong)');
      if (v.every((x) => x == null || typeof x !== 'object')) return h('span', {}, v.slice(0, 30).map((x, i) => [i ? ', ' : '', cell(x, depth)]));
      return h('div', { class: 'cards' }, v.slice(0, 12).map((x) => h('div', { class: 'card' }, cell(x, depth + 1))), v.length > 12 ? h('em', { text: `…dan ${v.length - 12} lainnya` }) : null);
    }
    if (depth >= 3) return document.createTextNode(short(JSON.stringify(v), 200));
    return table(v, depth + 1);
  }
  function table(obj, depth) {
    const t = h('table');
    const entries = Object.entries(obj).slice(0, 40);
    if (!entries.length) return document.createTextNode('(kosong)');
    for (const [k, v] of entries) t.append(h('tr', {}, h('td', { text: k }), h('td', {}, hideAnswers && /^(jawaban|answer)$/i.test(k) ? reveal(v, depth) : cell(v, depth))));
    return t;
  }
  let hideAnswers = false; // diisi per hasil; hanya untuk kategori hiburan (kuis)
  function reveal(v, depth) {
    const b = h('button', { type: 'button', text: 'Lihat jawaban' });
    b.addEventListener('click', () => b.replaceWith(cell(v, depth)));
    return b;
  }
  function summary(body) {
    if (body == null) return null;
    if (typeof body !== 'object') return h('pre', { text: short(String(body), 20000) });
    if (Array.isArray(body)) return body.length ? h('div', { class: 'cards' }, body.slice(0, 20).map((x) => h('div', { class: 'card' }, cell(x, 1)))) : null;
    return table(body, 1);
  }
  function copyBtn(getText, label = 'Salin') {
    const b = h('button', { type: 'button', text: label });
    b.addEventListener('click', async () => {
      const ok = await copyText(getText());
      b.textContent = ok ? 'Tersalin ✓' : 'Gagal menyalin';
      setTimeout(() => { b.textContent = label; }, 1600);
    });
    return b;
  }
  function mediaGrid(media) {
    const pick = (k, n) => media.filter((m) => m.kind === k).slice(0, n);
    const items = [...pick('video', 6), ...pick('audio', 6), ...pick('image', 12)];
    if (!items.length) return null;
    return h('div', { class: 'media' }, items.map((m) => {
      const url = safeUrl(m.url);
      if (!url) return null;
      let el;
      if (m.kind === 'image') {
        el = h('img', { src: url, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' });
        el.addEventListener('error', () => el.replaceWith(h('span', { text: 'Gambar tidak bisa dimuat (diblokir sumbernya).' })));
      } else if (m.kind === 'video') el = h('video', { src: url, controls: true, preload: 'metadata', playsinline: true });
      else el = h('audio', { src: url, controls: true, preload: 'none' });
      return h('div', { class: 'm' }, el, h('div', { class: 'cap' }, h('span', { text: m.key || m.kind }), linkEl(url, 'Buka / Unduh')));
    }));
  }

  // ---------- jendela fitur ----------
  const tierText = (t) => (t === 'premium' ? ' · Premium' : t === 'vip' ? ' · VIP' : '');
  const provName = (id) => (S.cat.providers[id] || { name: id }).name;

  function openFeature(f) {
    openWindow('feat:' + f.id, {
      title: f.title, icon: catIcon(f.category), width: 490, height: 590,
      build(W) {
        const uid = 'f' + ++S.uid;
        const urls = [];
        W.cleanups.push(() => urls.forEach((u) => URL.revokeObjectURL(u)));
        const inputs = {};
        const form = h('form', { class: 'form', novalidate: true, autocomplete: 'off' });
        const res = h('div', { class: 'res', 'aria-live': 'polite' });

        const addField = (parent, fd) => {
          const id = `${uid}-${fd.key.replace(/[^a-z0-9]+/gi, '_')}`;
          const ph = fd.placeholder || '';
          let el;
          if (fd.type === 'textarea') el = h('textarea', { id, rows: 4, placeholder: ph });
          else if (fd.type === 'select') {
            el = h('select', { id }, (fd.options || []).map((o) => h('option', { value: typeof o === 'string' ? o : o.value, text: typeof o === 'string' ? o : o.label })));
          } else if (fd.type === 'file') el = h('input', { id, type: 'file' });
          else if (fd.type === 'boolean') el = h('input', { id, type: 'checkbox' });
          else if (fd.type === 'number') el = h('input', { id, type: 'number', inputmode: 'numeric', placeholder: ph });
          else if (fd.type === 'url') el = h('input', { id, type: 'url', inputmode: 'url', autocapitalize: 'off', spellcheck: 'false', placeholder: ph || 'https://…' });
          else el = h('input', { id, type: 'text', autocapitalize: 'off', spellcheck: 'false', placeholder: ph });
          if (fd.default !== undefined && fd.type !== 'file') { if (fd.type === 'boolean') el.checked = Boolean(fd.default); else el.value = String(fd.default); }
          inputs[fd.key] = el;
          parent.append(h('div', { class: 'fr' }, h('label', { for: id }, fd.label, fd.required ? '' : h('span', { class: 'opt', text: ' (opsional)' })), el));
        };

        form.append(h('p', { class: 'desc', text: f.desc }));
        if (f.note) form.append(h('p', { class: 'hint', text: f.note }));
        f.fields.filter((x) => !x.extra).forEach((fd) => addField(form, fd));
        const extra = f.fields.filter((x) => x.extra);
        if (extra.length) {
          const inner = h('div', { class: 'inner' });
          extra.forEach((fd) => addField(inner, fd));
          form.append(h('details', {}, h('summary', { text: 'Opsi tambahan (khusus server tertentu)' }), inner));
        }

        let serverSel = null;
        const serverLabel = (s) => provName(s.provider) + tierText(s.tier);
        if (f.servers.length > 1) {
          serverSel = h('select', { id: uid + '-srv' }, h('option', { value: 'auto', text: 'Otomatis (coba berurutan)' }), f.servers.map((s) => h('option', { value: s.provider, text: serverLabel(s) })));
          form.append(h('div', { class: 'fr' }, h('label', { for: uid + '-srv', text: 'Server' }), serverSel));
        } else form.append(h('p', { class: 'hint', text: 'Server: ' + serverLabel(f.servers[0]) }));

        const bar = h('span', { class: 'progress-indicator-bar' });
        const busy = h('div', { class: 'busy', hidden: true }, h('div', { class: 'progress-indicator segmented' }, bar));
        const go = h('button', { type: 'submit', class: 'default', text: 'Jalankan' });
        const reset = h('button', { type: 'button', text: 'Reset', onclick: () => { form.reset(); res.replaceChildren(); } });
        form.append(h('div', { class: 'actions' }, busy, reset, go));

        // ---- tampilan hasil ----
        const blobURL = (b64, type) => { const u = URL.createObjectURL(b64ToBlob(b64, type)); urls.push(u); return u; };
        const dlBtn = (url, name) => h('button', { type: 'button', text: 'Unduh', onclick: () => saveUrl(url, name) });
        const errBlock = (data) => {
          const att = (data && data.attempts) || [];
          return h('div', { class: 'err' }, icon('err', 16), h('div', {},
            h('div', { text: (data && data.error) || 'Permintaan gagal.' }),
            att.length ? h('details', {}, h('summary', { text: 'Rincian percobaan' }), h('ul', { class: 'attempts' }, att.map((a) => h('li', { text: `${a.name}: ${a.ok ? 'berhasil' : 'gagal'}${a.message ? ' — ' + a.message : ''}` })))) : null));
        };
        const showResult = (data) => {
          res.replaceChildren();
          if (!data || !data.ok) { res.append(errBlock(data)); return; }
          const r = data.result || {};
          const tried = (data.attempts || []).length;
          res.append(h('div', { class: 'meta' }, h('span', { text: '✓ ' + (data.providerName || data.provider) }), h('span', { text: data.ms + ' ms' }), tried > 1 ? h('span', { text: `percobaan ke-${tried}` }) : null));
          const slug = f.slug.replace(/[^a-z0-9-]/gi, '');
          if (r.kind === 'image' && r.base64) {
            const u = blobURL(r.base64, r.contentType);
            res.append(h('div', { class: 'big' }, h('img', { src: u, alt: f.title }), h('div', { class: 'row-actions' }, dlBtn(u, `oezylabs-${slug}.${extOf(r.contentType)}`))));
          } else if ((r.kind === 'audio' || r.kind === 'video') && r.base64) {
            const u = blobURL(r.base64, r.contentType);
            res.append(h('div', { class: 'big' }, h(r.kind, { src: u, controls: true, playsinline: true }), h('div', { class: 'row-actions' }, dlBtn(u, `oezylabs-${slug}.${extOf(r.contentType)}`))));
          } else if (r.kind === 'binary' && r.base64) {
            const u = blobURL(r.base64, r.contentType);
            res.append(h('div', { class: 'big' }, h('span', { text: `File ${r.contentType || 'biner'} (${fmtSize(Math.floor((r.base64.length * 3) / 4))})` }), dlBtn(u, `oezylabs-${slug}.${extOf(r.contentType)}`)));
          } else if (r.kind === 'json') {
            const grid = mediaGrid(collectMedia(r.json));
            if (grid) res.append(grid);
            hideAnswers = f.category === 'fun';
            const sum = summary(unwrap(r.json));
            if (sum) res.append(sum);
            const pretty = short(JSON.stringify(r.json, null, 2), 200000);
            res.append(h('details', {}, h('summary', { text: 'Data mentah (JSON)' }), h('div', { class: 'row-actions' }, copyBtn(() => pretty)), h('pre', { text: pretty })));
          } else {
            const text = String(r.text || '');
            res.append(h('pre', { text }), h('div', { class: 'row-actions' }, copyBtn(() => text)));
          }
        };

        // ---- jalankan ----
        let timer = null;
        const setBusy = (on) => {
          go.disabled = on;
          busy.hidden = !on;
          clearInterval(timer);
          if (on) {
            let pct = 4;
            bar.style.width = pct + '%';
            timer = setInterval(() => { pct += (92 - pct) * 0.07; bar.style.width = pct.toFixed(1) + '%'; }, 350);
          }
        };
        W.cleanups.push(() => clearInterval(timer));

        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (go.disabled) return;
          const values = {};
          const files = {};
          const missing = [];
          try {
            for (const fd of f.fields) {
              const el = inputs[fd.key];
              if (fd.type === 'file') {
                const file = el.files && el.files[0];
                if (file) {
                  if (file.size > 2.8 * 1024 * 1024) throw new Error('File terlalu besar (maks 2,8 MB).');
                  files[fd.key] = { name: file.name, type: file.type, data: await readB64(file) };
                } else if (fd.required) missing.push(fd.label);
              } else if (fd.type === 'boolean') values[fd.key] = el.checked;
              else {
                const v = el.value.trim();
                if (v === '') { if (fd.required) missing.push(fd.label); } else values[fd.key] = fd.type === 'number' && !Number.isNaN(Number(v)) ? Number(v) : v;
              }
            }
          } catch (err) {
            res.replaceChildren(errBlock({ error: err.message }));
            return;
          }
          if (missing.length) {
            res.replaceChildren(errBlock({ error: 'Isi dulu: ' + missing.join(', ') + '.' }));
            const first = f.fields.find((x) => x.required && missing.includes(x.label));
            if (first && inputs[first.key]) inputs[first.key].focus();
            return;
          }
          setBusy(true);
          res.replaceChildren();
          const ac = new AbortController();
          const t = setTimeout(() => ac.abort(), 70000);
          const data = await post('/api/run', { feature: f.id, server: serverSel ? serverSel.value : 'auto', values, files }, ac.signal);
          clearTimeout(t);
          setBusy(false);
          if (data.httpStatus === 401) {
            await msgBox({ title: 'Sesi berakhir', text: 'Sesi login sudah berakhir. Silakan Log On lagi.', kind: 'warn' });
            location.reload();
            return;
          }
          showResult(data);
          res.scrollIntoView({ block: 'nearest' });
        });

        W.body.append(form, res);
        const first = f.fields.find((x) => !x.extra && x.type !== 'file' && x.type !== 'select' && x.type !== 'boolean');
        if (first && !isCoarse() && inputs[first.key]) inputs[first.key].focus();
      }
    });
  }

  // ---------- status & tentang ----------
  async function testProvider(p, btn, log) {
    btn.disabled = true;
    const label = btn.textContent;
    btn.textContent = 'Menguji…';
    const ul = h('ul', { class: 'log' });
    log.replaceChildren(h('b', { text: `Hasil tes ${p.name} (contoh per kategori)` }), ul);
    let offset = 0;
    let total = 1;
    let okN = 0;
    let badN = 0;
    try {
      while (offset < total) {
        const r = await api(`/api/selftest?provider=${encodeURIComponent(p.id)}&offset=${offset}&limit=3`);
        if (!r.ok) { ul.append(h('li', { class: 'bad', text: '✗ ' + (r.error || 'Gagal menjalankan tes') })); break; }
        total = r.total;
        if (!total) { ul.append(h('li', { text: 'Belum ada contoh endpoint gratis untuk diuji.' })); break; }
        for (const x of r.results) {
          if (x.ok) okN++; else badN++;
          ul.append(h('li', { class: x.ok ? 'ok' : 'bad', text: `${x.ok ? '✓' : '✗'} ${x.feature} — ${x.ms} ms${x.ok ? '' : ' — ' + (x.message || x.code || 'gagal')}` }));
        }
        offset += 3;
      }
      if (total) ul.append(h('li', { text: `Selesai: ${okN} berhasil, ${badN} gagal.` }));
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  }

  function openStatus() {
    openWindow('status', {
      title: 'Status Server', icon: 'status', width: 620, height: 450,
      build(W) {
        const tbl = h('table');
        const log = h('div');
        const render = (providers) => {
          tbl.replaceChildren(h('tr', {}, ['Provider', 'API key', 'Endpoint', ''].map((t) => h('th', { text: t }))));
          for (const p of providers) {
            const btn = h('button', { type: 'button', text: 'Tes' });
            btn.addEventListener('click', () => testProvider(p, btn, log));
            tbl.append(h('tr', {},
              h('td', {}, h('b', { text: p.name }), p.notes ? h('div', { class: 'hint', text: p.notes }) : null),
              h('td', { class: !p.keyRequired || p.keyConfigured ? 'ok' : 'bad', text: !p.keyRequired ? 'Tidak perlu' : p.keyConfigured ? 'Terpasang' : 'Belum diisi' }),
              h('td', { text: String(p.endpoints) }),
              h('td', {}, btn)));
          }
        };
        render(S.providers);
        api('/api/session').then((s) => { if (s.authed && s.providers) { S.providers = s.providers; render(s.providers); } });
        W.body.append(h('div', { class: 'stat' },
          h('p', { class: 'desc', text: 'Tes memanggil contoh endpoint gratis lewat server. Hasilnya bergantung pada kuota dan ketersediaan tiap provider.' }), tbl, log));
      }
    });
  }

  function openAbout() {
    openWindow('about', {
      title: 'Tentang OezyLabsV2', icon: 'about', width: 440, height: 380,
      build(W) {
        const nF = S.cat.features.length;
        const nP = Object.keys(S.cat.providers).length;
        W.body.append(h('div', { class: 'about' },
          h('div', { class: 'head' }, icon('start', 32), h('div', {}, h('b', { text: 'OezyLabsV2' }), h('div', { text: 'Aplikasi serba guna bertema retro' }))),
          h('p', {}),
          h('p', { text: `${nF} fitur dari ${nP} provider API. API key disimpan di server (variabel lingkungan) dan tidak pernah dikirim ke browser.` }),
          h('p', { text: 'Mode server "Otomatis" mencoba server lain untuk fitur yang sama bila satu server gagal.' }),
          h('p', { text: 'Tampilan memakai 98.css (MIT). Ini proyek penggemar bergaya retro; bukan produk Microsoft dan tidak berafiliasi dengannya.' })));
      }
    });
  }

  // ---------- login / logoff ----------
  async function logoff() {
    await post('/api/logout', {});
    location.reload();
  }

  function showLogin(fatal) {
    $('#boot').hidden = true;
    $('#desktop').hidden = true;
    const root = $('#login');
    root.hidden = false;
    const pw = h('input', { id: 'pw', type: 'password', autocomplete: 'current-password', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Password' });
    const okBtn = h('button', { type: 'submit', class: 'default', text: 'OK' });
    const cancel = h('button', { type: 'button', text: 'Batal', onclick: () => { pw.value = ''; pw.focus(); } });
    if (fatal) { pw.disabled = true; okBtn.disabled = true; }
    const form = h('form', {
      class: 'logon',
      onsubmit: async (e) => {
        e.preventDefault();
        if (!pw.value || okBtn.disabled) return;
        okBtn.disabled = true;
        const r = await post('/api/login', { password: pw.value });
        if (r.ok) {
          pw.value = '';
          const s = await api('/api/session');
          if (s.authed) { enterDesktop(s.providers); return; }
        }
        okBtn.disabled = false;
        await msgBox({ title: 'Log On', text: r.error || 'Tidak bisa masuk. Coba lagi.', kind: 'error' });
        pw.select();
      }
    },
    icon('key', 32),
    h('div', { class: 'grow' },
      h('p', { class: 'brand', text: 'OezyLabsV2' }),
      h('p', { text: fatal || 'Ketik password untuk masuk ke OezyLabsV2.' }),
      h('div', { class: 'row' }, h('label', { for: 'pw', text: 'Password:' }), pw),
      h('div', { class: 'buttons' }, okBtn, cancel)));
    root.replaceChildren(h('div', { class: 'window' }, h('div', { class: 'title-bar' }, h('div', { class: 'title-bar-text', text: 'Log On ke OezyLabsV2' })), h('div', { class: 'window-body' }, form)));
    if (!fatal) pw.focus();
  }

  function enterDesktop(providers) {
    S.providers = providers || [];
    $('#boot').hidden = true;
    $('#login').hidden = true;
    $('#desktop').hidden = false;
    $('#start').replaceChildren(icon('start', 16), h('span', { text: 'Start' }));
    buildIcons();
    buildStart();
  }

  // ---------- boot ----------
  function tickClock() {
    $('#clock').textContent = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':');
  }

  async function boot() {
    $('#start').addEventListener('click', toggleStart);
    document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#startmenu') && !e.target.closest('#start')) closeStart(); });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || document.querySelector('.overlay')) return;
      const m = $('#startmenu');
      if (m && !m.hidden) { closeStart(); $('#start').focus(); } else if (S.active) closeWin(S.active);
    });
    tickClock();
    setInterval(tickClock, 15000);
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

    const [cat, sess] = await Promise.all([api('/catalog.json'), api('/api/session')]);
    if (!cat || !Array.isArray(cat.features)) { showLogin('Katalog fitur gagal dimuat. Muat ulang halaman.'); return; }
    S.cat = cat;
    if (sess.httpStatus === 0) { showLogin(sess.error); return; }
    if (sess.configured === false) { showLogin('Server belum dikonfigurasi: atur APP_PASSWORD dan SESSION_SECRET di Vercel.'); return; }
    if (sess.authed) enterDesktop(sess.providers); else showLogin();
  }

  boot();
})();
