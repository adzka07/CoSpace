-- Migration 000002: Row Level Security (RLS), Realtime, dan Storage Bucket room-photos
-- Bagian 6, 13, 16, 17, 25, dan T-02 Spesifikasi CoSpace

-- ============================================================================
-- 1. AKTIFKAN RLS DI SEMUA 8 TABEL INTI
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membership_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_occupancy_predictions ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 2. HELPER FUNCTIONS (SECURITY DEFINER untuk mencegah rekursi RLS)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_verified_owner(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = p_user_id
      AND login_type = 'owner'
      AND verification_status = 'terverifikasi'
      AND deleted_at IS NULL
  );
$$;

CREATE OR REPLACE FUNCTION public.is_room_owner(p_room_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.rooms
    WHERE id = p_room_id
      AND owner_id = p_user_id
      AND deleted_at IS NULL
  );
$$;

-- ============================================================================
-- 3. POLICIES: profiles
-- ============================================================================
-- Pengguna/Owner dapat melihat profilnya sendiri
CREATE POLICY "profiles_select_own"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id);

-- Publik/Pengguna dapat melihat profil bisnis Owner yang sudah terverifikasi
CREATE POLICY "profiles_select_verified_owners"
  ON public.profiles FOR SELECT
  USING (
    login_type = 'owner'
    AND verification_status = 'terverifikasi'
    AND deleted_at IS NULL
  );

-- Owner dapat melihat profil Pengguna yang memesan ruangannya atau menjadi membernya
CREATE POLICY "profiles_select_by_related_owner"
  ON public.profiles FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.bookings b
      JOIN public.rooms r ON r.id = b.room_id
      WHERE b.user_id = profiles.id
        AND r.owner_id = auth.uid()
        AND b.deleted_at IS NULL
    )
    OR EXISTS (
      SELECT 1
      FROM public.memberships m
      WHERE m.user_id = profiles.id
        AND m.owner_id = auth.uid()
        AND m.deleted_at IS NULL
    )
  );

CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT
  WITH CHECK (auth.uid() = id);

CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- ============================================================================
-- 4. POLICIES: rooms
-- ============================================================================
-- Katalog publik hanya menampilkan ruangan milik Owner berstatus 'terverifikasi'
CREATE POLICY "rooms_select_public_verified"
  ON public.rooms FOR SELECT
  USING (
    deleted_at IS NULL
    AND public.is_verified_owner(owner_id)
  );

-- Owner selalu bisa melihat ruangannya sendiri (termasuk saat menunggu verifikasi)
CREATE POLICY "rooms_select_own"
  ON public.rooms FOR SELECT
  USING (
    auth.uid() = owner_id
    AND deleted_at IS NULL
  );

-- Hanya Owner terverifikasi yang dapat menambah ruangan (F-23)
CREATE POLICY "rooms_insert_verified_owner"
  ON public.rooms FOR INSERT
  WITH CHECK (
    auth.uid() = owner_id
    AND public.is_verified_owner(auth.uid())
  );

CREATE POLICY "rooms_update_own_owner"
  ON public.rooms FOR UPDATE
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "rooms_delete_own_owner"
  ON public.rooms FOR DELETE
  USING (auth.uid() = owner_id);

-- ============================================================================
-- 5. POLICIES: bookings
-- ============================================================================
CREATE POLICY "bookings_select_own_user"
  ON public.bookings FOR SELECT
  USING (
    auth.uid() = user_id
    AND deleted_at IS NULL
  );

CREATE POLICY "bookings_select_own_owner"
  ON public.bookings FOR SELECT
  USING (
    deleted_at IS NULL
    AND public.is_room_owner(room_id, auth.uid())
  );

-- Booking pengguna dibuat lewat Edge Function (service_role).
-- Owner dapat membuat booking manual/walk-in untuk ruangannya sendiri (F-15).
CREATE POLICY "bookings_insert_owner_walkin"
  ON public.bookings FOR INSERT
  WITH CHECK (
    created_by = 'owner'
    AND public.is_room_owner(room_id, auth.uid())
  );

-- Pengguna dapat membatalkan booking miliknya sendiri
CREATE POLICY "bookings_update_user_cancel"
  ON public.bookings FOR UPDATE
  USING (auth.uid() = user_id AND deleted_at IS NULL)
  WITH CHECK (auth.uid() = user_id AND status = 'dibatalkan');

