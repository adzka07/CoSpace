import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { OwnerShell } from "@/components/OwnerShell";
import {
  OwnerMembersManager,
  type OwnerMemberRow,
} from "@/components/OwnerMembersManager";

export const instant = false;

export default async function OwnerMembersPage() {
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

  const { data: members } = await supabase
    .from("memberships")
    .select(
      "*, profiles!memberships_user_id_fkey(full_name, phone), membership_packages(name)"
    )
    .eq("owner_id", user.id)
    .is("deleted_at", null)
    .order("end_date", { ascending: false });

  return (
    <OwnerShell
      businessName={profile.business_name ?? "Coworking Space Saya"}
      ownerName={profile.full_name}
    >
      <OwnerMembersManager
        initialMembers={(members as OwnerMemberRow[]) ?? []}
      />
    </OwnerShell>
  );
}
