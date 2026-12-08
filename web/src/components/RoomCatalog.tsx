"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { formatRoomTypeLabel, formatRupiah } from "@/lib/format";
import type { Room, RoomType } from "@shared/types/api";

export interface CatalogRoom extends Room {
  profiles?: { business_name: string | null } | null;
}

const PAGE_SIZE = 9;

export function RoomCatalog({
  initialRooms,
  availableCities,
}: {
  initialRooms: CatalogRoom[];
  availableCities: string[];
}) {
  const [rooms, setRooms] = useState<CatalogRoom[]>(initialRooms);
  const [searchInput, setSearchInput] = useState("");
  const [selectedCity, setSelectedCity] = useState("");
  const [selectedType, setSelectedType] = useState<RoomType | "">("");
  const [minCapacity, setMinCapacity] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [facilityFilter, setFacilityFilter] = useState("");

  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(initialRooms.length === PAGE_SIZE);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchRooms = useCallback(
    async (nextOffset: number, append: boolean) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const supabase = createClient();
        let query = supabase
          .from("rooms")
          .select("*, profiles!rooms_owner_id_fkey(business_name)")
          .is("deleted_at", null)
          .order("price", { ascending: true })
          .range(nextOffset, nextOffset + PAGE_SIZE - 1);

        if (searchInput.trim()) {
          query = query.ilike("name", `%${searchInput.trim()}%`);
        }
        if (selectedCity) {
          query = query.eq("city", selectedCity);
        }
        if (selectedType) {
          query = query.eq("type", selectedType);
        }
        const parsedCap = Number.parseInt(minCapacity, 10);
        if (Number.isFinite(parsedCap) && parsedCap > 0) {
          query = query.gte("capacity", parsedCap);
        }
        const parsedMaxPrice = Number.parseFloat(maxPrice);
        if (Number.isFinite(parsedMaxPrice) && parsedMaxPrice > 0) {
          query = query.lte("price", parsedMaxPrice);
        }

        const { data, error } = await query;
        if (error) throw new Error(error.message);

        let rows = (data as CatalogRoom[]) ?? [];
        if (facilityFilter.trim()) {
          const needle = facilityFilter.trim().toLowerCase();
          rows = rows.filter(
            (r) =>
              Array.isArray(r.facilities) &&
              r.facilities.some((f) => f.toLowerCase().includes(needle))
          );
        }

        setHasMore(((data as CatalogRoom[]) ?? []).length === PAGE_SIZE);
        setOffset(nextOffset);
        setRooms((prev) => (append ? [...prev, ...rows] : rows));
      } catch {
        setErrorMsg("Gagal memuat daftar ruangan. Periksa koneksi Anda.");
      } finally {
        setLoading(false);
      }
    },
    [
      searchInput,
      selectedCity,
      selectedType,
      minCapacity,
      maxPrice,
      facilityFilter,
    ]
  );

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      if (cancelled) return;
      await fetchRooms(0, false);
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [fetchRooms]);

  function resetFilters() {
    setSearchInput("");
    setSelectedCity("");
    setSelectedType("");
    setMinCapacity("");
    setMaxPrice("");
    setFacilityFilter("");
  }

  function getRoomGradient(type: RoomType): string {
    if (type === "meeting_room") return "from-navy to-primary-hover";
    if (type === "private_office") return "from-terracotta to-terracotta-hover";
    return "from-teal to-secondary-hover";
  }

  const TYPE_CHIPS: Array<{ value: RoomType | ""; label: string }> = [
    { value: "", label: "Semua" },
    { value: "hot_desk", label: "Hot Desk" },
    { value: "meeting_room", label: "Meeting Room" },
    { value: "private_office", label: "Private Office" },
  ];

  return (
    <div className="space-y-6">
      {/* Floating Search & Filter Bar (Mockup 3.1) */}
      <section className="rounded-[20px] border border-border bg-surface p-4 shadow-[0_8px_24px_rgba(30,58,95,0.08)] sm:p-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="sm:col-span-2">
            <label
              htmlFor="catalog-search"
              className="mb-1 block text-xs font-medium text-text-secondary"
            >
              Cari Nama Ruangan
            </label>
            <div className="relative">
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <input
                id="catalog-search"
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Cari ruangan, kota, atau tipe..."
                className="min-h-[44px] w-full rounded-[12px] border border-border bg-surface pl-10 pr-3 py-2 text-sm text-ink focus:border-navy focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="filter-city"
              className="mb-1 block text-xs font-medium text-text-secondary"
            >
              Kota
            </label>
            <select
              id="filter-city"
              value={selectedCity}
              onChange={(e) => setSelectedCity(e.target.value)}
              className="min-h-[44px] w-full rounded-[12px] border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-navy focus:outline-none"
            >
              <option value="">Semua Kota</option>
              {availableCities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="filter-capacity"
              className="mb-1 block text-xs font-medium text-text-secondary"
            >
              Min. Kapasitas
            </label>
            <input
              id="filter-capacity"
              type="number"
              min={1}
              value={minCapacity}
              onChange={(e) => setMinCapacity(e.target.value)}
              placeholder="Mis. 4"
              className="min-h-[44px] w-full rounded-[12px] border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-navy focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="filter-price"
              className="mb-1 block text-xs font-medium text-text-secondary"
            >
              Maks. Harga/Jam
            </label>
            <input
              id="filter-price"
              type="number"
              min={0}
              step="5000"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              placeholder="Mis. 150000"
              className="min-h-[44px] w-full rounded-[12px] border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-navy focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="filter-facility"
              className="mb-1 block text-xs font-medium text-text-secondary"
            >
              Fasilitas
            </label>
            <input
              id="filter-facility"
              type="text"
              aria-label="Filter fasilitas"
              value={facilityFilter}
              onChange={(e) => setFacilityFilter(e.target.value)}
              placeholder="WiFi, Proyektor..."
              className="min-h-[44px] w-full rounded-[12px] border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-navy focus:outline-none"
            />
          </div>
        </div>

        {/* Horizontal Filter Chips (Mockup 3.1: aktif Terracotta solid, nonaktif outline tipis) */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <div className="flex flex-wrap gap-2">
            {TYPE_CHIPS.map((chip) => {
              const active = selectedType === chip.value;
              return (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => setSelectedType(chip.value)}
                  className={`font-heading min-h-[38px] rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "border-terracotta bg-terracotta text-accent-foreground"
                      : "border-border bg-surface text-ink hover:bg-background"
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="min-h-[38px] rounded-[10px] border border-border bg-surface px-3.5 py-1.5 text-xs font-semibold text-text-secondary transition hover:bg-background hover:text-ink"
          >
            Reset Filter
          </button>
        </div>
      </section>

      {/* Banner Informasi CoSpace (Jujur & Informatif - Mockup 3.1) */}
      <section className="rounded-[20px] bg-gradient-to-r from-terracotta to-terracotta-hover p-5 text-white">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-heading text-base font-bold">
              Ruangan terverifikasi, booking aman
            </p>
            <p className="mt-0.5 text-xs text-white/90 sm:text-sm">
              Jadwal ketersediaan diperbarui real-time · Pembayaran instan via Midtrans · Check-in praktis dengan QR Code.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3.5 py-1.5 text-xs font-semibold text-white">
            <span className="h-2 w-2 rounded-full bg-white" />
            100% Owner Terverifikasi
          </span>
        </div>
      </section>

      {errorMsg && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-danger/30 bg-danger-surface p-3.5 text-sm text-danger-text"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => void fetchRooms(0, false)}
            className="min-h-[38px] rounded-[10px] border border-danger/40 bg-surface px-3 py-1 text-xs font-semibold text-danger-text"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {loading && rooms.length === 0 ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-72 animate-pulse rounded-[18px] border border-border bg-surface"
            />
          ))}
        </div>
      ) : rooms.length === 0 ? (
        <div className="rounded-[18px] border border-dashed border-border bg-surface p-10 text-center">
          <p className="font-heading text-base font-bold text-ink">
            Tidak ada ruangan yang sesuai kriteria
          </p>
          <p className="mt-1 text-sm text-text-secondary">
            Coba ubah kota, tipe ruangan, atau reset filter pencarian Anda.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="font-heading mt-4 min-h-[44px] rounded-[12px] bg-terracotta px-5 py-2 text-sm font-semibold text-accent-foreground hover:bg-terracotta-hover"
          >
            Tampilkan Semua Ruangan
          </button>
        </div>
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {rooms.map((room) => (
              <Link
                key={room.id}
                href={`/rooms/${room.id}`}
                className="group flex flex-col overflow-hidden rounded-[18px] border border-border bg-surface transition-all duration-150 hover:border-teal/40 hover:shadow-[0_6px_20px_rgba(30,58,95,0.06)]"
              >
                <div
                  className={`relative aspect-[16/10] w-full bg-gradient-to-br ${getRoomGradient(
                    room.type
                  )}`}
                >
                  {room.photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={room.photo_url}
                      alt={room.name}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-white/45">
                      <svg
                        aria-hidden="true"
                        className="h-9 w-9"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                      >
                        <rect x="3" y="3" width="18" height="18" rx="3" />
                        <circle cx="8.5" cy="8.5" r="1.5" />
                        <path d="m21 15-5-5L5 21" />
                      </svg>
                    </div>
                  )}
                  <span className="absolute left-3 top-3 rounded-full bg-surface px-3 py-1 text-[11px] font-semibold text-navy">
                    {formatRoomTypeLabel(room.type)}
                  </span>
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <h3 className="font-heading text-base font-bold text-ink transition group-hover:text-terracotta">
                    {room.name}
                  </h3>
                  <p className="mt-1 flex items-center gap-1 text-xs text-text-secondary">
                    <svg
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 text-teal"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                      <circle cx="12" cy="10" r="3" />
                    </svg>
                    <span className="truncate">
                      {room.city}
                      {room.profiles?.business_name
                        ? ` · ${room.profiles.business_name}`
                        : ""}
                    </span>
                  </p>

                  {Array.isArray(room.facilities) &&
                    room.facilities.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {room.facilities.slice(0, 3).map((fac, idx) => (
                          <span
                            key={`${room.id}-fac-${idx}`}
                            className="rounded-[8px] bg-teal/10 px-2.5 py-0.5 text-[11px] font-medium text-teal"
                          >
                            {fac}
                          </span>
                        ))}
                      </div>
                    )}

                  <div className="mt-auto flex items-baseline justify-between border-t border-border pt-4">
                    <span className="font-heading text-base font-bold text-terracotta">
                      {formatRupiah(Number(room.price))}
                      <span className="font-sans text-xs font-normal text-text-secondary">
                        /jam
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink">
                      <svg
                        aria-hidden="true"
                        className="h-3.5 w-3.5 text-text-secondary"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                        <circle cx="9" cy="7" r="4" />
                      </svg>
                      {room.capacity} orang
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>

          {hasMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => void fetchRooms(offset + PAGE_SIZE, true)}
                className="font-heading min-h-[44px] rounded-[12px] border border-border bg-surface px-6 py-2 text-sm font-semibold text-ink transition hover:bg-background disabled:opacity-60"
              >
                {loading ? "Memuat..." : "Muat Lebih Banyak"}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
