"use client";

import { useState } from "react";
import { formatRupiah, formatTanggalIndonesia } from "@/lib/format";

export interface OwnerReportRow {
  id: string;
  invoice_no: string;
  reference_type: "booking" | "membership";
  method: string;
  amount: number;
  platform_fee: number;
  owner_payout_amount: number;
  status: string;
  updated_at: string;
}

export function OwnerReportsClient({
  rows,
}: {
  rows: OwnerReportRow[];
}) {
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const filtered = rows.filter((r) => {
    const datePart = r.updated_at.slice(0, 10);
    if (startDate && datePart < startDate) return false;
    if (endDate && datePart > endDate) return false;
    return true;
  });

  const totalGross = filtered
    .filter((r) => r.status === "berhasil")
    .reduce((sum, r) => sum + Number(r.amount), 0);
  const totalFee = filtered
    .filter((r) => r.status === "berhasil")
    .reduce((sum, r) => sum + Number(r.platform_fee), 0);
  const totalNet = filtered
    .filter((r) => r.status === "berhasil")
    .reduce((sum, r) => sum + Number(r.owner_payout_amount), 0);

  function exportCsv() {
    const headers = [
      "Invoice",
      "Tipe",
      "Metode",
      "Status",
      "Jumlah Bayar (Rp)",
      "Komisi Platform 3% (Rp)",
      "Pendapatan Bersih Owner (Rp)",
      "Tanggal Update",
    ];
    const lines = filtered.map((r) =>
      [
        r.invoice_no,
        r.reference_type,
        r.method,
        r.status,
        r.amount,
        r.platform_fee,
        r.owner_payout_amount,
        r.updated_at,
      ]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(",")
    );

    const csvContent = `\uFEFF${[headers.join(","), ...lines].join("\n")}`;
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `laporan-cospace-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-[22px] font-bold text-ink">
            Laporan Transaksi & Ekspor CSV
          </h1>
          <p className="mt-0.5 text-sm text-text-secondary">
            Ringkasan pendapatan booking dan membership khusus milik Anda.
          </p>
        </div>

        <button
          type="button"
          onClick={exportCsv}
          disabled={filtered.length === 0}
          className="font-heading min-h-[44px] rounded-[12px] bg-terracotta px-5 py-2 text-sm font-semibold text-accent-foreground shadow-[0_2px_8px_rgba(194,87,26,0.22)] transition hover:bg-terracotta-hover disabled:opacity-60"
        >
          Unduh Laporan CSV
        </button>
      </div>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-[18px] border border-border bg-surface p-5">
          <p className="text-xs font-medium text-text-secondary">Total Kotor (Lunas)</p>
          <p className="font-heading mt-2 text-2xl font-bold text-ink">
            {formatRupiah(totalGross)}
          </p>
        </div>
        <div className="rounded-[18px] border border-border bg-surface p-5">
          <p className="text-xs font-medium text-text-secondary">Komisi Platform (3%)</p>
          <p className="font-heading mt-2 text-2xl font-bold text-text-secondary">
            {formatRupiah(totalFee)}
          </p>
        </div>
        <div className="rounded-[18px] border border-border bg-surface p-5">
          <p className="text-xs font-medium text-text-secondary">Pendapatan Bersih Owner</p>
          <p className="font-heading mt-2 text-2xl font-bold text-terracotta">
            {formatRupiah(totalNet)}
          </p>
        </div>
      </section>

      <section className="flex flex-wrap items-end gap-3 rounded-[18px] border border-border bg-surface p-4">
        <div>
          <label
            htmlFor="report-start"
            className="mb-1 block text-xs font-medium text-text-secondary"
          >
            Dari Tanggal
          </label>
          <input
            id="report-start"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="min-h-[44px] rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary"
          />
        </div>
        <div>
          <label
            htmlFor="report-end"
            className="mb-1 block text-xs font-medium text-text-secondary"
          >
            Sampai Tanggal
          </label>
          <input
            id="report-end"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="min-h-[44px] rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setStartDate("");
            setEndDate("");
          }}
          className="min-h-[44px] rounded-lg border border-border bg-surface px-4 py-2 text-sm text-text-secondary hover:bg-background"
        >
          Reset
        </button>
      </section>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface p-10 text-center">
          <p className="text-base font-semibold text-text-primary">
            Belum ada data transaksi pada rentang ini
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface shadow-sm">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="border-b border-border bg-background text-xs uppercase text-text-secondary">
              <tr>
                <th className="px-4 py-3">Invoice</th>
                <th className="px-4 py-3">Tipe</th>
                <th className="px-4 py-3">Metode</th>
                <th className="px-4 py-3">Jumlah</th>
                <th className="px-4 py-3">Komisi (3%)</th>
                <th className="px-4 py-3">Bersih Owner</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Tanggal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-primary">
                    {r.invoice_no}
                  </td>
                  <td className="px-4 py-3 capitalize text-text-primary">
                    {r.reference_type}
                  </td>
                  <td className="px-4 py-3 uppercase text-text-secondary">
                    {r.method}
                  </td>
                  <td className="px-4 py-3 text-text-primary">
                    {formatRupiah(Number(r.amount))}
                  </td>
                  <td className="px-4 py-3 text-text-secondary">
                    {formatRupiah(Number(r.platform_fee))}
                  </td>
                  <td className="px-4 py-3 font-semibold text-accent">
                    {formatRupiah(Number(r.owner_payout_amount))}
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold">
                    {r.status}
                  </td>
                  <td className="px-4 py-3 text-xs text-text-secondary">
                    {formatTanggalIndonesia(r.updated_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
