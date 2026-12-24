# OezyLabsV2 — Skema katalog endpoint

OezyLabsV2 adalah aplikasi web serba guna (UI Windows 95/98) yang memanggil banyak REST API publik lewat
proxy server. Daftar fitur **tidak ditulis tangan di UI**, melainkan dibaca dari katalog: satu file JSON per
provider di `catalog-src/`. Dokumen ini menjelaskan formatnya.

## Aturan

1. **Sumber kebenaran = dokumentasi resmi penyedia.** Jangan mengarang path, parameter, atau nama penyedia. Bila
   informasinya hanya dari sumber lain, isi `"verified": false`.
2. **Jangan pernah menulis API key / token / secret** ke file apa pun. Parameter `apikey` tidak dimasukkan ke
   `params`; proxy yang menambahkannya (cara pengirimannya dijelaskan di `provider.auth`).
3. **Jangan masukkan** endpoint untuk:
   - konten 18+/NSFW;
   - mencari data pribadi orang (stalk/OSINT, cek nomor telepon, NIK, cek akun orang lain);
   - membuat dokumen atau bukti palsu (KTP, struk, bukti transfer/saldo, tangkapan layar chat palsu);
   - bypass captcha/Cloudflare/link iklan, pembuat akun, aktivasi lisensi atau premium aplikasi;
   - login/OTP/dompet/akun operator;
   - proxy/scraper generik dan endpoint admin.
   Validator menolak kata tertentu secara otomatis; itu jaring pengaman, penyaringan tetap dilakukan manual.
4. Utamakan fitur yang berguna dan beragam. Untuk keluarga efek teks (TextPro / PhotoOxy / Ephoto360) ambil yang
   populer saja dan isi `family`.
5. Teks untuk pengguna (`desc`, `label`, `placeholder`, `note`) ditulis dalam Bahasa Indonesia yang singkat.
6. Wajib lulus validator: `node scripts/validate-catalog.js catalog-src/<file>.json` (dari folder proyek).

## Format file `catalog-src/<nama>.json`

```json
{
  "provider": {
    "id": "lolhuman",
    "name": "LoL Human",
    "base": "https://api.lolhuman.xyz",
    "auth": { "type": "query", "name": "apikey" },
    "keyRequired": true,
    "docs": "https://api.lolhuman.xyz/feature/all",
    "notes": "Ringkasan: batas kuota, tier key, cara kirim key, hal aneh lain yang perlu diketahui pengguna."
  },
  "endpoints": [
    {
      "category": "downloader",
      "slug": "tiktok",
      "title": "TikTok Downloader",
      "desc": "Unduh video TikTok tanpa watermark.",
      "method": "GET",
      "path": "/api/tiktok",
      "params": [
        {
          "name": "url", "in": "query", "type": "url", "role": "url", "required": true,
          "label": "Link TikTok", "placeholder": "https://vt.tiktok.com/..."
        }
      ],
      "tier": "free",
      "verified": true,
      "example": { "url": "https://vt.tiktok.com/ZS5Qg6VKa/" },
      "result": "json",
      "family": null,
      "note": ""
    }
  ]
}
```

Satu provider boleh punya beberapa file (mis. `gencipta-a.json`, `gencipta-b.json`); blok `provider` harus sama.

### `provider`

| field | arti |
|---|---|
| `id` | `[a-z0-9_-]+`, huruf kecil. Nama env var key = `<ID>_APIKEY` (mis. `LOLHUMAN_APIKEY`). |
| `base` | URL dasar API sebenarnya (https, tanpa `/` di akhir). Contoh gateway: `https://gateway.gencipta.com`. |
| `auth` | `{"type":"none"}` · `{"type":"query","name":"apikey"}` (key di query string) · `{"type":"header","name":"Authorization","prefix":"Bearer "}` (atau `x-api-key` tanpa prefix) · `{"type":"query+body","name":"apikey"}` (GET: query, POST: field body). |
| `keyRequired` | `true` jika docs menyatakan API key wajib; `false` jika bisa dipakai tanpa key. |
| `docs` | URL dokumentasi penyedia. |
| `notes` | Info tambahan untuk pengguna (kuota, tier, format key, dsb.). |

### `endpoints[]`

| field | arti |
|---|---|
| `category` | salah satu: `downloader` `ai` `image-ai` `maker` `tools` `info` `news` `search` `islami` `primbon` `anime` `random` `fun` `music` |
| `slug` | nama fungsi yang **tidak bergantung provider** (lowercase-hyphen). Endpoint provider berbeda dengan `category`+`slug` sama akan digabung di UI sebagai satu fitur dengan pilihan "Server". Pakai slug kanonik di bawah bila cocok. |
| `title` | nama fitur singkat (maks 60 karakter), mis. "TikTok Downloader". |
| `desc` | 1 kalimat Bahasa Indonesia (maks 120 karakter). |
| `method` | `GET` atau `POST` (pilih yang paling sederhana jika docs mendukung keduanya; GET jika memungkinkan). |
| `path` | path persis seperti di docs, diawali `/`, tanpa query string. Parameter di path ditulis `{nama}`, mis. `/api/cuaca/{lokasi}`. |
| `params` | daftar parameter (lihat bawah). Jangan sertakan `apikey`. |
| `tier` | `free` / `premium` / `vip` sesuai docs; `unknown` bila tidak disebut. |
| `verified` | `true` hanya bila path **dan** parameter dibaca langsung dari docs provider. |
| `example` | objek nilai contoh untuk parameter wajib (dari docs atau URL publik yang aman). Dipakai uji otomatis. Untuk parameter `file` tidak perlu. |
| `result` | opsional: `json` `image` `audio` `video` `text` — bentuk respons bila docs menyebutnya. |
| `family` | opsional: `textpro` / `photooxy` / `ephoto` untuk endpoint efek teks; selain itu `null`/hilangkan. |
| `note` | opsional: catatan singkat (mis. "mengembalikan gambar langsung"). |

