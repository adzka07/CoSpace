"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { formatTanggalIndonesia } from "@/lib/format";
import type { Booking, BookingStatus, Room } from "@shared/types/api";

export interface OwnerBookingItem extends Booking {
  rooms?: { id: string; name: string; owner_id: string } | null;
  profiles?: { full_name: string; phone: string | null } | null;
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

function getTodayJakartaDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
  }).format(new Date());
}

export function OwnerBookingsManager({
  ownerId,
  rooms,
  initialBookings,
}: {
  ownerId: string;
  rooms: Room[];
  initialBookings: OwnerBookingItem[];
}) {
  const [bookings, setBookings] = useState<OwnerBookingItem[]>(initialBookings);
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [selectedRoomId, setSelectedRoomId] = useState<string>("");
  const [selectedStatus, setSelectedStatus] = useState<BookingStatus | "">("");

  const [walkinOpen, setWalkinOpen] = useState(false);
  const [walkinRoomId, setWalkinRoomId] = useState<string>(rooms[0]?.id ?? "");
  const [walkinDate, setWalkinDate] = useState<string>(getTodayJakartaDate);
  const [walkinStart, setWalkinStart] = useState("09:00");
  const [walkinEnd, setWalkinEnd] = useState("11:00");
  const [submittingWalkin, setSubmittingWalkin] = useState(false);

  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const roomIds = useMemo(() => rooms.map((r) => r.id), [rooms]);

  const reloadBookings = useCallback(async () => {
    if (roomIds.length === 0) return;
    const supabase = createClient();
    const { data } = await supabase
      .from("bookings")
      .select(
        "*, rooms!inner(id, name, owner_id), profiles!bookings_user_id_fkey(full_name, phone)"
      )
      .eq("rooms.owner_id", ownerId)
      .is("deleted_at", null)
      .order("date", { ascending: false })
      .order("start_time", { ascending: false });

    if (data) {
      setBookings(data as OwnerBookingItem[]);
    }
  }, [ownerId, roomIds.length]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`owner-bookings-${ownerId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "bookings",
        },
        () => {
          void reloadBookings();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [ownerId, reloadBookings]);

  async function handleStatusChange(bookingId: string, nextStatus: BookingStatus) {
    setUpdatingId(bookingId);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("bookings")
        .update({ status: nextStatus })
        .eq("id", bookingId);

      if (error) throw new Error(error.message);

      setBookings((prev) =>
        prev.map((b) => (b.id === bookingId ? { ...b, status: nextStatus } : b))
      );
      setSuccessMsg("Status booking berhasil diperbarui.");
    } catch {
      setErrorMsg("Gagal memperbarui status booking.");
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleWalkinSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!walkinRoomId) {
      setErrorMsg("Pilih ruangan terlebih dahulu.");
      return;
    }
    if (walkinEnd <= walkinStart) {
      setErrorMsg("Jam selesai harus lebih besar dari jam mulai.");
      return;
    }

    setSubmittingWalkin(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("bookings").insert({
        user_id: ownerId,
        room_id: walkinRoomId,
        date: walkinDate,
        start_time: walkinStart,
        end_time: walkinEnd,
        status: "terkonfirmasi",
        created_by: "owner",
      });

      if (error) {
        if (error.code === "23P01" || error.message.includes("no_overlap")) {
          setErrorMsg("Ruangan sudah dibooking pada rentang waktu ini.");
          return;
        }
        throw new Error(error.message);
      }

      await reloadBookings();
      setWalkinOpen(false);
      setSuccessMsg("Booking walk-in berhasil dicatat.");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal mencatat booking walk-in."
      );
    } finally {
      setSubmittingWalkin(false);
    }
  }

  const filtered = bookings.filter((b) => {
    if (selectedDate && b.date !== selectedDate) return false;
    if (selectedRoomId && b.room_id !== selectedRoomId) return false;
    if (selectedStatus && b.status !== selectedStatus) return false;
    return true;
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-[22px] font-bold text-ink">
            Booking & Kalender
          </h1>
          <p className="mt-0.5 text-sm text-text-secondary">
            Pantau reservasi masuk secara real-time atau catat tamu walk-in.
          </p>
        </div>
        <button
          type="button"
          disabled={rooms.length === 0}
          onClick={() => setWalkinOpen((prev) => !prev)}
          className="font-heading min-h-[44px] rounded-[12px] bg-terracotta px-5 py-2 text-sm font-semibold text-accent-foreground shadow-[0_2px_8px_rgba(194,87,26,0.22)] transition hover:bg-terracotta-hover disabled:opacity-60"
        >
          {walkinOpen ? "Tutup Form Walk-in" : "+ Input Booking Walk-in"}
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg border border-danger bg-danger-surface p-3 text-sm text-danger-text"
        >
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div className="rounded-lg border border-success bg-success-surface p-3 text-sm text-success-text">
          {successMsg}
        </div>
      )}

      {walkinOpen && (
        <section className="rounded-xl border border-border bg-surface p-5 shadow-sm">
          <h3 className="mb-4 text-base font-bold text-primary">
            Tambah Booking Manual (Walk-in)
          </h3>
          <form onSubmit={handleWalkinSubmit} className="grid gap-4 sm:grid-cols-4">
            <div>
              <label
                htmlFor="walkin-room"
                className="mb-1 block text-xs font-medium text-text-primary"
              >
                Ruangan
              </label>
              <select
                id="walkin-room"
                value={walkinRoomId}
                onChange={(e) => setWalkinRoomId(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary"
              >
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="walkin-date"
                className="mb-1 block text-xs font-medium text-text-primary"
              >
                Tanggal
              </label>
              <input
                id="walkin-date"
                type="date"
                required
                value={walkinDate}
                onChange={(e) => setWalkinDate(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary"
              />
            </div>

            <div>
              <label
                htmlFor="walkin-start"
                className="mb-1 block text-xs font-medium text-text-primary"
              >
                Jam Mulai (WIB)
              </label>
              <input
                id="walkin-start"
                type="time"
                required
                value={walkinStart}
                onChange={(e) => setWalkinStart(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary"
              />
            </div>

            <div>
              <label
                htmlFor="walkin-end"
                className="mb-1 block text-xs font-medium text-text-primary"
              >
                Jam Selesai (WIB)
              </label>
              <input
                id="walkin-end"
                type="time"
                required
                value={walkinEnd}
                onChange={(e) => setWalkinEnd(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary"
              />
            </div>

            <div className="flex justify-end gap-2 sm:col-span-4">
              <button
                type="submit"
                disabled={submittingWalkin}
                className="min-h-[44px] rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60"
              >
                {submittingWalkin ? "Menyimpan..." : "Simpan Booking Walk-in"}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Filter Kalender */}
      <section className="grid gap-3 rounded-xl border border-border bg-surface p-4 sm:grid-cols-4">
        <div>
          <label
            htmlFor="filter-booking-date"
            className="mb-1 block text-xs font-medium text-text-secondary"
          >
            Tanggal
          </label>
          <input
            id="filter-booking-date"
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary"
          />
        </div>

        <div>
          <label
            htmlFor="filter-booking-room"
            className="mb-1 block text-xs font-medium text-text-secondary"
          >
            Ruangan
          </label>
          <select
            id="filter-booking-room"
            value={selectedRoomId}
            onChange={(e) => setSelectedRoomId(e.target.value)}
            className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary"
          >
            <option value="">Semua Ruangan</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="filter-booking-status"
            className="mb-1 block text-xs font-medium text-text-secondary"
          >
            Status
          </label>
          <select
            id="filter-booking-status"
            value={selectedStatus}
            onChange={(e) =>
              setSelectedStatus(e.target.value as BookingStatus | "")
            }
            className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary"
          >
            <option value="">Semua Status</option>
            <option value="menunggu_bayar">Menunggu Bayar</option>
            <option value="terkonfirmasi">Terkonfirmasi</option>
            <option value="berlangsung">Berlangsung</option>
            <option value="selesai">Selesai</option>
            <option value="dibatalkan">Dibatalkan</option>
          </select>
        </div>

        <div className="flex items-end">
          <button
            type="button"
            onClick={() => {
              setSelectedDate("");
              setSelectedRoomId("");
              setSelectedStatus("");
            }}
            className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium text-text-secondary hover:bg-background"
          >
            Reset Filter
          </button>
        </div>
      </section>

      {/* Daftar Booking */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface p-10 text-center">
          <p className="text-base font-semibold text-text-primary">
            Belum ada booking yang sesuai filter
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface shadow-sm">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-border bg-background text-xs uppercase text-text-secondary">
              <tr>
                <th className="px-4 py-3">Ruangan</th>
                <th className="px-4 py-3">Tamu</th>
                <th className="px-4 py-3">Tanggal & Jam</th>
                <th className="px-4 py-3">Sumber</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Ubah Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((b) => {
                const meta = STATUS_META[b.status];
                return (
                  <tr key={b.id}>
                    <td className="px-4 py-3 font-semibold text-primary">
                      {b.rooms?.name ?? "Ruangan"}
                    </td>
                    <td className="px-4 py-3 text-text-primary">
                      {b.created_by === "owner"
                        ? "Tamu Walk-in"
                        : (b.profiles?.full_name ?? "Pengguna")}
                    </td>
                    <td className="px-4 py-3 text-text-secondary">
                      {formatTanggalIndonesia(`${b.date}T00:00:00+07:00`)} •{" "}
                      {b.start_time.slice(0, 5)}–{b.end_time.slice(0, 5)}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-text-secondary">
                      {b.created_by === "owner" ? "Walk-in" : "Online"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        aria-label={`Ubah status booking ${b.id}`}
                        disabled={updatingId === b.id}
                        value={b.status}
                        onChange={(e) =>
                          void handleStatusChange(
                            b.id,
                            e.target.value as BookingStatus
                          )
                        }
                        className="min-h-[38px] rounded-lg border border-border bg-surface px-2 py-1 text-xs text-text-primary"
                      >
                        <option value="menunggu_bayar">Menunggu Bayar</option>
                        <option value="terkonfirmasi">Terkonfirmasi</option>
                        <option value="berlangsung">Berlangsung</option>
                        <option value="selesai">Selesai</option>
                        <option value="dibatalkan">Dibatalkan</option>
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
