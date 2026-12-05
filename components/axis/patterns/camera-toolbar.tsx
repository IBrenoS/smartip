"use client";

export interface AxisCameraToolbarItem {
  id: string;
  label: string;
  disabled?: boolean;
}

export interface AxisCameraToolbarProps {
  items: readonly AxisCameraToolbarItem[];
  activeId?: string;
  onSelect: (id: string) => void;
  resetLabel?: string;
  onReset?: () => void;
  ariaLabel?: string;
  className?: string;
}

export function AxisCameraToolbar({
  items,
  activeId,
  onSelect,
  resetLabel,
  onReset,
  ariaLabel = "Vistas da câmera 3D",
  className = "",
}: AxisCameraToolbarProps) {
  return (
    <div role="toolbar" aria-label={ariaLabel} className={`axis-camera-toolbar ${className}`.trim()}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          disabled={item.disabled}
          aria-pressed={item.id === activeId}
          className="axis-camera-toolbar__btn axis-text-label"
          onClick={() => onSelect(item.id)}
        >
          {item.label}
        </button>
      ))}
      {resetLabel && onReset && (
        <button
          type="button"
          aria-pressed={false}
          className="axis-camera-toolbar__btn axis-text-label"
          onClick={onReset}
        >
          {resetLabel}
        </button>
      )}
    </div>
  );
}
