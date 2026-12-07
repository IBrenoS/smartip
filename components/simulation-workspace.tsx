"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";
import { AxisButton } from "@/components/axis";
import { useSharedScenario } from "@/components/scenario-provider";
import Studio from "@/components/studio";
import "./simulation-workspace.css";

const NavigationPlanner = dynamic(
  () => import("@/components/navigation/navigation-planner").then((mod) => mod.NavigationPlanner),
  {
    ssr: false,
    loading: () => <div className="sim-workspace__loading">Carregando planejamento geográfico de Salvador…</div>,
  },
);

export type { SimulationMode } from "@/components/scenario-provider";

export function SimulationWorkspace() {
  const { simulationMode: mode, setSimulationMode: setMode } = useSharedScenario();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requested = params.get("mode");
    if (requested === "uniform") {
      setMode("uniform");
    } else if (requested === "planner") {
      setMode("planner");
    }
  }, [setMode]);

  return (
    <div className={`sim-workspace ${mode === "planner" ? "sim-workspace--planner" : ""}`}>
      <div className="sim-workspace__modebar" role="region" aria-label="Modo do ambiente de simulação">
        <div
          className="sim-workspace__modebar-buttons"
          role="tablist"
          aria-label="Alternar entre planejamento em Salvador e experimento de movimento uniforme"
        >
          <AxisButton
            role="tab"
            aria-selected={mode === "planner"}
            variant={mode === "planner" ? "primary" : "secondary"}
            size="small"
            onClick={() => setMode("planner")}
          >
            Planejamento em Salvador
          </AxisButton>
          <AxisButton
            role="tab"
            aria-selected={mode === "uniform"}
            variant={mode === "uniform" ? "primary" : "secondary"}
            size="small"
            onClick={() => setMode("uniform")}
          >
            Experimento de movimento uniforme
          </AxisButton>
        </div>
        <span className="sim-workspace__modebar-note">
          {mode === "planner"
            ? "Planejamento de viagem em Salvador com rotas reais, trânsito simulado e otimização por trecho."
            : "Experimento complementar em pista reta com velocidade constante."}
        </span>
      </div>
      {mode === "planner" ? <NavigationPlanner /> : <Studio />}
    </div>
  );
}
