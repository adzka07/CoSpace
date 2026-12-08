import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { OwnerShell } from "@/components/OwnerShell";
import { OccupancyForecastChart } from "@/components/OccupancyForecastChart";
import { Card } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { StatusBadge } from "@/components/ui/Badge";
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
    { data: wallet },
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
      .select(
        "id, date, start_time, end_time, status, created_by, rooms!inner(name, owner_id, price)"
      )
      .eq("rooms.owner_id", user.id)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("room_occupancy_predictions")
      .select(
        "predict_date, room_id, predicted_bookings, predicted_revenue, model_version"
      )
      .eq("owner_id", user.id)
      .is("room_id", null)
      .gt("predict_date", todayWib)
      .order("predict_date", { ascending: true })
      .limit(7),
    supabase
      .from("owner_wallets")
      .select("available_balance")
      .eq("owner_id", user.id)
      .maybeSingle(),
  ]);

  const totalRooms = roomCount ?? 0;
  const totalOperationalHoursToday = totalRooms * 13;
  const bookedHoursToday = (todayBookings ?? []).reduce((sum, b) => {
    const [sh, sm] = String(b.start_time).split(":").map(Number);
    const [eh, em] = String(b.end_time).split(":").map(Number);
    return sum + Math.max(0, (eh * 60 + (em || 0) - (sh * 60 + (sm || 0))) / 60);
  }, 0);
  const occupancyPct =
    totalOperationalHoursToday > 0
      ? Math.min(
          100,
          Math.round((bookedHoursToday / totalOperationalHoursToday) * 100)
        )
      : 0;

  const monthlyRevenue = (monthPayments ?? []).reduce(
    (sum, p) => sum + Number(p.owner_payout_amount || p.amount || 0),
    0
  );
  const availableBalance = Number(wallet?.available_balance ?? 0);

  return (
    <OwnerShell
      businessName={profile.business_name ?? "Coworking Space Saya"}
      ownerName={profile.full_name}
    >
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Heading halaman (H1 DM Sans 20-22px) */}
        <div>
          <h1 className="font-heading text-[22px] font-bold text-ink">
            Dashboard
          </h1>
          <p className="mt-0.5 text-sm text-text-secondary">
            Ringkasan ruangan milik Anda ·{" "}
            {formatTanggalIndonesia(`${todayWib}T00:00:00+07:00`)}
          </p>
        </div>

        {/* 4 Kartu Statistik (Mockup 5.1) */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Okupansi Hari Ini"
            value={`${occupancyPct}%`}
            trend={`${(todayBookings ?? []).length} booking aktif · ${totalRooms} ruangan`}
            iconBgClass="bg-navy/10 text-navy"
            icon={
              <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="4" y="2" width="16" height="20" rx="2" />
                <path d="M9 22v-4h6v4" />
              </svg>
            }
          />

          <StatCard
            label="Pendapatan Bulan Ini"
            value={formatRupiah(monthlyRevenue)}
            trend="Setelah komisi platform 3%"
            iconBgClass="bg-terracotta/10 text-terracotta"
            icon={
              <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="2" y="5" width="20" height="14" rx="2" />
                <line x1="2" y1="10" x2="22" y2="10" />
              </svg>
            }
          />

          <StatCard
            label="Member Aktif"
            value={String(activeMemberCount ?? 0)}
            trend="Keanggotaan berjalan"
            iconBgClass="bg-teal/10 text-teal"
            icon={
              <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
              </svg>
            }
          />

          <StatCard
            label="Saldo Tersedia"
            value={formatRupiah(availableBalance)}
            trend="Siap dicairkan"
            iconBgClass="bg-success-surface text-success"
            icon={
              <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M22 2L11 13" />
                <path d="M22 2l-7 20-4-9-9-4 20-7z" />
              </svg>
            }
          />
        </div>

        {/* Grafik Proyeksi + Kartu Saldo & Pencairan (Mockup 5.1) */}
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <OccupancyForecastChart
              initialPredictions={
                (predictions as OccupancyPredictionItem[]) ?? []
              }
            />
          </div>

          <Card className="flex flex-col justify-between p-6">
            <div>
              <h2 className="font-heading text-base font-bold text-ink">
                Saldo & Pencairan
              </h2>
              <p className="mt-0.5 text-xs text-text-secondary">
                Setelah dipotong komisi platform 3%
              </p>

              <div className="mt-5 rounded-[16px] bg-gradient-to-br from-terracotta to-terracotta-hover p-5 text-white">
                <p className="text-xs font-medium text-white/85">
                  Saldo tersedia
                </p>
                <p className="font-heading mt-1.5 text-2xl font-bold tracking-tight">
                  {formatRupiah(availableBalance)}
                </p>
                <Link
                  href="/owner/wallet"
                  className="font-heading mt-4 inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] bg-white/20 px-4 py-2 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-white/30"
                >
                  <span>Ajukan Pencairan</span>
                  <span aria-hidden="true">→</span>
                </Link>
              </div>
            </div>

            <p className="mt-4 text-xs text-text-secondary">
              Pencairan diproses ke rekening bank terdaftar milik usaha Anda.
            </p>
          </Card>
        </div>

        {/* Tabel Booking Terbaru (Mockup 5.1) */}
        <Card className="p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-heading text-base font-bold text-ink">
              Booking Terbaru
            </h2>
            <Link
              href="/owner/bookings"
              className="font-heading inline-flex min-h-[40px] items-center rounded-[12px] bg-terracotta px-4 py-2 text-xs font-semibold text-accent-foreground transition hover:bg-terracotta-hover"
            >
              Lihat Kalender Penuh
            </Link>
          </div>

          {(recentBookings ?? []).length === 0 ? (
            <p className="py-6 text-center text-sm text-text-secondary">
              Belum ada booking masuk untuk ruangan Anda.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[580px] text-left text-sm">
                <thead className="border-b border-border text-xs font-semibold text-text-secondary">
                  <tr>
                    <th className="py-3 pr-4">Ruangan</th>
                    <th className="py-3 pr-4">Sumber</th>
                    <th className="py-3 pr-4">Jadwal</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3 text-right">Tarif/Jam</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(recentBookings ?? []).map((b) => {
                    const roomObj = Array.isArray(b.rooms) ? b.rooms[0] : b.rooms;
                    return (
                      <tr key={b.id} className="transition hover:bg-background/70">
                        <td className="py-3.5 pr-4 font-heading font-bold text-ink">
                          {roomObj?.name ?? "Ruangan"}
                        </td>
                        <td className="py-3.5 pr-4 text-text-secondary">
                          {b.created_by === "owner" ? "Walk-in" : "Online"}
                        </td>
                        <td className="py-3.5 pr-4 text-text-secondary">
                          {formatTanggalIndonesia(`${b.date}T00:00:00+07:00`)},{" "}
                          {String(b.start_time).slice(0, 5)}–
                          {String(b.end_time).slice(0, 5)}
                        </td>
                        <td className="py-3.5 pr-4">
                          <StatusBadge status={String(b.status)} />
                        </td>
                        <td className="py-3.5 text-right font-heading font-bold text-ink">
                          {formatRupiah(Number(roomObj?.price ?? 0))}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </OwnerShell>
  );
}
