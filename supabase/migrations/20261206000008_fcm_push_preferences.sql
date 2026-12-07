-- Migration 000008: Kolom FCM token & preferensi notifikasi push di profiles (F-21, Bagian 23)

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS fcm_token text,
  ADD COLUMN IF NOT EXISTS push_notifications_enabled boolean NOT NULL DEFAULT true;
