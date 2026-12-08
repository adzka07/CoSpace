"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { formatRoomTypeLabel, formatRupiah } from "@/lib/format";
import type { Room, RoomType } from "@shared/types/api";

interface OwnerRoomsManagerProps {
  ownerId: string;
  initialRooms: Room[];
}

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];

export function OwnerRoomsManager({
  ownerId,
  initialRooms,
}: OwnerRoomsManagerProps) {
  const [rooms, setRooms] = useState<Room[]>(initialRooms);
  const [formOpen, setFormOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);

  const [name, setName] = useState("");
  const [type, setType] = useState<RoomType>("hot_desk");
  const [capacity, setCapacity] = useState("1");
  const [price, setPrice] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [facilitiesInput, setFacilitiesInput] = useState("");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState<string>("");
  const [sortBy, setSortBy] = useState<"name" | "price_asc" | "price_desc">("name");

  const filteredRooms = rooms
    .filter((room) => {
      if (filterType && room.type !== filterType) return false;
      if (
        searchQuery.trim() &&
        !`${room.name} ${room.city} ${room.address}`
          .toLowerCase()
          .includes(searchQuery.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === "price_asc") return Number(a.price) - Number(b.price);
      if (sortBy === "price_desc") return Number(b.price) - Number(a.price);
      return a.name.localeCompare(b.name);
    });

  function getGradientForType(roomType: RoomType): string {
    if (roomType === "meeting_room") {
      return "from-navy to-primary-hover";
    }
    if (roomType === "private_office") {
      return "from-terracotta to-terracotta-hover";
    }
    return "from-teal to-secondary-hover";
  }

  function openCreateForm() {
    setEditingRoom(null);
    setName("");
    setType("hot_desk");
    setCapacity("1");
    setPrice("");
    setCity("");
    setAddress("");
    setFacilitiesInput("");
    setPhotoUrl(null);
    setSelectedFile(null);
    setErrorMsg(null);
    setSuccessMsg(null);
    setFormOpen(true);
  }

  function openEditForm(room: Room) {
    setEditingRoom(room);
    setName(room.name);
    setType(room.type);
    setCapacity(String(room.capacity));
    setPrice(String(room.price));
    setCity(room.city);
    setAddress(room.address);
    setFacilitiesInput(
      Array.isArray(room.facilities) ? room.facilities.join(", ") : ""
    );
    setPhotoUrl(room.photo_url);
    setSelectedFile(null);
    setErrorMsg(null);
    setSuccessMsg(null);
    setFormOpen(true);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setErrorMsg(null);
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      setErrorMsg("Format foto harus JPG, PNG, atau WEBP.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setErrorMsg("Ukuran foto maksimal 5 MB.");
      e.target.value = "";
      return;
    }
    setSelectedFile(file);
  }

  async function uploadPhotoIfNeeded(): Promise<string | null> {
    if (!selectedFile) return photoUrl;
    const supabase = createClient();
    const ext = selectedFile.name.split(".").pop()?.toLowerCase() || "jpg";
    const filePath = `${ownerId}/${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from("room-photos")
      .upload(filePath, selectedFile, {
        cacheControl: "3600",
        upsert: false,
      });

    if (uploadError) {
      throw new Error(`Gagal mengunggah foto ruangan: ${uploadError.message}`);
    }

    const { data: publicUrlData } = supabase.storage
      .from("room-photos")
      .getPublicUrl(filePath);

    return publicUrlData.publicUrl;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const parsedCapacity = Number.parseInt(capacity, 10);
    const parsedPrice = Number.parseFloat(price);

    if (!name.trim() || !city.trim() || !address.trim()) {
      setErrorMsg("Nama ruangan, kota, dan alamat lengkap wajib diisi.");
      return;
    }
    if (!Number.isFinite(parsedCapacity) || parsedCapacity <= 0) {
      setErrorMsg("Kapasitas harus lebih dari 0.");
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setErrorMsg("Harga per jam tidak valid.");
      return;
    }

    const facilities = facilitiesInput
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      const uploadedPhotoUrl = await uploadPhotoIfNeeded();
      const supabase = createClient();

      if (editingRoom) {
        const { data, error } = await supabase
          .from("rooms")
          .update({
            name: name.trim(),
            type,
            capacity: parsedCapacity,
            price: parsedPrice,
            city: city.trim(),
            address: address.trim(),
            facilities,
            photo_url: uploadedPhotoUrl,
          })
          .eq("id", editingRoom.id)
          .select()
          .single();

        if (error) {
          throw new Error(error.message);
        }

        setRooms((prev) =>
          prev.map((item) => (item.id === editingRoom.id ? (data as Room) : item))
        );
        setSuccessMsg("Data ruangan berhasil diperbarui.");
      } else {
        const { data, error } = await supabase
          .from("rooms")
          .insert({
            owner_id: ownerId,
            name: name.trim(),
            type,
            capacity: parsedCapacity,
            price: parsedPrice,
            city: city.trim(),
            address: address.trim(),
            facilities,
            photo_url: uploadedPhotoUrl,
          })
          .select()
          .single();

        if (error) {
          throw new Error(error.message);
        }

        setRooms((prev) => [data as Room, ...prev]);
        setSuccessMsg("Ruangan baru berhasil ditambahkan.");
      }

      setFormOpen(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat menyimpan ruangan."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSoftDelete(room: Room) {
    const confirmed = window.confirm(
      `Hapus ruangan "${room.name}"? Ruangan tidak akan tampil lagi di katalog.`
    );
    if (!confirmed) return;

    setDeletingId(room.id);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("rooms")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", room.id);

      if (error) {
        throw new Error(error.message);
      }

      setRooms((prev) => prev.filter((item) => item.id !== room.id));
      setSuccessMsg(`Ruangan "${room.name}" berhasil dihapus.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal menghapus ruangan."
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-[22px] font-bold text-ink">
            Kelola Ruangan
          </h1>
          <p className="mt-0.5 text-sm text-text-secondary">
            {rooms.length} ruangan terdaftar · tayang di katalog CoSpace
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateForm}
          className="font-heading min-h-[44px] rounded-[12px] bg-terracotta px-5 py-2 text-sm font-semibold text-accent-foreground shadow-[0_2px_8px_rgba(194,87,26,0.22)] transition hover:bg-terracotta-hover"
        >
          + Tambah Ruangan
        </button>
      </div>

      {/* Bar Pencarian & Filter (Mockup 5.2) */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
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
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari ruangan..."
            className="min-h-[44px] w-full rounded-[12px] border border-border bg-surface pl-10 pr-4 text-sm text-ink focus:border-navy focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter tipe ruangan"
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="min-h-[44px] rounded-[12px] border border-border bg-surface px-4 text-sm font-medium text-ink focus:border-navy focus:outline-none"
        >
          <option value="">Semua Tipe</option>
          <option value="hot_desk">Hot Desk</option>
          <option value="meeting_room">Meeting Room</option>
          <option value="private_office">Private Office</option>
        </select>
        <select
          aria-label="Urutkan ruangan"
          value={sortBy}
          onChange={(e) =>
            setSortBy(e.target.value as "name" | "price_asc" | "price_desc")
          }
          className="min-h-[44px] rounded-[12px] border border-border bg-surface px-4 text-sm font-medium text-ink focus:border-navy focus:outline-none"
        >
          <option value="name">Urutkan: Nama A–Z</option>
          <option value="price_asc">Harga Terendah</option>
          <option value="price_desc">Harga Tertinggi</option>
        </select>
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

      {formOpen && (
        <section className="rounded-xl border border-border bg-surface p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-lg font-semibold text-primary">
              {editingRoom ? `Ubah Ruangan: ${editingRoom.name}` : "Tambah Ruangan Baru"}
            </h3>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="min-h-[44px] rounded-lg border border-border px-3 text-sm text-text-secondary hover:bg-background"
            >
              Batal
            </button>
          </div>

          <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="room-name"
                className="mb-1 block text-sm font-medium text-text-primary"
              >
                Nama Ruangan
              </label>
              <input
                id="room-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Merapi Hot Desk"
                className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="room-type"
                className="mb-1 block text-sm font-medium text-text-primary"
              >
                Tipe Ruangan
              </label>
              <select
                id="room-type"
                value={type}
                onChange={(e) => setType(e.target.value as RoomType)}
                className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none"
              >
                <option value="hot_desk">Hot Desk</option>
                <option value="meeting_room">Meeting Room</option>
                <option value="private_office">Private Office</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="room-capacity"
                className="mb-1 block text-sm font-medium text-text-primary"
              >
                Kapasitas (Orang)
              </label>
              <input
                id="room-capacity"
                type="number"
                min={1}
                required
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="room-price"
                className="mb-1 block text-sm font-medium text-text-primary"
              >
                Harga per Jam (Rp)
              </label>
              <input
                id="room-price"
                type="number"
                min={0}
                step="1000"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="50000"
                className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="room-city"
                className="mb-1 block text-sm font-medium text-text-primary"
              >
                Kota
              </label>
              <input
                id="room-city"
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Yogyakarta"
                className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="room-facilities"
                className="mb-1 block text-sm font-medium text-text-primary"
              >
                Fasilitas (pisahkan dengan koma)
              </label>
              <input
                id="room-facilities"
                type="text"
                value={facilitiesInput}
                onChange={(e) => setFacilitiesInput(e.target.value)}
                placeholder="WiFi 100Mbps, AC, Whiteboard"
                className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="room-address"
                className="mb-1 block text-sm font-medium text-text-primary"
              >
                Alamat Lengkap
              </label>
              <input
                id="room-address"
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Jl. Kaliurang KM 5 No. 18, Sleman, Yogyakarta"
                className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="room-photo"
                className="mb-1 block text-sm font-medium text-text-primary"
              >
                Foto Ruangan (JPG/PNG/WEBP, maks 5 MB)
              </label>
              <input
                id="room-photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="block w-full text-sm text-text-secondary file:mr-4 file:min-h-[44px] file:rounded-lg file:border-0 file:bg-secondary file:px-4 file:py-2 file:text-sm file:font-semibold file:text-secondary-foreground hover:file:bg-secondary-hover"
              />
              {photoUrl && !selectedFile && (
                <p className="mt-1 text-xs text-text-secondary">
                  Foto saat ini tersimpan. Pilih file baru jika ingin mengganti.
                </p>
              )}
            </div>

            <div className="flex justify-end gap-3 sm:col-span-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="min-h-[44px] rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-text-primary hover:bg-background"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="font-heading min-h-[44px] rounded-[12px] bg-terracotta px-6 py-2 text-sm font-semibold text-accent-foreground transition hover:bg-terracotta-hover disabled:opacity-60"
              >
                {saving ? "Menyimpan..." : editingRoom ? "Simpan Perubahan" : "Simpan Ruangan"}
              </button>
            </div>
          </form>
        </section>
      )}

      {filteredRooms.length === 0 ? (
        <div className="rounded-[18px] border border-dashed border-border bg-surface p-10 text-center">
          <p className="font-heading text-base font-bold text-ink">
            {rooms.length === 0
              ? "Belum ada ruangan terdaftar"
              : "Tidak ada ruangan yang cocok dengan pencarian"}
          </p>
          <p className="mt-1 text-sm text-text-secondary">
            {rooms.length === 0
              ? "Tambahkan ruangan pertama Anda agar mulai tampil di katalog Pengguna."
              : "Ubah kata kunci atau filter tipe ruangan untuk melihat semua ruangan."}
          </p>
          {rooms.length === 0 && (
            <button
              type="button"
              onClick={openCreateForm}
              className="font-heading mt-4 min-h-[44px] rounded-[12px] bg-terracotta px-5 py-2 text-sm font-semibold text-accent-foreground hover:bg-terracotta-hover"
            >
              + Tambah Ruangan Pertama
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredRooms.map((room) => (
            <article
              key={room.id}
              className="group flex flex-col overflow-hidden rounded-[18px] border border-border bg-surface transition-all duration-150 hover:border-teal/40 hover:shadow-[0_6px_20px_rgba(30,58,95,0.06)]"
            >
              <div
                className={`relative aspect-[16/10] w-full bg-gradient-to-br ${getGradientForType(
                  room.type
                )}`}
              >
                {room.photo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={room.photo_url}
                    alt={room.name}
                    className="h-full w-full object-cover"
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
                <span className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-success-surface px-2.5 py-1 text-[11px] font-semibold text-success-text">
                  <span className="h-2 w-2 rounded-full bg-success" />
                  Aktif
                </span>
              </div>

              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-heading text-base font-bold text-ink">
                    {room.name}
                  </h3>
                  <span className="text-xs font-medium text-text-secondary">
                    {room.city}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-background px-2.5 py-0.5 text-xs font-semibold text-navy">
                    {formatRoomTypeLabel(room.type)}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-text-secondary">
                    <svg
                      aria-hidden="true"
                      className="h-3.5 w-3.5"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                      <circle cx="9" cy="7" r="4" />
                    </svg>
                    {room.capacity} kapasitas
                  </span>
                </div>

                <p className="mt-2 line-clamp-2 text-xs text-text-secondary">
                  {room.address}
                </p>

                <div className="mt-auto flex items-center justify-between border-t border-border pt-4">
                  <span className="font-heading text-base font-bold text-terracotta">
                    {formatRupiah(Number(room.price))}
                    <span className="font-sans text-xs font-normal text-text-secondary">
                      /jam
                    </span>
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditForm(room)}
                      aria-label={`Ubah ${room.name}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-border bg-background px-3 text-xs font-semibold text-ink transition hover:border-navy hover:bg-surface"
                    >
                      <svg
                        aria-hidden="true"
                        className="h-3.5 w-3.5"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path d="M12 20h9" />
                        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                      </svg>
                      Ubah
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === room.id}
                      onClick={() => handleSoftDelete(room)}
                      className="inline-flex h-9 items-center rounded-[10px] border border-danger/30 bg-danger-surface px-3 text-xs font-semibold text-danger-text transition hover:bg-danger/10 disabled:opacity-60"
                    >
                      {deletingId === room.id ? "..." : "Hapus"}
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
