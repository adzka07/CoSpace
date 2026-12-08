import type { ButtonHTMLAttributes, ReactNode } from "react";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  variant?: "primary" | "secondary" | "outline" | "danger";
  size?: "sm" | "md";
}

const VARIANT_CLASSES: Record<NonNullable<ButtonProps["variant"]>, string> = {
  primary:
    "bg-terracotta text-accent-foreground hover:bg-terracotta-hover shadow-[0_2px_8px_rgba(194,87,26,0.22)]",
  secondary: "bg-navy text-primary-foreground hover:bg-primary-hover",
  outline:
    "border border-border bg-surface text-text-primary hover:bg-background",
  danger:
    "border border-danger/30 bg-danger-surface text-danger-text hover:bg-danger/10",
};

const SIZE_CLASSES: Record<NonNullable<ButtonProps["size"]>, string> = {
  sm: "min-h-[36px] rounded-[10px] px-3 py-1.5 text-xs",
  md: "min-h-[44px] rounded-[12px] px-4 py-2.5 text-sm",
};

export function Button({
  children,
  variant = "primary",
  size = "md",
  className = "",
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      className={`font-heading inline-flex items-center justify-center gap-2 font-semibold transition-all duration-150 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
    >
      {children}
    </button>
  );
}
