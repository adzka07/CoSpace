import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { OwnerShell } from "@/components/OwnerShell";
import {
  OwnerBookingsManager,
  type OwnerBookingItem,
} from "@/components/OwnerBookingsManager";
import type { Room } from "@shared/types/api";

export const instant = false;

export default async function OwnerBookingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, business_name, login_type, verification_status")
    .eq("id", user.id)
    .single();

  if (!profile || profile.login_type !== "owner") {
    redirect("/");
  }

  if (profile.verification_status !== "terverifikasi") {
    redirect("/owner/verification");
  }

  const { data: rooms } = await supabase
    .from("rooms")
    .select("*")
    .eq("owner_id", user.id)
    .is("deleted_at", null)
    .order("name", { ascending: true });

  const { data: bookings } = await supabase
    .from("bookings")
    .select(
      "*, rooms!inner(id, name, owner_id), profiles!bookings_user_id_fkey(full_name, phone)"
    )
    .eq("rooms.owner_id", user.id)
    .is("deleted_at", null)
    .order("date", { ascending: false })
    .order("start_time", { ascending: false });

  return (
    <OwnerShell
      businessName={profile.business_name ?? "Coworking Space Saya"}
      ownerName={profile.full_name}
    >
      <OwnerBookingsManager
        ownerId={user.id}
        rooms={(rooms as Room[]) ?? []}
        initialBookings={(bookings as OwnerBookingItem[]) ?? []}
      />
    </OwnerShell>
  );
}
