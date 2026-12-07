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
          <h2 className="text-xl font-bold text-primary">Kelola Ruangan</h2>
          <p className="text-sm text-text-secondary">
            Tambah, ubah, atau hapus ruang kerja yang Anda sewakan di CoSpace.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateForm}
          className="min-h-[44px] rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:bg-primary-hover"
        >
          + Tambah Ruangan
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
                className="min-h-[44px] rounded-lg bg-primary px-6 py-2 text-sm font-semibold text-primary-foreground transition hover:bg-primary-hover disabled:opacity-60"
              >
                {saving ? "Menyimpan..." : editingRoom ? "Simpan Perubahan" : "Simpan Ruangan"}
              </button>
            </div>
          </form>
        </section>
      )}

      {rooms.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface p-10 text-center">
          <p className="text-base font-semibold text-text-primary">
            Belum ada ruangan terdaftar
          </p>
          <p className="mt-1 text-sm text-text-secondary">
            Tambahkan ruangan pertama Anda agar mulai tampil di katalog Pengguna.
          </p>
          <button
            type="button"
            onClick={openCreateForm}
            className="mt-4 min-h-[44px] rounded-lg bg-accent px-5 py-2 text-sm font-semibold text-accent-foreground hover:bg-accent-hover"
          >
            + Tambah Ruangan Pertama
          </button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rooms.map((room) => (
            <article
              key={room.id}
              className="flex flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-sm"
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
                    Belum ada foto
                  </div>
                )}
              </div>

              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <span className="rounded-full bg-info-surface px-2.5 py-0.5 text-xs font-semibold text-info-text">
                    {formatRoomTypeLabel(room.type)}
                  </span>
                  <span className="text-xs font-medium text-text-secondary">
                    {room.city}
                  </span>
                </div>

                <h3 className="mt-2 text-base font-bold text-primary">
                  {room.name}
                </h3>
                <p className="mt-1 text-xs text-text-secondary line-clamp-2">
                  {room.address}
                </p>

                <div className="mt-3 flex items-baseline justify-between border-t border-border pt-3">
                  <span className="text-base font-bold text-accent">
                    {formatRupiah(Number(room.price))}
                    <span className="text-xs font-normal text-text-secondary">
                      /jam
                    </span>
                  </span>
                  <span className="text-xs font-medium text-text-secondary">
                    Kapasitas {room.capacity} org
                  </span>
                </div>

                {Array.isArray(room.facilities) && room.facilities.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {room.facilities.slice(0, 4).map((fac, idx) => (
                      <span
                        key={`${room.id}-fac-${idx}`}
                        className="rounded bg-background px-2 py-0.5 text-[11px] text-text-secondary"
                      >
                        {fac}
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-4 flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => openEditForm(room)}
                    className="min-h-[44px] flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-semibold text-text-primary hover:bg-background"
                  >
                    Ubah
                  </button>
                  <button
                    type="button"
                    disabled={deletingId === room.id}
                    onClick={() => handleSoftDelete(room)}
                    className="min-h-[44px] rounded-lg border border-danger bg-danger-surface px-3 py-2 text-sm font-semibold text-danger-text hover:opacity-90 disabled:opacity-60"
                  >
                    {deletingId === room.id ? "Menghapus..." : "Hapus"}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
