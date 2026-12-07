-- Migration 000001: 8 Tabel Inti CoSpace, Enum, Index, Trigger, dan Exclusion Constraint
-- Bagian 13, 16, dan T-02 Spesifikasi CoSpace

-- Extension untuk exclusion constraint (room_id = + tstzrange &&)
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ============================================================================
-- 1. ENUM TYPES
-- ============================================================================
CREATE TYPE public.login_type_enum AS ENUM ('owner', 'pengguna');
CREATE TYPE public.verification_status_enum AS ENUM ('menunggu', 'terverifikasi', 'ditolak');
CREATE TYPE public.sub_role_enum AS ENUM ('owner', 'admin', 'front_desk');
CREATE TYPE public.room_type_enum AS ENUM ('hot_desk', 'meeting_room', 'private_office');
CREATE TYPE public.booking_status_enum AS ENUM (
  'menunggu_bayar',
  'terkonfirmasi',
  'berlangsung',
  'selesai',
  'dibatalkan'
);
CREATE TYPE public.booking_creator_enum AS ENUM ('pengguna', 'owner');
CREATE TYPE public.membership_status_enum AS ENUM ('aktif', 'kedaluwarsa');
CREATE TYPE public.payment_ref_type_enum AS ENUM ('booking', 'membership');
CREATE TYPE public.payment_method_enum AS ENUM ('va', 'ewallet', 'qris', 'kartu');
CREATE TYPE public.payment_status_enum AS ENUM ('pending', 'berhasil', 'gagal', 'refund');

-- ============================================================================
-- 2. HELPER TRIGGER FUNCTIONS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 3. TABEL: profiles
-- ============================================================================
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  phone text,
  login_type public.login_type_enum NOT NULL,
  business_name text,
  verification_status public.verification_status_enum,
  verification_notes text,
  sub_role public.sub_role_enum,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT profiles_business_name_owner_check CHECK (
    login_type = 'owner' OR business_name IS NULL
  )
);

CREATE INDEX idx_profiles_login_type ON public.profiles(login_type) WHERE deleted_at IS NULL;
CREATE INDEX idx_profiles_verification_status ON public.profiles(verification_status)
  WHERE login_type = 'owner' AND deleted_at IS NULL;

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Pastikan owner baru otomatis berstatus 'menunggu' jika tidak diisi
CREATE OR REPLACE FUNCTION public.set_owner_default_verification()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.login_type = 'owner' AND NEW.verification_status IS NULL THEN
    NEW.verification_status := 'menunggu';
  ELSIF NEW.login_type = 'pengguna' THEN
    NEW.verification_status := NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_default_verification
  BEFORE INSERT ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_owner_default_verification();

-- Cegah klien (non-service_role) mengubah verification_status, verification_notes, login_type, sub_role
CREATE OR REPLACE FUNCTION public.protect_profile_admin_fields()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF auth.role() <> 'service_role' THEN
    NEW.verification_status := OLD.verification_status;
    NEW.verification_notes := OLD.verification_notes;
    NEW.login_type := OLD.login_type;
    NEW.sub_role := OLD.sub_role;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_protect_fields
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_admin_fields();

-- Auto-create profile saat user mendaftar via Supabase Auth (email + OTP)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_login_type public.login_type_enum;
  v_full_name text;
BEGIN
  v_login_type := COALESCE(
    (NEW.raw_user_meta_data->>'login_type')::public.login_type_enum,
    'pengguna'::public.login_type_enum
  );
  v_full_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''),
    split_part(COALESCE(NEW.email, 'Pengguna'), '@', 1)
  );

  INSERT INTO public.profiles (id, full_name, phone, login_type, business_name)
  VALUES (
    NEW.id,
    v_full_name,
    NEW.raw_user_meta_data->>'phone',
    v_login_type,
    CASE
      WHEN v_login_type = 'owner' THEN NEW.raw_user_meta_data->>'business_name'
      ELSE NULL
    END
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 4. TABEL: rooms
-- ============================================================================
CREATE TABLE public.rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  type public.room_type_enum NOT NULL,
  capacity int NOT NULL CHECK (capacity > 0),
  price numeric(12, 2) NOT NULL CHECK (price >= 0),
  facilities jsonb NOT NULL DEFAULT '[]'::jsonb,
  photo_url text,
  city text NOT NULL,
  address text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES public.profiles(id),
  deleted_at timestamptz
);

