"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { EXPERIMENTAL_PHYSICS, validatePhysicalScenario } from "@/lib/physics";
import type { PhysicsParameters } from "@/lib/physics";
import { validateConfig, WHEEL_RADIUS_M } from "@/lib/kinematics";
import type { SimulationConfig } from "@/lib/kinematics";
import { useSimulation } from "@/lib/use-simulation";
import type { WheelName } from "@/lib/asset";

export const ZERO_WHEEL_ANGLES: Record<WheelName, number> = {
  Wheel_FL: 0, Wheel_FR: 0, Wheel_RL: 0, Wheel_RR: 0,
};

export const EXPERIMENTAL_EXAMPLE: SimulationConfig = {
  speedKmh: 72,
  totalDistanceM: 100,
  timeScale: 1,
  radiusM: WHEEL_RADIUS_M,
};

function SharedScenarioProviderInner({ children }: { children: React.ReactNode }) {
  const motion = useSimulation();
  const [parameters, setParametersState] = useState<PhysicsParameters>({ ...EXPERIMENTAL_PHYSICS });
  const [id, setId] = useState("session-initial");
  const [label, setLabel] = useState("Hatchback experimental");
  const [sourceExample, setSourceExample] = useState<"experimental" | null>(null);
  const [draftUrl, setDraftUrl] = useState("/smarttrip-vehicle.glb");
  const [loadedUrl, setLoadedUrl] = useState("/smarttrip-vehicle.glb");
  const [manualAngles, setManualAngles] = useState<Record<WheelName, number>>(ZERO_WHEEL_ANGLES);
  const [selectedWheel, setSelectedWheel] = useState<WheelName | null>("Wheel_FL");

  const configure = useCallback((config: SimulationConfig) => {
    validateConfig(config);
    validatePhysicalScenario({ ...parameters, speedKmh: config.speedKmh, totalDistanceM: config.totalDistanceM });
    motion.configure(config);
    setSourceExample(null);
  }, [motion, parameters]);

  const setParameters = useCallback((next: PhysicsParameters) => {
    validatePhysicalScenario({ ...next, speedKmh: motion.display.config.speedKmh, totalDistanceM: motion.display.config.totalDistanceM });
    setParametersState(next);
    setSourceExample(null);
  }, [motion.display.config]);

  const selectExperimentalExample = useCallback(() => {
    if (motion.display.status !== "ready" || motion.display.config.speedKmh !== EXPERIMENTAL_EXAMPLE.speedKmh || motion.display.config.totalDistanceM !== EXPERIMENTAL_EXAMPLE.totalDistanceM || sourceExample !== "experimental") {
      if (!window.confirm("Substituir o experimento atual pelo exemplo de 100 m e 72 km/h? Os resultados intermediários atuais serão descartados.")) return false;
    }
    motion.reset();
    motion.configure(EXPERIMENTAL_EXAMPLE);
    setParametersState({ ...EXPERIMENTAL_PHYSICS });
    setManualAngles(ZERO_WHEEL_ANGLES);
    setId(window.crypto.randomUUID());
    setLabel("Hatchback experimental");
    setSourceExample("experimental");
    return true;
  }, [motion, sourceExample]);

  const value = useMemo(() => ({ id, label, sourceExample, motion, parameters, setParameters, configure, selectExperimentalExample, draftUrl, setDraftUrl, loadedUrl, setLoadedUrl, manualAngles, setManualAngles, selectedWheel, setSelectedWheel }),
    [id, label, sourceExample, motion, parameters, setParameters, configure, selectExperimentalExample, draftUrl, loadedUrl, manualAngles, selectedWheel]);
  return <SharedScenarioContext.Provider value={value}>{children}</SharedScenarioContext.Provider>;
}

type SharedScenarioContextValue = {
  id: string;
  label: string;
  sourceExample: "experimental" | null;
  motion: ReturnType<typeof useSimulation>;
  parameters: PhysicsParameters;
  setParameters: (next: PhysicsParameters) => void;
  configure: (config: SimulationConfig) => void;
  selectExperimentalExample: () => boolean;
  draftUrl: string;
  setDraftUrl: (value: string) => void;
  loadedUrl: string;
  setLoadedUrl: (value: string) => void;
  manualAngles: Record<WheelName, number>;
  setManualAngles: React.Dispatch<React.SetStateAction<Record<WheelName, number>>>;
  selectedWheel: WheelName | null;
  setSelectedWheel: (value: WheelName | null) => void;
};

const SharedScenarioContext = createContext<SharedScenarioContextValue | null>(null);

export function SharedScenarioProvider({ children }: { children: React.ReactNode }) {
  return <SharedScenarioProviderInner>{children}</SharedScenarioProviderInner>;
}

export function useSharedScenario() {
  const context = useContext(SharedScenarioContext);
  if (!context) throw new Error("useSharedScenario exige SharedScenarioProvider");
  return context;
}
