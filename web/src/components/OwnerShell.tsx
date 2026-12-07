"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LogoutButton } from "./LogoutButton";

interface OwnerShellProps {
  businessName: string;
  ownerName: string;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/owner/dashboard", label: "Dashboard" },
  { href: "/owner/rooms", label: "Ruangan" },
  { href: "/owner/bookings", label: "Booking" },
  { href: "/owner/members", label: "Member" },
  { href: "/owner/membership", label: "Membership" },
  { href: "/owner/reports", label: "Laporan" },
  { href: "/owner/wallet", label: "Saldo & Pencairan" },
];

export function OwnerShell({ businessName, ownerName, children }: OwnerShellProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="flex min-h-screen flex-col bg-background lg:flex-row">
      {/* Sidebar Desktop + Toggle Mobile */}
      <aside className="border-b border-border bg-surface lg:w-64 lg:shrink-0 lg:border-r lg:border-b-0">
        <div className="flex items-center justify-between px-5 py-4 lg:border-b lg:border-border">
          <div>
            <span className="text-lg font-bold text-primary">CoSpace</span>
            <p className="text-xs font-medium text-secondary">Panel Owner</p>
          </div>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="min-h-[44px] rounded-lg border border-border px-3 text-sm font-medium text-text-primary lg:hidden"
            aria-expanded={menuOpen}
            aria-label="Buka menu navigasi"
          >
            {menuOpen ? "Tutup" : "Menu"}
          </button>
        </div>

        <nav
          aria-label="Navigasi Owner"
          className={`${menuOpen ? "block" : "hidden"} space-y-1 px-3 pb-4 pt-2 lg:block`}
        >
          {NAV_ITEMS.map((item) => {
            const active = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className={`flex min-h-[44px] items-center rounded-lg px-3 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-primary text-primary-foreground"
                    : "text-text-primary hover:bg-background"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Main Area */}
      <div className="flex flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border bg-surface px-6 py-4">
          <div>
            <h1 className="text-lg font-bold text-primary sm:text-xl">
              {businessName}
            </h1>
            <p className="text-xs text-text-secondary">
              Pengelola: {ownerName}
            </p>
          </div>
          <LogoutButton />
        </header>

        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
