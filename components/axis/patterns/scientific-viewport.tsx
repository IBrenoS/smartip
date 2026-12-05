import type { HTMLAttributes, ReactNode } from "react";

export interface AxisScientificViewportProps extends HTMLAttributes<HTMLElement> {
  title: string;
  subtitle?: string;
  children?: ReactNode;
  toolbar?: ReactNode;
  footerLeft?: string;
  footerRight?: string;
  bordered?: boolean;
}

export function AxisScientificViewport({
  title,
  subtitle,
  children,
  toolbar,
  footerLeft,
  footerRight,
  bordered = false,
  className = "",
  ...rest
}: AxisScientificViewportProps) {
  return (
    <section
      className={`axis-viewport-pattern ${bordered ? "axis-surface--bordered" : ""} ${className}`.trim()}
      {...rest}
    >
      <div className="axis-viewport-pattern__head">
        <span className="axis-text-label" style={{ color: "var(--axis-text-primary)" }}>
          {title}
        </span>
        {subtitle && (
          <span className="axis-text-caption" style={{ color: "var(--axis-text-secondary)" }}>
            {subtitle}
          </span>
        )}
      </div>

      <div className="axis-viewport-pattern__slot">
        {children ?? (
          <>
            <span className="axis-text-heading-2">VIEWPORT 3D</span>
            <span className="axis-text-body-small" style={{ color: "var(--axis-text-secondary)" }}>
              Slot reservado para cena espacial do SmartTrip
            </span>
          </>
        )}
      </div>

      {toolbar}

      {(footerLeft || footerRight) && (
        <div className="axis-viewport-pattern__foot axis-text-caption" style={{ color: "var(--axis-text-secondary)" }}>
          <span>{footerLeft}</span>
          <span>{footerRight}</span>
        </div>
      )}
    </section>
  );
}
