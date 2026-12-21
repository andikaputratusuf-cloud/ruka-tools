# Ruka Tools

Tools web bertema **neo brutalism**. Frontend statis (HTML/CSS/JS, tanpa build) + fungsi serverless Vercel di `/api`.
Fitur dikunci: **hanya Home yang terbuka tanpa login**.

## 1. Upload ke GitHub → Deploy Vercel
Import repo di Vercel, preset **Other**, lalu isi Environment Variables (langkah 2–5) dan **Redeploy**.

## 2. Supabase (login username + password, tanpa konfirmasi email)
1. Buat project di supabase.com.
2. **Authentication → Providers → Email**: matikan **Confirm email**.
3. **SQL Editor**: jalankan seluruh isi `supabase/schema.sql` (tabel profil, chat, RLS, realtime).
4. Env Vercel: `SUPABASE_URL`, `SUPABASE_ANON_KEY` (Project Settings → API; pakai anon/publishable key, **bukan** service_role).

Login memakai email sintetis `username@users.rukatools.invalid` (domain `.invalid` tidak bisa menerima email). Jika Supabase menolak domain itu, ubah `EMAIL_DOMAIN` di `js/config.js` dan `supabase/schema.sql` tidak perlu diubah.
"Lupa kata sandi" tidak otomatis (tidak ada email nyata); reset manual lewat dashboard Supabase atau isi env `ADMIN_CONTACT` (mis. link WhatsApp).

## 3. Cloudflare Turnstile (anti-bot)
1. Cloudflare → Turnstile → tambah widget untuk domain Vercel kamu → dapat **Site key** & **Secret key**.
2. Env Vercel: `TURNSTILE_SITE_KEY`.
3. Supabase → **Authentication → Attack Protection → Enable CAPTCHA** → provider *Turnstile* → tempel **Secret key**. Supabase yang memverifikasi token di server, jadi tidak bisa dilewati dari klien.
(Uji tanpa domain: site key `1x00000000000000000000AA`, secret `1x0000000000000000000000000000000AA`.)

## 4. Login Google lewat Firebase
1. Firebase Console → buat project → Authentication → Sign-in method → aktifkan **Google**. Tambahkan domain Vercel di *Authorized domains*.
2. Project settings → Web app → salin config, simpan sebagai **satu baris JSON** di env `FIREBASE_CONFIG`:
   `{"apiKey":"...","authDomain":"...","projectId":"...","appId":"..."}`
3. Agar akun Google punya sesi Supabase (dibutuhkan untuk chat & API): Supabase → Authentication → Providers → **Google** → aktifkan, isi *Client ID* (OAuth Web client milik project Firebase/Google Cloud), dan aktifkan **Skip nonce checks**.

## 5. Cloudinary (unggah file tanpa link)
Env Vercel: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
Upload memakai **tanda tangan dari server** (hanya user login yang bisa meminta), jadi tanpa upload preset publik. Dipakai untuk foto profil, gambar chat, dan tombol "Unggah & Link" di hasil gambar.

## Keamanan
- Semua endpoint `/api/*` (kecuali `/api/config`) memverifikasi token Supabase di server dan membatasi laju per user.
- Kunci rahasia (API secret Cloudinary, secret Turnstile) tidak pernah ada di frontend.
- RLS Supabase: chat hanya bisa ditulis atas nama sendiri, username diisi server, 1 pesan/detik, gambar hanya dari `res.cloudinary.com`.
- Catatan: kode frontend (termasuk tools yang jalan di browser) tetap bisa dibaca siapa saja; penguncian yang sungguhan ada di endpoint server & database.

## Animasi
Bawaan **hidup**; matikan lewat ikon ✨ (kanan atas), menu ⌄, atau Profil → ⚙.

## Env ringkas
`SUPABASE_URL` `SUPABASE_ANON_KEY` `TURNSTILE_SITE_KEY` `FIREBASE_CONFIG` `CLOUDINARY_CLOUD_NAME` `CLOUDINARY_API_KEY` `CLOUDINARY_API_SECRET` `ADMIN_CONTACT`(opsional)

## Struktur
`index.html` · `css/` · `js/` (app, auth, auth-ui, chat, cloud, tools-*, games) · `api/` (serverless) · `supabase/schema.sql` · `assets/opening.*` · `vercel.json`
