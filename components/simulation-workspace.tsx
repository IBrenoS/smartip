"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { AxisButton } from "@/components/axis";
import Studio from "@/components/studio";
import "./simulation-workspace.css";

const NavigationPlanner = dynamic(
  () => import("@/components/navigation/navigation-planner").then((mod) => mod.NavigationPlanner),
  {
    ssr: false,
    loading: () => <div className="sim-workspace__loading">Carregando planejamento geográfico de Salvador…</div>,
  },
);

export type SimulationMode = "uniform" | "planner";

export function SimulationWorkspace() {
  const [mode, setMode] = useState<SimulationMode>("uniform");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("mode") === "planner") {
      setMode("planner");
    }
  }, []);

  return (
    <div className={`sim-workspace ${mode === "planner" ? "sim-workspace--planner" : ""}`}>
      <div className="sim-workspace__modebar" role="region" aria-label="Modo do ambiente de simulação">
        <div className="sim-workspace__modebar-buttons" role="tablist" aria-label="Alternar entre simulação uniforme e planejamento em Salvador">
          <AxisButton
            role="tab"
            aria-selected={mode === "uniform"}
            variant={mode === "uniform" ? "primary" : "secondary"}
            size="small"
            onClick={() => setMode("uniform")}
          >
            Simulação uniforme 3D
          </AxisButton>
          <AxisButton
            role="tab"
            aria-selected={mode === "planner"}
            variant={mode === "planner" ? "primary" : "secondary"}
            size="small"
            onClick={() => setMode("planner")}
          >
            Planejamento em Salvador
          </AxisButton>
        </div>
        <span className="sim-workspace__modebar-note">
          {mode === "planner"
            ? "Navegação geográfica real e otimização por trecho (M05); simulação uniforme mantida até M06."
            : "Simulação cinemática em pista uniforme (M01–M04) mantida temporariamente até M06."}
        </span>
      </div>
      {mode === "planner" ? <NavigationPlanner /> : <Studio />}
    </div>
  );
}