CREATE INDEX idx_rooms_owner_id ON public.rooms(owner_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_rooms_city_type_price ON public.rooms(city, type, price) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_rooms_updated_at
  BEFORE UPDATE ON public.rooms
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 5. TABEL: bookings
-- ============================================================================
CREATE TABLE public.bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  date date NOT NULL,
  start_time time NOT NULL,
  end_time time NOT NULL,
  status public.booking_status_enum NOT NULL DEFAULT 'menunggu_bayar',
  created_by public.booking_creator_enum NOT NULL DEFAULT 'pengguna',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES public.profiles(id),
  deleted_at timestamptz,
  CONSTRAINT bookings_time_order_check CHECK (end_time > start_time)
);

-- Mencegah double booking di level database (Bagian 16)
ALTER TABLE public.bookings
  ADD CONSTRAINT no_overlap
  EXCLUDE USING gist (
    room_id WITH =,
    tstzrange(
      (date + start_time) AT TIME ZONE 'Asia/Jakarta',
      (date + end_time) AT TIME ZONE 'Asia/Jakarta',
      '[)'
    ) WITH &&
  )
  WHERE (deleted_at IS NULL AND status IN ('menunggu_bayar', 'terkonfirmasi', 'berlangsung'));

CREATE INDEX idx_bookings_user_id ON public.bookings(user_id, date) WHERE deleted_at IS NULL;
CREATE INDEX idx_bookings_room_date ON public.bookings(room_id, date) WHERE deleted_at IS NULL;
CREATE INDEX idx_bookings_status_created ON public.bookings(status, created_at) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_bookings_updated_at
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 6. TABEL: membership_packages
-- ============================================================================
CREATE TABLE public.membership_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  price numeric(12, 2) NOT NULL CHECK (price >= 0),
  duration_days int NOT NULL CHECK (duration_days > 0),
  benefits jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE INDEX idx_membership_packages_owner ON public.membership_packages(owner_id)
  WHERE deleted_at IS NULL AND is_active = true;

CREATE TRIGGER trg_membership_packages_updated_at
  BEFORE UPDATE ON public.membership_packages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 7. TABEL: memberships
-- ============================================================================
CREATE TABLE public.memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  package_id uuid NOT NULL REFERENCES public.membership_packages(id) ON DELETE RESTRICT,
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  start_date date NOT NULL,
  end_date date NOT NULL,
  status public.membership_status_enum NOT NULL DEFAULT 'aktif',
  auto_renewal boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT memberships_date_order_check CHECK (end_date >= start_date)
);

CREATE INDEX idx_memberships_user_id ON public.memberships(user_id, status) WHERE deleted_at IS NULL;
CREATE INDEX idx_memberships_owner_id ON public.memberships(owner_id, status) WHERE deleted_at IS NULL;
CREATE INDEX idx_memberships_end_date ON public.memberships(end_date)
  WHERE deleted_at IS NULL AND status = 'aktif';

CREATE TRIGGER trg_memberships_updated_at
  BEFORE UPDATE ON public.memberships
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 8. TABEL: payments
-- ============================================================================
CREATE TABLE public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_type public.payment_ref_type_enum NOT NULL,
  reference_id uuid NOT NULL,
  method public.payment_method_enum NOT NULL,
  amount numeric(12, 2) NOT NULL CHECK (amount >= 0),
  platform_fee numeric(12, 2) NOT NULL DEFAULT 0 CHECK (platform_fee >= 0),
  owner_payout_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (owner_payout_amount >= 0),
  status public.payment_status_enum NOT NULL DEFAULT 'pending',
  invoice_no text NOT NULL UNIQUE,
  gateway_transaction_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE INDEX idx_payments_reference ON public.payments(reference_type, reference_id);
CREATE INDEX idx_payments_status ON public.payments(status);

CREATE TRIGGER trg_payments_updated_at
  BEFORE UPDATE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 9. TABEL: notifications
-- ============================================================================
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL,
  message text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE INDEX idx_notifications_user_unread ON public.notifications(user_id, is_read, created_at DESC)
  WHERE deleted_at IS NULL;

CREATE TRIGGER trg_notifications_updated_at
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 10. TABEL: room_occupancy_predictions
-- ============================================================================
CREATE TABLE public.room_occupancy_predictions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  room_id uuid REFERENCES public.rooms(id) ON DELETE CASCADE,
  predict_date date NOT NULL,
  predicted_bookings numeric(10, 2) NOT NULL,
  predicted_revenue numeric(14, 2) NOT NULL,
  model_version text NOT NULL,
  generated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_predictions_owner_date ON public.room_occupancy_predictions(owner_id, predict_date);
CREATE INDEX idx_predictions_room_date ON public.room_occupancy_predictions(room_id, predict_date)
  WHERE room_id IS NOT NULL;

CREATE TRIGGER trg_predictions_updated_at
  BEFORE UPDATE ON public.room_occupancy_predictions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
