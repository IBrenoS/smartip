import type { ReactNode } from "react";

export interface AxisWorkspaceTopbarProps {
  brandTitle?: string;
  brandSubtitle?: string;
  scenarioSummary?: string;
  actions?: ReactNode;
  className?: string;
}

export function AxisWorkspaceTopbar({
  brandTitle = "SmartTrip",
  brandSubtitle = "ENGINEERING STUDIO",
  scenarioSummary,
  actions,
  className = "",
}: AxisWorkspaceTopbarProps) {
  return (
    <header className={`axis-workspace-topbar ${className}`.trim()}>
      <div className="axis-workspace-topbar__brand">
        <strong className="axis-text-heading-3">{brandTitle}</strong>
        <span className="axis-text-caption" style={{ color: "var(--axis-text-secondary)" }}>
          {brandSubtitle}
        </span>
      </div>

      <div className="axis-workspace-topbar__actions">
        {scenarioSummary && (
          <span className="axis-text-label" style={{ color: "var(--axis-text-secondary)" }}>
            {scenarioSummary}
          </span>
        )}
        {actions}
      </div>
    </header>
  );
}
