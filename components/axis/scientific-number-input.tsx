"use client";

import { useId, type InputHTMLAttributes } from "react";

export type AxisScientificNumberLayout = "vertical" | "compact";

export interface AxisScientificNumberInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  label: string;
  unit?: string;
  hint?: string;
  error?: string;
  layout?: AxisScientificNumberLayout;
  tabular?: boolean;
  containerClassName?: string;
}

export function AxisScientificNumberInput({
  label,
  unit,
  hint,
  error,
  layout = "vertical",
  tabular = true,
  type = "number",
  id,
  disabled = false,
  className = "",
  containerClassName = "",
  ...rest
}: AxisScientificNumberInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const descriptionId = hint || error ? `${inputId}-desc` : undefined;
  const isInvalid = Boolean(error);

  const fieldClasses = [
    "axis-field",
    layout === "compact" ? "axis-field--compact" : "",
    containerClassName,
  ]
    .filter(Boolean)
    .join(" ");

  const controlClasses = [
    "axis-field__control",
    isInvalid ? "axis-field__control--invalid" : "",
    disabled ? "axis-field__control--disabled" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const inputClasses = [
    "axis-field__input",
    tabular ? "axis-tabular" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={fieldClasses}>
      <label htmlFor={inputId} className="axis-field__label axis-text-label">
        {label}
      </label>
      <div className={controlClasses}>
        <input
          id={inputId}
          type={type}
          disabled={disabled}
          aria-invalid={isInvalid || undefined}
          aria-describedby={descriptionId}
          className={inputClasses}
          {...rest}
        />
        {unit && <span className="axis-field__unit axis-text-caption">{unit}</span>}
      </div>
      {layout === "vertical" && (error || hint) && (
        <p
          id={descriptionId}
          className={`axis-field__hint axis-text-caption ${isInvalid ? "axis-field__hint--error" : ""}`.trim()}
        >
          {error ?? hint}
        </p>
      )}
    </div>
  );
}
