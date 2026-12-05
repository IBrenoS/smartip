import type { HTMLAttributes, ReactNode } from "react";

export type AxisBadgeTone =
  | "neutral"
  | "accent"
  | "information"
  | "success"
  | "warning"
  | "error";

export interface AxisBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: AxisBadgeTone;
  showDot?: boolean;
  children: ReactNode;
}

export function AxisBadge({
  tone = "neutral",
  showDot = true,
  className = "",
  children,
  ...rest
}: AxisBadgeProps) {
  return (
    <span className={`axis-badge axis-badge--${tone} axis-text-label ${className}`.trim()} {...rest}>
      {showDot && <span aria-hidden="true" className="axis-badge__dot" />}
      <span>{children}</span>
    </span>
  );
}
