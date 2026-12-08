"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { formatRoomTypeLabel, formatRupiah, formatTanggalIndonesia } from "@/lib/format";
import type { Booking, BookingStatus, RoomType } from "@shared/types/api";

export interface UserBookingItem extends Booking {
  rooms?: {
    name: string;
    city: string;
    type: RoomType;
    price: number;
  } | null;
}

const STATUS_META: Record<
  BookingStatus,
  { label: string; badgeClass: string }
> = {
  menunggu_bayar: {
    label: "⏳ Menunggu Bayar",
    badgeClass: "bg-warning-surface text-warning-text",
  },
  terkonfirmasi: {
    label: "✓ Terkonfirmasi",
    badgeClass: "bg-success-surface text-success-text",
  },
  berlangsung: {
    label: "● Berlangsung",
    badgeClass: "bg-info-surface text-info-text",
  },
  selesai: {
    label: "✓ Selesai",
    badgeClass: "bg-disabled-surface text-disabled-text",
  },
  dibatalkan: {
    label: "✕ Dibatalkan",
    badgeClass: "bg-danger-surface text-danger-text",
  },
};

function canCancelBooking(booking: UserBookingItem): boolean {
  if (
    booking.status !== "menunggu_bayar" &&
    booking.status !== "terkonfirmasi"
  ) {
    return false;
  }
  const startIsoWib = `${booking.date}T${booking.start_time.slice(0, 5)}:00+07:00`;
  const startMs = Date.parse(startIsoWib);
  // Minimal 2 jam sebelum jadwal mulai (Bagian 27)
  return startMs - Date.now() >= 2 * 60 * 60 * 1000;
}

export function BookingHistoryClient({
  userId,
  initialBookings,
}: {
  userId: string;
  initialBookings: UserBookingItem[];
}) {
  const router = useRouter();
  const [bookings, setBookings] = useState<UserBookingItem[]>(initialBookings);
  const [filter, setFilter] = useState<"semua" | "aktif" | "selesai" | "dibatalkan">("semua");
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const reloadBookings = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("bookings")
      .select("*, rooms(name, city, type, price)")
      .eq("user_id", userId)
      .is("deleted_at", null)
      .order("date", { ascending: false })
      .order("start_time", { ascending: false });

    if (data) {
      setBookings(data as UserBookingItem[]);
    }
  }, [userId]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`user-bookings-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "bookings",
          filter: `user_id=eq.${userId}`,
        },
        () => {
          void reloadBookings();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, reloadBookings]);

  async function handleCancel(booking: UserBookingItem, reschedule: boolean) {
    if (!canCancelBooking(booking)) {
      setErrorMsg("Pembatalan hanya diizinkan minimal 2 jam sebelum jadwal mulai.");
      return;
    }

    const msg = reschedule
      ? `Batalkan jadwal ${booking.date} (${booking.start_time.slice(0, 5)}) untuk menjadwalkan ulang?`
      : `Batalkan booking "${booking.rooms?.name ?? "Ruangan"}"?`;
    if (!window.confirm(msg)) return;

    setCancellingId(booking.id);
    setErrorMsg(null);

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("bookings")
        .update({ status: "dibatalkan" })
        .eq("id", booking.id);

      if (error) {
        throw new Error(error.message);
      }

      setBookings((prev) =>
        prev.map((b) =>
          b.id === booking.id ? { ...b, status: "dibatalkan" } : b
        )
      );

      if (reschedule) {
        router.push(`/rooms/${booking.room_id}`);
      }
    } catch {
      setErrorMsg("Gagal membatalkan booking. Silakan coba lagi.");
    } finally {
      setCancellingId(null);
    }
  }

  const filtered = bookings.filter((b) => {
    if (filter === "semua") return true;
    if (filter === "aktif") {
      return (
        b.status === "menunggu_bayar" ||
        b.status === "terkonfirmasi" ||
        b.status === "berlangsung"
      );
    }
    return b.status === filter;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {(
          [
            { key: "semua", label: "Semua" },
            { key: "aktif", label: "Aktif" },
            { key: "selesai", label: "Selesai" },
            { key: "dibatalkan", label: "Dibatalkan" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`font-heading min-h-[40px] rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
              filter === tab.key
                ? "border-terracotta bg-terracotta text-accent-foreground"
                : "border-border bg-surface text-ink hover:bg-background"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-[12px] border border-danger/30 bg-danger-surface p-3 text-sm text-danger-text"
        >
          {errorMsg}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-[18px] border border-dashed border-border bg-surface p-10 text-center">
          <p className="font-heading text-base font-bold text-ink">
            Belum ada riwayat booking
          </p>
          <p className="mt-1 text-sm text-text-secondary">
            Mulai cari dan pesan ruang kerja yang sesuai kebutuhan Anda.
          </p>
          <Link
            href="/rooms"
            className="font-heading mt-4 inline-flex min-h-[44px] items-center rounded-[12px] bg-terracotta px-5 py-2 text-sm font-semibold text-accent-foreground hover:bg-terracotta-hover"
          >
            Cari Ruangan
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((b) => {
            const meta = STATUS_META[b.status];
            const cancellable = canCancelBooking(b);
            const thumbGradient =
              b.rooms?.type === "meeting_room"
                ? "from-navy to-primary-hover"
                : b.rooms?.type === "private_office"
                  ? "from-terracotta to-terracotta-hover"
                  : "from-teal to-secondary-hover";
            return (
              <article
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-[18px] border border-border bg-surface p-4 transition-all duration-150 hover:border-teal/40"
              >
                <div className="flex items-center gap-4">
                  <div
                    className={`hidden h-16 w-20 shrink-0 items-center justify-center rounded-[12px] bg-gradient-to-br text-white/70 sm:flex ${thumbGradient}`}
                  >
                    <svg
                      aria-hidden="true"
                      className="h-6 w-6"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    >
                      <rect x="4" y="2" width="16" height="20" rx="2" />
                      <path d="M9 22v-4h6v4" />
                    </svg>
                  </div>
                  <div className="space-y-1">
                    {b.rooms?.type && (
                      <p className="text-xs font-medium text-teal">
                        {formatRoomTypeLabel(b.rooms.type)} · {b.rooms.city}
                      </p>
                    )}
                    <h3 className="font-heading text-base font-bold text-ink">
                      {b.rooms?.name ?? "Ruangan"}
                    </h3>
                    <p className="text-xs text-text-secondary sm:text-sm">
                      {formatTanggalIndonesia(`${b.date}T00:00:00+07:00`)} ·{" "}
                      {b.start_time.slice(0, 5)}–{b.end_time.slice(0, 5)} WIB
                    </p>
                    {b.rooms?.price !== undefined && (
                      <p className="font-heading text-xs font-bold text-terracotta">
                        {formatRupiah(Number(b.rooms.price))}/jam
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-col items-end gap-2.5">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${meta.badgeClass}`}
                  >
                    {meta.label}
                  </span>

                  {cancellable && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={cancellingId === b.id}
                        onClick={() => void handleCancel(b, true)}
                        className="font-heading min-h-[38px] rounded-[10px] border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-background disabled:opacity-60"
                      >
                        Jadwalkan Ulang
                      </button>
                      <button
                        type="button"
                        disabled={cancellingId === b.id}
                        onClick={() => void handleCancel(b, false)}
                        className="font-heading min-h-[38px] rounded-[10px] border border-danger/30 bg-danger-surface px-3 py-1.5 text-xs font-semibold text-danger-text disabled:opacity-60"
                      >
                        {cancellingId === b.id ? "Membatalkan..." : "Batalkan"}
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
