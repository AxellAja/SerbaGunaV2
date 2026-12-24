# OezyLabsV2

Aplikasi serba guna bergaya desktop retro Windows 95/98: downloader, gambar AI, maker, islami, primbon, anime, hiburan, dan lain-lain dalam satu layar. Data berasal dari beberapa penyedia API publik lewat proxy serverless.

## Cara kerja

```
Browser (public/)  →  /api/*  (fungsi serverless Vercel)  →  API penyedia
                        │
                        ├─ memeriksa login (cookie bertanda tangan)
                        ├─ memilih endpoint dari katalog (data/catalog.json)
                        └─ menambahkan API key dari environment variable
```

- API key **tidak pernah** ada di repo maupun dikirim ke browser.
- Browser hanya mengirim ID fitur dan isian form. Host dan path diambil dari katalog, jadi proxy tidak bisa dipakai sebagai open proxy.
- Fitur yang tersedia di beberapa penyedia punya pilihan **Server**; mode *Otomatis* mencoba server berikutnya bila satu gagal.

## Deploy ke Vercel

1. Import repo ini di Vercel (Framework Preset: *Other*; pengaturan build sudah ada di `vercel.json`).
2. Isi environment variable:

| Nama | Wajib | Keterangan |
|---|---|---|
| `APP_PASSWORD` | ya | Password dialog *Log On* |
| `SESSION_SECRET` | ya | Teks acak minimal 16 karakter untuk menandatangani sesi |
| `SESSION_DAYS` | tidak | Lama sesi, bawaan 7 hari |
| `LOLHUMAN_APIKEY` | per penyedia | Key LolHuman |
| `GENCIPTA_APIKEY` | per penyedia | Key Gencipta |
| `NEOXR_APIKEY` | per penyedia | Disiapkan untuk Neoxr (katalognya belum ada) |
| `VELYN_APIKEY` | per penyedia | Key Velyn |
| `FGSI_APIKEY` | per penyedia | Disiapkan untuk Fgsi (katalognya belum ada) |
| `SELFTEST_TOKEN` | tidak | Sementara, untuk menguji lewat `/api/selftest?token=…`; hapus setelah dipakai |

3. Deploy. Setiap mengubah environment variable, deploy ulang supaya berlaku.

Ganti password: ubah `APP_PASSWORD` lalu redeploy. Semua sesi lama otomatis tidak berlaku.

## Menjalankan lokal

```bash
npm run dev:mock   # respons penyedia tiruan, password "dev"
npm run dev        # memanggil API asli; set env var dulu
npm test
```

## Menambah endpoint

Ada dua cara:

- **Daftar mentah** (LolHuman, Nexray, Gencipta, Velyn): tambahkan baris di `catalog-src/raw/<penyedia>.psv`, lalu `npm run gen && npm run build && npm test`.
- **JSON langsung** untuk penyedia lain: buat `catalog-src/<penyedia>.json` sesuai [docs/CATALOG_SCHEMA.md](docs/CATALOG_SCHEMA.md), lalu `npm run validate && npm run build && npm test`.

## Status penyedia

| Penyedia | Di katalog | Catatan |
|---|---|---|
| Nexray | sebagian besar | Downloader, AI, alat, pencarian, info, berita, maker, editor foto, textpro, primbon, hiburan. Tidak butuh key |
| LolHuman | sebagian besar | Downloader, pencarian, info, islami, primbon, anime, acak, hiburan, maker, filter dan efek foto, textpro, berita. Butuh key |
| Gencipta | sebagian | Baru satu endpoint (TikTok). Butuh key |
| Velyn | sebagian | Downloader, AI chat, pencarian, alat, berita, info, acak. Butuh key; banyak isian disimpulkan dari label form dan belum terbukti jalan. Saat diuji, key yang terpasang ditolak ("Invalid or expired API key") |
| Fgsi, Neoxr, Anabot, Xrina, api-cloud, api-faa | belum | Daftar endpoint belum berhasil dibaca |

Endpoint disalin dari halaman dokumentasi dan bisa berubah sewaktu-waktu. Buka jendela **Status Server** di aplikasi untuk menguji yang aktif.

## Keamanan

- Dikunci password; percobaan salah berulang dikunci sementara.
- Pembatasan laju per IP, pemeriksaan asal permintaan, Content-Security-Policy ketat.
- Key disamarkan bila penyedia memantulkannya di respons.
- Kategori sensitif sengaja tidak disertakan: konten dewasa, pencarian data pribadi/stalking, pembuat dokumen atau bukti palsu, bypass captcha/iklan/paywall, pembuang watermark, ubah foto orang jadi video, chat/unggahan palsu, foto acak orang sungguhan, situs anime bajakan, serta endpoint akun/dompet/operator.

Penguncian dan pembatasan laju disimpan di memori tiap instance fungsi, jadi sifatnya pengaman dasar. Pakai password yang panjang.

## Kredit

Gaya tombol dan jendela memakai [98.css](https://github.com/jdan/98.css) (MIT). Ikon piksel digambar sendiri. Proyek penggemar; bukan produk Microsoft dan tidak berafiliasi dengannya.
