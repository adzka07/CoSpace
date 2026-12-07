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

      {/* Keanggotaan Saya */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-primary">Keanggotaan Saya</h2>
        {memberships.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-surface p-6 text-sm text-text-secondary">
            Anda belum memiliki paket membership aktif. Pilih paket di bawah untuk bergabung.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {memberships.map((m) => {
              const isActive = m.status === "aktif";
              return (
                <article
                  key={m.id}
                  className="rounded-xl border border-border bg-surface p-5 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        isActive
                          ? "bg-success-surface text-success-text"
                          : "bg-disabled-surface text-disabled-text"
                      }`}
                    >
                      {isActive ? "✓ Aktif" : "○ Kedaluwarsa"}
                    </span>
                    <span className="text-xs font-medium text-secondary">
                      {m.profiles?.business_name ?? "Coworking Space"}
                    </span>
                  </div>
                  <h3 className="mt-2 text-base font-bold text-primary">
                    {m.membership_packages?.name ?? "Paket Membership"}
                  </h3>
                  <p className="mt-1 text-xs text-text-secondary">
                    Berlaku hingga{" "}
                    <strong>
                      {formatTanggalIndonesia(`${m.end_date}T00:00:00+07:00`)}
                    </strong>
                  </p>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Pilihan Paket */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-primary">
          Paket Membership Tersedia
        </h2>
        {packages.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-surface p-6 text-sm text-text-secondary">
            Belum ada paket membership yang tersedia saat ini.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {packages.map((pkg) => (
              <article
                key={pkg.id}
                className="flex flex-col rounded-xl border border-border bg-surface p-5 shadow-sm"
              >
                <p className="text-xs font-semibold text-secondary">
                  {pkg.profiles?.business_name ?? "Coworking Space"}
                </p>
                <h3 className="mt-1 text-lg font-bold text-primary">
                  {pkg.name}
                </h3>
                <p className="mt-2 text-2xl font-bold text-accent">
                  {formatRupiah(Number(pkg.price))}
                  <span className="text-xs font-normal text-text-secondary">
                    {" "}
                    / {pkg.duration_days} hari
                  </span>
                </p>

                {Array.isArray(pkg.benefits) && pkg.benefits.length > 0 && (
                  <ul className="mt-3 space-y-1 text-xs text-text-secondary">
                    {pkg.benefits.map((b, idx) => (
                      <li key={`${pkg.id}-ben-${idx}`}>✓ {b}</li>
                    ))}
                  </ul>
                )}

                <button
                  type="button"
                  disabled={purchasingId === pkg.id}
                  onClick={() => void handleBuyOrRenew(pkg.id)}
                  className="mt-auto min-h-[44px] w-full rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60"
                >
                  {purchasingId === pkg.id
                    ? "Memproses..."
                    : "Beli / Perpanjang"}
                </button>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
