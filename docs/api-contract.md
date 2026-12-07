# Kontrak API Bersama — CoSpace

Dokumen ini adalah satu-satunya kontrak komunikasi antara **Backend (Supabase)**, **Web (Next.js)**, dan **Mobile (Flutter)**.
Setiap perubahan endpoint, request, atau response wajib memperbarui dokumen ini dan tipe di `shared/` terlebih dahulu sebelum implementasi.

---

## 1. Konvensi Umum

- **Base URL:**
  - Lokal: `http://127.0.0.1:54321`
  - Produksi: `https://<project-ref>.supabase.co`
- **Header Wajib:**
  - `apikey: <SUPABASE_ANON_KEY>`
  - `Authorization: Bearer <USER_JWT>` (wajib untuk endpoint terautentikasi)
  - `Content-Type: application/json`
- **Format Tanggal & Waktu:**
  - Timestamp API & database: **ISO 8601 UTC** (`2026-12-10T02:00:00Z`).
  - Input jadwal booking: `date` (`YYYY-MM-DD`), `start_time` (`HH:mm`), `end_time` (`HH:mm`) dalam zona waktu operasional **Asia/Jakarta (WIB)**.
- **Paginasi (PostgREST):**
  - Gunakan query `?limit=20&offset=0` atau header `Range: 0-19` dengan `Prefer: count=exact`.
- **Format Error Standar:**
  ```json
  {
    "error": "Pesan error dalam bahasa Indonesia yang jelas untuk pengguna.",
    "code": "KODE_ERROR"
  }
  ```
- **Kode Status HTTP:** `200` (OK), `201` (Created), `400` (Validasi gagal), `401` (Belum login / token invalid), `403` (Dilarang RLS / belum terverifikasi), `404` (Tidak ditemukan), `409` (Konflik / double booking / duplikat), `429` (Terlalu banyak permintaan), `500` (Kesalahan server).

---

## 2. Supabase Auth (Email + OTP)

| Aksi | Metode SDK | Catatan |
| --- | --- | --- |
| Kirim OTP (Daftar / Masuk) | `supabase.auth.signInWithOtp({ email, options: { data: { full_name, phone, login_type, business_name } } })` | `login_type`: `'pengguna'` atau `'owner'`. Trigger DB otomatis membuat baris di `profiles`. |
| Verifikasi OTP | `supabase.auth.verifyOTP({ email, token, type: 'email' })` | Mengembalikan `access_token` (JWT) & `refresh_token`. Mobile simpan di `flutter_secure_storage`; Web di cookie `httpOnly`. |
| Refresh Token | Otomatis oleh Supabase SDK | Akses token ±1 jam. |
| Logout | `supabase.auth.signOut()` | Membatalkan refresh token di server. |

---

## 3. PostgREST CRUD (`/rest/v1/...`)

Seluruh endpoint di bawah diamankan langsung oleh **Row Level Security (RLS)** Postgres.

