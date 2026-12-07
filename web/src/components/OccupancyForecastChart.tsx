"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { formatRupiah } from "@/lib/format";
import type {
  OccupancyPredictionItem,
  PredictOccupancyResponse,
} from "@shared/types/api";

export function OccupancyForecastChart({
  initialPredictions,
}: {
  initialPredictions: OccupancyPredictionItem[];
}) {
  const [predictions, setPredictions] =
    useState<OccupancyPredictionItem[]>(initialPredictions);
  const [loading, setLoading] = useState(initialPredictions.length === 0);

  useEffect(() => {
    if (initialPredictions.length > 0) return;
    let cancelled = false;

    createClient()
      .functions.invoke<PredictOccupancyResponse>(
        "predict-occupancy?range=weekly",
        { method: "GET" }
      )
      .then(({ data }) => {
        if (cancelled) return;
        if (data?.predictions) {
          setPredictions(data.predictions);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [initialPredictions.length]);

  if (loading) {
    return (
      <div className="rounded-xl border border-border bg-surface p-6">
        <p className="text-sm text-text-secondary">
          Menghitung proyeksi okupansi 7 hari ke depan...
        </p>
      </div>
    );
  }

  const maxBookings = Math.max(
    1,
    ...predictions.map((p) => Number(p.predicted_bookings))
  );

  return (
    <section className="rounded-xl border border-border bg-surface p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-primary">
            Proyeksi Okupansi & Pendapatan (7 Hari ke Depan)
          </h2>
          <p className="text-xs text-text-secondary">
            Dihitung dengan Linear Regression dari histori booking ruangan Anda.
          </p>
        </div>
        <span className="rounded-full bg-info-surface px-2.5 py-0.5 text-xs font-semibold text-info-text">
          Linear Regression
        </span>
      </div>

      {predictions.length === 0 ? (
        <p className="mt-4 text-sm text-text-secondary">
          Belum ada data proyeksi tersedia.
        </p>
      ) : (
        <div className="mt-6 space-y-4">
          {/* Grafik Batang Responsif Berbasis CSS/Tokens */}
          <div className="grid grid-cols-7 items-end gap-2 sm:gap-4">
            {predictions.map((item) => {
              const val = Number(item.predicted_bookings);
              const heightPct = Math.max(8, Math.round((val / maxBookings) * 100));
              const dayLabel = item.predict_date.slice(5); // MM-DD
              return (
                <div
                  key={item.predict_date}
                  className="flex flex-col items-center gap-1.5"
                >
                  <span className="text-[11px] font-bold text-primary">
                    {val.toFixed(1)}
                  </span>
                  <div className="flex h-32 w-full items-end rounded-lg bg-background p-1">
                    <div
                      className="w-full rounded-md bg-secondary transition-all"
                      style={{ height: `${heightPct}%` }}
                      title={`${item.predict_date}: ${val} booking (${formatRupiah(Number(item.predicted_revenue))})`}
                    />
                  </div>
                  <span className="text-[11px] text-text-secondary">
                    {dayLabel}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="grid gap-2 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg bg-background p-3">
              <p className="text-xs text-text-secondary">
                Total Proyeksi Booking (7 Hari)
              </p>
              <p className="mt-1 text-base font-bold text-primary">
                {predictions
                  .reduce((acc, p) => acc + Number(p.predicted_bookings), 0)
                  .toFixed(1)}{" "}
                booking
              </p>
            </div>
            <div className="rounded-lg bg-background p-3">
              <p className="text-xs text-text-secondary">
                Total Proyeksi Pendapatan (7 Hari)
              </p>
              <p className="mt-1 text-base font-bold text-accent">
                {formatRupiah(
                  predictions.reduce(
                    (acc, p) => acc + Number(p.predicted_revenue),
                    0
                  )
                )}
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
