"use client";

import { AxisNavigationItem } from "../navigation-item";
import type { ReactNode } from "react";

export interface AxisSidebarItem {
  id: string;
  label: string;
  shortLabel?: string;
  icon?: ReactNode;
  href?: string;
  disabled?: boolean;
}

export interface AxisWorkspaceSidebarProps {
  sectionLabel?: string;
  collapsedLabel?: string;
  footerLabel?: string;
  items: readonly AxisSidebarItem[];
  activeId: string;
  collapsed?: boolean;
  onSelect?: (id: string) => void;
  ariaLabel?: string;
  className?: string;
}

export function AxisWorkspaceSidebar({
  sectionLabel = "WORKSPACE",
  collapsedLabel = "ST",
  footerLabel = "Preferências",
  items,
  activeId,
  collapsed = false,
  onSelect,
  ariaLabel = "Navegação de laboratórios",
  className = "",
}: AxisWorkspaceSidebarProps) {
  return (
    <nav
      aria-label={ariaLabel}
      className={`axis-workspace-sidebar ${collapsed ? "axis-workspace-sidebar--collapsed" : ""} ${className}`.trim()}
    >
      <span
        className="axis-text-caption"
        style={{
          color: "var(--axis-accent)",
          paddingInline: collapsed ? 0 : "var(--axis-space-12)",
        }}
      >
        {collapsed ? collapsedLabel : sectionLabel}
      </span>

      <div style={{ display: "flex", flexDirection: "column", gap: "var(--axis-space-8)", width: "100%", alignItems: collapsed ? "center" : "stretch" }}>
        {items.map((item) => (
          <AxisNavigationItem
            key={item.id}
            label={item.label}
            shortLabel={item.shortLabel}
            icon={item.icon}
            selected={item.id === activeId}
            collapsed={collapsed}
            disabled={item.disabled}
            href={item.href}
            onClick={onSelect ? () => onSelect(item.id) : undefined}
          />
        ))}
      </div>

      <span
        className="axis-text-caption"
        style={{
          color: "var(--axis-text-secondary)",
          paddingInline: collapsed ? 0 : "var(--axis-space-12)",
          marginTop: "auto",
        }}
      >
        {collapsed ? "…" : footerLabel}
      </span>
    </nav>
  );
}
