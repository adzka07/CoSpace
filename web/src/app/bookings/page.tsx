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
      <header className="bg-navy px-6 py-4 text-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <div className="flex items-center gap-5">
            <Link href="/" className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-terracotta" />
              <span className="font-heading text-lg font-bold text-white">
                CoSpace
              </span>
            </Link>
            <Link
              href="/rooms"
              className="text-sm font-medium text-white/80 hover:text-white"
            >
              Katalog
            </Link>
            <Link
              href="/membership"
              className="text-sm font-medium text-white/80 hover:text-white"
            >
              Membership
            </Link>
          </div>
          <LogoutButton />
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
        <div>
          <h1 className="font-heading text-[22px] font-bold text-ink">
            Riwayat Booking
          </h1>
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
