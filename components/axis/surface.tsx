import type { HTMLAttributes, ReactNode } from "react";

export type AxisSurfaceVariant = "surface" | "elevated" | "background";
export type AxisSurfaceRadius = "sm" | "md" | "lg";
export type AxisSurfacePadding = "none" | "sm" | "md" | "lg";

export interface AxisSurfaceProps extends HTMLAttributes<HTMLElement> {
  variant?: AxisSurfaceVariant;
  radius?: AxisSurfaceRadius;
  padding?: AxisSurfacePadding;
  bordered?: boolean;
  as?: "div" | "section" | "article" | "aside";
  children: ReactNode;
}

export function AxisSurface({
  variant = "surface",
  radius = "md",
  padding = "md",
  bordered = false,
  as: Component = "div",
  className = "",
  children,
  ...rest
}: AxisSurfaceProps) {
  const classes = [
    "axis-surface",
    variant !== "surface" ? `axis-surface--${variant}` : "",
    `axis-surface--radius-${radius}`,
    `axis-surface--pad-${padding}`,
    bordered ? "axis-surface--bordered" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <Component className={classes} {...rest}>
      {children}
    </Component>
  );
}
