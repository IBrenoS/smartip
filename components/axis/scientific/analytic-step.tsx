import type { HTMLAttributes } from "react";

export interface AxisAnalyticStepProps extends HTMLAttributes<HTMLElement> {
  stepLabel: string;
  title: string;
  expression: string;
  explanation?: string;
  bordered?: boolean;
}

export function AxisAnalyticStep({
  stepLabel,
  title,
  expression,
  explanation,
  bordered = false,
  className = "",
  ...rest
}: AxisAnalyticStepProps) {
  return (
    <article
      className={`axis-analytic-step ${bordered ? "axis-surface--bordered" : ""} ${className}`.trim()}
      {...rest}
    >
      <span className="axis-text-caption" style={{ color: "var(--axis-accent)" }}>
        {stepLabel}
      </span>
      <h3 className="axis-text-heading-2">{title}</h3>
      <div className="axis-text-heading-3 axis-tabular">{expression}</div>
      {explanation && (
        <p className="axis-text-body-small" style={{ color: "var(--axis-text-secondary)", margin: 0 }}>
          {explanation}
        </p>
      )}
    </article>
  );
}
