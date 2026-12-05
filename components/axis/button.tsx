"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

export type AxisButtonVariant = "primary" | "secondary" | "ghost" | "destructive";
export type AxisButtonSize = "small" | "medium" | "large";

export interface AxisButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: AxisButtonVariant;
  size?: AxisButtonSize;
  loading?: boolean;
  loadingText?: string;
  fullWidth?: boolean;
  iconLeft?: ReactNode;
  iconRight?: ReactNode;
}

export function AxisButton({
  variant = "primary",
  size = "medium",
  loading = false,
  loadingText,
  fullWidth = false,
  disabled = false,
  type = "button",
  className = "",
  style,
  iconLeft,
  iconRight,
  children,
  ...rest
}: AxisButtonProps) {
  const isDisabled = disabled || loading;

  const classes = [
    "axis-button",
    `axis-button--${variant}`,
    `axis-button--${size}`,
    loading ? "axis-button--loading" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      type={type}
      className={classes}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      style={fullWidth ? { width: "100%", ...style } : style}
      {...rest}
    >
      {iconLeft}
      <span>{loading && loadingText ? loadingText : children}</span>
      {loading ? (
        <span aria-hidden="true" style={{ fontWeight: 600 }}>
          …
        </span>
      ) : (
        iconRight
      )}
    </button>
  );
}
