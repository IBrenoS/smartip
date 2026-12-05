"use client";

import { useId } from "react";

export interface AxisParameterSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  formatValue?: (value: number) => string;
  minLabel?: string;
  maxLabel?: string;
  onChange: (value: number) => void;
  disabled?: boolean;
  bordered?: boolean;
  id?: string;
  className?: string;
}

export function AxisParameterSlider({
  label,
  value,
  min,
  max,
  step = 1,
  unit = "",
  formatValue,
  minLabel,
  maxLabel,
  onChange,
  disabled = false,
  bordered = false,
  id,
  className = "",
}: AxisParameterSliderProps) {
  const generatedId = useId();
  const sliderId = id ?? generatedId;
  const span = max - min;
  const clamped = Math.min(max, Math.max(min, value));
  const percent = span > 0 ? ((clamped - min) / span) * 100 : 0;

  const displayValue = formatValue
    ? formatValue(clamped)
    : `${clamped}${unit ? ` ${unit}` : ""}`;
  const resolvedMinLabel = minLabel ?? `${min}${unit ? ` ${unit}` : ""}`;
  const resolvedMaxLabel = maxLabel ?? `${max}${unit ? ` ${unit}` : ""}`;

  return (
    <div
      className={`axis-slider-card ${bordered ? "axis-slider-card--bordered" : ""} ${className}`.trim()}
    >
      <div className="axis-slider-card__head">
        <label htmlFor={sliderId} className="axis-slider-card__label axis-text-label">
          {label}
        </label>
        <span className="axis-slider-card__value axis-text-heading-3 axis-tabular">
          {displayValue}
        </span>
      </div>

      <div className="axis-slider__track-wrap">
        <div className="axis-slider__track" aria-hidden="true">
          <div className="axis-slider__fill" style={{ width: `${percent}%` }} />
          <div className="axis-slider__thumb-visual" style={{ left: `${percent}%` }} />
        </div>
        <input
          id={sliderId}
          type="range"
          min={min}
          max={max}
          step={step}
          value={clamped}
          disabled={disabled}
          aria-valuetext={displayValue}
          onChange={(event) => onChange(Number(event.target.value))}
          className="axis-slider__range"
        />
        <span aria-hidden="true" className="axis-slider__focus-ring" />
      </div>

      <div className="axis-slider-card__bounds axis-text-caption axis-tabular">
        <span>{resolvedMinLabel}</span>
        <span>{resolvedMaxLabel}</span>
      </div>
    </div>
  );
}
