"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { LoginType } from "@shared/types/api";

type AuthView = "login" | "register" | "otp";
type OtpKind = "email" | "signup";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [view, setView] = useState<AuthView>("login");
  const [loginType, setLoginType] = useState<LoginType>(
    searchParams.get("error") === "owner_no_rooms" ? "owner" : "pengguna"
  );
  const [otpKind, setOtpKind] = useState<OtpKind>("email");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [businessName, setBusinessName] = useState("");

  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [ownerMissingPrompt, setOwnerMissingPrompt] = useState(
    searchParams.get("error") === "owner_no_rooms"
  );
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const queryError =
    searchParams.get("error") === "oauth_failed"
      ? "Login dengan Google gagal atau dibatalkan. Silakan coba lagi."
      : searchParams.get("error") === "owner_no_rooms"
        ? "Anda tidak memiliki ruangan. Akun Google ini belum terdaftar sebagai Owner Ruang."
        : null;
  const displayedError = errorMsg ?? queryError;

  const otpValue = otpDigits.join("");

  function switchRole(nextRole: LoginType) {
    setLoginType(nextRole);
    setErrorMsg(null);
    setInfoMsg(null);
    setOwnerMissingPrompt(false);
  }

  function openRegisterView(targetRole: LoginType) {
    setLoginType(targetRole);
    setView("register");
    setErrorMsg(null);
    setInfoMsg(null);
    setOwnerMissingPrompt(false);
    setPassword("");
    setConfirmPassword("");
  }

  function backToLogin() {
    setView("login");
    setOtpDigits(["", "", "", "", "", ""]);
    setErrorMsg(null);
    setInfoMsg(null);
    setOwnerMissingPrompt(false);
  }

  async function handleGoogleLogin() {
    setErrorMsg(null);
    setInfoMsg(null);
    setOwnerMissingPrompt(false);
    setGoogleLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?role=${loginType}`,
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

  async function handlePasswordLogin(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setOwnerMissingPrompt(false);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMsg("Alamat email dan kata sandi wajib diisi.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (error || !data.user) {
        if (error?.message.toLowerCase().includes("email not confirmed")) {
          setErrorMsg(
            "Email Anda belum terverifikasi. Kami kirimkan ulang kode OTP verifikasi ke email Anda."
          );
          await supabase.auth.resend({ type: "signup", email: trimmedEmail });
          setOtpKind("signup");
          setOtpDigits(["", "", "", "", "", ""]);
          setView("otp");
          return;
        }
        setErrorMsg("Email atau kata sandi salah. Silakan periksa kembali.");
        return;
      }

      // Periksa kepemilikan peran Owner Ruang sebelum lanjut ke OTP
      const { data: profile } = await supabase
        .from("profiles")
        .select("login_type, verification_status")
        .eq("id", data.user.id)
        .single();

      if (loginType === "owner" && profile?.login_type !== "owner") {
        await supabase.auth.signOut();
        setOwnerMissingPrompt(true);
        setErrorMsg(
          "Anda tidak memiliki ruangan. Akun ini belum terdaftar sebagai Owner Ruang."
        );
        return;
      }

      // Lepas sesi sementara, lalu kirim OTP 6 digit ke email/Gmail sebagai verifikasi tahap 2
      await supabase.auth.signOut();
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: trimmedEmail,
        options: { shouldCreateUser: false },
      });

      if (otpError) {
        setErrorMsg(
          `Kata sandi valid, namun gagal mengirim kode OTP: ${otpError.message}`
        );
        return;
      }

      setOtpKind("email");
      setOtpDigits(["", "", "", "", "", ""]);
      setInfoMsg(
        `Kata sandi terverifikasi. Kode OTP 6 digit telah dikirim ke ${trimmedEmail}.`
      );
      setView("otp");
    } catch {
      setErrorMsg("Gagal memproses login. Periksa koneksi internet Anda.");
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const trimmedEmail = email.trim();
    if (!fullName.trim()) {
      setErrorMsg("Nama lengkap wajib diisi.");
      return;
    }
    if (loginType === "owner" && !businessName.trim()) {
      setErrorMsg("Nama usaha coworking space wajib diisi untuk Owner Ruang.");
      return;
    }
    if (!trimmedEmail) {
      setErrorMsg("Alamat email wajib diisi.");
      return;
    }
    if (password.length < 6) {
      setErrorMsg("Kata sandi minimal 6 karakter.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg("Konfirmasi kata sandi tidak cocok.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const metadata: Record<string, string> = {
        login_type: loginType,
        full_name: fullName.trim(),
      };
      if (phone.trim()) metadata.phone = phone.trim();
      if (loginType === "owner" && businessName.trim()) {
        metadata.business_name = businessName.trim();
      }

      const { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: { data: metadata },
      });

      if (error) {
        setErrorMsg(error.message);
        return;
      }

      // Jika environment autoconfirm aktif (lokal), paksa tahap OTP via signInWithOtp
      if (data.session) {
        await supabase.auth.signOut();
        const { error: otpError } = await supabase.auth.signInWithOtp({
          email: trimmedEmail,
          options: { shouldCreateUser: false },
        });
        if (otpError) {
          setErrorMsg(otpError.message);
          return;
        }
        setOtpKind("email");
      } else {
        setOtpKind("signup");
      }

      setOtpDigits(["", "", "", "", "", ""]);
      setInfoMsg(
        `Akun berhasil dibuat! Masukkan kode OTP 6 digit yang dikirim ke ${trimmedEmail}.`
      );
      setView("otp");
    } catch {
      setErrorMsg("Gagal membuat akun. Periksa koneksi internet Anda.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (otpValue.length < 6) {
      setErrorMsg("Masukkan 6 digit kode OTP dari email Anda.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: otpValue,
        type: otpKind,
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
      setErrorMsg("Gagal memverifikasi kode OTP. Silakan coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResendOtp() {
    setResending(true);
    setErrorMsg(null);
    try {
      const supabase = createClient();
      if (otpKind === "signup") {
        const { error } = await supabase.auth.resend({
          type: "signup",
          email: email.trim(),
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: { shouldCreateUser: false },
        });
        if (error) throw error;
      }
      setInfoMsg(`Kode OTP baru telah dikirim ulang ke ${email.trim()}.`);
    } catch {
      setErrorMsg(
        "Gagal mengirim ulang OTP. Tunggu sebentar lalu coba lagi."
      );
    } finally {
      setResending(false);
    }
  }

  function handleOtpChange(index: number, raw: string) {
    const cleaned = raw.replace(/\D/g, "");
    if (!cleaned) {
      const next = [...otpDigits];
      next[index] = "";
      setOtpDigits(next);
      return;
    }

    // Dukung paste 6 digit sekaligus
    if (cleaned.length > 1) {
      const next = ["", "", "", "", "", ""];
      for (let i = 0; i < 6 && i < cleaned.length; i++) {
        next[i] = cleaned[i];
      }
      setOtpDigits(next);
      const focusIdx = Math.min(cleaned.length, 5);
      otpRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...otpDigits];
    next[index] = cleaned;
    setOtpDigits(next);
    if (index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  }

  function handleOtpKeyDown(
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>
  ) {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  }

  const isStep2 = view === "otp";

  return (
    <div className="flex min-h-screen flex-col justify-between bg-background text-ink">
      {/* 1. Top Minimal Bar (Ringan, tanpa blur) */}
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 pb-3 pt-5 sm:px-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 font-heading text-xl font-bold tracking-tight text-navy"
        >
          <span>CoSpace</span>
          <span
            aria-hidden="true"
            className="mt-0.5 inline-block h-2 w-2 rounded-full bg-terracotta"
          />
        </Link>
        <Link
          href="/rooms"
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-semibold text-navy transition-colors duration-150 hover:border-navy sm:text-sm"
        >
          <span aria-hidden="true">←</span>
          <span>Kembali ke Katalog</span>
        </Link>
      </header>

      {/* 2. Main Split Architectural Container (Zero-Blur Lightweight Geometry) */}
      <main className="flex flex-1 items-center justify-center px-4 py-4 sm:px-6 sm:py-8">
        <div className="grid w-full max-w-5xl grid-cols-1 overflow-hidden rounded-[18px] border border-border bg-surface lg:grid-cols-12">
          {/* Panel Kiri Interaktif (45% — Deep Navy + CSS Grid Pattern tanpa blur) */}
          <aside
            className="flex flex-col justify-between bg-navy p-6 text-white sm:p-8 lg:col-span-5"
            style={{
              backgroundImage:
                "linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)",
              backgroundSize: "28px 28px",
            }}
          >
            <div className="space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-white/90">
                <span className="h-1.5 w-1.5 rounded-full bg-terracotta" />
                <span>Autentikasi 2 Langkah + Google</span>
              </div>

              {/* Kartu Pratinjau Adaptif Sesuai Peran Aktif */}
              <div className="rounded-[14px] border border-white/20 bg-surface p-4 text-ink transition-colors duration-150">
                {loginType === "pengguna" ? (
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block rounded-full bg-teal/15 px-2.5 py-0.5 text-[11px] font-semibold text-teal">
                          Akses Pengguna
                        </span>
                        <h3 className="font-heading mt-1.5 text-sm font-bold text-navy">
                          Booking &amp; Pass QR Instan
                        </h3>
                        <p className="mt-0.5 text-xs text-text-secondary">
                          Pilih jadwal real-time &amp; check-in langsung di lokasi
                        </p>
                      </div>
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-border bg-background text-navy">
                        <svg
                          aria-hidden="true"
                          className="h-5 w-5"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                        >
                          <rect x="3" y="3" width="7" height="7" rx="1" />
                          <rect x="14" y="3" width="7" height="7" rx="1" />
                          <rect x="3" y="14" width="7" height="7" rx="1" />
                          <path d="M14 14h3v3h-3z" />
                          <path d="M20 14v3h-3" />
                          <path d="M14 20h6" />
                        </svg>
                      </div>
                    </div>
                    <div className="flex items-center justify-between border-t border-border pt-2.5 text-xs">
                      <span className="text-text-secondary">Lokasi tersedia</span>
                      <span className="font-heading font-bold text-navy">
                        Yogyakarta &amp; Bandung
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block rounded-full bg-terracotta/15 px-2.5 py-0.5 text-[11px] font-semibold text-terracotta">
                          Panel Owner Ruang
                        </span>
                        <h3 className="font-heading mt-1.5 text-sm font-bold text-navy">
                          Kelola Ruang, Kalender &amp; Saldo
                        </h3>
                        <p className="mt-0.5 text-xs text-text-secondary">
                          Verifikasi legalitas, scan QR check-in, &amp; proyeksi ML
                        </p>
                      </div>
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-border bg-background text-terracotta">
                        <svg
                          aria-hidden="true"
                          className="h-5 w-5"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                        >
                          <path d="M3 3v18h18" />
                          <path d="M7 16v-4" />
                          <path d="M12 16V8" />
                          <path d="M17 16v-6" />
                        </svg>
                      </div>
                    </div>
                    <div className="flex items-center justify-between border-t border-border pt-2.5 text-xs">
                      <span className="text-text-secondary">Skema Pencairan</span>
                      <span className="font-heading font-bold text-teal">
                        97% Bersih ke Dompet Owner
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Headline & Indikator Progres 2 Langkah Interaktif */}
            <div className="mt-7 space-y-4">
              <h2 className="font-heading text-xl font-bold leading-snug tracking-tight text-white sm:text-2xl">
                Masuk Lebih Aman, Kerja Lebih Tenang.
              </h2>

              <div className="space-y-2 rounded-[14px] border border-white/15 bg-white/10 p-3.5">
                <div className="flex items-center gap-2.5 text-xs">
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-bold ${
                      isStep2
                        ? "bg-success text-white"
                        : "bg-terracotta text-white"
                    }`}
                  >
                    {isStep2 ? "✓" : "1"}
                  </span>
                  <span className="font-semibold text-white">
                    {view === "register"
                      ? "Buat Akun & Kata Sandi"
                      : "Email & Kata Sandi"}
                  </span>
                </div>
                <div className="pl-2.5">
                  <div className="h-2.5 w-px bg-white/30" />
                </div>
                <div
                  className={`flex items-center gap-2.5 text-xs ${
                    isStep2 ? "font-semibold text-white" : "text-white/75"
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-bold ${
                      isStep2
                        ? "bg-terracotta text-white"
                        : "border border-white/30 bg-white/10 text-white"
                    }`}
                  >
                    2
                  </span>
                  <span>Verifikasi OTP dari Gmail / Email</span>
                </div>
              </div>
            </div>
          </aside>

          {/* Panel Kanan: Form Autentikasi */}
          <section className="flex flex-col justify-center bg-surface p-6 sm:p-10 lg:col-span-7">
            <div className="mx-auto w-full max-w-md space-y-5">
              {/* Heading Kontekstual */}
              <div className="space-y-1">
                <h1 className="font-heading text-2xl font-bold tracking-tight text-navy">
                  {view === "login"
                    ? "Masuk ke CoSpace"
                    : view === "register"
                      ? loginType === "owner"
                        ? "Buat Akun Owner Ruang"
                        : "Buat Akun CoSpace"
                      : "Masukkan Kode OTP"}
                </h1>
                <p className="text-sm text-text-secondary">
                  {view === "login"
                    ? "Masukkan email & kata sandi Anda, lalu verifikasi kode OTP dari email."
                    : view === "register"
                      ? loginType === "owner"
                        ? "Daftarkan coworking space Anda, verifikasi OTP, lalu lengkapi dokumen verifikasi."
                        : "Lengkapi data singkat untuk mulai memesan ruang kerja."
                      : `Periksa kotak masuk Gmail/email Anda (${email}) dan masukkan 6 digit kode OTP.`}
                </p>
              </div>

              {/* Role Pill Switcher (Tampil pada Login & Register) */}
              {view !== "otp" && (
                <div
                  aria-label="Pilih Peran"
                  role="tablist"
                  className="grid grid-cols-2 gap-1 rounded-full border border-border bg-background p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={loginType === "pengguna"}
                    onClick={() => switchRole("pengguna")}
                    className={`font-heading flex min-h-[40px] items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors duration-150 sm:text-sm ${
                      loginType === "pengguna"
                        ? "bg-navy text-white"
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
                    onClick={() => switchRole("owner")}
                    className={`font-heading flex min-h-[40px] items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors duration-150 sm:text-sm ${
                      loginType === "owner"
                        ? "bg-navy text-white"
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
              )}

              {/* Alert Error */}
              {displayedError && (
                <div
                  role="alert"
                  className="space-y-2 rounded-[12px] border border-danger/30 bg-danger-surface p-3.5 text-xs font-medium text-danger-text sm:text-sm"
                >
                  <p>{displayedError}</p>
                  {ownerMissingPrompt && (
                    <button
                      type="button"
                      onClick={() => openRegisterView("owner")}
                      className="font-heading inline-flex items-center gap-1 text-xs font-bold text-terracotta hover:underline"
                    >
                      <span>Daftar sebagai Owner Ruang sekarang</span>
                      <span aria-hidden="true">→</span>
                    </button>
                  )}
                </div>
              )}

              {/* Alert Info */}
              {infoMsg && (
                <div className="rounded-[12px] border border-info/30 bg-info-surface p-3.5 text-xs font-medium text-info-text sm:text-sm">
                  {infoMsg}
                </div>
              )}

              {/* ── VIEW 1: LOGIN (Email + Password + Google) ── */}
              {view === "login" && (
                <>
                  <form onSubmit={handlePasswordLogin} className="space-y-4">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="login-email"
                        className="block text-xs font-semibold text-navy"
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
                          id="login-email"
                          type="email"
                          autoComplete="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="nama@gmail.com"
                          className="min-h-[44px] w-full rounded-[12px] border border-border bg-surface pl-10 pr-3.5 py-2.5 text-sm text-ink placeholder:text-text-secondary/60 focus:border-navy focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="login-password"
                        className="block text-xs font-semibold text-navy"
                      >
                        Kata Sandi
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
                          <rect
                            x="3"
                            y="11"
                            width="18"
                            height="11"
                            rx="2"
                          />
                          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                        </svg>
                        <input
                          id="login-password"
                          type={showPassword ? "text" : "password"}
                          autoComplete="current-password"
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Masukkan kata sandi"
                          className="min-h-[44px] w-full rounded-[12px] border border-border bg-surface pl-10 pr-11 py-2.5 text-sm text-ink placeholder:text-text-secondary/60 focus:border-navy focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={
                            showPassword
                              ? "Sembunyikan kata sandi"
                              : "Tampilkan kata sandi"
                          }
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-text-secondary transition-colors hover:text-navy"
                        >
                          {showPassword ? (
                            <svg
                              aria-hidden="true"
                              className="h-4 w-4"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                            >
                              <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
                              <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
                              <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
                              <line x1="2" y1="2" x2="22" y2="22" />
                            </svg>
                          ) : (
                            <svg
                              aria-hidden="true"
                              className="h-4 w-4"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                            >
                              <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                              <circle cx="12" cy="12" r="3" />
                            </svg>
                          )}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading || googleLoading}
                      className="font-heading flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[12px] bg-terracotta px-4 py-2.5 text-sm font-semibold text-accent-foreground transition-colors duration-150 hover:bg-terracotta-hover active:scale-[0.99] disabled:opacity-60"
                    >
                      <span>
                        {loading ? "Memverifikasi..." : "Lanjutkan & Kirim OTP"}
                      </span>
                      {!loading && <span aria-hidden="true">→</span>}
                    </button>
                  </form>

                  <div className="relative flex items-center py-0.5">
                    <div className="flex-grow border-t border-border" />
                    <span className="mx-3 shrink-0 text-xs font-medium text-text-secondary">
                      atau masuk instan
                    </span>
                    <div className="flex-grow border-t border-border" />
                  </div>

                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    disabled={loading || googleLoading}
                    className="font-heading flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-[12px] border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-ink transition-colors duration-150 hover:border-navy/40 hover:bg-background active:scale-[0.99] disabled:opacity-60"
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

                  {/* Tautan Kecil Buat Akun / Buat Akun Owner */}
                  <div className="pt-1 text-center text-xs text-text-secondary">
                    {loginType === "pengguna" ? (
                      <p>
                        Belum punya akun?{" "}
                        <button
                          type="button"
                          onClick={() => openRegisterView("pengguna")}
                          className="font-heading font-bold text-terracotta hover:underline"
                        >
                          Buat akun
                        </button>
                      </p>
                    ) : (
                      <p>
                        Ingin menjadi Owner Ruang?{" "}
                        <button
                          type="button"
                          onClick={() => openRegisterView("owner")}
                          className="font-heading font-bold text-terracotta hover:underline"
                        >
                          Buat akun Owner
                        </button>
                      </p>
                    )}
                  </div>
                </>
              )}

              {/* ── VIEW 2: BUAT AKUN (Pengguna / Owner Ruang) ── */}
              {view === "register" && (
                <form onSubmit={handleRegister} className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="reg-fullname"
                      className="mb-1 block text-xs font-semibold text-navy"
                    >
                      Nama Lengkap
                    </label>
                    <input
                      id="reg-fullname"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Andi Pratama"
                      className="min-h-[44px] w-full rounded-[12px] border border-border bg-surface px-3.5 py-2 text-sm text-ink focus:border-navy focus:outline-none"
                    />
                  </div>

                  {loginType === "owner" && (
                    <div>
                      <label
                        htmlFor="reg-business"
                        className="mb-1 block text-xs font-semibold text-navy"
                      >
                        Nama Usaha Coworking Space
                      </label>
                      <input
                        id="reg-business"
                        type="text"
                        required
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        placeholder="Jogja Creative Hub"
                        className="min-h-[44px] w-full rounded-[12px] border border-border bg-surface px-3.5 py-2 text-sm text-ink focus:border-navy focus:outline-none"
                      />
                    </div>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="reg-email"
                        className="mb-1 block text-xs font-semibold text-navy"
                      >
                        Alamat Email (Gmail)
                      </label>
                      <input
                        id="reg-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nama@gmail.com"
                        className="min-h-[44px] w-full rounded-[12px] border border-border bg-surface px-3.5 py-2 text-sm text-ink focus:border-navy focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="reg-phone"
                        className="mb-1 block text-xs font-semibold text-navy"
                      >
                        No. HP (opsional)
                      </label>
                      <input
                        id="reg-phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="081234567890"
                        className="min-h-[44px] w-full rounded-[12px] border border-border bg-surface px-3.5 py-2 text-sm text-ink focus:border-navy focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="reg-password"
                        className="mb-1 block text-xs font-semibold text-navy"
                      >
                        Kata Sandi
                      </label>
                      <input
                        id="reg-password"
                        type={showPassword ? "text" : "password"}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Min. 6 karakter"
                        className="min-h-[44px] w-full rounded-[12px] border border-border bg-surface px-3.5 py-2 text-sm text-ink focus:border-navy focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="reg-confirm"
                        className="mb-1 block text-xs font-semibold text-navy"
                      >
                        Ulangi Kata Sandi
                      </label>
                      <input
                        id="reg-confirm"
                        type={showPassword ? "text" : "password"}
                        required
                        minLength={6}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Ulangi kata sandi"
                        className="min-h-[44px] w-full rounded-[12px] border border-border bg-surface px-3.5 py-2 text-sm text-ink focus:border-navy focus:outline-none"
                      />
                    </div>
                  </div>

                  <label className="flex cursor-pointer select-none items-center gap-2 text-xs text-text-secondary">
                    <input
                      type="checkbox"
                      checked={showPassword}
                      onChange={(e) => setShowPassword(e.target.checked)}
                      className="h-3.5 w-3.5 rounded accent-navy"
                    />
                    <span>Tampilkan kata sandi</span>
                  </label>

                  <button
                    type="submit"
                    disabled={loading}
                    className="font-heading flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[12px] bg-terracotta px-4 py-2.5 text-sm font-semibold text-accent-foreground transition-colors duration-150 hover:bg-terracotta-hover disabled:opacity-60"
                  >
                    <span>
                      {loading
                        ? "Membuat Akun..."
                        : loginType === "owner"
                          ? "Daftar Akun Owner"
                          : "Buat Akun & Kirim OTP"}
                    </span>
                    {!loading && <span aria-hidden="true">→</span>}
                  </button>

                  <div className="pt-1 text-center text-xs text-text-secondary">
                    Sudah punya akun?{" "}
                    <button
                      type="button"
                      onClick={backToLogin}
                      className="font-heading font-bold text-navy hover:underline"
                    >
                      Kembali ke Masuk
                    </button>
                  </div>
                </form>
              )}

              {/* ── VIEW 3: VERIFIKASI KODE OTP (6-Box Interaktif) ── */}
              {view === "otp" && (
                <form onSubmit={handleVerifyOtp} className="space-y-5">
                  <div>
                    <label className="mb-2 block text-xs font-semibold text-navy">
                      Kode OTP 6 Digit
                    </label>
                    <div className="grid grid-cols-6 gap-2">
                      {otpDigits.map((digit, idx) => (
                        <input
                          key={idx}
                          ref={(el) => {
                            otpRefs.current[idx] = el;
                          }}
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          aria-label={`Digit OTP ${idx + 1}`}
                          value={digit}
                          onChange={(e) => handleOtpChange(idx, e.target.value)}
                          onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                          className="font-heading h-12 w-full rounded-[12px] border border-border bg-background text-center text-lg font-bold text-navy transition-colors focus:border-navy focus:bg-surface focus:outline-none"
                        />
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading || otpValue.length < 6}
                    className="font-heading flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[12px] bg-terracotta px-4 py-2.5 text-sm font-semibold text-accent-foreground transition-colors duration-150 hover:bg-terracotta-hover disabled:opacity-60"
                  >
                    <span>
                      {loading ? "Memverifikasi OTP..." : "Verifikasi & Masuk"}
                    </span>
                    {!loading && <span aria-hidden="true">→</span>}
                  </button>

                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={backToLogin}
                      className="font-semibold text-text-secondary hover:text-navy"
                    >
                      ← Kembali ke Login
                    </button>
                    <button
                      type="button"
                      disabled={resending}
                      onClick={() => void handleResendOtp()}
                      className="font-semibold text-teal hover:underline disabled:opacity-60"
                    >
                      {resending ? "Mengirim ulang..." : "Kirim ulang OTP"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </section>
        </div>
      </main>

      {/* 3. Compact Legal Footer */}
      <footer className="mx-auto w-full max-w-5xl border-t border-border px-4 py-4 text-xs text-text-secondary sm:px-6">
        <div className="flex flex-col items-center justify-between gap-2 sm:flex-row">
          <p>© 2026 CoSpace Indonesia. Seluruh hak cipta dilindungi.</p>
          <nav className="flex items-center gap-5">
            <Link href="/privacy" className="transition hover:text-navy">
              Kebijakan Privasi
            </Link>
            <Link href="/terms" className="transition hover:text-navy">
              Syarat &amp; Ketentuan
            </Link>
          </nav>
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
