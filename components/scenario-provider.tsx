"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { EXPERIMENTAL_PHYSICS, validateCalculatedScenario } from "@/lib/physics";
import type { PhysicsParameters } from "@/lib/physics";
import { validateConfig } from "@/lib/kinematics";
import type { SimulationConfig } from "@/lib/kinematics";
import { useSimulation } from "@/lib/use-simulation";
import type { WheelName } from "@/lib/asset";
import { EXPERIMENTAL_VEHICLE } from "@/lib/vehicle-catalog";
import type { VehicleRecord } from "@/lib/vehicle-catalog";

export const ZERO_WHEEL_ANGLES: Record<WheelName, number> = {
  Wheel_FL: 0, Wheel_FR: 0, Wheel_RL: 0, Wheel_RR: 0,
};

export const EXPERIMENTAL_EXAMPLE: SimulationConfig = EXPERIMENTAL_VEHICLE.scientificProfile.config;

function SharedScenarioProviderInner({ children }: { children: React.ReactNode }) {
  const motion = useSimulation();
  const [parameters, setParametersState] = useState<PhysicsParameters>({ ...EXPERIMENTAL_PHYSICS });
  const [id, setId] = useState("session-initial");
  const [label, setLabel] = useState("Hatchback experimental");
  const [vehicleId, setVehicleId] = useState(EXPERIMENTAL_VEHICLE.id);
  const [sourceExample, setSourceExample] = useState<"experimental" | null>(null);
  const [draftUrl, setDraftUrl] = useState("/smarttrip-vehicle.glb");
  const [loadedUrl, setLoadedUrl] = useState("/smarttrip-vehicle.glb");
  const [manualAngles, setManualAngles] = useState<Record<WheelName, number>>(ZERO_WHEEL_ANGLES);
  const [selectedWheel, setSelectedWheel] = useState<WheelName | null>("Wheel_FL");

  const configure = useCallback((config: SimulationConfig) => {
    validateConfig(config);
    validateCalculatedScenario({ ...parameters, speedKmh: config.speedKmh, totalDistanceM: config.totalDistanceM });
    motion.configure(config);
    setSourceExample(null);
  }, [motion, parameters]);

  const setParameters = useCallback((next: PhysicsParameters) => {
    validateCalculatedScenario({ ...next, speedKmh: motion.display.config.speedKmh, totalDistanceM: motion.display.config.totalDistanceM });
    setParametersState(next);
    setSourceExample(null);
  }, [motion.display.config]);

  const updateScenario = useCallback((config: SimulationConfig, next: PhysicsParameters) => {
    validateConfig(config);
    validateCalculatedScenario({ ...next, speedKmh: config.speedKmh, totalDistanceM: config.totalDistanceM });
    if (motion.display.status !== "ready") return;
    motion.configure(config);
    setParametersState(next);
    setSourceExample(null);
  }, [motion]);

  const selectExperimentalExample = useCallback(() => {
    validateConfig(EXPERIMENTAL_EXAMPLE);
    validateCalculatedScenario({ ...EXPERIMENTAL_PHYSICS, speedKmh: EXPERIMENTAL_EXAMPLE.speedKmh, totalDistanceM: EXPERIMENTAL_EXAMPLE.totalDistanceM });
    if (motion.display.status !== "ready" || motion.display.config.speedKmh !== EXPERIMENTAL_EXAMPLE.speedKmh || motion.display.config.totalDistanceM !== EXPERIMENTAL_EXAMPLE.totalDistanceM || sourceExample !== "experimental") {
      if (!window.confirm("Substituir o experimento atual pelo exemplo de 100 m e 72 km/h? Os resultados intermediários atuais serão descartados.")) return false;
    }
    motion.reset();
    motion.configure(EXPERIMENTAL_EXAMPLE);
    setParametersState({ ...EXPERIMENTAL_PHYSICS });
    setManualAngles(ZERO_WHEEL_ANGLES);
    setId(window.crypto.randomUUID());
    setLabel("Hatchback experimental");
    setVehicleId(EXPERIMENTAL_VEHICLE.id);
    setSourceExample("experimental");
    return true;
  }, [motion, sourceExample]);

  const selectVehicle = useCallback((vehicle: VehicleRecord) => {
    if (vehicle.availability !== "available" || !vehicle.asset || !vehicle.scientificProfile) return false;
    validateConfig(vehicle.scientificProfile.config);
    validateCalculatedScenario({ ...vehicle.scientificProfile.parameters, speedKmh: vehicle.scientificProfile.config.speedKmh, totalDistanceM: vehicle.scientificProfile.config.totalDistanceM });
    const changesScenario = vehicleId !== vehicle.id || loadedUrl !== vehicle.asset.url;
    if (!changesScenario) return true;
    if (!window.confirm("Criar um novo cenário para este veículo? A execução e os resultados intermediários atuais serão descartados.")) return false;
    motion.reset();
    setParametersState({ ...vehicle.scientificProfile.parameters });
    motion.configure(vehicle.scientificProfile.config);
    setManualAngles(ZERO_WHEEL_ANGLES);
    setSelectedWheel("Wheel_FL");
    setDraftUrl(vehicle.asset.url);
    setLoadedUrl(vehicle.asset.url);
    setVehicleId(vehicle.id);
    setLabel(vehicle.title);
    setId(window.crypto.randomUUID());
    setSourceExample(vehicle.id === EXPERIMENTAL_VEHICLE.id ? "experimental" : null);
    return true;
  }, [loadedUrl, motion, vehicleId]);

  const value = useMemo(() => ({ id, label, vehicleId, sourceExample, motion, parameters, setParameters, configure, updateScenario, selectExperimentalExample, selectVehicle, draftUrl, setDraftUrl, loadedUrl, setLoadedUrl, manualAngles, setManualAngles, selectedWheel, setSelectedWheel }),
    [id, label, vehicleId, sourceExample, motion, parameters, setParameters, configure, updateScenario, selectExperimentalExample, selectVehicle, draftUrl, loadedUrl, manualAngles, selectedWheel]);
  return <SharedScenarioContext.Provider value={value}>{children}</SharedScenarioContext.Provider>;
}

type SharedScenarioContextValue = {
  id: string;
  label: string;
  vehicleId: string;
  sourceExample: "experimental" | null;
  motion: ReturnType<typeof useSimulation>;
  parameters: PhysicsParameters;
  setParameters: (next: PhysicsParameters) => void;
  configure: (config: SimulationConfig) => void;
  updateScenario: (config: SimulationConfig, next: PhysicsParameters) => void;
  selectExperimentalExample: () => boolean;
  selectVehicle: (vehicle: VehicleRecord) => boolean;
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
