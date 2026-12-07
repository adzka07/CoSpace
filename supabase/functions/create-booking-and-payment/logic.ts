export interface BookingInput {
  room_id?: string;
  date?: string;
  start_time?: string;
  end_time?: string;
  method?: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^\d{2}:\d{2}(:\d{2})?$/;
const ALLOWED_METHODS = new Set(['va', 'ewallet', 'qris', 'kartu']);

export function parseTimeToMinutes(timeStr: string): number {
  const [hStr, mStr] = timeStr.split(':');
  const h = Number.parseInt(hStr, 10);
  const m = Number.parseInt(mStr, 10);
  return h * 60 + m;
}

export function validateBookingInput(
  input: BookingInput,
  nowUtc: Date = new Date(),
): { ok: true; durationHours: number; method: 'va' | 'ewallet' | 'qris' | 'kartu' } | { ok: false; error: string; code: string } {
  if (!input.room_id || !UUID_REGEX.test(input.room_id)) {
    return { ok: false, error: 'ID ruangan tidak valid.', code: 'ROOM_NOT_FOUND' };
  }
  if (!input.date || !DATE_REGEX.test(input.date)) {
    return { ok: false, error: 'Format tanggal harus YYYY-MM-DD.', code: 'INVALID_TIME_RANGE' };
  }
  if (!input.start_time || !TIME_REGEX.test(input.start_time) || !input.end_time || !TIME_REGEX.test(input.end_time)) {
    return { ok: false, error: 'Format jam mulai/selesai tidak valid.', code: 'INVALID_TIME_RANGE' };
  }

  const startMin = parseTimeToMinutes(input.start_time);
  const endMin = parseTimeToMinutes(input.end_time);
  if (endMin <= startMin || startMin < 0 || endMin > 24 * 60) {
    return { ok: false, error: 'Jam selesai harus lebih besar dari jam mulai.', code: 'INVALID_TIME_RANGE' };
  }

  // Bandingkan terhadap waktu saat ini di zona Asia/Jakarta (+07:00)
  const startIsoWib = `${input.date}T${input.start_time.slice(0, 5)}:00+07:00`;
  const startMs = Date.parse(startIsoWib);
  if (Number.isNaN(startMs) || startMs < nowUtc.getTime() - 60_000) {
    return { ok: false, error: 'Waktu booking sudah lewat.', code: 'INVALID_TIME_RANGE' };
  }

  const method = input.method && ALLOWED_METHODS.has(input.method)
    ? (input.method as 'va' | 'ewallet' | 'qris' | 'kartu')
    : 'qris';

  return {
    ok: true,
    durationHours: (endMin - startMin) / 60,
    method,
  };
}

export function calculateBookingAmount(hourlyPrice: number, durationHours: number): number {
  return Math.round(hourlyPrice * durationHours);
}

export function generateInvoiceNo(prefix: 'INV' | 'MEM', date: Date = new Date()): string {
  const ymd = date.toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomUUID().slice(0, 6).toUpperCase();
  return `${prefix}-${ymd}-${rand}`;
}
