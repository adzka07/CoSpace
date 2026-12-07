import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { OwnerShell } from "@/components/OwnerShell";
import { OccupancyForecastChart } from "@/components/OccupancyForecastChart";
import { formatRupiah, formatTanggalIndonesia } from "@/lib/format";
import type { OccupancyPredictionItem } from "@shared/types/api";

export const instant = false;

export default async function OwnerDashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, business_name, login_type, verification_status")
    .eq("id", user.id)
    .single();

  if (!profile || profile.login_type !== "owner") {
    redirect("/");
  }

  if (profile.verification_status !== "terverifikasi") {
    redirect("/owner/verification");
  }

  const todayWib = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
  }).format(new Date());
  const monthStartWib = `${todayWib.slice(0, 7)}-01T00:00:00+07:00`;

  const [
    { count: roomCount },
    { data: todayBookings },
    { count: activeMemberCount },
    { data: monthPayments },
    { data: recentBookings },
    { data: predictions },
  ] = await Promise.all([
    supabase
      .from("rooms")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", user.id)
      .is("deleted_at", null),
    supabase
      .from("bookings")
      .select("id, start_time, end_time, rooms!inner(owner_id)")
      .eq("rooms.owner_id", user.id)
      .eq("date", todayWib)
      .in("status", ["menunggu_bayar", "terkonfirmasi", "berlangsung"])
      .is("deleted_at", null),
    supabase
      .from("memberships")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", user.id)
      .eq("status", "aktif")
      .is("deleted_at", null),
    supabase
      .from("payments")
      .select("amount, owner_payout_amount, updated_at")
      .eq("status", "berhasil")
      .gte("updated_at", monthStartWib)
      .is("deleted_at", null),
    supabase
      .from("bookings")
      .select("id, date, start_time, end_time, status, created_by, rooms!inner(name, owner_id)")
      .eq("rooms.owner_id", user.id)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("room_occupancy_predictions")
      .select("predict_date, room_id, predicted_bookings, predicted_revenue, model_version")
      .eq("owner_id", user.id)
      .is("room_id", null)
      .gt("predict_date", todayWib)
      .order("predict_date", { ascending: true })
      .limit(7),
  ]);

  const totalRooms = roomCount ?? 0;
  const totalOperationalHoursToday = totalRooms * 13; // 08:00 - 21:00 (13 jam)
  const bookedHoursToday = (todayBookings ?? []).reduce((sum, b) => {
    const [sh, sm] = String(b.start_time).split(":").map(Number);
    const [eh, em] = String(b.end_time).split(":").map(Number);
    return sum + Math.max(0, (eh * 60 + (em || 0) - (sh * 60 + (sm || 0))) / 60);
  }, 0);
  const occupancyPct =
    totalOperationalHoursToday > 0
      ? Math.min(100, Math.round((bookedHoursToday / totalOperationalHoursToday) * 100))
      : 0;

  const monthlyRevenue = (monthPayments ?? []).reduce(
    (sum, p) => sum + Number(p.owner_payout_amount || p.amount || 0),
    0
  );

  return (
    <OwnerShell
      businessName={profile.business_name ?? "Coworking Space Saya"}
      ownerName={profile.full_name}
    >
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Ringkasan KPI */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-border bg-surface p-5 shadow-sm">
            <p className="text-xs font-medium text-text-secondary">
              Okupansi Hari Ini
            </p>
            <p className="mt-2 text-2xl font-bold text-primary">
              {occupancyPct}%
            </p>
            <p className="mt-1 text-xs text-text-secondary">
              {(todayBookings ?? []).length} booking aktif hari ini
            </p>
          </div>

          <div className="rounded-xl border border-border bg-surface p-5 shadow-sm">
            <p className="text-xs font-medium text-text-secondary">
              Pendapatan Bersih Bulan Ini
            </p>
            <p className="mt-2 text-2xl font-bold text-accent">
              {formatRupiah(monthlyRevenue)}
            </p>
            <p className="mt-1 text-xs text-text-secondary">
              Setelah komisi platform 3%
            </p>
          </div>

          <div className="rounded-xl border border-border bg-surface p-5 shadow-sm">
            <p className="text-xs font-medium text-text-secondary">
              Member Aktif
            </p>
            <p className="mt-2 text-2xl font-bold text-secondary">
              {activeMemberCount ?? 0}
            </p>
            <p className="mt-1 text-xs text-text-secondary">
              Keanggotaan berjalan
            </p>
          </div>

          <div className="rounded-xl border border-border bg-surface p-5 shadow-sm">
            <p className="text-xs font-medium text-text-secondary">
              Ruangan Aktif
            </p>
            <p className="mt-2 text-2xl font-bold text-primary">
              {totalRooms}
            </p>
            <p className="mt-1 text-xs text-text-secondary">
              Tayang di katalog CoSpace
            </p>
          </div>
        </div>

        {/* Grafik Proyeksi Linear Regression */}
        <OccupancyForecastChart
          initialPredictions={(predictions as OccupancyPredictionItem[]) ?? []}
        />

        {/* Tabel Booking Terbaru */}
        <section className="rounded-xl border border-border bg-surface p-6 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold text-primary">Booking Terbaru</h2>
            <Link
              href="/owner/bookings"
              className="inline-flex min-h-[44px] items-center rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover"
            >
              Lihat Kalender Penuh
            </Link>
          </div>

          {(recentBookings ?? []).length === 0 ? (
            <p className="text-sm text-text-secondary">
              Belum ada booking masuk untuk ruangan Anda.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="border-b border-border text-xs uppercase text-text-secondary">
                  <tr>
                    <th className="py-2 pr-4">Ruangan</th>
                    <th className="py-2 pr-4">Tanggal</th>
                    <th className="py-2 pr-4">Jam</th>
                    <th className="py-2 pr-4">Sumber</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(recentBookings ?? []).map((b) => {
                    const roomObj = Array.isArray(b.rooms) ? b.rooms[0] : b.rooms;
                    return (
                      <tr key={b.id}>
                        <td className="py-2.5 pr-4 font-semibold text-primary">
                          {roomObj?.name ?? "Ruangan"}
                        </td>
                        <td className="py-2.5 pr-4 text-text-secondary">
                          {formatTanggalIndonesia(`${b.date}T00:00:00+07:00`)}
                        </td>
                        <td className="py-2.5 pr-4 text-text-secondary">
                          {String(b.start_time).slice(0, 5)}–
                          {String(b.end_time).slice(0, 5)}
                        </td>
                        <td className="py-2.5 pr-4 text-xs text-text-secondary">
                          {b.created_by === "owner" ? "Walk-in" : "Online"}
                        </td>
                        <td className="py-2.5 text-xs font-semibold text-text-primary">
                          {b.status}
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
    </OwnerShell>
  );
}
