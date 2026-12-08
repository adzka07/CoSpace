import type { ReactNode } from "react";
import { Card } from "./Card";

interface StatCardProps {
  label: string;
  value: string;
  trend?: string;
  trendTone?: "success" | "warning" | "danger" | "info" | "neutral";
  icon?: ReactNode;
  iconBgClass?: string;
}

const TREND_CLASSES: Record<NonNullable<StatCardProps["trendTone"]>, string> = {
  success: "text-success-text",
  warning: "text-warning-text",
  danger: "text-danger-text",
  info: "text-info-text",
  neutral: "text-text-secondary",
};

export function StatCard({
  label,
  value,
  trend,
  trendTone = "success",
  icon,
  iconBgClass = "bg-primary/10 text-primary",
}: StatCardProps) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <div
          className={`flex h-9 w-9 items-center justify-center rounded-xl ${iconBgClass}`}
        >
          {icon}
        </div>
        <svg
          aria-hidden="true"
          className="h-4 w-4 text-success"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M7 17L17 7" />
          <path d="M8 7h9v9" />
        </svg>
      </div>

      <p className="font-heading mt-4 text-2xl font-bold tracking-tight text-ink">
        {value}
      </p>
      <p className="mt-1 text-xs font-medium text-text-secondary">{label}</p>
      {trend && (
        <p className={`mt-1 text-xs font-semibold ${TREND_CLASSES[trendTone]}`}>
          {trend}
        </p>
      )}
    </Card>
  );
}
