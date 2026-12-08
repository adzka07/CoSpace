"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { formatRupiah, formatTanggalIndonesia } from "@/lib/format";
import type {
  ApiErrorResponse,
  RequestWithdrawalResponse,
  WithdrawalStatus,
} from "@shared/types/api";

export interface WithdrawalRow {
  id: string;
  amount: number;
  bank_name: string;
  bank_account_number: string;
  bank_account_holder: string;
  status: WithdrawalStatus;
  requested_at: string;
  processed_at: string | null;
  notes: string | null;
}

const WITHDRAWAL_BADGE: Record<
  WithdrawalStatus,
  { label: string; badgeClass: string }
> = {
  diajukan: {
    label: "⏳ Diajukan",
    badgeClass: "bg-warning-surface text-warning-text",
  },
  diproses: {
    label: "● Diproses",
    badgeClass: "bg-info-surface text-info-text",
  },
  selesai: {
    label: "✓ Selesai",
    badgeClass: "bg-success-surface text-success-text",
  },
  ditolak: {
    label: "✕ Ditolak",
    badgeClass: "bg-danger-surface text-danger-text",
  },
};

export function OwnerWalletClient({
  initialBalance,
  initialRequests,
}: {
  initialBalance: number;
  initialRequests: WithdrawalRow[];
}) {
  const [balance, setBalance] = useState<number>(initialBalance);
  const [requests, setRequests] = useState<WithdrawalRow[]>(initialRequests);

  const [amount, setAmount] = useState("");
  const [bankName, setBankName] = useState("BCA");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountHolder, setAccountHolder] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const parsedAmount = Number.parseFloat(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setErrorMsg("Nominal pencairan harus lebih dari Rp 0.");
      return;
    }
    if (parsedAmount > balance) {
      setErrorMsg("Saldo tidak mencukupi.");
      return;
    }
    if (!bankName.trim() || !accountNumber.trim() || !accountHolder.trim()) {
      setErrorMsg("Data rekening bank wajib diisi lengkap.");
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const { data, error } =
        await supabase.functions.invoke<RequestWithdrawalResponse>(
          "request-withdrawal",
          {
            body: {
              amount: parsedAmount,
              bank_name: bankName.trim(),
              bank_account_number: accountNumber.trim(),
              bank_account_holder: accountHolder.trim(),
            },
          }
        );

      if (error) {
        let msg = "Gagal mengajukan pencairan saldo.";
        try {
          const parsed = (await error.context?.json()) as ApiErrorResponse;
          if (parsed?.error) msg = parsed.error;
        } catch {
          if (error.message) msg = error.message;
        }
        setErrorMsg(msg);
        return;
      }

      if (data) {
        setBalance(Number(data.remaining_balance));
        const newRow: WithdrawalRow = {
          id: data.withdrawal_id,
          amount: parsedAmount,
          bank_name: bankName.trim(),
          bank_account_number: accountNumber.trim(),
          bank_account_holder: accountHolder.trim(),
          status: data.status,
          requested_at: new Date().toISOString(),
          processed_at: null,
          notes: null,
        };
        setRequests((prev) => [newRow, ...prev]);
        setAmount("");
        setSuccessMsg(
          `Permintaan pencairan ${formatRupiah(parsedAmount)} berhasil diajukan.`
        );
      }
    } catch {
      setErrorMsg("Gangguan jaringan saat mengajukan pencairan.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="font-heading text-[22px] font-bold text-ink">
          Saldo & Pencairan Dana
        </h1>
        <p className="mt-0.5 text-sm text-text-secondary">
          Saldo bertambah otomatis (97%) setiap kali booking atau membership dibayar lunas.
        </p>
      </div>

      {/* Kartu Saldo (Pola Gradient Terracotta 5.1) */}
      <section className="rounded-[20px] bg-gradient-to-br from-terracotta to-terracotta-hover p-6 text-white">
        <p className="text-xs font-semibold uppercase tracking-wide text-white/85">
          Saldo Tersedia
        </p>
        <p className="font-heading mt-2 text-3xl font-bold tracking-tight">
          {formatRupiah(balance)}
        </p>
        <p className="mt-1.5 text-xs text-white/85">
          Setelah dipotong komisi platform 3% · Pencairan diproses ke rekening bank terdaftar.
        </p>
      </section>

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

      {/* Form Ajukan Pencairan (Pola Kartu Putih 3.3) */}
      <section className="rounded-[18px] border border-border bg-surface p-6">
        <h2 className="font-heading mb-4 text-base font-bold text-ink">
          Ajukan Pencairan Saldo
        </h2>
        <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="wd-amount"
              className="mb-1 block text-xs font-medium text-text-primary"
            >
              Nominal Pencairan (Rp)
            </label>
            <input
              id="wd-amount"
              type="number"
              min={10000}
              step="1000"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="500000"
              className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary"
            />
          </div>

          <div>
            <label
              htmlFor="wd-bank"
              className="mb-1 block text-xs font-medium text-text-primary"
            >
              Nama Bank
            </label>
            <input
              id="wd-bank"
              type="text"
              required
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              placeholder="BCA / Mandiri / BNI / BRI"
              className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary"
            />
          </div>

          <div>
            <label
              htmlFor="wd-account-number"
              className="mb-1 block text-xs font-medium text-text-primary"
            >
              Nomor Rekening
            </label>
            <input
              id="wd-account-number"
              type="text"
              required
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              placeholder="1234567890"
              className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary"
            />
          </div>

          <div>
            <label
              htmlFor="wd-account-holder"
              className="mb-1 block text-xs font-medium text-text-primary"
            >
              Nama Pemilik Rekening
            </label>
            <input
              id="wd-account-holder"
              type="text"
              required
              value={accountHolder}
              onChange={(e) => setAccountHolder(e.target.value)}
              placeholder="Budi Santoso"
              className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary"
            />
          </div>

          <div className="flex justify-end sm:col-span-2">
            <button
              type="submit"
              disabled={submitting || balance <= 0}
              className="font-heading min-h-[44px] rounded-[12px] bg-terracotta px-6 py-2 text-sm font-semibold text-accent-foreground shadow-[0_2px_8px_rgba(194,87,26,0.22)] transition hover:bg-terracotta-hover disabled:opacity-60"
            >
              {submitting ? "Mengajukan..." : "Ajukan Pencairan"}
            </button>
          </div>
        </form>
      </section>

      {/* Riwayat Pencairan */}
      <section className="space-y-3">
        <h2 className="font-heading text-base font-bold text-ink">
          Riwayat Permintaan Pencairan
        </h2>
        {requests.length === 0 ? (
          <div className="rounded-[18px] border border-dashed border-border bg-surface p-8 text-center text-sm text-text-secondary">
            Belum ada riwayat permintaan pencairan dana.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-[18px] border border-border bg-surface">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-border bg-background text-xs uppercase text-text-secondary">
                <tr>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Rekening</th>
                  <th className="px-4 py-3">Nominal</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {requests.map((req) => {
                  const meta = WITHDRAWAL_BADGE[req.status];
                  return (
                    <tr key={req.id}>
                      <td className="px-4 py-3 text-text-secondary">
                        {formatTanggalIndonesia(req.requested_at)}
                      </td>
                      <td className="px-4 py-3 text-text-primary">
                        {req.bank_name} • {req.bank_account_number} ({req.bank_account_holder})
                      </td>
                      <td className="px-4 py-3 font-semibold text-accent">
                        {formatRupiah(Number(req.amount))}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-text-secondary">
                        {req.notes ?? "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
