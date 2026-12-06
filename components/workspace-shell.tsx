"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AxisButton, AxisWorkspaceSidebar, AxisWorkspaceTopbar, useAxisTheme } from "@/components/axis";
import { useSharedScenario } from "@/components/scenario-provider";
import { WorkspaceIcon } from "@/components/workspace-icons";
import "./workspace.css";

const NAV_ITEMS = [
  { id: "overview", label: "Visão geral", icon: <WorkspaceIcon name="overview" />, href: "/" },
  { id: "vehicles", label: "Veículos", icon: <WorkspaceIcon name="vehicles" />, href: "/vehicles" },
  { id: "simulation", label: "Simulação", icon: <WorkspaceIcon name="simulation" />, href: "/simulation" },
  { id: "mathematics", label: "Matemática", icon: <WorkspaceIcon name="mathematics" />, href: "/mathematics" },
  { id: "comparison", label: "Comparação", icon: <WorkspaceIcon name="comparison" />, href: "/comparison" },
  { id: "presentation", label: "Apresentação", icon: <WorkspaceIcon name="presentation" />, href: "/presentation" },
] as const;

const SIDEBAR_KEY = "smarttrip-sidebar-collapsed";

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { label } = useSharedScenario();
  const { preference, setPreference } = useAxisTheme();
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try { setCollapsed(window.localStorage.getItem(SIDEBAR_KEY) === "true"); } catch { /* preferencia local em memoria */ }
  }, []);

  function toggleSidebar() {
    setCollapsed((current) => {
      const next = !current;
      try { window.localStorage.setItem(SIDEBAR_KEY, String(next)); } catch { /* storage indisponivel */ }
      return next;
    });
  }

  const activeId = NAV_ITEMS.find((item) => item.href === pathname)?.id ?? "";
  return (
    <div className="smarttrip-shell">
      <AxisWorkspaceTopbar
        brandSubtitle="OTIMIZAÇÃO NO COTIDIANO"
        scenarioSummary={`Cenário ativo · ${label}`}
        actions={<>
          <AxisButton variant="secondary" onClick={() => router.push("/presentation")}>Apresentar</AxisButton>
          <label className="smarttrip-theme-control axis-text-label">Tema
            <select aria-label="Tema" value={preference} onChange={(event) => setPreference(event.target.value as "light" | "dark" | "system")}>
              <option value="system">Sistema</option><option value="light">Light</option><option value="dark">Dark</option>
            </select>
          </label>
        </>}
      />
      <div className="smarttrip-shell__body">
        <div className="smarttrip-shell__nav">
          <AxisWorkspaceSidebar items={NAV_ITEMS} activeId={activeId} collapsed={collapsed} sectionLabel="AMBIENTES" footerLabel="Preferências" />
          <AxisButton variant="ghost" className="smarttrip-sidebar-toggle" aria-label={collapsed ? "Expandir navegação" : "Recolher navegação"} aria-expanded={!collapsed} onClick={toggleSidebar}>
            <WorkspaceIcon name={collapsed ? "expand" : "collapse"} />{collapsed ? "" : "Recolher"}
          </AxisButton>
        </div>
        <main id="workspace-content" className="smarttrip-shell__content">{children}</main>
      </div>
    </div>
  );
}
