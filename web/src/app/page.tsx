import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { LogoutButton } from "@/components/LogoutButton";

export const instant = false;

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let profile: {
    full_name: string;
    login_type: string;
    verification_status: string | null;
  } | null = null;

  if (user) {
    const { data } = await supabase
      .from("profiles")
      .select("full_name, login_type, verification_status")
      .eq("id", user.id)
      .single();
    profile = data;
  }

  return (
    <main className="flex min-h-screen flex-col bg-background">
      <header className="border-b border-border bg-surface px-6 py-4">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <span className="text-xl font-bold text-primary">CoSpace</span>
          <div className="flex items-center gap-3">
            {user && profile ? (
              <>
                <span className="hidden text-sm text-text-secondary sm:inline">
                  {profile.full_name} ({profile.login_type})
                </span>
                {profile.login_type === "owner" && (
                  <Link
                    href={
                      profile.verification_status === "terverifikasi"
                        ? "/owner/dashboard"
                        : "/owner/verification"
                    }
                    className="inline-flex min-h-[44px] items-center rounded-lg bg-secondary px-4 py-2 text-sm font-semibold text-secondary-foreground hover:bg-secondary-hover"
                  >
                    Panel Owner
                  </Link>
                )}
                <LogoutButton />
              </>
            ) : (
              <Link
                href="/login"
                className="inline-flex min-h-[44px] items-center rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
              >
                Masuk / Daftar
              </Link>
            )}
          </div>
        </div>
      </header>

      <section className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center p-6 text-center">
        <h1 className="text-3xl font-bold text-primary sm:text-4xl">
          Temukan Ruang Kerja Ideal Anda
        </h1>
        <p className="mt-3 max-w-xl text-base text-text-secondary">
          Platform pemesanan ruang kerja, manajemen keanggotaan, dan pengelolaan coworking space terintegrasi.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/rooms"
            className="inline-flex min-h-[44px] items-center rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
          >
            Jelajahi Ruangan
          </Link>
          {!user && (
            <Link
              href="/login"
              className="inline-flex min-h-[44px] items-center rounded-lg bg-accent px-6 py-3 text-sm font-semibold text-accent-foreground hover:bg-accent-hover"
            >
              Masuk / Daftar (OTP)
            </Link>
          )}
        </div>
      </section>

      <footer className="border-t border-border bg-surface px-6 py-4 text-center text-xs text-text-secondary">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-4">
          <span>© 2026 CoSpace</span>
          <Link href="/privacy" className="hover:text-primary hover:underline">
            Kebijakan Privasi
          </Link>
          <Link href="/terms" className="hover:text-primary hover:underline">
            Syarat & Ketentuan
          </Link>
        </div>
      </footer>
    </main>
  );
}
