# CafeOps Monitor v2.0

Aplikasi manajemen inventaris, resep, dan kasir (POS) untuk operasional satu kafe dengan biaya operasional **Rp 0 / bulan** (Free Tier), dilengkapi Bot Telegram Interaktif berbasis Tombol (Inline Keyboard) dan notifikasi otomatis stok menipis.

## Arsitektur & Teknologi
- **Frontend**: Next.js (App Router) + Tailwind CSS + Lucide Icons + `@supabase/supabase-js` (PWA ready)
- **Backend & Database**: Supabase (PostgreSQL, Auth, Row Level Security, Trigger & Lock, Edge Functions, `pg_cron`)
- **Bot & Notifikasi**: Telegram Bot API + (Opsional) Google Gemini API untuk tombol **Analisis AI**

## Langkah Setup & Deployment

### 1. Setup Database Supabase
1. Buat project baru di [Supabase](https://supabase.com).
2. Buka **SQL Editor** lalu jalankan seluruh isi file [`supabase/migrations/0001_initial_schema.sql`](./supabase/migrations/0001_initial_schema.sql).
3. *(Opsional)* Jalankan [`supabase/seed.sql`](./supabase/seed.sql) untuk mengisi contoh bahan baku, menu, dan resep (termasuk *Es Kopi Susu Klepon*).
4. Di **Authentication → Providers → Email**, matikan pendaftaran publik (*Disable public signups* / buat akun karyawan secara manual di menu **Authentication → Users**).
5. Daftarkan akun pertama (Owner) ke tabel `public.pengguna` melalui SQL Editor:
   ```sql
   INSERT INTO public.pengguna (id, nama, peran, aktif)
   VALUES ('<USER_UUID_DARI_AUTH>', 'Nama Owner', 'owner', true);
   ```

### 2. Deploy Edge Functions & Secrets
Pastikan Supabase CLI terpasang, lalu login dan link project:
```bash
supabase login
supabase link --project-ref <PROJECT_REF>
```

Atur secrets Edge Functions:
```bash
supabase secrets set \
  TELEGRAM_BOT_TOKEN=<TOKEN_DARI_BOTFATHER> \
  TELEGRAM_WEBHOOK_SECRET=<STRING_ACAK_RAHASIA> \
  CRON_SECRET=<STRING_ACAK_CRON> \
  GEMINI_API_KEY=<OPSIONAL_API_KEY_GEMINI>
```

Deploy kedua Edge Functions:
```bash
supabase functions deploy telegram-webhook --no-verify-jwt
supabase functions deploy kirim-notifikasi --no-verify-jwt
```

Daftarkan Webhook Telegram (ganti placeholder):
```bash
curl -X POST "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://<PROJECT_REF>.supabase.co/functions/v1/telegram-webhook",
    "secret_token": "<TELEGRAM_WEBHOOK_SECRET>"
  }'
```

Aktifkan jadwal `pg_cron` setiap 5 menit di SQL Editor Supabase (lihat bagian akhir `0001_initial_schema.sql`).

### 3. Menjalankan Frontend Secara Lokal
1. Salin `.env.example` menjadi `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
2. Isi `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
3. Jalankan:
   ```bash
   npm install
   npm run dev
   ```
4. Buka `http://localhost:3000`.
