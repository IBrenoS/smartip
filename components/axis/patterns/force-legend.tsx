import type { HTMLAttributes } from "react";

export type AxisForceTone = "drag" | "rolling" | "traction" | "airflow" | "accent";

export interface AxisForceLegendItem {
  id: string;
  label: string;
  value: string;
  tone: AxisForceTone;
}

const FORCE_VARS: Record<AxisForceTone, string> = {
  drag: "var(--axis-scientific-drag)",
  rolling: "var(--axis-scientific-roll)",
  traction: "var(--axis-scientific-traction)",
  airflow: "var(--axis-scientific-airflow)",
  accent: "var(--axis-accent)",
};

export interface AxisForceLegendProps extends HTMLAttributes<HTMLDivElement> {
  title: string;
  items: readonly AxisForceLegendItem[];
  bordered?: boolean;
}

export function AxisForceLegend({
  title,
  items,
  bordered = false,
  className = "",
  ...rest
}: AxisForceLegendProps) {
  return (
    <div
      className={`axis-force-legend ${bordered ? "axis-surface--bordered" : ""} ${className}`.trim()}
      {...rest}
    >
      <span className="axis-text-label" style={{ color: "var(--axis-text-primary)" }}>
        {title}
      </span>
      {items.map((item) => (
        <div key={item.id} className="axis-force-legend__row">
          <span className="axis-force-legend__key axis-text-label">
            <span
              aria-hidden="true"
              className="axis-force-legend__swatch"
              style={{ backgroundColor: FORCE_VARS[item.tone] }}
            />
            <span>{item.label}</span>
          </span>
          <span className="axis-text-label axis-tabular" style={{ color: "var(--axis-text-primary)" }}>
            {item.value}
          </span>
        </div>
      ))}
    </div>
  );
}
