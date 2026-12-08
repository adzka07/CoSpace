"use client";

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
        setErrorMsg(error?.message ?? "Kode OTP tidak valid atau sudah kedaluwarsa.");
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
    <main className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-md rounded-[20px] border border-border bg-surface p-6 sm:p-8">
        <div className="mb-6 text-center">
          <div className="mb-2 inline-flex items-center gap-2">
            <span className="h-3 w-3 rounded-full bg-terracotta" />
            <span className="font-heading text-lg font-bold text-navy">
              CoSpace
            </span>
          </div>
          <h1 className="font-heading text-[22px] font-bold text-ink">
            Masuk ke Akun Anda
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            Gunakan email & kode OTP atau akun Google Anda
          </p>
        </div>

        {displayedError && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-danger bg-danger-surface p-3 text-sm text-danger-text"
          >
            {displayedError}
          </div>
        )}

        {infoMsg && (
          <div className="mb-4 rounded-lg border border-info bg-info-surface p-3 text-sm text-info-text">
            {infoMsg}
          </div>
        )}

        {step === "email" ? (
          <form onSubmit={handleSendOtp} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-text-primary">
                Masuk sebagai
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setLoginType("pengguna")}
                  className={`min-h-[44px] rounded-lg border px-3 py-2 text-sm font-semibold transition ${
                    loginType === "pengguna"
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-surface text-text-primary hover:bg-background"
                  }`}
                >
                  Pengguna
                </button>
                <button
                  type="button"
                  onClick={() => setLoginType("owner")}
                  className={`min-h-[44px] rounded-lg border px-3 py-2 text-sm font-semibold transition ${
                    loginType === "owner"
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-surface text-text-primary hover:bg-background"
                  }`}
                >
                  Owner Ruang
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="email"
                className="mb-1.5 block text-sm font-medium text-text-primary"
              >
                Alamat Email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
                className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              <input
                id="isNewUser"
                type="checkbox"
                checked={isNewUser}
                onChange={(e) => setIsNewUser(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              <label htmlFor="isNewUser" className="text-sm text-text-secondary">
                Saya pengguna baru (lengkapi profil pendaftaran)
              </label>
            </div>

            {isNewUser && (
              <div className="space-y-3 rounded-lg border border-border bg-background p-3">
                <div>
                  <label
                    htmlFor="fullName"
                    className="mb-1 block text-xs font-medium text-text-primary"
                  >
                    Nama Lengkap
                  </label>
                  <input
                    id="fullName"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Andi Pratama"
                    className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="phone"
                    className="mb-1 block text-xs font-medium text-text-primary"
                  >
                    No. HP (opsional)
                  </label>
                  <input
                    id="phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="081234567890"
                    className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none"
                  />
                </div>

                {loginType === "owner" && (
                  <div>
                    <label
                      htmlFor="businessName"
                      className="mb-1 block text-xs font-medium text-text-primary"
                    >
                      Nama Usaha Coworking Space
                    </label>
                    <input
                      id="businessName"
                      type="text"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="Jogja Creative Hub"
                      className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none"
                    />
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || googleLoading}
              className="font-heading min-h-[46px] w-full rounded-[12px] bg-terracotta px-4 py-2.5 text-sm font-semibold text-accent-foreground shadow-[0_2px_8px_rgba(194,87,26,0.22)] transition hover:bg-terracotta-hover disabled:opacity-60"
            >
              {loading ? "Mengirim OTP..." : "Kirim Kode OTP"}
            </button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-border" />
              <span className="mx-3 shrink-0 text-xs font-medium text-text-secondary">
                atau
              </span>
              <div className="flex-grow border-t border-border" />
            </div>

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading || googleLoading}
              className="flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-lg border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-text-primary transition hover:bg-background disabled:opacity-60"
            >
              <svg
                aria-hidden="true"
                className="h-4 w-4"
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
              {googleLoading ? "Mengalihkan ke Google..." : "Masuk dengan Google"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div>
              <label
                htmlFor="otp"
                className="mb-1.5 block text-sm font-medium text-text-primary"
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
                className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-center text-lg font-bold tracking-widest text-text-primary focus:border-primary focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="font-heading min-h-[46px] w-full rounded-[12px] bg-terracotta px-4 py-2.5 text-sm font-semibold text-accent-foreground shadow-[0_2px_8px_rgba(194,87,26,0.22)] transition hover:bg-terracotta-hover disabled:opacity-60"
            >
              {loading ? "Memverifikasi..." : "Verifikasi & Masuk"}
            </button>

            <button
              type="button"
              onClick={() => {
                setStep("email");
                setOtp("");
                setErrorMsg(null);
              }}
              className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-text-secondary hover:bg-background"
            >
              Ubah Email
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-background p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-surface p-6 text-center text-sm text-text-secondary">
            Memuat halaman login...
          </div>
        </main>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
