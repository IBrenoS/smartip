import type { HTMLAttributes } from "react";

export type AxisComparisonDeltaTone = "success" | "warning" | "error" | "neutral";

export interface AxisComparisonMetricProps extends HTMLAttributes<HTMLDivElement> {
  eyebrow?: string;
  scenarioALabel: string;
  scenarioAValue: string;
  scenarioANumeric: number;
  scenarioBLabel: string;
  scenarioBValue: string;
  scenarioBNumeric: number;
  deltaLabel: string;
  deltaValue: string;
  deltaTone?: AxisComparisonDeltaTone;
  footnote?: string;
  bordered?: boolean;
}

export function AxisComparisonMetric({
  eyebrow,
  scenarioALabel,
  scenarioAValue,
  scenarioANumeric,
  scenarioBLabel,
  scenarioBValue,
  scenarioBNumeric,
  deltaLabel,
  deltaValue,
  deltaTone = "success",
  footnote,
  bordered = false,
  className = "",
  ...rest
}: AxisComparisonMetricProps) {
  const safeA = Number.isFinite(scenarioANumeric) ? Math.max(0, scenarioANumeric) : 0;
  const safeB = Number.isFinite(scenarioBNumeric) ? Math.max(0, scenarioBNumeric) : 0;
  const maxVal = Math.max(safeA, safeB);
  const widthA = maxVal > 0 ? Math.min(100, (safeA / maxVal) * 100) : 0;
  const widthB = maxVal > 0 ? Math.min(100, (safeB / maxVal) * 100) : 0;

  return (
    <div
      className={`axis-comparison-metric ${bordered ? "axis-surface--bordered" : ""} ${className}`.trim()}
      {...rest}
    >
      {eyebrow && (
        <span className="axis-text-caption" style={{ color: "var(--axis-text-secondary)" }}>
          {eyebrow}
        </span>
      )}

      <div className="axis-comparison-metric__pair">
        <div className="axis-comparison-metric__scenario">
          <span className="axis-text-label" style={{ color: "var(--axis-text-secondary)" }}>
            {scenarioALabel}
          </span>
          <span className="axis-text-telemetry-md axis-tabular">{scenarioAValue}</span>
        </div>

        <div className="axis-comparison-metric__scenario">
          <span className="axis-text-label" style={{ color: "var(--axis-text-secondary)" }}>
            {scenarioBLabel}
          </span>
          <span className="axis-text-telemetry-md axis-tabular">{scenarioBValue}</span>
        </div>
      </div>

      <div className="axis-comparison-metric__bars" aria-hidden="true">
        <div className="axis-comparison-metric__track">
          <div className="axis-comparison-metric__bar axis-comparison-metric__bar--a" style={{ width: `${widthA}%` }} />
        </div>
        <div className="axis-comparison-metric__track">
          <div className="axis-comparison-metric__bar axis-comparison-metric__bar--b" style={{ width: `${widthB}%` }} />
        </div>
      </div>

      <div className={`axis-comparison-metric__delta axis-comparison-metric__delta--${deltaTone}`}>
        <span className="axis-text-label">{deltaLabel}</span>
        <span className="axis-text-telemetry-md axis-tabular">{deltaValue}</span>
      </div>

      {footnote && (
        <p className="axis-text-caption" style={{ color: "var(--axis-text-secondary)", margin: 0 }}>
          {footnote}
        </p>
      )}
    </div>
  );
}
