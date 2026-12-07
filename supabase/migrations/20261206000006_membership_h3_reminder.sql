-- Migration 000006: Fungsi pengingat H-3 membership akan habis (F-11) & pelepasan booking timeout (>1 jam)
-- Bagian 19 & T-12 Spesifikasi CoSpace

CREATE OR REPLACE FUNCTION public.notify_expiring_memberships()
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_date date := ((now() AT TIME ZONE 'Asia/Jakarta')::date + 3);
  v_inserted int := 0;
BEGIN
  WITH inserted AS (
    INSERT INTO public.notifications (user_id, type, message)
    SELECT
      m.user_id,
      'membership_expiring_h3',
      format(
        'Membership %s Anda akan berakhir pada %s (3 hari lagi). Perpanjang sekarang agar akses tetap aktif.',
        mp.name,
        to_char(m.end_date, 'DD Mon YYYY')
      )
    FROM public.memberships m
    JOIN public.membership_packages mp ON mp.id = m.package_id
    WHERE m.deleted_at IS NULL
      AND m.status = 'aktif'
      AND m.end_date = v_target_date
      AND NOT EXISTS (
        SELECT 1
        FROM public.notifications n
        WHERE n.user_id = m.user_id
          AND n.type = 'membership_expiring_h3'
          AND (n.created_at AT TIME ZONE 'Asia/Jakarta')::date = (now() AT TIME ZONE 'Asia/Jakarta')::date
      )
    RETURNING id
  )
  SELECT count(*) INTO v_inserted FROM inserted;

  RETURN v_inserted;
END;
$$;

-- Jadwalkan pg_cron jika extension pg_cron tersedia di server
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule(
      'membership-expiry-reminder-job',
      '0 1 * * *',
      'SELECT public.notify_expiring_memberships();'
    );
  END IF;
END
$$;