| Resource | Method & Endpoint | Auth | Fungsi & Filter |
| --- | --- | --- | --- |
| `rooms` | `GET /rest/v1/rooms?select=*,profiles!rooms_owner_id_fkey(business_name)&deleted_at=is.null&order=price.asc` | Publik / JWT | Katalog ruangan milik Owner `terverifikasi`. Filter opsional: `city=ilike.*...*`, `type=eq....`, `capacity=gte....`, `price=gte....&price=lte....`, `name=ilike.*...*`. |
| `rooms` | `POST /rest/v1/rooms` | JWT Owner (`terverifikasi`) | Tambah ruangan baru (`owner_id`, `name`, `type`, `capacity`, `price`, `facilities`, `photo_url`, `city`, `address`). |
| `rooms` | `PATCH /rest/v1/rooms?id=eq.{id}` | JWT Owner | Ubah detail/foto ruangan milik sendiri, atau soft delete (`deleted_at`). |
| `bookings` | `GET /rest/v1/bookings?select=*,rooms(name,city,type,price)&deleted_at=is.null&order=date.desc,start_time.desc` | JWT Pengguna / Owner | Pengguna melihat booking miliknya; Owner melihat booking untuk ruangannya. |
| `room_booked_slots` | `GET /rest/v1/room_booked_slots?room_id=eq.{id}&date=eq.{YYYY-MM-DD}&order=start_time.asc` | Publik / JWT | Proyeksi slot terisi non-PII untuk kalender ketersediaan real-time (F-04). |
| `bookings` | `POST /rest/v1/bookings` | JWT Owner | Khusus input booking manual / **walk-in** (`created_by = 'owner'`). Booking Pengguna **wajib** via Edge Function `create-booking-and-payment`. |
| `bookings` | `PATCH /rest/v1/bookings?id=eq.{id}` | JWT Pengguna / Owner | Pengguna hanya boleh membatalkan (`status: 'dibatalkan'`) minimal 2 jam sebelum mulai. Owner boleh ubah status booking ruangannya. |
| `membership_packages` | `GET /rest/v1/membership_packages?is_active=eq.true&deleted_at=is.null` | Publik / JWT | Daftar paket membership aktif milik Owner terverifikasi. |
| `membership_packages` | `POST / PATCH / DELETE /rest/v1/membership_packages` | JWT Owner (`terverifikasi`) | Kelola paket membership & harga milik Owner sendiri (F-17). |
| `memberships` | `GET /rest/v1/memberships?select=*,membership_packages(name,benefits)&deleted_at=is.null` | JWT Pengguna / Owner | Pengguna lihat keanggotaannya; Owner lihat member miliknya. Pembuatan membership baru **wajib** via Edge Function `create-membership-and-payment`. |
| `memberships` | `PATCH /rest/v1/memberships?id=eq.{id}` | JWT Owner | Owner verifikasi/ubah status member miliknya (`aktif` / `kedaluwarsa`, F-16). |
| `payments` | `GET /rest/v1/payments?deleted_at=is.null&order=created_at.desc` | JWT Pengguna / Owner | Riwayat transaksi pembayaran terkait Pengguna atau Owner. Penulisan hanya oleh Edge Function (`service_role`). |
| `profiles` | `GET /rest/v1/profiles?id=eq.{uid}` | JWT | Baca profil sendiri. |
| `profiles` | `PATCH /rest/v1/profiles?id=eq.{uid}` | JWT | Ubah `full_name`, `phone`, atau `business_name` milik sendiri (`verification_status` dilindungi trigger). |
| `notifications` | `GET /rest/v1/notifications?user_id=eq.{uid}&deleted_at=is.null&order=created_at.desc` | JWT | Daftar notifikasi in-app. |
| `notifications` | `PATCH /rest/v1/notifications?id=eq.{id}` | JWT | Tandai notifikasi sudah dibaca (`{ "is_read": true }`). |
| `owner_wallets` *(T-22)* | `GET /rest/v1/owner_wallets?owner_id=eq.{uid}` | JWT Owner | Lihat saldo Owner (`balance`, `updated_at`). |
| `withdrawal_requests` *(T-23)* | `GET /rest/v1/withdrawal_requests?owner_id=eq.{uid}&order=requested_at.desc` | JWT Owner | Riwayat permintaan pencairan dana Owner. |

---

## 4. Storage & Realtime

### Storage Buckets
- **`room-photos` (Publik):** Path `{owner_id}/{room_id}/{filename}`. Maks 5 MB (`image/jpeg`, `image/png`, `image/webp`). Hanya Owner terverifikasi yang dapat upload/hapus di foldernya sendiri.
- **`owner-verification-docs` (Privat, T-20):** Path `{owner_id}/{document_type}.{ext}`. Maks 5 MB (`image/jpeg`, `image/png`, `application/pdf`). Hanya Owner pengunggah dan `service_role` (Supabase Dashboard).

### Realtime Channels (WebSocket)
- Subscribe perubahan `INSERT` / `UPDATE` / `DELETE` pada tabel `room_booked_slots` (publik per `room_id` untuk kalender F-04), serta `bookings`, `payments`, dan `notifications` (difilter RLS per user/owner) untuk pembaruan status `< 5 detik`.

---

## 5. Edge Functions (`/functions/v1/...`)

### 5.1 `POST /functions/v1/create-booking-and-payment` (T-08)
- **Auth:** JWT Pengguna
- **Fungsi:** Validasi ruangan ada, Owner berstatus `'terverifikasi'`, slot waktu tersedia → buat baris `bookings` (`status: 'menunggu_bayar'`, `created_by: 'pengguna'`) → hitung total harga (`durasi_jam * room.price`) → panggil Midtrans Snap API → buat baris `payments` (`status: 'pending'`) → kembalikan URL pembayaran.
- **Rate Limit:** Maks 10 permintaan/menit per user.
- **Request:**
  ```json
  {
    "room_id": "aaaa2222-2222-2222-2222-222222222222",
    "date": "2026-12-10",
    "start_time": "09:00",
    "end_time": "11:00",
    "method": "qris"
  }
  ```
  *(Catatan: `method` opsional default `'qris'` untuk pencatatan awal di `payments`; metode final diperbarui dari webhook Midtrans.)*
