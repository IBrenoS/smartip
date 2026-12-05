import type { HTMLAttributes } from "react";

export type AxisProgressState = "ready" | "running" | "paused" | "completed";

const STATE_LABELS: Record<AxisProgressState, string> = {
  ready: "Pronto",
  running: "Em execução",
  paused: "Pausado",
  completed: "Concluído",
};

export interface AxisProgressProps extends HTMLAttributes<HTMLDivElement> {
  state?: AxisProgressState;
  value: number;
  label?: string;
  valueText?: string;
  bordered?: boolean;
}

export function AxisProgress({
  state = "ready",
  value,
  label,
  valueText,
  bordered = false,
  className = "",
  ...rest
}: AxisProgressProps) {
  const clamped = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
  const resolvedLabel = label ?? STATE_LABELS[state];
  const formattedValue = valueText ?? `${Math.round(clamped)}%`;

  return (
    <div
      className={`axis-progress ${bordered ? "axis-surface--bordered" : ""} ${className}`.trim()}
      {...rest}
    >
      <div className="axis-progress__head">
        <span className="axis-progress__label axis-text-label">{resolvedLabel}</span>
        <span className="axis-progress__value axis-text-label axis-tabular">{formattedValue}</span>
      </div>
      <div
        role="progressbar"
        aria-label={resolvedLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(clamped)}
        aria-valuetext={`${resolvedLabel}: ${formattedValue}`}
        className="axis-progress__track"
      >
        <div className="axis-progress__fill" style={{ width: `${clamped}%` }} />
      </div>
    </div>
  );
}
