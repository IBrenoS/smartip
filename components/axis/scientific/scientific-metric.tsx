import type { HTMLAttributes } from "react";

export type AxisScientificMetricKind =
  | "drag"
  | "rolling"
  | "traction"
  | "airflow"
  | "power"
  | "unavailable";

export type AxisScientificMetricLayout = "card" | "compact";

export interface AxisScientificMetricProps extends HTMLAttributes<HTMLDivElement> {
  kind?: AxisScientificMetricKind;
  layout?: AxisScientificMetricLayout;
  label: string;
  value: string;
  unit?: string;
  caption?: string;
  bordered?: boolean;
}

export function AxisScientificMetric({
  kind = "power",
  layout = "card",
  label,
  value,
  unit,
  caption,
  bordered = false,
  className = "",
  ...rest
}: AxisScientificMetricProps) {
  const classes = [
    "axis-scientific-metric",
    `axis-scientific-metric--${kind}`,
    layout === "compact" ? "axis-scientific-metric--compact" : "",
    bordered ? "axis-surface--bordered" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={classes} {...rest}>
      <div className="axis-scientific-metric__head">
        <span aria-hidden="true" className="axis-scientific-metric__dot" />
        <span className="axis-scientific-metric__label axis-text-label">{label}</span>
      </div>
      <div className="axis-scientific-metric__value-row">
        <span
          className={
            layout === "compact"
              ? "axis-text-telemetry-md axis-tabular"
              : "axis-text-telemetry-lg axis-tabular"
          }
        >
          {value}
        </span>
        {unit && <span className="axis-scientific-metric__unit axis-text-body-small">{unit}</span>}
      </div>
      {caption && (
        <span className="axis-scientific-metric__caption axis-text-caption">{caption}</span>
      )}
    </div>
  );
}
