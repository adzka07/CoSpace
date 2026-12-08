import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { LogoutButton } from "@/components/LogoutButton";
import { RoomCatalog, type CatalogRoom } from "@/components/RoomCatalog";

export const instant = false;

export default async function RoomsCatalogPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: rooms } = await supabase
    .from("rooms")
    .select("*, profiles!rooms_owner_id_fkey(business_name)")
    .is("deleted_at", null)
    .order("price", { ascending: true })
    .range(0, 8);

  const { data: cityRows } = await supabase
    .from("rooms")
    .select("city")
    .is("deleted_at", null);

  const cities = Array.from(
    new Set(((cityRows as Array<{ city: string }>) ?? []).map((r) => r.city))
  ).sort();

  return (
    <div className="min-h-screen bg-background">
      {/* Header Navy konsisten dengan Mockup 3.1 */}
      <header className="bg-navy px-6 pb-12 pt-4 text-white">
        <div className="mx-auto max-w-6xl">
          <div className="flex items-center justify-between gap-4">
            <Link href="/" className="flex items-center gap-2.5">
              <span className="h-3 w-3 rounded-full bg-terracotta" />
              <span className="font-heading text-xl font-bold tracking-tight text-white">
                CoSpace
              </span>
            </Link>
            <div className="flex items-center gap-2.5">
              {user ? (
                <>
                  <Link
                    href="/bookings"
                    className="inline-flex min-h-[40px] items-center rounded-[12px] border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
                  >
                    Riwayat Booking
                  </Link>
                  <Link
                    href="/membership"
                    className="inline-flex min-h-[40px] items-center rounded-[12px] border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
                  >
                    Membership
                  </Link>
                  <LogoutButton />
                </>
              ) : (
                <Link
                  href="/login"
                  className="font-heading inline-flex min-h-[40px] items-center rounded-[12px] bg-terracotta px-4 py-2 text-sm font-semibold text-accent-foreground transition hover:bg-terracotta-hover"
                >
                  Masuk / Daftar
                </Link>
              )}
            </div>
          </div>

          <div className="mt-6">
            <h1 className="font-heading text-2xl font-bold text-white sm:text-[26px]">
              Katalog Ruang Kerja
            </h1>
            <p className="mt-1 text-sm text-white/80">
              Temukan dan pesan ruang kerja dari berbagai coworking space terverifikasi.
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto -mt-7 max-w-6xl space-y-6 px-4 pb-10 sm:px-6">
        <RoomCatalog
          initialRooms={(rooms as CatalogRoom[]) ?? []}
          availableCities={cities}
        />
      </main>
    </div>
  );
}
