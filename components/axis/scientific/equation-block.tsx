import type { HTMLAttributes, ReactNode } from "react";

export interface AxisEquationFraction {
  lhs?: string;
  numerator: string;
  denominator: string;
  rhsSuffix?: string;
}

export interface AxisEquationBlockProps extends HTMLAttributes<HTMLDivElement> {
  eyebrow?: string;
  title: string;
  formula?: string;
  fraction?: AxisEquationFraction;
  formulaSlot?: ReactNode;
  substitutionLabel?: string;
  substitution?: string;
  resultLabel?: string;
  resultValue: string;
  interpretation?: string;
  bordered?: boolean;
}

export function AxisEquationBlock({
  eyebrow,
  title,
  formula,
  fraction,
  formulaSlot,
  substitutionLabel = "SUBSTITUIÇÃO DOS PARÂMETROS",
  substitution,
  resultLabel = "Resultado",
  resultValue,
  interpretation,
  bordered = false,
  className = "",
  ...rest
}: AxisEquationBlockProps) {
  return (
    <article
      className={`axis-equation-block ${bordered ? "axis-surface--bordered" : ""} ${className}`.trim()}
      {...rest}
    >
      {eyebrow && (
        <span className="axis-text-caption" style={{ color: "var(--axis-text-secondary)" }}>
          {eyebrow}
        </span>
      )}
      <h3 className="axis-text-heading-2">{title}</h3>

      <div className="axis-formula-plate">
        {formulaSlot ? (
          formulaSlot
        ) : fraction ? (
          <div className="axis-formula-row">
            {fraction.lhs && <span className="axis-text-heading-2">{fraction.lhs}</span>}
            <span className="axis-fraction">
              <span className="axis-text-heading-3">{fraction.numerator}</span>
              <span aria-hidden="true" className="axis-fraction-bar" />
              <span className="axis-text-heading-3">{fraction.denominator}</span>
            </span>
            {fraction.rhsSuffix && <span className="axis-text-heading-2">{fraction.rhsSuffix}</span>}
          </div>
        ) : (
          <div className="axis-text-heading-3">{formula}</div>
        )}
      </div>

      {substitution && (
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--axis-space-4)" }}>
          <span className="axis-text-caption" style={{ color: "var(--axis-text-secondary)" }}>
            {substitutionLabel}
          </span>
          <div className="axis-text-body axis-tabular">{substitution}</div>
        </div>
      )}

      <div className="axis-equation-block__result">
        <span className="axis-text-label" style={{ color: "var(--axis-text-secondary)" }}>
          {resultLabel}
        </span>
        <span className="axis-text-telemetry-md axis-tabular">{resultValue}</span>
      </div>

      {interpretation && (
        <p className="axis-text-body-small" style={{ color: "var(--axis-text-secondary)", margin: 0 }}>
          {interpretation}
        </p>
      )}
    </article>
  );
}
