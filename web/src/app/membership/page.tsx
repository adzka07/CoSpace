import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { LogoutButton } from "@/components/LogoutButton";
import {
  MembershipClient,
  type PublicMembershipPackage,
  type UserMembershipItem,
} from "@/components/MembershipClient";

export const instant = false;

export default async function MembershipPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?redirect=/membership");
  }

  const { data: memberships } = await supabase
    .from("memberships")
    .select(
      "*, membership_packages(name, benefits), profiles!memberships_owner_id_fkey(business_name)"
    )
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .order("end_date", { ascending: false });

  const { data: packages } = await supabase
    .from("membership_packages")
    .select("*, profiles!membership_packages_owner_id_fkey(business_name)")
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("price", { ascending: true });

  return (
    <div className="min-h-screen bg-background">
      <header className="bg-navy px-6 py-4 text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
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
              href="/bookings"
              className="text-sm font-medium text-white/80 hover:text-white"
            >
              Booking
            </Link>
          </div>
          <LogoutButton />
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
        <div>
          <h1 className="font-heading text-[22px] font-bold text-ink">
            Membership Saya
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            Beli atau perpanjang paket membership coworking space pilihan Anda.
          </p>
        </div>

        <MembershipClient
          userId={user.id}
          initialMemberships={(memberships as UserMembershipItem[]) ?? []}
          packages={(packages as PublicMembershipPackage[]) ?? []}
        />
      </main>
    </div>
  );
}
