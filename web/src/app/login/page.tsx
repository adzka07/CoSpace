"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { LoginType } from "@shared/types/api";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [step, setStep] = useState<"email" | "otp">("email");
  const [loginType, setLoginType] = useState<LoginType>("pengguna");
  const [isNewUser, setIsNewUser] = useState(false);

  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [otp, setOtp] = useState("");

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const oauthError =
    searchParams.get("error") === "oauth_failed"
      ? "Login dengan Google gagal atau dibatalkan. Silakan coba lagi."
      : null;
  const displayedError = errorMsg ?? oauthError;

  async function handleGoogleLogin() {
    setErrorMsg(null);
    setInfoMsg(null);
    setGoogleLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) {
        setErrorMsg(error.message);
        setGoogleLoading(false);
      }
    } catch {
      setErrorMsg("Gagal memulai login dengan Google. Periksa koneksi Anda.");
      setGoogleLoading(false);
    }
  }

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMsg("Email wajib diisi.");
      return;
    }
    if (isNewUser && !fullName.trim()) {
      setErrorMsg("Nama lengkap wajib diisi untuk pendaftaran baru.");
      return;
    }
    if (isNewUser && loginType === "owner" && !businessName.trim()) {
      setErrorMsg("Nama usaha coworking space wajib diisi untuk Owner.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const metadata: Record<string, string> = {
        login_type: loginType,
      };
      if (fullName.trim()) metadata.full_name = fullName.trim();
      if (phone.trim()) metadata.phone = phone.trim();
      if (loginType === "owner" && businessName.trim()) {
        metadata.business_name = businessName.trim();
      }

      const { error } = await supabase.auth.signInWithOtp({
        email: trimmedEmail,
        options: {
          shouldCreateUser: true,
          data: metadata,
        },
      });

      if (error) {
        setErrorMsg(error.message);
        return;
      }

      setInfoMsg(`Kode OTP 6 digit telah dikirim ke ${trimmedEmail}.`);
      setStep("otp");
    } catch {
      setErrorMsg("Gagal mengirim kode OTP. Periksa koneksi Anda.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedOtp = otp.trim();
    if (trimmedOtp.length < 6) {
      setErrorMsg("Masukkan kode OTP 6 digit.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: trimmedOtp,
        type: "email",
      });

      if (error || !data.user) {
        setErrorMsg(
          error?.message ?? "Kode OTP tidak valid atau sudah kedaluwarsa."
        );
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("login_type, verification_status")
        .eq("id", data.user.id)
        .single();

      if (profile?.login_type === "owner") {
        if (profile.verification_status === "terverifikasi") {
          router.push("/owner/dashboard");
        } else {
          router.push("/owner/verification");
        }
      } else {
        router.push("/");
      }
      router.refresh();
    } catch {
      setErrorMsg("Gagal memverifikasi OTP. Silakan coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-background">
      {/* Latar arsitektural halus (Stitch Editorial Two-Column Card) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div className="absolute -left-40 -top-40 h-[34rem] w-[34rem] rounded-full bg-navy/5 blur-3xl" />
        <div className="absolute -bottom-40 -right-32 h-[30rem] w-[30rem] rounded-full bg-terracotta/10 blur-3xl" />
        <div
          className="absolute inset-0 opacity-40"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(30,58,95,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(30,58,95,0.04) 1px, transparent 1px)",
            backgroundSize: "56px 56px",
          }}
        />
      </div>

      {/* Top Header Minimalis */}
      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-6 sm:px-6 lg:px-0">
        <Link
          href="/"
          className="inline-flex items-center gap-2 font-heading text-2xl font-bold tracking-tight text-navy"
        >
          <span>CoSpace</span>
          <span className="mt-1 h-2.5 w-2.5 rounded-full bg-terracotta" />
        </Link>
        <Link
          href="/rooms"
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[12px] border border-border bg-surface/80 px-3.5 py-2 text-xs font-semibold text-text-secondary backdrop-blur-sm transition hover:border-navy/30 hover:text-navy sm:text-sm"
        >
          <svg
            aria-hidden="true"
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m12 19-7-7 7-7" />
            <path d="M19 12H5" />
          </svg>
          <span>Kembali ke Katalog</span>
        </Link>
      </header>

      {/* Kartu Editorial Dua Kolom (Stitch Variant 2) */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-2 sm:px-6 lg:px-0">
        <div className="grid w-full max-w-5xl grid-cols-1 overflow-hidden rounded-[22px] border border-border bg-surface shadow-[0_20px_50px_rgba(30,58,95,0.10)] lg:grid-cols-12">
          {/* Kolom Kiri: Panel Editorial Deep Navy */}
          <aside className="relative flex flex-col justify-between overflow-hidden bg-navy p-8 text-white sm:p-10 lg:col-span-6">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden"
            >
              <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/5 blur-3xl" />
              <div className="absolute -bottom-28 -left-20 h-72 w-72 rounded-full bg-terracotta/20 blur-3xl" />
              <div
                className="absolute inset-0 opacity-15"
                style={{
                  backgroundImage:
                    "linear-gradient(to right, rgba(255,255,255,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.12) 1px, transparent 1px)",
                  backgroundSize: "48px 48px",
                }}
              />
            </div>

            <div className="relative z-10 my-auto py-1">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-xs font-medium text-white/90">
                <span className="h-1.5 w-1.5 rounded-full bg-terracotta" />
                <span>Platform Coworking &amp; Manajemen Ruang</span>
              </div>

              <h1 className="font-heading mb-3.5 text-2xl font-bold leading-tight tracking-tight text-white sm:text-3xl">
                Ruang Kerja Fleksibel, Reservasi Instan.
              </h1>

              <p className="mb-7 text-sm leading-relaxed text-white/80">
                Temukan dan pesan meja kerja atau ruang rapat dengan
                ketersediaan slot real-time, pembayaran Midtrans yang aman,
                serta check-in cepat menggunakan QR code.
              </p>

              <div className="space-y-3">
                <div className="flex items-start gap-3.5 rounded-[14px] border border-white/10 bg-white/5 p-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-white/10 text-terracotta">
                    <svg
                      aria-hidden="true"
                      className="h-5 w-5"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="3" y="4" width="18" height="18" rx="2" />
                      <path d="M16 2v4" />
                      <path d="M8 2v4" />
                      <path d="M3 10h18" />
                      <path d="m9 16 2 2 4-4" />
                    </svg>
                  </div>
                  <div>
                    <h2 className="font-heading text-sm font-bold text-white">
                      Ketersediaan Real-Time
                    </h2>
                    <p className="mt-0.5 text-xs text-white/75">
                      Sinkronisasi jadwal otomatis untuk mencegah double-booking.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5 rounded-[14px] border border-white/10 bg-white/5 p-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-white/10 text-terracotta">
                    <svg
                      aria-hidden="true"
                      className="h-5 w-5"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="3" y="3" width="7" height="7" rx="1" />
                      <rect x="14" y="3" width="7" height="7" rx="1" />
                      <rect x="3" y="14" width="7" height="7" rx="1" />
                      <path d="M14 14h3v3h-3z" />
                      <path d="M20 14v3h-3" />
                      <path d="M14 20h6" />
                    </svg>
                  </div>
                  <div>
                    <h2 className="font-heading text-sm font-bold text-white">
                      Check-in QR &amp; Membership Digital
                    </h2>
                    <p className="mt-0.5 text-xs text-white/75">
                      Akses masuk praktis cukup pindai QR booking atau kartu
                      member di lokasi.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5 rounded-[14px] border border-white/10 bg-white/5 p-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-white/10 text-terracotta">
                    <svg
                      aria-hidden="true"
                      className="h-5 w-5"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M3 3v18h18" />
                      <path d="M7 16v-4" />
                      <path d="M12 16V8" />
                      <path d="M17 16v-6" />
                    </svg>
                  </div>
                  <div>
                    <h2 className="font-heading text-sm font-bold text-white">
                      Panel Operasional &amp; Proyeksi ML untuk Owner
                    </h2>
                    <p className="mt-0.5 text-xs text-white/75">
                      Pantau okupansi, saldo pencairan, dan prediksi permintaan
                      7 hari ke depan.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="relative z-10 mt-6 flex items-center gap-2.5 border-t border-white/15 pt-5 text-xs text-white/80">
              <svg
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-terracotta"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
              >
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
              <span>
                Ruang kerja terverifikasi tersedia di Yogyakarta &amp; Bandung.
              </span>
            </div>
          </aside>

          {/* Kolom Kanan: Form Autentikasi Modern */}
          <section className="flex flex-col justify-center bg-surface p-7 sm:p-10 lg:col-span-6">
            <div className="mx-auto w-full max-w-md">
              <div className="mb-6">
                <h2 className="font-heading text-2xl font-bold tracking-tight text-navy">
                  {step === "email"
                    ? "Selamat datang kembali"
                    : "Verifikasi Kode OTP"}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-text-secondary">
                  {step === "email"
                    ? "Masuk cepat dengan akun Google atau Email OTP tanpa kata sandi."
                    : `Masukkan 6 digit kode verifikasi yang dikirim ke ${email}.`}
                </p>
              </div>

              {displayedError && (
                <div
                  role="alert"
                  className="mb-4 rounded-[12px] border border-danger/30 bg-danger-surface p-3 text-sm text-danger-text"
                >
                  {displayedError}
                </div>
              )}

              {infoMsg && (
                <div className="mb-4 rounded-[12px] border border-info/30 bg-info-surface p-3 text-sm text-info-text">
                  {infoMsg}
                </div>
              )}

              {step === "email" ? (
                <div>
                  {/* Segmented Pill Role Switcher */}
                  <div
                    aria-label="Pilih peran akun"
                    role="tablist"
                    className="mb-5 grid grid-cols-2 gap-1.5 rounded-[14px] border border-border bg-background p-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={loginType === "pengguna"}
                      onClick={() => setLoginType("pengguna")}
                      className={`font-heading flex min-h-[42px] items-center justify-center gap-2 rounded-[10px] px-3 py-2 text-xs font-semibold transition sm:text-sm ${
                        loginType === "pengguna"
                          ? "bg-navy text-white shadow-sm"
                          : "text-text-secondary hover:text-navy"
                      }`}
                    >
                      <svg
                        aria-hidden="true"
                        className="h-4 w-4"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                        <circle cx="12" cy="7" r="4" />
                      </svg>
                      <span>Pengguna</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={loginType === "owner"}
                      onClick={() => setLoginType("owner")}
                      className={`font-heading flex min-h-[42px] items-center justify-center gap-2 rounded-[10px] px-3 py-2 text-xs font-semibold transition sm:text-sm ${
                        loginType === "owner"
                          ? "bg-navy text-white shadow-sm"
                          : "text-text-secondary hover:text-navy"
                      }`}
                    >
                      <svg
                        aria-hidden="true"
                        className="h-4 w-4"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <rect x="4" y="2" width="16" height="20" rx="2" />
                        <path d="M9 22v-4h6v4" />
                      </svg>
                      <span>Owner Ruang</span>
                    </button>
                  </div>

                  {/* Quick Social Sign-In (Prominent di atas) */}
                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    disabled={loading || googleLoading}
                    className="font-heading flex min-h-[46px] w-full items-center justify-center gap-3 rounded-[12px] border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-ink transition hover:border-navy/30 hover:bg-background disabled:opacity-60"
                  >
                    <svg
                      aria-hidden="true"
                      className="h-4 w-4 shrink-0"
                      viewBox="0 0 24 24"
                    >
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.02v3.14C3.03 21.17 7.19 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.03 14.04c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.18H1.02C.37 7.47 0 8.93 0 10.48c0 1.55.37 3.01 1.02 4.3l4.01-3.14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.19 0 3.03 2.83 1.02 6.82l4.01 3.14C6.01 6.94 8.76 4.75 12 4.75Z"
                      />
                    </svg>
                    <span>
                      {googleLoading
                        ? "Mengalihkan ke Google..."
                        : "Masuk dengan Google"}
                    </span>
                  </button>

                  {/* Divider Minimalis */}
                  <div className="relative my-5 flex items-center">
                    <div className="flex-grow border-t border-border" />
                    <span className="mx-3 shrink-0 text-xs font-medium text-text-secondary">
                      atau masuk dengan Email OTP
                    </span>
                    <div className="flex-grow border-t border-border" />
                  </div>

                  {/* Form Email OTP */}
                  <form onSubmit={handleSendOtp} className="space-y-4">
                    <div>
                      <label
                        htmlFor="email"
                        className="mb-1.5 block text-xs font-semibold text-ink"
                      >
                        Alamat Email
                      </label>
                      <div className="relative">
                        <svg
                          aria-hidden="true"
                          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                        >
                          <rect x="2" y="4" width="20" height="16" rx="2" />
                          <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                        </svg>
                        <input
                          id="email"
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="nama@email.com"
                          className="min-h-[46px] w-full rounded-[12px] border border-border bg-surface pl-10 pr-3.5 py-2.5 text-sm text-ink placeholder:text-text-secondary/60 focus:border-navy focus:outline-none"
                        />
                      </div>
                    </div>

                    <label
                      htmlFor="isNewUser"
                      className="flex cursor-pointer select-none items-start gap-2.5 pt-0.5"
                    >
                      <input
                        id="isNewUser"
                        type="checkbox"
                        checked={isNewUser}
                        onChange={(e) => setIsNewUser(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded accent-navy"
                      />
                      <span className="text-xs leading-relaxed text-text-secondary">
                        Saya pengguna baru (lengkapi profil pendaftaran)
                      </span>
                    </label>

                    {isNewUser && (
                      <div className="space-y-3 rounded-[14px] border border-border bg-background p-4">
                        <div>
                          <label
                            htmlFor="fullName"
                            className="mb-1 block text-xs font-semibold text-ink"
                          >
                            Nama Lengkap
                          </label>
                          <input
                            id="fullName"
                            type="text"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            placeholder="Andi Pratama"
                            className="min-h-[44px] w-full rounded-[10px] border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-navy focus:outline-none"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="phone"
                            className="mb-1 block text-xs font-semibold text-ink"
                          >
                            No. HP (opsional)
                          </label>
                          <input
                            id="phone"
                            type="tel"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder="081234567890"
                            className="min-h-[44px] w-full rounded-[10px] border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-navy focus:outline-none"
                          />
                        </div>

                        {loginType === "owner" && (
                          <div>
                            <label
                              htmlFor="businessName"
                              className="mb-1 block text-xs font-semibold text-ink"
                            >
                              Nama Usaha Coworking Space
                            </label>
                            <input
                              id="businessName"
                              type="text"
                              value={businessName}
                              onChange={(e) => setBusinessName(e.target.value)}
                              placeholder="Jogja Creative Hub"
                              className="min-h-[44px] w-full rounded-[10px] border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-navy focus:outline-none"
                            />
                          </div>
                        )}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={loading || googleLoading}
                      className="font-heading flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[12px] bg-terracotta px-4 py-2.5 text-sm font-semibold text-accent-foreground shadow-[0_2px_10px_rgba(194,87,26,0.26)] transition hover:bg-terracotta-hover disabled:opacity-60"
                    >
                      <span>
                        {loading ? "Mengirim OTP..." : "Kirim Kode OTP"}
                      </span>
                      {!loading && <span aria-hidden="true">→</span>}
                    </button>
                  </form>
                </div>
              ) : (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <div>
                    <label
                      htmlFor="otp"
                      className="mb-1.5 block text-xs font-semibold text-ink"
                    >
                      Kode OTP (6 digit)
                    </label>
                    <input
                      id="otp"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={otp}
                      onChange={(e) => setOtp(e.target.value)}
                      placeholder="123456"
                      className="font-heading min-h-[52px] w-full rounded-[12px] border border-border bg-background px-3 py-2 text-center text-xl font-bold tracking-[0.4em] text-navy focus:border-navy focus:bg-surface focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="font-heading flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[12px] bg-terracotta px-4 py-2.5 text-sm font-semibold text-accent-foreground shadow-[0_2px_10px_rgba(194,87,26,0.26)] transition hover:bg-terracotta-hover disabled:opacity-60"
                  >
                    <span>
                      {loading ? "Memverifikasi..." : "Verifikasi & Masuk"}
                    </span>
                    {!loading && <span aria-hidden="true">→</span>}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setStep("email");
                      setOtp("");
                      setErrorMsg(null);
                    }}
                    className="font-heading min-h-[44px] w-full rounded-[12px] border border-border bg-surface px-4 py-2 text-sm font-semibold text-text-secondary transition hover:bg-background hover:text-ink"
                  >
                    ← Ubah Email
                  </button>
                </form>
              )}
            </div>
          </section>
        </div>
      </main>

      {/* Footer Legal */}
      <footer className="relative z-10 mx-auto w-full max-w-5xl px-4 py-6 text-xs text-text-secondary sm:px-6 lg:px-0">
        <div className="flex flex-col items-center justify-between gap-2 sm:flex-row">
          <p>© 2026 CoSpace Indonesia. Seluruh hak cipta dilindungi.</p>
          <div className="flex items-center gap-5">
            <Link href="/privacy" className="transition hover:text-navy">
              Kebijakan Privasi
            </Link>
            <Link href="/terms" className="transition hover:text-navy">
              Syarat &amp; Ketentuan
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-background p-4">
          <div className="w-full max-w-md rounded-[18px] border border-border bg-surface p-6 text-center text-sm text-text-secondary">
            Memuat halaman login...
          </div>
        </main>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
