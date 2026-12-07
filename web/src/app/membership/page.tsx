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
      <header className="border-b border-border bg-surface px-6 py-4">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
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
            <Link
              href="/bookings"
              className="text-sm font-medium text-text-secondary hover:text-primary"
            >
              Booking
            </Link>
          </div>
          <LogoutButton />
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
        <div>
          <h1 className="text-2xl font-bold text-primary">Membership</h1>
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
