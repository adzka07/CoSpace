"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { formatRupiah, formatTanggalIndonesia } from "@/lib/format";
import type {
  ApiErrorResponse,
  CreateMembershipAndPaymentResponse,
  Membership,
  MembershipPackage,
} from "@shared/types/api";

export interface UserMembershipItem extends Membership {
  membership_packages?: { name: string; benefits: string[] } | null;
  profiles?: { business_name: string | null } | null;
}

export interface PublicMembershipPackage extends MembershipPackage {
  profiles?: { business_name: string | null } | null;
}

export function MembershipClient({
  userId,
  initialMemberships,
  packages,
}: {
  userId: string;
  initialMemberships: UserMembershipItem[];
  packages: PublicMembershipPackage[];
}) {
  const [memberships, setMemberships] =
    useState<UserMembershipItem[]>(initialMemberships);
  const [purchasingId, setPurchasingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [paymentResult, setPaymentResult] =
    useState<CreateMembershipAndPaymentResponse | null>(null);

  const reloadMemberships = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("memberships")
      .select(
        "*, membership_packages(name, benefits), profiles!memberships_owner_id_fkey(business_name)"
      )
      .eq("user_id", userId)
      .is("deleted_at", null)
      .order("end_date", { ascending: false });

    if (data) {
      setMemberships(data as UserMembershipItem[]);
    }
  }, [userId]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`user-memberships-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "memberships",
          filter: `user_id=eq.${userId}`,
        },
        () => {
          void reloadMemberships();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, reloadMemberships]);

  async function handleBuyOrRenew(packageId: string) {
    setPurchasingId(packageId);
    setErrorMsg(null);
    setPaymentResult(null);

    try {
      const supabase = createClient();
      const { data, error } =
        await supabase.functions.invoke<CreateMembershipAndPaymentResponse>(
          "create-membership-and-payment",
          {
            body: { package_id: packageId, auto_renewal: false },
          }
        );

      if (error) {
        let msg = "Gagal memproses pembelian membership.";
        try {
          const parsed = (await error.context?.json()) as ApiErrorResponse;
          if (parsed?.error) msg = parsed.error;
        } catch {
          if (error.message) msg = error.message;
        }
        setErrorMsg(msg);
        return;
      }

      if (data) {
        setPaymentResult(data);
      }
    } catch {
      setErrorMsg("Gangguan jaringan saat memproses membership.");
    } finally {
      setPurchasingId(null);
    }
  }

  return (
    <div className="space-y-8">
      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg border border-danger bg-danger-surface p-3 text-sm text-danger-text"
        >
          {errorMsg}
        </div>
      )}

      {paymentResult && (
        <div className="space-y-3 rounded-xl border border-success bg-success-surface p-4 text-sm text-success-text">
          <p className="font-semibold">
            Tagihan Membership dibuat ({paymentResult.invoice_no})!
          </p>
          <p>
            Total: <strong>{formatRupiah(paymentResult.amount)}</strong>.
            Selesaikan pembayaran via Midtrans agar membership langsung aktif.
          </p>
          <a
            href={paymentResult.midtrans_redirect_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground hover:bg-accent-hover"
          >
            Bayar Sekarang (Midtrans)
          </a>
        </div>
      )}

      {/* Keanggotaan Saya — Kartu Digital Premium Navy-Teal (Mockup 3.4) */}
      <section className="space-y-3">
        <h2 className="font-heading text-lg font-bold text-ink">
          Keanggotaan Saya
        </h2>
        {memberships.length === 0 ? (
          <div className="rounded-[18px] border border-dashed border-border bg-surface p-6 text-sm text-text-secondary">
            Anda belum memiliki paket membership aktif. Pilih paket di bawah untuk bergabung.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {memberships.map((m) => {
              const isActive = m.status === "aktif";
              return (
                <article
                  key={m.id}
                  className={`relative overflow-hidden rounded-[20px] p-6 ${
                    isActive
                      ? "bg-gradient-to-br from-navy to-teal text-white"
                      : "border border-border bg-surface text-ink"
                  }`}
                >
                  {isActive && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10"
                    />
                  )}
                  <div className="relative flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-semibold uppercase tracking-wider ${
                        isActive ? "text-white/80" : "text-text-secondary"
                      }`}
                    >
                      COSPACE MEMBER
                    </span>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        isActive
                          ? "bg-white/20 text-white"
                          : "bg-disabled-surface text-disabled-text"
                      }`}
                    >
                      {isActive ? "Aktif" : "Kedaluwarsa"}
                    </span>
                  </div>
                  <h3
                    className={`font-heading relative mt-3 text-xl font-bold ${
                      isActive ? "text-white" : "text-ink"
                    }`}
                  >
                    {m.membership_packages?.name ?? "Paket Membership"}
                  </h3>
                  <p
                    className={`relative mt-0.5 text-xs ${
                      isActive ? "text-white/80" : "text-text-secondary"
                    }`}
                  >
                    {m.profiles?.business_name ?? "Coworking Space"}
                  </p>
                  <div className="relative mt-6">
                    <p
                      className={`text-[11px] ${
                        isActive ? "text-white/75" : "text-text-secondary"
                      }`}
                    >
                      Berlaku sampai
                    </p>
                    <p
                      className={`font-heading text-sm font-bold ${
                        isActive ? "text-white" : "text-ink"
                      }`}
                    >
                      {formatTanggalIndonesia(`${m.end_date}T00:00:00+07:00`)}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Pilihan Paket (Mockup 3.4 + Bagian 6 Grid 3 Kolom) */}
      <section className="space-y-3">
        <h2 className="font-heading text-lg font-bold text-ink">
          Paket Tersedia
        </h2>
        {packages.length === 0 ? (
          <div className="rounded-[18px] border border-dashed border-border bg-surface p-6 text-sm text-text-secondary">
            Belum ada paket membership yang tersedia saat ini.
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {packages.map((pkg) => {
              const isOwnedActive = memberships.some(
                (m) => m.status === "aktif" && m.package_id === pkg.id
              );
              return (
                <article
                  key={pkg.id}
                  className={`flex flex-col rounded-[18px] border p-5 transition-all duration-150 ${
                    isOwnedActive
                      ? "border-teal bg-teal/5"
                      : "border-border bg-surface hover:border-teal/40 hover:shadow-[0_6px_20px_rgba(30,58,95,0.06)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-teal">
                      {pkg.profiles?.business_name ?? "Coworking Space"}
                    </p>
                    {isOwnedActive && (
                      <span className="rounded-full bg-success-surface px-2.5 py-0.5 text-[11px] font-semibold text-success-text">
                        ✓ Aktif
                      </span>
                    )}
                  </div>
                  <h3 className="font-heading mt-1.5 text-lg font-bold text-ink">
                    {pkg.name}
                  </h3>
                  <p className="font-heading mt-2 text-2xl font-bold text-terracotta">
                    {formatRupiah(Number(pkg.price))}
                    <span className="font-sans text-xs font-normal text-text-secondary">
                      {" "}
                      / {pkg.duration_days} hari
                    </span>
                  </p>

                  {Array.isArray(pkg.benefits) && pkg.benefits.length > 0 && (
                    <ul className="mt-3 space-y-1.5 text-xs text-text-secondary">
                      {pkg.benefits.map((b, idx) => (
                        <li key={`${pkg.id}-ben-${idx}`} className="flex items-center gap-1.5">
                          <span className="text-teal">✓</span>
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  <button
                    type="button"
                    disabled={purchasingId === pkg.id}
                    onClick={() => void handleBuyOrRenew(pkg.id)}
                    className={`font-heading mt-5 min-h-[44px] w-full rounded-[12px] px-4 py-2 text-sm font-semibold transition disabled:opacity-60 ${
                      isOwnedActive
                        ? "border border-terracotta bg-surface text-terracotta hover:bg-terracotta/5"
                        : "bg-terracotta text-accent-foreground shadow-[0_2px_8px_rgba(194,87,26,0.22)] hover:bg-terracotta-hover"
                    }`}
                  >
                    {purchasingId === pkg.id
                      ? "Memproses..."
                      : isOwnedActive
                        ? "Perpanjang Paket"
                        : "Pilih Paket"}
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
