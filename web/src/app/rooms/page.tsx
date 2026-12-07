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
      <header className="border-b border-border bg-surface px-6 py-4">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <Link href="/" className="text-xl font-bold text-primary">
            CoSpace
          </Link>
          <div className="flex items-center gap-3">
            {user ? (
              <>
                <Link
                  href="/bookings"
                  className="inline-flex min-h-[44px] items-center rounded-lg border border-border bg-surface px-4 py-2 text-sm font-semibold text-primary hover:bg-background"
                >
                  Riwayat Booking
                </Link>
                <Link
                  href="/membership"
                  className="inline-flex min-h-[44px] items-center rounded-lg border border-border bg-surface px-4 py-2 text-sm font-semibold text-secondary hover:bg-background"
                >
                  Membership
                </Link>
                <LogoutButton />
              </>
            ) : (
              <Link
                href="/login"
                className="inline-flex min-h-[44px] items-center rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
              >
                Masuk / Daftar
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
        <div>
          <h1 className="text-2xl font-bold text-primary">
            Katalog Ruang Kerja
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            Temukan dan pesan ruang kerja dari berbagai coworking space terverifikasi.
          </p>
        </div>

        <RoomCatalog
          initialRooms={(rooms as CatalogRoom[]) ?? []}
          availableCities={cities}
        />
      </main>
    </div>
  );
}
