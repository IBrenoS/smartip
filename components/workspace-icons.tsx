import type { ReactNode } from "react";

export type WorkspaceIconName = "overview" | "vehicles" | "physics" | "simulation" | "mathematics" | "comparison" | "expand" | "collapse";

const paths: Record<WorkspaceIconName, ReactNode> = {
  overview: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
  vehicles: <><path d="M4 15V10l2-4h12l2 4v5"/><path d="M4 15h16M6 10h12"/><circle cx="7" cy="16" r="2"/><circle cx="17" cy="16" r="2"/></>,
  physics: <><circle cx="12" cy="12" r="1.5"/><ellipse cx="12" cy="12" rx="9" ry="3.5"/><ellipse cx="12" cy="12" rx="9" ry="3.5" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.5" transform="rotate(120 12 12)"/></>,
  simulation: <><circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4V8Z"/></>,
  mathematics: <><path d="M4 4v16h16"/><path d="M7 16c2-1 3-7 6-7s3 5 6 3"/></>,
  comparison: <><path d="M3 5h7v14H3zM14 5h7v14h-7z"/><path d="M6 10h1M6 14h1M17 10h1M17 14h1"/></>,
  expand: <><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16m5-11 3 3-3 3"/></>,
  collapse: <><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16m7-11-3 3 3 3"/></>,
};

export function WorkspaceIcon({ name }: { name: WorkspaceIconName }) {
  return <svg data-workspace-icon={name} aria-hidden="true" focusable="false" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}
