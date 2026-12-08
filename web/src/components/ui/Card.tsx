import type { ReactNode } from "react";

interface CardProps {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
}

export function Card({
  children,
  className = "",
  interactive = false,
}: CardProps) {
  return (
    <div
      className={`rounded-[18px] border border-border bg-surface ${
        interactive
          ? "transition-all duration-150 hover:border-teal/40 hover:shadow-[0_6px_20px_rgba(30,58,95,0.06)]"
          : ""
      } ${className}`}
    >
      {children}
    </div>
  );
}
