-- Migration 000010: Tabel owner_wallets + RLS + fungsi atomik credit_owner_wallet (F-24, Bagian 13 & 20)

CREATE TABLE public.owner_wallets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  balance numeric(14, 2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.owner_wallets ENABLE ROW LEVEL SECURITY;

-- Owner hanya boleh membaca saldo miliknya sendiri; write hanya via service_role Edge Functions
CREATE POLICY "owner_wallets_select_own"
  ON public.owner_wallets FOR SELECT
  USING (auth.uid() = owner_id);

-- Fungsi atomik untuk menambah saldo Owner (mencegah race condition antar webhook)
CREATE OR REPLACE FUNCTION public.credit_owner_wallet(p_owner_id uuid, p_amount numeric)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_balance numeric(14, 2);
BEGIN
  IF p_amount <= 0 THEN
    RETURN COALESCE((SELECT balance FROM public.owner_wallets WHERE owner_id = p_owner_id), 0);
  END IF;

  INSERT INTO public.owner_wallets (owner_id, balance, updated_at)
  VALUES (p_owner_id, p_amount, now())
  ON CONFLICT (owner_id) DO UPDATE
    SET balance = public.owner_wallets.balance + EXCLUDED.balance,
        updated_at = now()
  RETURNING balance INTO v_new_balance;

  RETURN v_new_balance;
END;
$$;

-- Inisialisasi wallet untuk Owner yang sudah ada + backfill dari payment lunas seed
INSERT INTO public.owner_wallets (owner_id, balance)
SELECT
  p.id,
  COALESCE((
    SELECT SUM(pay.owner_payout_amount)
    FROM public.payments pay
    JOIN public.bookings b ON pay.reference_type = 'booking' AND pay.reference_id = b.id
    JOIN public.rooms r ON r.id = b.room_id
    WHERE r.owner_id = p.id
      AND pay.status = 'berhasil'
      AND pay.deleted_at IS NULL
  ), 0)
FROM public.profiles p
WHERE p.login_type = 'owner'
ON CONFLICT (owner_id) DO NOTHING;
