-- Migration 000004: Perbaiki policy rooms_select_own agar soft-delete (UPDATE deleted_at) tidak ditolak RLS
-- Katalog publik (rooms_select_public_verified) tetap memfilter deleted_at IS NULL.

DROP POLICY IF EXISTS "rooms_select_own" ON public.rooms;

CREATE POLICY "rooms_select_own"
  ON public.rooms FOR SELECT
  USING (auth.uid() = owner_id);
