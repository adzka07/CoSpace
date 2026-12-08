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
      <header className="bg-navy px-6 py-4 text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="h-3 w-3 rounded-full bg-terracotta" />
            <span className="font-heading text-xl font-bold tracking-tight text-white">
              CoSpace
            </span>
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-medium text-white/80 md:flex">
            <Link href="/rooms" className="transition hover:text-white">
              Katalog Ruangan
            </Link>
            {user && (
              <>
                <Link href="/bookings" className="transition hover:text-white">
                  Riwayat Booking
                </Link>
                <Link href="/membership" className="transition hover:text-white">
                  Membership
                </Link>
              </>
            )}
          </nav>

          <div className="flex items-center gap-3">
            {user && profile ? (
              <>
                <span className="hidden text-sm text-white/85 sm:inline">
                  Halo, <strong className="text-white">{profile.full_name}</strong>
                </span>
                {profile.login_type === "owner" && (
                  <Link
                    href={
                      profile.verification_status === "terverifikasi"
                        ? "/owner/dashboard"
                        : "/owner/verification"
                    }
                    className="font-heading inline-flex min-h-[40px] items-center rounded-[12px] bg-teal px-4 py-2 text-xs font-semibold text-white transition hover:bg-secondary-hover"
                  >
                    Panel Owner
                  </Link>
                )}
                <LogoutButton />
              </>
            ) : (
              <Link
                href="/login"
                className="font-heading inline-flex min-h-[40px] items-center rounded-[12px] bg-terracotta px-4 py-2 text-sm font-semibold text-accent-foreground transition hover:bg-terracotta-hover"
              >
                Masuk / Daftar
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Hero Navy Section */}
      <section className="bg-navy px-6 pb-20 pt-12 text-white">
        <div className="mx-auto max-w-6xl">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1 text-xs font-semibold text-white/90">
              <span className="h-2 w-2 rounded-full bg-terracotta" />
              Marketplace Coworking Space Terverifikasi
            </span>
            <h1 className="font-heading mt-4 text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl">
              Temukan & Pesan Ruang Kerja Ideal Anda dalam Hitungan Menit
            </h1>
            <p className="mt-3 text-base text-white/80">
              Bandingkan Hot Desk, Meeting Room, hingga Private Office dari berbagai coworking space dengan jadwal real-time dan pembayaran aman.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href="/rooms"
                className="font-heading inline-flex min-h-[48px] items-center rounded-[14px] bg-terracotta px-6 py-3 text-sm font-semibold text-accent-foreground shadow-[0_4px_14px_rgba(194,87,26,0.35)] transition hover:bg-terracotta-hover"
              >
                Jelajahi Ruangan →
              </Link>
              {!user && (
                <Link
                  href="/login"
                  className="font-heading inline-flex min-h-[48px] items-center rounded-[14px] border border-white/25 bg-white/10 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/20"
                >
                  Masuk dengan Email / Google
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Overlapping Info Banner & Feature Cards */}
      <section className="mx-auto -mt-10 w-full max-w-6xl flex-1 px-6 pb-12">
        <div className="rounded-[20px] bg-gradient-to-r from-terracotta to-terracotta-hover p-6 text-white shadow-[0_8px_24px_rgba(30,58,95,0.12)]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-heading text-lg font-bold">
                Ruangan terverifikasi, booking aman
              </h2>
              <p className="mt-1 text-sm text-white/90">
                Ketersediaan jam diperbarui real-time, check-in cepat dengan QR Code, dan fleksibel dengan paket Membership.
              </p>
            </div>
            <Link
              href="/rooms"
              className="font-heading inline-flex min-h-[42px] items-center rounded-[12px] bg-white/20 px-4 py-2 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-white/30"
            >
              Lihat Katalog Ruangan
            </Link>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {[
            {
              title: "Hot Desk",
              desc: "Meja kerja fleksibel untuk fokus harian lengkap dengan Wi-Fi cepat.",
              accent: "bg-teal/10 text-teal",
            },
            {
              title: "Meeting Room",
              desc: "Ruang rapat ber-AC dengan layar presentasi untuk diskusi tim & klien.",
              accent: "bg-navy/10 text-navy",
            },
            {
              title: "Private Office",
              desc: "Ruang kerja privat yang tenang untuk tim kecil maupun eksekutif.",
              accent: "bg-terracotta/10 text-terracotta",
            },
          ].map((item) => (
            <Link
              key={item.title}
              href="/rooms"
              className="rounded-[18px] border border-border bg-surface p-5 transition-all duration-150 hover:border-teal/40 hover:shadow-[0_6px_20px_rgba(30,58,95,0.06)]"
            >
              <span
                className={`inline-flex rounded-[10px] px-3 py-1 text-xs font-semibold ${item.accent}`}
              >
                {item.title}
              </span>
              <p className="mt-3 text-sm text-text-secondary">{item.desc}</p>
            </Link>
          ))}
        </div>
      </section>

      <footer className="border-t border-border bg-surface px-6 py-4 text-center text-xs text-text-secondary">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-4">
          <span>© 2026 CoSpace</span>
          <Link href="/privacy" className="hover:text-navy hover:underline">
            Kebijakan Privasi
          </Link>
          <Link href="/terms" className="hover:text-navy hover:underline">
            Syarat & Ketentuan
          </Link>
        </div>
      </footer>
    </main>
  );
}
