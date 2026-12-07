import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { OwnerShell } from "@/components/OwnerShell";
import {
  OwnerReportsClient,
  type OwnerReportRow,
} from "@/components/OwnerReportsClient";

export const instant = false;

export default async function OwnerReportsPage() {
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

  // RLS payments_select_own_owner otomatis membatasi hanya transaksi milik Owner ini
  const { data: payments } = await supabase
    .from("payments")
    .select(
      "id, invoice_no, reference_type, method, amount, platform_fee, owner_payout_amount, status, updated_at"
    )
    .is("deleted_at", null)
    .order("updated_at", { ascending: false });

  return (
    <OwnerShell
      businessName={profile.business_name ?? "Coworking Space Saya"}
      ownerName={profile.full_name}
    >
      <OwnerReportsClient rows={(payments as OwnerReportRow[]) ?? []} />
    </OwnerShell>
  );
}
