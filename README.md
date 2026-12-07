# CoSpace

Platform marketplace pemesanan ruang kerja (*coworking space*) terintegrasi untuk **Pengguna** (Mobile Android & Web) dan **Owner** (Panel Web & Check-in QR Mobile).

---

## Arsitektur & Struktur Monorepo

```text
cospace/
├── supabase/   # Postgres migrations (000001–000011), RLS, Storage, Realtime, 10 Edge Functions, seed.sql
├── web/        # Next.js 16 (App Router + TypeScript + Tailwind CSS v4)
├── mobile/     # Flutter (Android 8.0+ / API 26+)
├── shared/     # Design tokens (Warm Slate & Terracotta) & kontrak tipe bersama (TS + Dart)
└── docs/       # Kontrak API bersama (docs/api-contract.md)
```

---

## Prasyarat

- **Node.js** >= 20 & npm
- **Flutter SDK** >= 3.x + Android SDK (API 26+)
- **Docker Desktop** + **Supabase CLI** (`npx supabase`)

---

## Cara Menjalankan Secara Lokal

### 1. Backend (Supabase Lokal)
```bash
npx supabase start
```
- **API URL:** `http://127.0.0.1:54321`
- **Supabase Studio:** `http://127.0.0.1:54323`
- **Mailpit (Cek OTP Email Lokal):** `http://127.0.0.1:54324`

Untuk menjalankan Edge Functions secara lokal (isi `MIDTRANS_SERVER_KEY` di file env):
```bash
npx supabase functions serve --no-verify-jwt --env-file .env
```

### 2. Web (Next.js)
```bash
cd web
npm install
# Sesuaikan web/.env.local dari .env.example
npm run dev
```
Buka `http://localhost:3000`.

### 3. Mobile (Flutter Android)
```bash
cd mobile
flutter pub get
# Default mengarah ke Android Emulator (http://10.0.2.2:54321)
flutter run

# Untuk perangkat fisik / produksi:
flutter run --dart-define=SUPABASE_URL=https://<project-ref>.supabase.co --dart-define=SUPABASE_ANON_KEY=<anon-key>
```

---

## Akun Demo (Seed Data)

| Peran | Email | Keterangan |
| --- | --- | --- |
| Owner Terverifikasi (Yogyakarta) | `owner.jogja@cospace.test` | 3 ruangan + 1 paket membership |
| Owner Terverifikasi (Bandung) | `owner.bandung@cospace.test` | 2 ruangan + 1 paket membership |
| Pengguna | `andi.freelancer@cospace.test` | 1 booking terkonfirmasi + 1 membership aktif |
| Pengguna | `dewi.remote@cospace.test` | 1 booking menunggu bayar |

*(Login menggunakan Email + OTP 6 digit; saat lokal cek kode OTP di Mailpit `http://127.0.0.1:54324`.)*

---

## Operasional Manual Pengembang (Supabase Dashboard)

1. **Verifikasi Owner Baru:** Buka `Storage -> owner-verification-docs` untuk memeriksa KTP, NIB/surat usaha, dan bukti kepemilikan/sewa, lalu ubah `profiles.verification_status` menjadi `'terverifikasi'` (atau `'ditolak'` + isi `verification_notes`) di Table Editor.
2. **Pencairan Saldo Owner:** Buka tabel `withdrawal_requests` berstatus `'diajukan'`, lakukan transfer manual ke rekening tujuan, lalu ubah status menjadi `'selesai'` dan isi `processed_at`.

---

## Perintah Tes & Build

- **Backend Integration Tests:** `node --test --test-concurrency=1 supabase/tests/*.test.mjs`
- **Web Lint & Build:** `cd web && npm run lint && npm run build`
- **Mobile Analyze & Test:** `cd mobile && flutter analyze && flutter test`
- **Build APK Demo (Release):**
  ```bash
  cd mobile
  flutter build apk --release --dart-define=SUPABASE_URL=https://<project-ref>.supabase.co --dart-define=SUPABASE_ANON_KEY=<anon-key>
  ```
  Output APK: `mobile/build/app/outputs/flutter-apk/app-release.apk`
