"use client";

import { useId, type InputHTMLAttributes } from "react";

export interface AxisCheckboxProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "onChange"> {
  label: string;
  checked?: boolean;
  onChange?: (checked: boolean) => void;
  containerClassName?: string;
}

export function AxisCheckbox({
  label,
  checked = false,
  onChange,
  disabled = false,
  id,
  className = "",
  containerClassName = "",
  ...rest
}: AxisCheckboxProps) {
  const generatedId = useId();
  const checkboxId = id ?? generatedId;

  const wrapperClasses = [
    "axis-checkbox",
    disabled ? "axis-checkbox--disabled" : "",
    containerClassName,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <label htmlFor={checkboxId} className={wrapperClasses}>
      <input
        id={checkboxId}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange?.(event.target.checked)}
        className={`axis-checkbox__input ${className}`.trim()}
        {...rest}
      />
      <span aria-hidden="true" className="axis-checkbox__box">
        {checked && (
          <svg width="12" height="10" viewBox="0 0 12 10" fill="none">
            <path
              d="M1.5 5.2L4.5 8.2L10.5 1.8"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </span>
      <span className="axis-text-body-small">{label}</span>
    </label>
  );
}
