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

  return (
    <div className="space-y-6">
      {/* Search & Filter Bar */}
      <section className="rounded-xl border border-border bg-surface p-4 shadow-sm sm:p-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="sm:col-span-2">
            <label
              htmlFor="catalog-search"
              className="mb-1 block text-xs font-medium text-text-secondary"
            >
              Cari Nama Ruangan
            </label>
            <input
              id="catalog-search"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Contoh: Merapi, Meeting..."
              className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none"
            />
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
              className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none"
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
              htmlFor="filter-type"
              className="mb-1 block text-xs font-medium text-text-secondary"
            >
              Tipe Ruangan
            </label>
            <select
              id="filter-type"
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value as RoomType | "")}
              className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none"
            >
              <option value="">Semua Tipe</option>
              <option value="hot_desk">Hot Desk</option>
              <option value="meeting_room">Meeting Room</option>
              <option value="private_office">Private Office</option>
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
              className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none"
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
              className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="w-full sm:max-w-xs">
            <input
              type="text"
              aria-label="Filter fasilitas"
              value={facilityFilter}
              onChange={(e) => setFacilityFilter(e.target.value)}
              placeholder="Filter fasilitas (mis. Proyektor, WiFi)"
              className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="min-h-[44px] rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-text-secondary hover:bg-background"
          >
            Reset Filter
          </button>
        </div>
      </section>

      {errorMsg && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-danger bg-danger-surface p-3 text-sm text-danger-text"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => void fetchRooms(0, false)}
            className="min-h-[44px] rounded-lg border border-danger bg-surface px-3 py-1 text-xs font-semibold text-danger-text"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {loading && rooms.length === 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-64 animate-pulse rounded-xl border border-border bg-surface"
            />
          ))}
        </div>
      ) : rooms.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface p-10 text-center">
          <p className="text-base font-semibold text-text-primary">
            Tidak ada ruangan yang sesuai kriteria
          </p>
          <p className="mt-1 text-sm text-text-secondary">
            Coba ubah kota, tipe ruangan, atau reset filter pencarian Anda.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 min-h-[44px] rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground"
          >
            Tampilkan Semua Ruangan
          </button>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rooms.map((room) => (
              <Link
                key={room.id}
                href={`/rooms/${room.id}`}
                className="group flex flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-sm transition hover:border-primary"
              >
                <div className="aspect-video w-full bg-background">
                  {room.photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={room.photo_url}
                      alt={room.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs font-medium text-text-secondary">
                      CoSpace Room
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-info-surface px-2.5 py-0.5 text-xs font-semibold text-info-text">
                      {formatRoomTypeLabel(room.type)}
                    </span>
                    <span className="text-xs font-medium text-secondary">
                      {room.city}
                    </span>
                  </div>

                  <h3 className="mt-2 text-base font-bold text-primary group-hover:underline">
                    {room.name}
                  </h3>
                  {room.profiles?.business_name && (
                    <p className="text-xs font-medium text-text-secondary">
                      {room.profiles.business_name}
                    </p>
                  )}

                  <div className="mt-auto flex items-baseline justify-between border-t border-border pt-3">
                    <span className="text-base font-bold text-accent">
                      {formatRupiah(Number(room.price))}
                      <span className="text-xs font-normal text-text-secondary">
                        /jam
                      </span>
                    </span>
                    <span className="text-xs text-text-secondary">
                      Kapasitas {room.capacity} org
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
                className="min-h-[44px] rounded-lg border border-border bg-surface px-6 py-2 text-sm font-semibold text-primary hover:bg-background disabled:opacity-60"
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
