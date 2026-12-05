"use client";

import { useId } from "react";

export interface AxisSwitchProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
  className?: string;
}

export function AxisSwitch({
  label,
  checked,
  onChange,
  disabled = false,
  id,
  className = "",
}: AxisSwitchProps) {
  const generatedId = useId();
  const switchId = id ?? generatedId;
  const labelId = `${switchId}-label`;

  return (
    <div className={`axis-switch-wrap ${className}`.trim()}>
      <button
        id={switchId}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        disabled={disabled}
        className="axis-switch"
        onClick={() => {
          if (!disabled) onChange(!checked);
        }}
      >
        <span aria-hidden="true" className="axis-switch__thumb" />
      </button>
      <label
        id={labelId}
        htmlFor={switchId}
        className="axis-text-label"
        style={{
          color: disabled ? "var(--axis-text-secondary)" : "var(--axis-text-primary)",
          cursor: disabled ? "not-allowed" : "pointer",
        }}
      >
        {label}
      </label>
    </div>
  );
}
