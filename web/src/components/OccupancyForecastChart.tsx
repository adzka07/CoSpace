"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { formatRupiah } from "@/lib/format";
import { Card } from "@/components/ui/Card";
import type {
  OccupancyPredictionItem,
  PredictOccupancyResponse,
} from "@shared/types/api";

const DAY_NAMES = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

function shortDayLabel(dateStr: string): string {
  const parsed = new Date(`${dateStr}T00:00:00+07:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr.slice(5);
  return DAY_NAMES[parsed.getDay()] ?? dateStr.slice(5);
}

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
      <Card className="p-6">
        <p className="text-sm text-text-secondary">
          Menghitung proyeksi okupansi 7 hari ke depan...
        </p>
      </Card>
    );
  }

  const maxBookings = Math.max(
    1,
    ...predictions.map((p) => Number(p.predicted_bookings))
  );

  return (
    <Card className="flex h-full flex-col justify-between p-6">
      <div>
        <h2 className="font-heading text-base font-bold text-ink">
          Proyeksi Okupansi 7 Hari ke Depan
        </h2>
        <p className="mt-0.5 text-xs text-text-secondary">
          Dihitung otomatis dari data booking (Linear Regression)
        </p>
      </div>

      {predictions.length === 0 ? (
        <p className="my-8 text-sm text-text-secondary">
          Belum ada data proyeksi tersedia.
        </p>
      ) : (
        <div className="mt-6">
          <div className="grid grid-cols-7 items-end gap-2 sm:gap-3">
            {predictions.map((item) => {
              const val = Number(item.predicted_bookings);
              const heightPct = Math.max(
                14,
                Math.round((val / maxBookings) * 100)
              );
              return (
                <div
                  key={item.predict_date}
                  className="flex flex-col items-center gap-2"
                >
                  <div className="flex h-36 w-full items-end">
                    <div
                      className="w-full rounded-t-[10px] bg-gradient-to-b from-teal to-navy transition-all duration-200 hover:opacity-90"
                      style={{ height: `${heightPct}%` }}
                      title={`${item.predict_date}: ${val.toFixed(1)} booking (${formatRupiah(Number(item.predicted_revenue))})`}
                    />
                  </div>
                  <span className="text-xs font-medium text-text-secondary">
                    {shortDayLabel(item.predict_date)}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-text-secondary">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-teal" />
              <span>Perkiraan jumlah booking per hari</span>
            </div>
            <span className="font-heading font-semibold text-terracotta">
              Est.{" "}
              {formatRupiah(
                predictions.reduce(
                  (acc, p) => acc + Number(p.predicted_revenue),
                  0
                )
              )}
            </span>
          </div>
        </div>
      )}
    </Card>
  );
}
