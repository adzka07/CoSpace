# Changelog

Semua perubahan penting pada proyek CoSpace dicatat di file ini.

## [1.0.0] - 2026-12-06
### Added
- **T-01 – T-03:** Inisialisasi monorepo (`supabase/`, `web/`, `mobile/`, `shared/`, `docs/`), design tokens palet **Warm Slate & Terracotta**, migrasi 8 tabel inti + RLS + `seed.sql`, serta kontrak API lengkap di `docs/api-contract.md`.
- **T-04:** Autentikasi Email + OTP lintas platform (Web `@supabase/ssr` cookie `httpOnly` & Mobile `flutter_secure_storage`) + role routing Pengguna & Owner.
- **T-05 – T-07:** CRUD ruangan Owner + tes RLS, Panel Web `/owner/rooms`, serta Katalog & Kalender Ketersediaan Real-time (`room_booked_slots`) di Web & Mobile.
- **T-08 – T-11:** Integrasi Midtrans Snap (`create-booking-and-payment`, `midtrans-webhook` idempotent + komisi 3%), alur booking & riwayat/pembatalan Pengguna, serta Panel Owner `/owner/bookings` (kalender + walk-in).
- **T-12 – T-14:** Membership (`create-membership-and-payment`, reminder H-3, `/membership` Web, kartu QR Mobile), check-in QR (`checkin` Edge Function + `mobile_scanner`), serta Panel Owner `/owner/members` & `/owner/membership`.
- **T-15 – T-17:** Prediksi okupansi & pendapatan Linear Regression (`retrain-occupancy-job`, `predict-occupancy`), Dashboard Owner (`/owner/dashboard`), ekspor CSV (`/owner/reports`), serta FCM HTTP v1 & notifikasi in-app Realtime.
- **T-18 – T-19:** Security headers Web, halaman `/privacy` & `/terms`, `.well-known/`, `app-version`, `delete-account`, dan uji skenario kritis lintas platform.
- **T-20 – T-26:** Verifikasi dokumen Owner (`register-owner-documents` & `/owner/verification`), `owner_wallets` & pencairan dana (`request-withdrawal` & `/owner/wallet`), verifikasi katalog Owner terverifikasi, build APK rilis, dan dokumentasi final.
