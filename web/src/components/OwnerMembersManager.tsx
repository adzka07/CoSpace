"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { formatTanggalIndonesia } from "@/lib/format";
import type { Membership, MembershipStatus } from "@shared/types/api";

export interface OwnerMemberRow extends Membership {
  profiles?: { full_name: string; phone: string | null } | null;
  membership_packages?: { name: string } | null;
}

export function OwnerMembersManager({
  initialMembers,
}: {
  initialMembers: OwnerMemberRow[];
}) {
  const [members, setMembers] = useState<OwnerMemberRow[]>(initialMembers);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"semua" | MembershipStatus>("semua");
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function toggleStatus(member: OwnerMemberRow) {
    const nextStatus: MembershipStatus =
      member.status === "aktif" ? "kedaluwarsa" : "aktif";
    setUpdatingId(member.id);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("memberships")
        .update({ status: nextStatus })
        .eq("id", member.id);

      if (error) throw new Error(error.message);

      setMembers((prev) =>
        prev.map((m) => (m.id === member.id ? { ...m, status: nextStatus } : m))
      );
      setSuccessMsg(
        `Status member ${member.profiles?.full_name ?? ""} diubah menjadi ${nextStatus}.`
      );
    } catch {
      setErrorMsg("Gagal memperbarui status member.");
    } finally {
      setUpdatingId(null);
    }
  }

  const filtered = members.filter((m) => {
    if (statusFilter !== "semua" && m.status !== statusFilter) return false;
    if (search.trim()) {
      const name = (m.profiles?.full_name ?? "").toLowerCase();
      if (!name.includes(search.trim().toLowerCase())) return false;
    }
    return true;
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h2 className="text-xl font-bold text-primary">Kelola Data Member</h2>
        <p className="text-sm text-text-secondary">
          Lihat, verifikasi, atau nonaktifkan keanggotaan member coworking space Anda.
        </p>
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

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-4">
        <input
          type="search"
          aria-label="Cari nama member"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama member..."
          className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary sm:max-w-xs"
        />
        <div className="flex gap-2">
          {(["semua", "aktif", "kedaluwarsa"] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`min-h-[44px] rounded-lg border px-3 py-2 text-xs font-semibold capitalize ${
                statusFilter === key
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-surface text-text-primary"
              }`}
            >
              {key}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface p-10 text-center">
          <p className="text-base font-semibold text-text-primary">
            Belum ada data member
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface shadow-sm">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-border bg-background text-xs uppercase text-text-secondary">
              <tr>
                <th className="px-4 py-3">Nama Member</th>
                <th className="px-4 py-3">No. HP</th>
                <th className="px-4 py-3">Paket</th>
                <th className="px-4 py-3">Berlaku Hingga</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((m) => {
                const isActive = m.status === "aktif";
                return (
                  <tr key={m.id}>
                    <td className="px-4 py-3 font-semibold text-primary">
                      {m.profiles?.full_name ?? "Member"}
                    </td>
                    <td className="px-4 py-3 text-text-secondary">
                      {m.profiles?.phone ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-text-primary">
                      {m.membership_packages?.name ?? "Paket"}
                    </td>
                    <td className="px-4 py-3 text-text-secondary">
                      {formatTanggalIndonesia(`${m.end_date}T00:00:00+07:00`)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          isActive
                            ? "bg-success-surface text-success-text"
                            : "bg-danger-surface text-danger-text"
                        }`}
                      >
                        {isActive ? "✓ Aktif" : "✕ Nonaktif"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        disabled={updatingId === m.id}
                        onClick={() => void toggleStatus(m)}
                        className={`min-h-[38px] rounded-lg border px-3 py-1 text-xs font-semibold ${
                          isActive
                            ? "border-danger bg-danger-surface text-danger-text"
                            : "border-success bg-success-surface text-success-text"
                        }`}
                      >
                        {updatingId === m.id
                          ? "Memproses..."
                          : isActive
                            ? "Blokir / Nonaktifkan"
                            : "Aktifkan"}
                      </button>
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
