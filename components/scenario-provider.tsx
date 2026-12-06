"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { EXPERIMENTAL_PHYSICS, validateCalculatedScenario } from "@/lib/physics";
import type { PhysicsParameters } from "@/lib/physics";
import { validateConfig } from "@/lib/kinematics";
import type { SimulationConfig } from "@/lib/kinematics";
import { useSimulation } from "@/lib/use-simulation";
import { EXPERIMENTAL_VEHICLE } from "@/lib/vehicle-catalog";
import type { VehicleRecord } from "@/lib/vehicle-catalog";
import { COMMERCIAL_PROFILES, MARKET_PRICES } from "@/lib/scientific-market-data";
import type { EnergySource } from "@/lib/scientific-market-data";
import { calculateEnergy } from "@/lib/energy";

export const EXPERIMENTAL_EXAMPLE: SimulationConfig = EXPERIMENTAL_VEHICLE.scientificProfile.config;

function SharedScenarioProviderInner({ children }: { children: React.ReactNode }) {
  const motion = useSimulation();
  const [parameters, setParametersState] = useState<PhysicsParameters>({ ...EXPERIMENTAL_PHYSICS });
  const [id, setId] = useState("session-initial");
  const [label, setLabel] = useState("Hatchback experimental");
  const [vehicleId, setVehicleId] = useState(EXPERIMENTAL_VEHICLE.id);
  const [sourceExample, setSourceExample] = useState<"experimental" | null>(null);
  const loadedUrl = "/smarttrip-vehicle.glb";
  const [energyProfileId, setEnergyProfileId] = useState<string | null>(null);
  const [energySource, setEnergySource] = useState<EnergySource>("gasoline-c");
  const [customPrices, setCustomPrices] = useState<Partial<Record<EnergySource, number>>>({});
  const energyProfile = COMMERCIAL_PROFILES.find((profile) => profile.id === energyProfileId) ?? null;
  const price = customPrices[energySource] ?? MARKET_PRICES[energySource].value;
  const energyResult = energyProfile ? calculateEnergy({ profile: energyProfile, source: energySource,
    scenario: { ...parameters, ...motion.display.config }, price }) : null;

  const selectEnergyProfile = useCallback((profileId: string | null) => {
    if (motion.display.status !== "ready") return false;
    if (profileId === null) {
      validateCalculatedScenario({ ...EXPERIMENTAL_PHYSICS, ...motion.display.config }, motion.display.config.radiusM);
      setParametersState({ ...EXPERIMENTAL_PHYSICS });
      setEnergyProfileId(null); setLabel("Hatchback experimental"); return true;
    }
    const profile = COMMERCIAL_PROFILES.find((entry) => entry.id === profileId);
    if (!profile) return false;
    validateCalculatedScenario({ ...profile.physics, ...motion.display.config }, motion.display.config.radiusM);
    setParametersState({ ...profile.physics });
    setEnergyProfileId(profileId);
    setEnergySource(profile.sources[0]);
    setLabel(`${profile.name} · GLB experimental`);
    return true;
  }, [motion.display]);
  const selectEnergySource = useCallback((source: EnergySource) => {
    if (motion.display.status !== "ready" || !energyProfile?.sources.includes(source)) return false;
    setEnergySource(source); return true;
  }, [energyProfile, motion.display.status]);
  const setEnergyPrice = useCallback((value: number) => {
    if (motion.display.status !== "ready" || !Number.isFinite(value) || value < 0) return false;
    setCustomPrices((previous) => ({ ...previous, [energySource]: value })); return true;
  }, [energySource, motion.display.status]);
  const configure = useCallback((config: SimulationConfig) => {
    validateConfig(config);
    validateCalculatedScenario({ ...parameters, speedKmh: config.speedKmh, totalDistanceM: config.totalDistanceM }, config.radiusM);
    if (energyProfile) calculateEnergy({ profile: energyProfile, source: energySource, scenario: { ...parameters, ...config }, price });
    motion.configure(config);
    setSourceExample(null);
  }, [motion, parameters, energyProfile, energySource, price]);

  const selectExperimentalExample = useCallback(() => {
    validateConfig(EXPERIMENTAL_EXAMPLE);
    validateCalculatedScenario({ ...EXPERIMENTAL_PHYSICS, speedKmh: EXPERIMENTAL_EXAMPLE.speedKmh, totalDistanceM: EXPERIMENTAL_EXAMPLE.totalDistanceM });
    if (motion.display.status !== "ready" || motion.display.config.speedKmh !== EXPERIMENTAL_EXAMPLE.speedKmh || motion.display.config.totalDistanceM !== EXPERIMENTAL_EXAMPLE.totalDistanceM || sourceExample !== "experimental") {
      if (!window.confirm("Substituir o experimento atual pelo exemplo de 100 m e 72 km/h? Os resultados intermediários atuais serão descartados.")) return false;
    }
    motion.reset();
    motion.configure(EXPERIMENTAL_EXAMPLE);
    setParametersState({ ...EXPERIMENTAL_PHYSICS });
    setId(window.crypto.randomUUID());
    setLabel("Hatchback experimental");
    setVehicleId(EXPERIMENTAL_VEHICLE.id);
    setEnergyProfileId(null);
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
    setVehicleId(vehicle.id);
    setEnergyProfileId(null);
    setLabel(vehicle.title);
    setId(window.crypto.randomUUID());
    setSourceExample(vehicle.id === EXPERIMENTAL_VEHICLE.id ? "experimental" : null);
    return true;
  }, [loadedUrl, motion, vehicleId]);

  const value = useMemo(() => ({ id, label, vehicleId, sourceExample, motion, parameters, configure, selectExperimentalExample, selectVehicle, loadedUrl, energyProfile, energySource, price, energyResult, selectEnergyProfile, selectEnergySource, setEnergyPrice }),
    [id, label, vehicleId, sourceExample, motion, parameters, configure, selectExperimentalExample, selectVehicle, energyProfile, energySource, price, energyResult, selectEnergyProfile, selectEnergySource, setEnergyPrice]);
  return <SharedScenarioContext.Provider value={value}>{children}</SharedScenarioContext.Provider>;
}

type SharedScenarioContextValue = {
  id: string;
  label: string;
  vehicleId: string;
  sourceExample: "experimental" | null;
  motion: ReturnType<typeof useSimulation>;
  parameters: PhysicsParameters;
  configure: (config: SimulationConfig) => void;
  selectExperimentalExample: () => boolean;
  selectVehicle: (vehicle: VehicleRecord) => boolean;
  loadedUrl: string;
  energyProfile: (typeof COMMERCIAL_PROFILES)[number] | null;
  energySource: EnergySource;
  price: number;
  energyResult: ReturnType<typeof calculateEnergy>;
  selectEnergyProfile: (profileId: string | null) => boolean;
  selectEnergySource: (source: EnergySource) => boolean;
  setEnergyPrice: (value: number) => boolean;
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
