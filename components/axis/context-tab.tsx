"use client";

import { useRef, type KeyboardEvent } from "react";

export interface AxisContextTabItem {
  id: string;
  label: string;
  disabled?: boolean;
  tabId?: string;
  panelId?: string;
}

interface AxisContextTabsBaseProps {
  value: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  className?: string;
}

export type AxisContextTabsProps = AxisContextTabsBaseProps & (
  | { mode: "tabs"; items: readonly (AxisContextTabItem & { tabId: string; panelId: string })[] }
  | { mode: "selection"; items: readonly AxisContextTabItem[] }
);

export function AxisContextTabs({
  items,
  value,
  onChange,
  ariaLabel,
  className = "",
  mode,
}: AxisContextTabsProps) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const selectedIndex = items.findIndex((item) => item.id === value && !item.disabled);
  const fallbackIndex = items.findIndex((item) => !item.disabled);

  function moveFocus(startIndex: number, step: 1 | -1) {
    const enabledIndexes = items
      .map((item, idx) => (!item.disabled ? idx : -1))
      .filter((idx) => idx !== -1);
    if (enabledIndexes.length === 0) return;

    const currentPos = enabledIndexes.indexOf(startIndex);
    const nextPos =
      currentPos === -1
        ? 0
        : (currentPos + step + enabledIndexes.length) % enabledIndexes.length;
    const nextIdx = enabledIndexes[nextPos];
    const targetItem = items[nextIdx];
    if (targetItem) {
      onChange(targetItem.id);
      tabRefs.current[nextIdx]?.focus();
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      moveFocus(index, 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      moveFocus(index, -1);
    } else if (event.key === "Home") {
      event.preventDefault();
      const firstIdx = items.findIndex((item) => !item.disabled);
      if (firstIdx !== -1) {
        onChange(items[firstIdx].id);
        tabRefs.current[firstIdx]?.focus();
      }
    } else if (event.key === "End") {
      event.preventDefault();
      for (let idx = items.length - 1; idx >= 0; idx -= 1) {
        if (!items[idx].disabled) {
          onChange(items[idx].id);
          tabRefs.current[idx]?.focus();
          break;
        }
      }
    }
  }

  return (
    <div role={mode === "tabs" ? "tablist" : "group"} aria-label={ariaLabel} className={`axis-tabs ${className}`.trim()}>
      {items.map((item, index) => {
        const selected = item.id === value && !item.disabled;
        return (
          <button
            key={item.id}
            ref={(el) => {
              tabRefs.current[index] = el;
            }}
            type="button"
            id={mode === "tabs" ? item.tabId : undefined}
            role={mode === "tabs" ? "tab" : undefined}
            aria-selected={mode === "tabs" ? selected : undefined}
            aria-pressed={mode === "selection" ? selected : undefined}
            aria-controls={mode === "tabs" ? item.panelId : undefined}
            tabIndex={index === (selectedIndex === -1 ? fallbackIndex : selectedIndex) ? 0 : -1}
            disabled={item.disabled}
            className="axis-tab axis-text-label"
            onClick={() => {
              if (!item.disabled) onChange(item.id);
            }}
            onKeyDown={(e) => handleKeyDown(e, index)}
          >
            <span>{item.label}</span>
            <span aria-hidden="true" className="axis-tab__bar" />
          </button>
        );
      })}
    </div>
  );
}