- **Response Sukses (`200`):**
  ```json
  {
    "booking_id": "uuid",
    "payment_id": "uuid",
    "invoice_no": "INV-20261210-XXXX",
    "amount": 240000,
    "midtrans_redirect_url": "https://app.sandbox.midtrans.com/snap/v3/redirection/xxx"
  }
  ```
- **Error Codes:**
  - `400` `INVALID_TIME_RANGE` — Jam selesai harus lebih besar dari jam mulai / tanggal sudah lewat.
  - `403` `OWNER_NOT_VERIFIED` — Ruangan milik Owner yang belum terverifikasi.
  - `404` `ROOM_NOT_FOUND` — Ruangan tidak ditemukan.
  - `409` `SLOT_UNAVAILABLE` — `"Ruangan sudah dibooking pada rentang waktu ini."`
  - `429` `RATE_LIMITED` — Terlalu banyak percobaan booking.

### 5.2 `POST /functions/v1/create-membership-and-payment` (T-12)
- **Auth:** JWT Pengguna
- **Fungsi:** Validasi `membership_packages` aktif & Owner terverifikasi → buat `payments` (`reference_type: 'membership'`, `status: 'pending'`) → panggil Midtrans Snap API → kembalikan redirect URL. Baris `memberships` dibuat/diperpanjang saat webhook sukses.
- **Request:**
  ```json
  {
    "package_id": "cccc1111-1111-1111-1111-111111111111",
    "auto_renewal": false
  }
  ```
- **Response Sukses (`200`):**
  ```json
  {
    "payment_id": "uuid",
    "invoice_no": "MEM-20261210-XXXX",
    "amount": 450000,
    "midtrans_redirect_url": "https://app.sandbox.midtrans.com/snap/v3/redirection/xxx"
  }
  ```
- **Error Codes:** `404` `PACKAGE_NOT_FOUND`, `400` `PACKAGE_INACTIVE`, `403` `OWNER_NOT_VERIFIED`.

### 5.3 `POST /functions/v1/midtrans-webhook` (T-10, diperbarui T-22)
- **Auth:** Signature SHA-512 Midtrans (`signature_key`) — tanpa JWT pengguna.
- **Fungsi (Idempotent):**
  1. Verifikasi `signature_key` menggunakan `MIDTRANS_SERVER_KEY`.
  2. Cari `payments` berdasarkan `invoice_no` (`order_id`). Jika status sudah `'berhasil'`, langsung kembalikan `200` (idempotent).
  3. Jika status transaksi Midtrans `settlement` / `capture` (sukses):
     - Hitung `platform_fee = round(amount * 0.03)` dan `owner_payout_amount = amount - platform_fee`.
     - Update `payments` (`status: 'berhasil'`, `platform_fee`, `owner_payout_amount`, `gateway_transaction_id`).
     - *(T-22)* Tambahkan `owner_payout_amount` ke `owner_wallets.balance` milik Owner terkait.
     - Jika `reference_type = 'booking'`: ubah `bookings.status` menjadi `'terkonfirmasi'`.
     - Jika `reference_type = 'membership'`: buat/perpanjang `memberships` (`status: 'aktif'`).
     - Insert ke `notifications` + kirim push notification FCM (T-17).
  4. Jika `expire` / `cancel` / `deny`: ubah `payments.status = 'gagal'` dan jika booking masih `menunggu_bayar`, ubah jadi `'dibatalkan'`.
- **Response Sukses (`200`):** `{ "ok": true }`
- **Error Codes:** `401` `INVALID_SIGNATURE`, `404` `PAYMENT_NOT_FOUND`.

### 5.4 `POST /functions/v1/checkin` (T-13)
- **Auth:** JWT Owner
- **Fungsi:** Decode QR payload (`booking_id` atau `membership_id` + signature HMAC), verifikasi bahwa booking berstatus `'terkonfirmasi'`, pembayaran berstatus `'berhasil'`, dan ruangan milik Owner yang sedang login → ubah `bookings.status = 'berlangsung'`.
- **Request:**
  ```json
  {
    "qr_payload": "cospace:checkin:v1:<booking_id>:<signature>"
  }
  ```
- **Response Sukses (`200`):**
  ```json
  {
    "booking_id": "uuid",
    "status": "berlangsung",
    "room_name": "Malioboro Meeting Room",
    "guest_name": "Andi Pratama"
  }
  ```
