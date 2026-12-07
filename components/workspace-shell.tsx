"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AxisButton, AxisWorkspaceSidebar, AxisWorkspaceTopbar, useAxisTheme } from "@/components/axis";
import { useSharedScenario } from "@/components/scenario-provider";
import { WorkspaceIcon } from "@/components/workspace-icons";
import { MARKET_PRICES } from "@/lib/scientific-market-data";
import { getVehicleById } from "@/lib/vehicle-catalog";
import "./workspace.css";

const NAV_ITEMS = [
  { id: "overview", label: "Visão geral", icon: <WorkspaceIcon name="overview" />, href: "/" },
  { id: "vehicles", label: "Veículos", icon: <WorkspaceIcon name="vehicles" />, href: "/vehicles" },
  { id: "simulation", label: "Simulação", icon: <WorkspaceIcon name="simulation" />, href: "/simulation" },
  { id: "mathematics", label: "Matemática", icon: <WorkspaceIcon name="mathematics" />, href: "/mathematics" },
  { id: "comparison", label: "Comparação", icon: <WorkspaceIcon name="comparison" />, href: "/comparison" },
] as const;

const SIDEBAR_KEY = "smarttrip-sidebar-collapsed";

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    vehicle,
    selectedVehicle,
    energySource,
    mathStudy,
    importedSegmentContext,
    simulationMode,
    tripPlanner,
    tripVehicle,
    confirmedTripPlan,
  } = useSharedScenario();
  const { preference, setPreference, hydrated } = useAxisTheme();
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
  const studyProfileName = getVehicleById(mathStudy.result.profileId)?.title ?? mathStudy.result.profileId;

  let scenarioSummary: string;
  if (pathname === "/vehicles") {
    scenarioSummary = `Catálogo de veículos · Em visualização: ${selectedVehicle.title}`;
  } else if (pathname === "/simulation") {
    scenarioSummary =
      simulationMode === "planner"
        ? `Planejamento em Salvador · ${tripVehicle.title} · ${MARKET_PRICES[tripPlanner.energySource].label}`
        : `Movimento uniforme · ${vehicle.title} · ${MARKET_PRICES[energySource].label}`;
  } else if (pathname === "/mathematics") {
    scenarioSummary = importedSegmentContext
      ? `Estudo matemático · Trecho de rota · ${studyProfileName}`
      : `Estudo matemático · ${studyProfileName} · ${MARKET_PRICES[mathStudy.input.source].label}`;
  } else if (pathname === "/comparison") {
    scenarioSummary = confirmedTripPlan
      ? `Comparação · Viagem confirmada (${confirmedTripPlan.vehicle.title})`
      : tripPlanner.resolvedRoute
        ? `Comparação · Viagem planejada (${tripVehicle.title})`
        : `Comparação · Estudo atual (${studyProfileName})`;
  } else {
    scenarioSummary = confirmedTripPlan
      ? `Viagem confirmada · ${confirmedTripPlan.origin.label} → ${confirmedTripPlan.destination.label}`
      : tripPlanner.resolvedRoute
        ? `Viagem planejada · ${tripPlanner.resolvedRoute.origin.label} → ${tripPlanner.resolvedRoute.destination.label}`
        : `Estudo matemático · ${studyProfileName} · ${MARKET_PRICES[mathStudy.input.source].label}`;
  }

  return (
    <div className="smarttrip-shell">
      <AxisWorkspaceTopbar
        brandSubtitle="OTIMIZAÇÃO NO COTIDIANO"
        scenarioSummary={scenarioSummary}
        actions={
          <label className="smarttrip-theme-control axis-text-label">Tema
            <select aria-label="Tema" value={preference} disabled={!hydrated} onChange={(event) => setPreference(event.target.value as "light" | "dark" | "system")}>
              <option value="system">Sistema</option><option value="light">Claro</option><option value="dark">Escuro</option>
            </select>
          </label>
        }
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
