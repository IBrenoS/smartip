"use client";

import { useId, type SelectHTMLAttributes } from "react";

export interface AxisSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface AxisSelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "size"> {
  label: string;
  options: readonly AxisSelectOption[];
  hint?: string;
  error?: string;
  containerClassName?: string;
}

export function AxisSelect({
  label,
  options,
  hint,
  error,
  id,
  disabled = false,
  className = "",
  containerClassName = "",
  ...rest
}: AxisSelectProps) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const descriptionId = hint || error ? `${selectId}-desc` : undefined;
  const isInvalid = Boolean(error);

  const controlClasses = [
    "axis-field__control",
    isInvalid ? "axis-field__control--invalid" : "",
    disabled ? "axis-field__control--disabled" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={`axis-field ${containerClassName}`.trim()}>
      <label htmlFor={selectId} className="axis-field__label axis-text-label">
        {label}
      </label>
      <div className={controlClasses}>
        <select
          id={selectId}
          disabled={disabled}
          aria-invalid={isInvalid || undefined}
          aria-describedby={descriptionId}
          className={`axis-field__select ${className}`.trim()}
          {...rest}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value} disabled={option.disabled}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      {(error || hint) && (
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
