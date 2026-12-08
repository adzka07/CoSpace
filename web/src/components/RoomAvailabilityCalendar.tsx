"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { formatRupiah } from "@/lib/format";
import type {
  ApiErrorResponse,
  CreateBookingAndPaymentResponse,
  RoomBookedSlot,
} from "@shared/types/api";

const OPERATIONAL_HOURS = Array.from({ length: 13 }, (_, idx) => 8 + idx); // 08:00 - 20:00

function getTodayJakartaDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
  }).format(new Date());
}

function padHour(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

function toMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(":").map((v) => Number.parseInt(v, 10));
  return h * 60 + (m || 0);
}

function isContiguous(hours: number[]): boolean {
  if (hours.length <= 1) return true;
  const sorted = [...hours].sort((a, b) => a - b);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] !== sorted[i - 1] + 1) return false;
  }
  return true;
}

export function RoomAvailabilityCalendar({
  roomId,
  roomName,
  hourlyPrice,
}: {
  roomId: string;
  roomName: string;
  hourlyPrice: number;
}) {
  const router = useRouter();
  const [selectedDate, setSelectedDate] = useState<string>(getTodayJakartaDate);
  const [bookedSlots, setBookedSlots] = useState<RoomBookedSlot[]>([]);
  const [selectedHours, setSelectedHours] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [realtimeActive, setRealtimeActive] = useState(false);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [paymentResult, setPaymentResult] =
    useState<CreateBookingAndPaymentResponse | null>(null);

  const loadSlots = useCallback(
    async (dateToLoad: string) => {
      const supabase = createClient();
      const { data } = await supabase
        .from("room_booked_slots")
        .select("*")
        .eq("room_id", roomId)
        .eq("date", dateToLoad)
        .order("start_time", { ascending: true });

      setBookedSlots((data as RoomBookedSlot[]) ?? []);
      setLoading(false);
    },
    [roomId]
  );

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();
    supabase
      .from("room_booked_slots")
      .select("*")
      .eq("room_id", roomId)
      .eq("date", selectedDate)
      .order("start_time", { ascending: true })
      .then(({ data }) => {
        if (cancelled) return;
        setBookedSlots((data as RoomBookedSlot[]) ?? []);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [roomId, selectedDate]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`room-slots-${roomId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "room_booked_slots",
          filter: `room_id=eq.${roomId}`,
        },
        () => {
          void loadSlots(selectedDate);
        }
      )
      .subscribe((status) => {
        setRealtimeActive(status === "SUBSCRIBED");
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [roomId, selectedDate, loadSlots]);

  const unavailableHours = useMemo(() => {
    const set = new Set<number>();
    for (const slot of bookedSlots) {
      const startMin = toMinutes(slot.start_time);
      const endMin = toMinutes(slot.end_time);
      for (const h of OPERATIONAL_HOURS) {
        const slotStart = h * 60;
        const slotEnd = (h + 1) * 60;
        if (slotStart < endMin && slotEnd > startMin) {
          set.add(h);
        }
      }
    }
    return set;
  }, [bookedSlots]);

  function toggleHour(hour: number) {
    if (unavailableHours.has(hour)) return;
    setBookingError(null);
    setSelectedHours((prev) =>
      prev.includes(hour)
        ? prev.filter((h) => h !== hour)
        : [...prev, hour].sort((a, b) => a - b)
    );
  }

  const contiguousValid = isContiguous(selectedHours);
  const startTimeStr =
    selectedHours.length > 0 ? padHour(Math.min(...selectedHours)) : "";
  const endTimeStr =
    selectedHours.length > 0 ? padHour(Math.max(...selectedHours) + 1) : "";
  const totalEstimate = selectedHours.length * hourlyPrice;

  async function handleConfirmBooking() {
    if (selectedHours.length === 0 || !contiguousValid) return;
    setBookingError(null);
    setSubmitting(true);

    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push(`/login?redirect=/rooms/${roomId}`);
        return;
      }

      const { data, error } =
        await supabase.functions.invoke<CreateBookingAndPaymentResponse>(
          "create-booking-and-payment",
          {
            body: {
              room_id: roomId,
              date: selectedDate,
              start_time: startTimeStr,
              end_time: endTimeStr,
            },
          }
        );

      if (error) {
        let errMessage = "Gagal membuat booking. Silakan coba lagi.";
        try {
          const parsed = (await error.context?.json()) as ApiErrorResponse;
          if (parsed?.error) errMessage = parsed.error;
        } catch {
          if (error.message) errMessage = error.message;
        }
        setBookingError(errMessage);
        await loadSlots(selectedDate);
        return;
      }

      if (data) {
        setPaymentResult(data);
        setConfirmOpen(false);
        setSelectedHours([]);
        await loadSlots(selectedDate);
      }
    } catch {
      setBookingError("Terjadi gangguan jaringan saat membuat booking.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="rounded-xl border border-border bg-surface p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-primary">
            Kalender Ketersediaan
          </h2>
          <p className="text-xs text-text-secondary">
            Pilih tanggal dan slot jam berurutan yang tersedia (WIB).
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
            realtimeActive
              ? "bg-success-surface text-success-text"
              : "bg-disabled-surface text-disabled-text"
          }`}
        >
          <span>{realtimeActive ? "●" : "○"}</span>
          <span>{realtimeActive ? "Realtime Aktif" : "Menghubungkan..."}</span>
        </span>
      </div>

      <div className="mt-4">
        <label
          htmlFor="booking-date"
          className="mb-1 block text-xs font-medium text-text-primary"
        >
          Tanggal Booking
        </label>
        <input
          id="booking-date"
          type="date"
          min={getTodayJakartaDate()}
          value={selectedDate}
          onChange={(e) => {
            setSelectedDate(e.target.value);
            setSelectedHours([]);
            setBookingError(null);
            setLoading(true);
          }}
          className="min-h-[44px] rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none"
        />
      </div>

      {bookingError && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-danger bg-danger-surface p-3 text-sm text-danger-text"
        >
          {bookingError}
        </div>
      )}

      {paymentResult && (
        <div className="mt-4 space-y-3 rounded-xl border border-success bg-success-surface p-4 text-sm text-success-text">
          <p className="font-semibold">
            Booking berhasil dibuat ({paymentResult.invoice_no})!
          </p>
          <p>
            Total pembayaran: <strong>{formatRupiah(paymentResult.amount)}</strong>.
            Silakan selesaikan pembayaran melalui Midtrans sebelum batas waktu 1 jam.
          </p>
          <div className="flex flex-wrap gap-3">
            <a
              href={paymentResult.midtrans_redirect_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground hover:bg-accent-hover"
            >
              Bayar Sekarang (Midtrans)
            </a>
            <Link
              href="/bookings"
              className="inline-flex min-h-[44px] items-center rounded-lg border border-border bg-surface px-4 py-2 text-sm font-semibold text-primary hover:bg-background"
            >
              Lihat Riwayat Booking
            </Link>
          </div>
        </div>
      )}

      {loading ? (
        <p className="mt-4 text-sm text-text-secondary">
          Memuat ketersediaan...
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
          {OPERATIONAL_HOURS.map((hour) => {
            const isBooked = unavailableHours.has(hour);
            const isSelected = selectedHours.includes(hour);
            const label = `${padHour(hour)}–${padHour(hour + 1)}`;

            return (
              <button
                key={hour}
                type="button"
                disabled={isBooked}
                onClick={() => toggleHour(hour)}
                className={`flex min-h-[56px] flex-col items-center justify-center rounded-[12px] border px-3 py-2 text-center transition ${
                  isBooked
                    ? "cursor-not-allowed border-dashed border-border bg-disabled-surface text-disabled-text"
                    : isSelected
                      ? "border-navy bg-navy text-white"
                      : "border-border bg-surface text-ink hover:border-navy"
                }`}
              >
                <span className="font-heading text-xs font-bold">{label}</span>
                <span className="mt-0.5 text-[11px]">
                  {isBooked
                    ? "Terisi"
                    : isSelected
                      ? "Dipilih"
                      : "Tersedia"}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {selectedHours.length > 0 && !contiguousValid && (
        <p className="mt-3 text-xs font-medium text-danger-text">
          Pilih slot jam yang berurutan (tanpa jeda).
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
        <div>
          <p className="text-xs text-text-secondary">
            Total {selectedHours.length} jam
            {selectedHours.length > 0 ? ` · ${startTimeStr}–${endTimeStr} WIB` : ""}
          </p>
          <p className="font-heading text-xl font-bold text-terracotta">
            {formatRupiah(totalEstimate)}
          </p>
        </div>

        <button
          type="button"
          disabled={selectedHours.length === 0 || !contiguousValid}
          onClick={() => setConfirmOpen(true)}
          className="font-heading min-h-[46px] rounded-[12px] bg-terracotta px-6 py-2.5 text-sm font-semibold text-accent-foreground shadow-[0_2px_8px_rgba(194,87,26,0.22)] transition hover:bg-terracotta-hover disabled:cursor-not-allowed disabled:bg-disabled-surface disabled:text-disabled-text disabled:shadow-none"
        >
          {selectedHours.length === 0 ? "Pilih Slot Jam" : "Lanjutkan"}
        </button>
      </div>

      {/* Ringkasan Booking sebelum membuka Midtrans Snap (Mockup 3.3) */}
      {confirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
        >
          <div className="w-full max-w-md space-y-4 rounded-[20px] border border-border bg-surface p-6">
            <div>
              <h3 className="font-heading text-lg font-bold text-ink">
                Ringkasan Booking
              </h3>
              <p className="mt-0.5 text-xs text-text-secondary">
                Periksa detail jadwal sebelum melanjutkan ke Midtrans Snap.
              </p>
            </div>

            <div className="space-y-2.5 rounded-[14px] border border-border bg-background p-4 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-text-secondary">Ruangan</span>
                <span className="font-heading font-bold text-ink">
                  {roomName}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-text-secondary">Jadwal</span>
                <span className="font-semibold text-ink">
                  {selectedDate} · {startTimeStr}–{endTimeStr}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-text-secondary">Durasi</span>
                <span className="font-semibold text-ink">
                  {selectedHours.length} jam
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5">
                <span className="font-heading font-bold text-ink">
                  Total bayar
                </span>
                <span className="font-heading text-lg font-bold text-terracotta">
                  {formatRupiah(totalEstimate)}
                </span>
              </div>
            </div>

            {/* Kotak peringatan kuning konsisten (Mockup 3.3) */}
            <div className="flex items-start gap-2.5 rounded-[12px] border border-warning/30 bg-warning-surface p-3 text-xs text-warning-text">
              <span aria-hidden="true" className="mt-0.5 text-sm">
                ⚠
              </span>
              <p>
                Selesaikan pembayaran dalam 60 menit melalui Midtrans Snap, atau slot ruangan akan dilepas otomatis untuk pengguna lain.
              </p>
            </div>

            <div className="flex justify-end gap-3 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmOpen(false)}
                className="font-heading min-h-[44px] rounded-[12px] border border-border bg-surface px-4 py-2 text-sm font-semibold text-ink hover:bg-background"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirmBooking()}
                className="font-heading min-h-[44px] rounded-[12px] bg-terracotta px-5 py-2 text-sm font-semibold text-accent-foreground shadow-[0_2px_8px_rgba(194,87,26,0.22)] transition hover:bg-terracotta-hover disabled:opacity-60"
              >
                {submitting ? "Memproses..." : "Lanjutkan ke Pembayaran"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
