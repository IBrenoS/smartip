"use client";

import { useId, type InputHTMLAttributes } from "react";

export interface AxisInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  label: string;
  hint?: string;
  error?: string;
  containerClassName?: string;
}

export function AxisInput({
  label,
  hint,
  error,
  id,
  disabled = false,
  className = "",
  containerClassName = "",
  ...rest
}: AxisInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const descriptionId = hint || error ? `${inputId}-desc` : undefined;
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
      <label htmlFor={inputId} className="axis-field__label axis-text-label">
        {label}
      </label>
      <div className={controlClasses}>
        <input
          id={inputId}
          disabled={disabled}
          aria-invalid={isInvalid || undefined}
          aria-describedby={descriptionId}
          className={`axis-field__input ${className}`.trim()}
          {...rest}
        />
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