-- Owner dapat memperbarui status booking untuk ruangannya sendiri
CREATE POLICY "bookings_update_owner"
  ON public.bookings FOR UPDATE
  USING (public.is_room_owner(room_id, auth.uid()) AND deleted_at IS NULL)
  WITH CHECK (public.is_room_owner(room_id, auth.uid()));

-- ============================================================================
-- 6. POLICIES: membership_packages
-- ============================================================================
CREATE POLICY "membership_packages_select_public"
  ON public.membership_packages FOR SELECT
  USING (
    is_active = true
    AND deleted_at IS NULL
    AND public.is_verified_owner(owner_id)
  );

CREATE POLICY "membership_packages_select_own_owner"
  ON public.membership_packages FOR SELECT
  USING (auth.uid() = owner_id AND deleted_at IS NULL);

CREATE POLICY "membership_packages_insert_own_owner"
  ON public.membership_packages FOR INSERT
  WITH CHECK (
    auth.uid() = owner_id
    AND public.is_verified_owner(auth.uid())
  );

CREATE POLICY "membership_packages_update_own_owner"
  ON public.membership_packages FOR UPDATE
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "membership_packages_delete_own_owner"
  ON public.membership_packages FOR DELETE
  USING (auth.uid() = owner_id);

-- ============================================================================
-- 7. POLICIES: memberships
-- ============================================================================
CREATE POLICY "memberships_select_own_user"
  ON public.memberships FOR SELECT
  USING (auth.uid() = user_id AND deleted_at IS NULL);

CREATE POLICY "memberships_select_own_owner"
  ON public.memberships FOR SELECT
  USING (auth.uid() = owner_id AND deleted_at IS NULL);

-- Owner dapat mengelola/memblokir status member miliknya (F-16)
CREATE POLICY "memberships_update_own_owner"
  ON public.memberships FOR UPDATE
  USING (auth.uid() = owner_id AND deleted_at IS NULL)
  WITH CHECK (auth.uid() = owner_id);

-- ============================================================================
-- 8. POLICIES: payments (write hanya via service_role Edge Functions)
-- ============================================================================
CREATE POLICY "payments_select_own_user"
  ON public.payments FOR SELECT
  USING (
    deleted_at IS NULL
    AND (
      (
        reference_type = 'booking'
        AND EXISTS (
          SELECT 1 FROM public.bookings b
          WHERE b.id = payments.reference_id AND b.user_id = auth.uid()
        )
      )
      OR (
        reference_type = 'membership'
        AND EXISTS (
          SELECT 1 FROM public.memberships m
          WHERE m.id = payments.reference_id AND m.user_id = auth.uid()
        )
      )
    )
  );

CREATE POLICY "payments_select_own_owner"
  ON public.payments FOR SELECT
  USING (
    deleted_at IS NULL
    AND (
      (
        reference_type = 'booking'
        AND EXISTS (
          SELECT 1
          FROM public.bookings b
          JOIN public.rooms r ON r.id = b.room_id
          WHERE b.id = payments.reference_id AND r.owner_id = auth.uid()
        )
      )
      OR (
        reference_type = 'membership'
        AND EXISTS (
          SELECT 1 FROM public.memberships m
          WHERE m.id = payments.reference_id AND m.owner_id = auth.uid()
        )
      )
    )
  );

-- ============================================================================
-- 9. POLICIES: notifications
-- ============================================================================
CREATE POLICY "notifications_select_own"
  ON public.notifications FOR SELECT
  USING (auth.uid() = user_id AND deleted_at IS NULL);

CREATE POLICY "notifications_update_own"
  ON public.notifications FOR UPDATE
  USING (auth.uid() = user_id AND deleted_at IS NULL)
  WITH CHECK (auth.uid() = user_id);

-- ============================================================================
-- 10. POLICIES: room_occupancy_predictions (write hanya via service_role job)
-- ============================================================================
CREATE POLICY "predictions_select_own_owner"
  ON public.room_occupancy_predictions FOR SELECT
  USING (auth.uid() = owner_id);

-- ============================================================================
-- 11. REALTIME PUBLICATION
-- ============================================================================
ALTER PUBLICATION supabase_realtime ADD TABLE public.bookings;
ALTER PUBLICATION supabase_realtime ADD TABLE public.payments;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;

-- ============================================================================
-- 12. STORAGE BUCKET: room-photos (Publik)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'room-photos',
  'room-photos',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "room_photos_public_read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'room-photos');

CREATE POLICY "room_photos_owner_insert"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'room-photos'
    AND public.is_verified_owner(auth.uid())
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "room_photos_owner_update"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'room-photos'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "room_photos_owner_delete"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'room-photos'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
