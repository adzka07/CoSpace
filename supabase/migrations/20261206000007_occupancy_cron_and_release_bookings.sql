-- Migration 000007: Fungsi & pg_cron pelepasan booking timeout (>1 jam) + jadwal retrain prediksi okupansi (Bagian 19)

CREATE OR REPLACE FUNCTION public.release_expired_bookings()
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_released int := 0;
BEGIN
  WITH updated AS (
    UPDATE public.bookings
    SET status = 'dibatalkan',
        updated_at = now()
    WHERE deleted_at IS NULL
      AND status = 'menunggu_bayar'
      AND created_at < now() - INTERVAL '1 hour'
    RETURNING id
  )
  SELECT count(*) INTO v_released FROM updated;

  RETURN v_released;
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule(
      'release-expired-bookings-job',
      '*/15 * * * *',
      'SELECT public.release_expired_bookings();'
    );
  END IF;
END
$$;
