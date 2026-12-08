"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

interface OwnerShellProps {
  businessName: string;
  ownerName: string;
  children: React.ReactNode;
}

const PRIMARY_NAV = [
  { href: "/owner/dashboard", label: "Dashboard", icon: "dashboard" },
  { href: "/owner/rooms", label: "Ruangan", icon: "rooms" },
  { href: "/owner/bookings", label: "Booking & Kalender", icon: "bookings" },
  { href: "/owner/members", label: "Member", icon: "members" },
  { href: "/owner/membership", label: "Paket Membership", icon: "membership" },
  { href: "/owner/reports", label: "Laporan", icon: "reports" },
] as const;

function NavIcon({ name }: { name: string }) {
  const cls = "h-[18px] w-[18px] shrink-0";
  switch (name) {
    case "dashboard":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 3v18h18" />
          <path d="M7 16v-4" />
          <path d="M12 16V8" />
          <path d="M17 16v-6" />
        </svg>
      );
    case "rooms":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="2" width="16" height="20" rx="2" />
          <path d="M9 22v-4h6v4" />
          <path d="M8 6h.01" />
          <path d="M16 6h.01" />
          <path d="M12 6h.01" />
          <path d="M12 10h.01" />
          <path d="M12 14h.01" />
          <path d="M16 10h.01" />
          <path d="M16 14h.01" />
          <path d="M8 10h.01" />
          <path d="M8 14h.01" />
        </svg>
      );
    case "bookings":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <path d="M16 2v4" />
          <path d="M8 2v4" />
          <path d="M3 10h18" />
        </svg>
      );
    case "members":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "membership":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="7" height="7" rx="1" />
          <rect x="14" y="3" width="7" height="7" rx="1" />
          <rect x="3" y="14" width="7" height="7" rx="1" />
          <rect x="14" y="14" width="7" height="7" rx="1" />
        </svg>
      );
    case "reports":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
      );
    case "wallet":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 2L11 13" />
          <path d="M22 2l-7 20-4-9-9-4 20-7z" />
        </svg>
      );
    default:
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" y1="12" x2="9" y2="12" />
        </svg>
      );
  }
}

export function OwnerShell({ businessName, ownerName, children }: OwnerShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const initials = ownerName
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  async function handleLogout() {
    setLoggingOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-background lg:flex-row">
      {/* Sidebar Gelap Navy (Jangkar Visual Owner - Mockup 5.1 & 5.2) */}
      <aside className="flex flex-col bg-navy text-primary-foreground lg:w-64 lg:shrink-0">
        <div className="flex items-center justify-between px-5 py-5">
          <Link href="/owner/dashboard" className="flex items-center gap-2.5">
            <span className="h-3 w-3 rounded-full bg-terracotta" />
            <span className="font-heading text-lg font-bold tracking-tight text-white">
              CoSpace
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="min-h-[40px] rounded-[10px] border border-white/20 px-3 text-xs font-semibold text-white hover:bg-white/10 lg:hidden"
            aria-expanded={menuOpen}
            aria-label="Buka menu navigasi"
          >
            {menuOpen ? "Tutup" : "Menu"}
          </button>
        </div>

        <nav
          aria-label="Navigasi Owner"
          className={`${
            menuOpen ? "flex" : "hidden"
          } flex-1 flex-col justify-between pb-5 pt-2 lg:flex`}
        >
          <div className="space-y-1">
            {PRIMARY_NAV.map((item) => {
              const active = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className={`flex min-h-[44px] items-center gap-3 border-l-[3px] px-5 py-2.5 text-sm font-medium transition ${
                    active
                      ? "border-terracotta bg-white/10 font-semibold text-white"
                      : "border-transparent text-white/75 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  <NavIcon name={item.icon} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>

          <div className="mt-6 space-y-1 border-t border-white/10 pt-4">
            <Link
              href="/owner/wallet"
              onClick={() => setMenuOpen(false)}
              className={`flex min-h-[44px] items-center gap-3 border-l-[3px] px-5 py-2.5 text-sm font-medium transition ${
                pathname.startsWith("/owner/wallet")
                  ? "border-terracotta bg-white/10 font-semibold text-white"
                  : "border-transparent text-white/75 hover:bg-white/5 hover:text-white"
              }`}
            >
              <NavIcon name="wallet" />
              <span>Saldo & Pencairan</span>
            </Link>
            <button
              type="button"
              disabled={loggingOut}
              onClick={handleLogout}
              className="flex min-h-[44px] w-full items-center gap-3 border-l-[3px] border-transparent px-5 py-2.5 text-left text-sm font-medium text-white/75 transition hover:bg-white/5 hover:text-white disabled:opacity-60"
            >
              <NavIcon name="logout" />
              <span>{loggingOut ? "Keluar..." : "Keluar"}</span>
            </button>
          </div>
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border bg-surface px-6 py-4">
          <div>
            <p className="font-heading text-base font-bold text-ink sm:text-lg">
              {businessName}
            </p>
            <p className="text-xs text-text-secondary">
              Panel Pengelola Coworking Space
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-navy to-teal font-heading text-xs font-bold text-white">
              {initials || "OW"}
            </div>
            <div className="text-left">
              <p className="font-heading text-sm font-bold leading-tight text-ink">
                {ownerName}
              </p>
              <p className="text-xs text-text-secondary">
                Owner · Terverifikasi
              </p>
            </div>
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
