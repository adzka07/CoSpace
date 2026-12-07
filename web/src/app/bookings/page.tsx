import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { LogoutButton } from "@/components/LogoutButton";
import {
  BookingHistoryClient,
  type UserBookingItem,
} from "@/components/BookingHistoryClient";

export const instant = false;

export default async function BookingsHistoryPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?redirect=/bookings");
  }

  const { data: bookings } = await supabase
    .from("bookings")
    .select("*, rooms(name, city, type, price)")
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .order("date", { ascending: false })
    .order("start_time", { ascending: false });

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-surface px-6 py-4">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link href="/" className="text-xl font-bold text-primary">
              CoSpace
            </Link>
            <Link
              href="/rooms"
              className="text-sm font-medium text-text-secondary hover:text-primary"
            >
              Katalog
            </Link>
          </div>
          <LogoutButton />
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
        <div>
          <h1 className="text-2xl font-bold text-primary">Riwayat Booking</h1>
          <p className="mt-1 text-sm text-text-secondary">
            Pantau status reservasi Anda secara real-time atau batalkan minimal 2 jam sebelum mulai.
          </p>
        </div>

        <BookingHistoryClient
          userId={user.id}
          initialBookings={(bookings as UserBookingItem[]) ?? []}
        />
      </main>
    </div>
  );
}
