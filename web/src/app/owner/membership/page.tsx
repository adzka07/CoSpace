import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { OwnerShell } from "@/components/OwnerShell";
import { OwnerPackagesManager } from "@/components/OwnerPackagesManager";
import type { MembershipPackage } from "@shared/types/api";

export const instant = false;

export default async function OwnerMembershipPackagesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, business_name, login_type, verification_status")
    .eq("id", user.id)
    .single();

  if (!profile || profile.login_type !== "owner") redirect("/");
  if (profile.verification_status !== "terverifikasi") {
    redirect("/owner/verification");
  }

  const { data: packages } = await supabase
    .from("membership_packages")
    .select("*")
    .eq("owner_id", user.id)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  return (
    <OwnerShell
      businessName={profile.business_name ?? "Coworking Space Saya"}
      ownerName={profile.full_name}
    >
      <OwnerPackagesManager
        ownerId={user.id}
        initialPackages={(packages as MembershipPackage[]) ?? []}
      />
    </OwnerShell>
  );
}
