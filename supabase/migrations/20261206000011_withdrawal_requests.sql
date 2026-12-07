-- Migration 000011: Tabel withdrawal_requests + RLS + fungsi atomik pencairan saldo (F-25, Bagian 13 & 14)

CREATE TYPE public.withdrawal_status_enum AS ENUM (
  'diajukan',
  'diproses',
  'selesai',
  'ditolak'
);

CREATE TABLE public.withdrawal_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount numeric(14, 2) NOT NULL CHECK (amount > 0),
  bank_name text NOT NULL,
  bank_account_number text NOT NULL,
  bank_account_holder text NOT NULL,
  status public.withdrawal_status_enum NOT NULL DEFAULT 'diajukan',
  requested_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  notes text
);

CREATE INDEX idx_withdrawal_requests_owner
  ON public.withdrawal_requests(owner_id, requested_at DESC);

ALTER TABLE public.withdrawal_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "withdrawal_requests_select_own"
  ON public.withdrawal_requests FOR SELECT
  USING (auth.uid() = owner_id);

-- Fungsi atomik dengan row-level lock (FOR UPDATE) agar saldo tidak bisa minus
CREATE OR REPLACE FUNCTION public.create_withdrawal_request(
  p_owner_id uuid,
  p_amount numeric,
  p_bank_name text,
  p_bank_account_number text,
  p_bank_account_holder text
)
RETURNS TABLE (
  withdrawal_id uuid,
  remaining_balance numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_balance numeric(14, 2);
  v_new_balance numeric(14, 2);
  v_req_id uuid;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'INVALID_AMOUNT';
  END IF;

  SELECT balance INTO v_balance
  FROM public.owner_wallets
  WHERE owner_id = p_owner_id
  FOR UPDATE;

  IF v_balance IS NULL OR v_balance < p_amount THEN
    RAISE EXCEPTION 'INSUFFICIENT_BALANCE';
  END IF;

  v_new_balance := v_balance - p_amount;

  UPDATE public.owner_wallets
  SET balance = v_new_balance,
      updated_at = now()
  WHERE owner_id = p_owner_id;

  INSERT INTO public.withdrawal_requests (
    owner_id,
    amount,
    bank_name,
    bank_account_number,
    bank_account_holder,
    status
  )
  VALUES (
    p_owner_id,
    p_amount,
    p_bank_name,
    p_bank_account_number,
    p_bank_account_holder,
    'diajukan'
  )
  RETURNING id INTO v_req_id;

  RETURN QUERY SELECT v_req_id, v_new_balance;
END;
$$;
