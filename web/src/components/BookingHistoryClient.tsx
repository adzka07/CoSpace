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
            className={`min-h-[44px] rounded-lg border px-4 py-2 text-sm font-medium transition ${
              filter === tab.key
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-surface text-text-primary hover:bg-background"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg border border-danger bg-danger-surface p-3 text-sm text-danger-text"
        >
          {errorMsg}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface p-10 text-center">
          <p className="text-base font-semibold text-text-primary">
            Belum ada riwayat booking
          </p>
          <p className="mt-1 text-sm text-text-secondary">
            Mulai cari dan pesan ruang kerja yang sesuai kebutuhan Anda.
          </p>
          <Link
            href="/rooms"
            className="mt-4 inline-flex min-h-[44px] items-center rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground"
          >
            Cari Ruangan
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((b) => {
            const meta = STATUS_META[b.status];
            const cancellable = canCancelBooking(b);
            return (
              <article
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-surface p-5 shadow-sm"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                    {b.rooms?.type && (
                      <span className="text-xs text-text-secondary">
                        {formatRoomTypeLabel(b.rooms.type)} • {b.rooms.city}
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-bold text-primary">
                    {b.rooms?.name ?? "Ruangan"}
                  </h3>
                  <p className="text-sm text-text-secondary">
                    {formatTanggalIndonesia(`${b.date}T00:00:00+07:00`)} •{" "}
                    {b.start_time.slice(0, 5)} - {b.end_time.slice(0, 5)} WIB
                  </p>
                  {b.rooms?.price !== undefined && (
                    <p className="text-xs font-semibold text-accent">
                      Tarif dasar: {formatRupiah(Number(b.rooms.price))}/jam
                    </p>
                  )}
                </div>

                {cancellable && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={cancellingId === b.id}
                      onClick={() => void handleCancel(b, true)}
                      className="min-h-[44px] rounded-lg border border-primary bg-surface px-3 py-2 text-xs font-semibold text-primary hover:bg-background disabled:opacity-60"
                    >
                      Jadwalkan Ulang
                    </button>
                    <button
                      type="button"
                      disabled={cancellingId === b.id}
                      onClick={() => void handleCancel(b, false)}
                      className="min-h-[44px] rounded-lg border border-danger bg-danger-surface px-3 py-2 text-xs font-semibold text-danger-text disabled:opacity-60"
                    >
                      {cancellingId === b.id ? "Membatalkan..." : "Batalkan"}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
