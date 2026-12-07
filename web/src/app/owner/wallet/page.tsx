import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { OwnerShell } from "@/components/OwnerShell";
import {
  OwnerWalletClient,
  type WithdrawalRow,
} from "@/components/OwnerWalletClient";

export const instant = false;

export default async function OwnerWalletPage() {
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

  const [{ data: wallet }, { data: withdrawals }] = await Promise.all([
    supabase
      .from("owner_wallets")
      .select("balance")
      .eq("owner_id", user.id)
      .maybeSingle(),
    supabase
      .from("withdrawal_requests")
      .select("*")
      .eq("owner_id", user.id)
      .order("requested_at", { ascending: false }),
  ]);

  return (
    <OwnerShell
      businessName={profile.business_name ?? "Coworking Space Saya"}
      ownerName={profile.full_name}
    >
      <OwnerWalletClient
        initialBalance={Number(wallet?.balance ?? 0)}
        initialRequests={(withdrawals as WithdrawalRow[]) ?? []}
      />
    </OwnerShell>
  );
}