- **Error Codes:**
  - `400` `INVALID_QR` — Format QR atau signature tidak valid.
  - `402` `PAYMENT_REQUIRED` — Booking belum lunas.
  - `403` `FORBIDDEN_ROOM` — Ruangan bukan milik Owner yang login.
  - `404` `BOOKING_NOT_FOUND` — Booking tidak ditemukan.
  - `409` `INVALID_BOOKING_STATUS` — Booking sudah berlangsung, selesai, atau dibatalkan.

### 5.5 `GET /functions/v1/predict-occupancy` (T-15)
- **Auth:** JWT Owner
- **Query Params:** `?room_id={uuid|all}&range=weekly|monthly`
- **Fungsi:** Mengembalikan hasil prediksi Linear Regression dari `room_occupancy_predictions` khusus milik Owner yang login.
- **Response Sukses (`200`):**
  ```json
  {
    "owner_id": "uuid",
    "range": "weekly",
    "predictions": [
      {
        "predict_date": "2026-12-07",
        "room_id": null,
        "predicted_bookings": 4.5,
        "predicted_revenue": 540000,
        "model_version": "linreg-v1"
      }
    ]
  }
  ```
- **Error Codes:** `401` `UNAUTHORIZED`, `403` `OWNER_ONLY`.

### 5.6 `POST /functions/v1/register-owner-documents` (T-20)
- **Auth:** JWT Owner
- **Fungsi:** Simpan referensi 3 file dokumen yang sudah diunggah ke bucket privat `owner-verification-docs`, update `profiles.business_name`, dan set `profiles.verification_status = 'menunggu'`.
- **Request:**
  ```json
  {
    "business_name": "Jogja Creative Hub",
    "documents": [
      { "document_type": "ktp", "file_url": "owner_id/ktp.jpg" },
      { "document_type": "nib_surat_usaha", "file_url": "owner_id/nib.pdf" },
      { "document_type": "bukti_kepemilikan_sewa", "file_url": "owner_id/sewa.pdf" }
    ]
  }
  ```
- **Response Sukses (`200`):**
  ```json
  {
    "verification_status": "menunggu",
    "uploaded_count": 3
  }
  ```
- **Error Codes:** `400` `INCOMPLETE_DOCUMENTS`, `403` `OWNER_ONLY`.

### 5.7 `POST /functions/v1/request-withdrawal` (T-23)
- **Auth:** JWT Owner (`terverifikasi`)
- **Fungsi:** Cek `owner_wallets.balance >= amount` → kurangi saldo (dikunci) → insert `withdrawal_requests` (`status: 'diajukan'`).
- **Request:**
  ```json
  {
    "amount": 500000,
    "bank_name": "BCA",
    "bank_account_number": "1234567890",
    "bank_account_holder": "Budi Santoso"
  }
  ```
- **Response Sukses (`200`):**
  ```json
  {
    "withdrawal_id": "uuid",
    "status": "diajukan",
    "remaining_balance": 150000
  }
  ```
- **Error Codes:** `400` `INSUFFICIENT_BALANCE` (`"Saldo tidak mencukupi."`), `400` `INVALID_AMOUNT`, `403` `OWNER_NOT_VERIFIED`.

### 5.8 `GET /functions/v1/app-version` (Bagian 30)
- **Auth:** Publik
- **Fungsi:** Mengembalikan versi minimum aplikasi mobile yang didukung.
- **Response Sukses (`200`):**
  ```json
  {
    "min_supported_version": "1.0.0",
    "latest_version": "1.0.0",
    "force_update": false
  }
  ```

### 5.9 `POST /functions/v1/delete-account` (Bagian 26)
- **Auth:** JWT Pengguna / Owner
- **Fungsi:** Menghapus akun pengguna aktif beserta seluruh data terkait (`auth.admin.deleteUser`).
- **Response Sukses (`200`):** `{ "deleted": true }`

---

## 6. Tugas Terjadwal (`pg_cron`, Non-HTTP)

| Nama Job | Jadwal | Fungsi |
| --- | --- | --- |
| `retrain-occupancy-job` | Harian `01:00 WIB` (`18:00 UTC`) | Hitung ulang Linear Regression per Owner dari histori `bookings` & `payments` lunas, simpan ke `room_occupancy_predictions`. |
| `membership-expiry-reminder-job` | Harian `08:00 WIB` (`01:00 UTC`) | Cari `memberships` aktif dengan `end_date = CURRENT_DATE + 3`, buat `notifications` + kirim FCM push (F-11). |
| `release-expired-bookings-job` | Setiap 15 menit | Ubah `bookings` berstatus `'menunggu_bayar'` yang `created_at < now() - interval '1 hour'` menjadi `'dibatalkan'`. |
