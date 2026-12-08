import type { ReactNode } from "react";

export type BadgeVariant = "success" | "warning" | "danger" | "info" | "neutral";

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  success: "bg-success-surface text-success-text",
  warning: "bg-warning-surface text-warning-text",
  danger: "bg-danger-surface text-danger-text",
  info: "bg-info-surface text-info-text",
  neutral: "bg-disabled-surface text-text-secondary",
};

interface BadgeProps {
  variant?: BadgeVariant;
  children: ReactNode;
  className?: string;
}

export function Badge({
  variant = "neutral",
  children,
  className = "",
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold leading-none ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </span>
  );
}

const STATUS_MAP: Record<string, { label: string; variant: BadgeVariant }> = {
  terkonfirmasi: { label: "Terkonfirmasi", variant: "success" },
  lunas: { label: "Lunas", variant: "success" },
  aktif: { label: "Aktif", variant: "success" },
  terverifikasi: { label: "Terverifikasi", variant: "success" },
  berhasil: { label: "Berhasil", variant: "success" },
  menunggu_bayar: { label: "Menunggu Bayar", variant: "warning" },
  menunggu: { label: "Menunggu Verifikasi", variant: "warning" },
  diajukan: { label: "Diajukan", variant: "warning" },
  diproses: { label: "Diproses", variant: "warning" },
  dibatalkan: { label: "Dibatalkan", variant: "danger" },
  ditolak: { label: "Ditolak", variant: "danger" },
  gagal: { label: "Gagal", variant: "danger" },
  kedaluwarsa: { label: "Kedaluwarsa", variant: "danger" },
  nonaktif: { label: "Nonaktif", variant: "danger" },
  selesai: { label: "Selesai", variant: "info" },
  checked_in: { label: "Check-in", variant: "info" },
};

export function StatusBadge({
  status,
  labelOverride,
  className = "",
}: {
  status: string;
  labelOverride?: string;
  className?: string;
}) {
  const key = status.toLowerCase();
  const mapped = STATUS_MAP[key] ?? {
    label: status.replaceAll("_", " "),
    variant: "neutral" as BadgeVariant,
  };
  return (
    <Badge variant={mapped.variant} className={className}>
      {labelOverride ?? mapped.label}
    </Badge>
  );
}
