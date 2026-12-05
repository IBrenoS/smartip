"use client";

import Link from "next/link";
import type { ReactNode } from "react";

export interface AxisNavigationItemProps {
  label: string;
  shortLabel?: string;
  selected?: boolean;
  collapsed?: boolean;
  disabled?: boolean;
  href?: string;
  onClick?: () => void;
  icon?: ReactNode;
  className?: string;
}

export function AxisNavigationItem({
  label,
  shortLabel,
  selected = false,
  collapsed = false,
  disabled = false,
  href,
  onClick,
  icon,
  className = "",
}: AxisNavigationItemProps) {
  const classes = [
    "axis-nav-item",
    "axis-text-label",
    selected ? "axis-nav-item--selected" : "",
    collapsed ? "axis-nav-item--collapsed" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const content = collapsed ? (
    icon ? <span className="axis-nav-item__icon">{icon}</span> : <span>{shortLabel ?? label.slice(0, 2).toUpperCase()}</span>
  ) : (
    <>
      <span aria-hidden="true" className="axis-nav-item__indicator" />
      {icon && <span className="axis-nav-item__icon">{icon}</span>}
      <span>{label}</span>
    </>
  );

  if (href && !disabled) {
    return (
      <Link
        href={href}
        aria-label={collapsed ? label : undefined}
        title={collapsed ? label : undefined}
        aria-current={selected ? "page" : undefined}
        className={classes}
      >
        {content}
      </Link>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={collapsed ? label : undefined}
      title={collapsed ? label : undefined}
      aria-current={selected ? "page" : undefined}
      onClick={onClick}
      className={classes}
    >
      {content}
    </button>
  );
}
