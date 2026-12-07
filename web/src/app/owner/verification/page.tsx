import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { LogoutButton } from "@/components/LogoutButton";
import { OwnerVerificationForm } from "@/components/OwnerVerificationForm";
import type { DocumentType, VerificationStatus } from "@shared/types/api";

export const instant = false;

export default async function OwnerVerificationPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, business_name, login_type, verification_status, verification_notes")
    .eq("id", user.id)
    .single();

  if (!profile || profile.login_type !== "owner") {
    redirect("/");
  }

  if (profile.verification_status === "terverifikasi") {
    redirect("/owner/dashboard");
  }

  const { data: existingDocs } = await supabase
    .from("owner_verification_documents")
    .select("document_type, file_url, uploaded_at")
    .eq("owner_id", user.id);

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-4 sm:p-6">
      <div className="w-full max-w-xl space-y-6 rounded-xl border border-border bg-surface p-6 shadow-sm">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <h1 className="text-xl font-bold text-primary">
              Verifikasi Akun Owner
            </h1>
            <p className="mt-1 text-sm text-text-secondary">
              Halo <strong>{profile.full_name}</strong>. Lengkapi profil usaha dan 3 dokumen verifikasi sebelum menayangkan ruangan.
            </p>
          </div>
          <LogoutButton />
        </div>

        <OwnerVerificationForm
          ownerId={user.id}
          initialBusinessName={profile.business_name ?? ""}
          initialStatus={(profile.verification_status as VerificationStatus) ?? "menunggu"}
          initialNotes={profile.verification_notes}
          existingDocs={
            (existingDocs as Array<{
              document_type: DocumentType;
              file_url: string;
              uploaded_at: string;
            }>) ?? []
          }
        />

        <div className="pt-2">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-text-primary hover:bg-background"
          >
            Kembali ke Beranda
          </Link>
        </div>
      </div>
    </main>
  );
}