### `params[]`

| field | arti |
|---|---|
| `name` | nama parameter persis seperti di docs. |
| `in` | `query` · `path` · `json` (body JSON, POST) · `form` (body form-urlencoded/multipart, POST) · `file` (unggah file, POST). GET hanya boleh `query`/`path`. |
| `type` | `text` `textarea` `url` `number` `select` `file` `boolean`. `select` wajib punya `options` (array string, atau `{value,label}`). `file` ⇔ `in:"file"`. |
| `role` | makna semantik agar nilai bisa dibawa saat pindah server: `url` (tautan yang diproses) · `imageurl` (URL gambar) · `query` (kata kunci cari) · `text` (teks bebas yang dirender) · `prompt` (pesan/prompt AI) · `number` · `lang` (kode bahasa) · `id` · `name` · `city` (nama kota) · `other`. |
| `required` | boolean. |
| `label` | label form (Bahasa Indonesia). |
| `placeholder`, `default` | opsional. `default` hanya string/number/boolean. |

## Slug kanonik (pakai bila fungsinya sama)

- **downloader**: `tiktok`, `tiktok-audio`, `instagram`, `facebook`, `twitter`, `youtube-mp3`, `youtube-mp4`, `youtube-info`, `spotify`, `soundcloud`, `pinterest`, `mediafire`, `mega`, `capcut`, `threads`, `gdrive`, `github`, `apk`, `douyin`, `bilibili`, `likee`, `terabox`, `sfile`
- **ai** (teks): `chat-gpt`, `chat-gemini`, `chat-claude`, `chat-deepseek`, `chat-grok`, `chat-copilot`, `chat-meta`, `chat-llama`, `chat-qwen`, `chat-mistral`, `chat-general`, `youtube-summary`, `translate-ai`
- **image-ai**: `text-to-image`, `image-to-image`, `image-to-anime`, `image-to-ghibli`, `image-to-figure`, `remove-bg`, `upscale`, `enhance`, `colorize`, `ocr`
- **maker**: `brat`, `brat-video`, `ttp`, `attp`, `emojimix`, `quote-image`, `meme-generator`, `carbon`; efek teks: `<family>-<efek>` (mis. `textpro-glitch`)
- **tools**: `qr-generate`, `qr-read`, `short-url`, `screenshot-web`, `translate`, `tts`, `pagespeed`, `whois`, `ip-info`, `dns-lookup`, `base64-encode`, `base64-decode`, `hash`, `upload-image`, `upload-file`, `kalkulator`, `unit-convert`
- **info**: `gempa`, `cuaca`, `kurs`, `kbbi`, `wikipedia`, `kode-pos`, `harga-emas`, `jadwal-tv`, `jadwal-bola`
- **news**: `news-latest`, `news-<sumber>` (mis. `news-cnn`)
- **search**: `youtube-search`, `spotify-search`, `pinterest-search`, `google-search`, `wallpaper-search`, `image-search`, `playstore-search`, `github-search`
- **islami**: `quran-surah`, `quran-ayat`, `quran-audio`, `jadwal-sholat`, `asmaul-husna`, `doa`, `hadits`, `kisah-nabi`
- **primbon**: `arti-nama`, `arti-mimpi`, `weton`, `zodiak`, `jodoh`, `tafsir-kartu`
- **anime**: `anime-search`, `anime-detail`, `anime-ongoing`, `anime-schedule`, `manga-search`, `manga-detail`
- **random**: `random-anime-image`, `random-wallpaper`, `random-quotes`, `random-fact`, `random-cat`, `random-dog`
- **fun**: `tebak-gambar`, `tebak-kata`, `tebak-tebakan`, `truth`, `dare`, `joke`, `meme`, `quiz`
- **music**: `lyrics`, `lyrics-search`, `chord`

Bila tidak ada yang cocok, buat slug baru yang deskriptif dan netral provider.

## Prioritas isi (kalau jumlah endpoint sangat banyak)

Downloader (semua platform populer) → AI chat (beberapa model) & image-ai → maker (brat, sticker/teks, canvas, beberapa
efek teks) → tools (QR, short URL, screenshot web, translate, upload gambar, converter) → info (gempa, cuaca, kurs, KBBI)
→ berita → search → islami → primbon → anime → random → fun → music. Hindari duplikat yang sama persis dalam satu provider.

## Format laporan akhir (pesan terakhirmu, maks ~150 kata)

Satu baris per file yang ditulis (jumlah endpoint, jumlah `verified:true`), lalu: cara auth + apakah key wajib
(dan bila ada: info key gratis/tier), halaman yang tidak bisa dibaca, dan hal yang perlu diperiksa manusia.
