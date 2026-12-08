"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { formatRupiah } from "@/lib/format";
import type { MembershipPackage } from "@shared/types/api";

export function OwnerPackagesManager({
  ownerId,
  initialPackages,
}: {
  ownerId: string;
  initialPackages: MembershipPackage[];
}) {
  const [packages, setPackages] =
    useState<MembershipPackage[]>(initialPackages);
  const [formOpen, setFormOpen] = useState(false);
  const [editingPkg, setEditingPkg] = useState<MembershipPackage | null>(null);

  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [durationDays, setDurationDays] = useState("30");
  const [benefitsInput, setBenefitsInput] = useState("");
  const [isActive, setIsActive] = useState(true);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  function openCreate() {
    setEditingPkg(null);
    setName("");
    setPrice("");
    setDurationDays("30");
    setBenefitsInput("");
    setIsActive(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setFormOpen(true);
  }

  function openEdit(pkg: MembershipPackage) {
    setEditingPkg(pkg);
    setName(pkg.name);
    setPrice(String(pkg.price));
    setDurationDays(String(pkg.duration_days));
    setBenefitsInput(
      Array.isArray(pkg.benefits) ? pkg.benefits.join(", ") : ""
    );
    setIsActive(pkg.is_active);
    setErrorMsg(null);
    setSuccessMsg(null);
    setFormOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const parsedPrice = Number.parseFloat(price);
    const parsedDuration = Number.parseInt(durationDays, 10);

    if (!name.trim()) {
      setErrorMsg("Nama paket wajib diisi.");
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setErrorMsg("Harga paket tidak valid.");
      return;
    }
    if (!Number.isFinite(parsedDuration) || parsedDuration <= 0) {
      setErrorMsg("Durasi paket harus lebih dari 0 hari.");
      return;
    }

    const benefits = benefitsInput
      .split(",")
      .map((b) => b.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      const supabase = createClient();
      if (editingPkg) {
        const { data, error } = await supabase
          .from("membership_packages")
          .update({
            name: name.trim(),
            price: parsedPrice,
            duration_days: parsedDuration,
            benefits,
            is_active: isActive,
          })
          .eq("id", editingPkg.id)
          .select()
          .single();

        if (error) throw new Error(error.message);
        setPackages((prev) =>
          prev.map((p) =>
            p.id === editingPkg.id ? (data as MembershipPackage) : p
          )
        );
        setSuccessMsg("Paket membership berhasil diperbarui.");
      } else {
        const { data, error } = await supabase
          .from("membership_packages")
          .insert({
            owner_id: ownerId,
            name: name.trim(),
            price: parsedPrice,
            duration_days: parsedDuration,
            benefits,
            is_active: isActive,
          })
          .select()
          .single();

        if (error) throw new Error(error.message);
        setPackages((prev) => [data as MembershipPackage, ...prev]);
        setSuccessMsg("Paket membership baru berhasil ditambahkan.");
      }
      setFormOpen(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal menyimpan paket."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSoftDelete(pkg: MembershipPackage) {
    if (!window.confirm(`Hapus paket "${pkg.name}"?`)) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("membership_packages")
        .update({ deleted_at: new Date().toISOString(), is_active: false })
        .eq("id", pkg.id);

      if (error) throw new Error(error.message);
      setPackages((prev) => prev.filter((p) => p.id !== pkg.id));
      setSuccessMsg(`Paket "${pkg.name}" berhasil dihapus.`);
    } catch {
      setErrorMsg("Gagal menghapus paket membership.");
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-[22px] font-bold text-ink">
            Kelola Paket Membership
          </h1>
          <p className="mt-0.5 text-sm text-text-secondary">
            Atur paket keanggotaan, harga, durasi, dan benefit untuk member Anda.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="font-heading min-h-[44px] rounded-[12px] bg-terracotta px-5 py-2 text-sm font-semibold text-accent-foreground shadow-[0_2px_8px_rgba(194,87,26,0.22)] transition hover:bg-terracotta-hover"
        >
          + Tambah Paket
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
          <h3 className="mb-4 text-lg font-semibold text-primary">
            {editingPkg ? `Ubah Paket: ${editingPkg.name}` : "Tambah Paket Baru"}
          </h3>
          <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="pkg-name"
                className="mb-1 block text-sm font-medium text-text-primary"
              >
                Nama Paket
              </label>
              <input
                id="pkg-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Paket Bulanan Pro"
                className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary"
              />
            </div>

            <div>
              <label
                htmlFor="pkg-price"
                className="mb-1 block text-sm font-medium text-text-primary"
              >
                Harga (Rp)
              </label>
              <input
                id="pkg-price"
                type="number"
                min={0}
                step="5000"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="450000"
                className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary"
              />
            </div>

            <div>
              <label
                htmlFor="pkg-duration"
                className="mb-1 block text-sm font-medium text-text-primary"
              >
                Durasi (Hari)
              </label>
              <input
                id="pkg-duration"
                type="number"
                min={1}
                required
                value={durationDays}
                onChange={(e) => setDurationDays(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary"
              />
            </div>

            <div>
              <label
                htmlFor="pkg-benefits"
                className="mb-1 block text-sm font-medium text-text-primary"
              >
                Benefit (pisahkan dengan koma)
              </label>
              <input
                id="pkg-benefits"
                type="text"
                value={benefitsInput}
                onChange={(e) => setBenefitsInput(e.target.value)}
                placeholder="Akses Hot Desk, Diskon 15% Meeting Room"
                className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary"
              />
            </div>

            <div className="flex items-center gap-2 sm:col-span-2">
              <input
                id="pkg-active"
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              <label htmlFor="pkg-active" className="text-sm text-text-primary">
                Paket aktif dan dapat dibeli Pengguna
              </label>
            </div>

            <div className="flex justify-end gap-3 sm:col-span-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="min-h-[44px] rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-text-primary"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="font-heading min-h-[44px] rounded-[12px] bg-terracotta px-5 py-2 text-sm font-semibold text-accent-foreground transition hover:bg-terracotta-hover disabled:opacity-60"
              >
                {saving ? "Menyimpan..." : "Simpan Paket"}
              </button>
            </div>
          </form>
        </section>
      )}

      {packages.length === 0 ? (
        <div className="rounded-[18px] border border-dashed border-border bg-surface p-10 text-center">
          <p className="font-heading text-base font-bold text-ink">
            Belum ada paket membership
          </p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {packages.map((pkg) => (
            <article
              key={pkg.id}
              className="flex flex-col rounded-[18px] border border-border bg-surface p-5 transition-all duration-150 hover:border-teal/40 hover:shadow-[0_6px_20px_rgba(30,58,95,0.06)]"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    pkg.is_active
                      ? "bg-success-surface text-success-text"
                      : "bg-disabled-surface text-disabled-text"
                  }`}
                >
                  {pkg.is_active ? "Aktif" : "Nonaktif"}
                </span>
                <span className="rounded-full bg-background px-2.5 py-0.5 text-xs font-medium text-text-secondary">
                  {pkg.duration_days} hari
                </span>
              </div>

              <h3 className="font-heading mt-3 text-base font-bold text-ink">
                {pkg.name}
              </h3>
              <p className="font-heading mt-1 text-xl font-bold text-terracotta">
                {formatRupiah(Number(pkg.price))}
              </p>

              {Array.isArray(pkg.benefits) && pkg.benefits.length > 0 && (
                <ul className="mt-3 space-y-1 text-xs text-text-secondary">
                  {pkg.benefits.map((b, idx) => (
                    <li key={`${pkg.id}-b-${idx}`}>✓ {b}</li>
                  ))}
                </ul>
              )}

              <div className="mt-auto flex gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => openEdit(pkg)}
                  className="min-h-[44px] flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-semibold text-text-primary hover:bg-background"
                >
                  Ubah
                </button>
                <button
                  type="button"
                  onClick={() => void handleSoftDelete(pkg)}
                  className="min-h-[44px] rounded-lg border border-danger bg-danger-surface px-3 py-2 text-sm font-semibold text-danger-text"
                >
                  Hapus
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
