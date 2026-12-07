-- Migration 000005: Proyeksi publik non-PII untuk kalender ketersediaan real-time (F-04)
-- Menyimpan slot terisi tanpa mengekspos user_id pemesan lain.

CREATE TABLE public.room_booked_slots (
  booking_id uuid PRIMARY KEY REFERENCES public.bookings(id) ON DELETE CASCADE,
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  date date NOT NULL,
  start_time time NOT NULL,
  end_time time NOT NULL,
  status public.booking_status_enum NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_room_booked_slots_room_date
  ON public.room_booked_slots(room_id, date);

ALTER TABLE public.room_booked_slots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "room_booked_slots_public_select"
  ON public.room_booked_slots FOR SELECT
  USING (true);

CREATE OR REPLACE FUNCTION public.sync_room_booked_slot()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.room_booked_slots WHERE booking_id = OLD.id;
    RETURN OLD;
  END IF;

  IF NEW.deleted_at IS NULL
     AND NEW.status IN ('menunggu_bayar', 'terkonfirmasi', 'berlangsung') THEN
    INSERT INTO public.room_booked_slots (booking_id, room_id, date, start_time, end_time, status, updated_at)
    VALUES (NEW.id, NEW.room_id, NEW.date, NEW.start_time, NEW.end_time, NEW.status, now())
    ON CONFLICT (booking_id) DO UPDATE SET
      room_id = EXCLUDED.room_id,
      date = EXCLUDED.date,
      start_time = EXCLUDED.start_time,
      end_time = EXCLUDED.end_time,
      status = EXCLUDED.status,
      updated_at = now();
  ELSE
    DELETE FROM public.room_booked_slots WHERE booking_id = NEW.id;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_bookings_sync_booked_slot
  AFTER INSERT OR UPDATE OR DELETE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.sync_room_booked_slot();

-- Backfill slot dari booking aktif yang sudah ada (seed)
INSERT INTO public.room_booked_slots (booking_id, room_id, date, start_time, end_time, status)
SELECT id, room_id, date, start_time, end_time, status
FROM public.bookings
WHERE deleted_at IS NULL
  AND status IN ('menunggu_bayar', 'terkonfirmasi', 'berlangsung')
ON CONFLICT (booking_id) DO NOTHING;

-- Aktifkan Realtime agar semua klien menerima pembaruan slot < 5 detik
ALTER PUBLICATION supabase_realtime ADD TABLE public.room_booked_slots;
