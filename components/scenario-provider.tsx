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
import { evaluateStudy, INITIAL_STUDY_INPUT } from "@/lib/math-study";
import type { MathStudy, StudyInput } from "@/lib/math-study";

export const EXPERIMENTAL_EXAMPLE: SimulationConfig = EXPERIMENTAL_VEHICLE.scientificProfile.config;

function validateCandidate(parameters: PhysicsParameters, config: SimulationConfig,
  profile: (typeof COMMERCIAL_PROFILES)[number] | null, source: EnergySource, price: number) {
  if (!Number.isFinite(price) || price < 0) throw new RangeError("Preço deve ser finito e não negativo");
  validateConfig(config);
  validateCalculatedScenario({ ...parameters, ...config }, config.radiusM);
  return profile ? calculateEnergy({ profile, source, scenario: { ...parameters, ...config }, price }) : null;
}

function validationMessage(cause: unknown) {
  if (cause instanceof RangeError && cause.message === "Resultados energéticos excedem a faixa numérica finita")
    return "Este preço gera um custo fora da faixa numérica calculável. O cenário anterior foi mantido.";
  return cause instanceof Error ? cause.message : "Não foi possível validar o cenário. O cenário anterior foi mantido.";
}

function SharedScenarioProviderInner({ children }: { children: React.ReactNode }) {
  const motion = useSimulation();
  const [mathStudy, setMathStudy] = useState<MathStudy>(() => ({ id: "study-initial", input: INITIAL_STUDY_INPUT, result: evaluateStudy(INITIAL_STUDY_INPUT) }));
  const updateMathStudy = useCallback((input: StudyInput) => {
    const result = evaluateStudy(input);
    setMathStudy((current) => ({ ...current, input, result }));
  }, []);
  const [parameters, setParametersState] = useState<PhysicsParameters>({ ...EXPERIMENTAL_PHYSICS });
  const [id, setId] = useState("session-initial");
  const [label, setLabel] = useState("Hatchback experimental");
  const [vehicleId, setVehicleId] = useState(EXPERIMENTAL_VEHICLE.id);
  const [sourceExample, setSourceExample] = useState<"experimental" | null>(null);
  const loadedUrl = "/smarttrip-vehicle.glb";
  const [energyProfileId, setEnergyProfileId] = useState<string | null>(null);
  const [energySource, setEnergySource] = useState<EnergySource>("gasoline-c");
  const [customPrices, setCustomPrices] = useState<Partial<Record<EnergySource, number>>>({});
  const [energyError, setEnergyError] = useState<string | null>(null);
  const energyProfile = COMMERCIAL_PROFILES.find((profile) => profile.id === energyProfileId) ?? null;
  const price = customPrices[energySource] ?? MARKET_PRICES[energySource].value;
  const evaluatedEnergy = useMemo(() => {
    try { return { result: validateCandidate(parameters, motion.display.config, energyProfile, energySource, price), error: null }; }
    catch (cause) { return { result: null, error: validationMessage(cause) }; }
  }, [parameters, motion.display.config, energyProfile, energySource, price]);
  const energyResult = evaluatedEnergy.result;
  const importSimulationToStudy = useCallback((): StudyInput | string => {
    if (!energyProfileId) return "Selecione um perfil comercial na simulação antes de importar. O hatchback experimental não possui curva energética comercial.";
    const speed = motion.display.config.speedKmh;
    if (speed <= 0) return "A simulação precisa de velocidade positiva para o estudo matemático.";
    const candidate: StudyInput = { ...mathStudy.input, profileId: energyProfileId, source: energySource,
      distanceKm: motion.display.config.totalDistanceM / 1000, referenceKmh: speed,
      minKmh: Math.min(mathStudy.input.minKmh, speed), maxKmh: Math.max(mathStudy.input.maxKmh, speed), price };
    try { const result = evaluateStudy(candidate); setMathStudy((current) => ({ ...current, input: candidate, result })); return candidate; }
    catch (cause) { return validationMessage(cause); }
  }, [energyProfileId, energySource, mathStudy.input, motion.display.config, price]);
  const applyStudyToSimulation = useCallback((target: "comparison" | "optimum"): string | null => {
    if (motion.display.status !== "ready") return "A simulação está em andamento, pausada ou concluída. Reinicie-a explicitamente antes de aplicar outro cenário.";
    if (target === "optimum" && mathStudy.result.minimumSpeeds === "entire-interval") return "Toda a faixa minimiza o consumo. Escolha a comparação ou defina uma distância positiva antes de aplicar uma condição ótima isolada.";
    const input = mathStudy.input;
    const profile = COMMERCIAL_PROFILES.find((item) => item.id === input.profileId);
    if (!profile || !profile.sources.includes(input.source)) return "O perfil confirmado não pode ser representado na simulação.";
    const speedKmh = target === "comparison" ? input.referenceKmh : mathStudy.result.minimum.speedKmh;
    const config = { ...motion.display.config, speedKmh, totalDistanceM: input.distanceKm * 1000 };
    try { validateCandidate(profile.physics, config, profile, input.source, input.price); }
    catch (cause) { return validationMessage(cause); }
    motion.configure(config);
    setParametersState({ ...profile.physics });
    setEnergyProfileId(profile.id); setEnergySource(input.source);
    setCustomPrices((previous) => ({ ...previous, [input.source]: input.price }));
    setLabel(`${profile.name} · GLB experimental`); setEnergyError(null); setSourceExample(null);
    return null;
  }, [mathStudy, motion]);
  const reject = useCallback((cause: unknown) => { setEnergyError(validationMessage(cause)); return false; }, []);

  const selectEnergyProfile = useCallback((profileId: string | null) => {
    if (motion.display.status !== "ready") return false;
    if (profileId === null) {
      try { validateCandidate(EXPERIMENTAL_PHYSICS, motion.display.config, null, energySource, price); }
      catch (cause) { return reject(cause); }
      setParametersState({ ...EXPERIMENTAL_PHYSICS });
      setEnergyProfileId(null); setLabel("Hatchback experimental"); setEnergyError(null); return true;
    }
    const profile = COMMERCIAL_PROFILES.find((entry) => entry.id === profileId);
    if (!profile) return false;
    const nextSource = profile.sources[0];
    try { validateCandidate(profile.physics, motion.display.config, profile, nextSource, customPrices[nextSource] ?? MARKET_PRICES[nextSource].value); }
    catch (cause) { return reject(cause); }
    setParametersState({ ...profile.physics });
    setEnergyProfileId(profileId);
    setEnergySource(nextSource);
    setLabel(`${profile.name} · GLB experimental`);
    setEnergyError(null);
    return true;
  }, [motion.display, energySource, price, customPrices, reject]);
  const selectEnergySource = useCallback((source: EnergySource) => {
    if (motion.display.status !== "ready" || !energyProfile?.sources.includes(source)) return false;
    try { validateCandidate(parameters, motion.display.config, energyProfile, source, customPrices[source] ?? MARKET_PRICES[source].value); }
    catch (cause) { return reject(cause); }
    setEnergySource(source); setEnergyError(null); return true;
  }, [energyProfile, motion.display, parameters, customPrices, reject]);
  const setEnergyPrice = useCallback((value: number) => {
    if (motion.display.status !== "ready") return false;
    try { validateCandidate(parameters, motion.display.config, energyProfile, energySource, value); }
    catch (cause) { return reject(cause); }
    setCustomPrices((previous) => ({ ...previous, [energySource]: value })); setEnergyError(null); return true;
  }, [energySource, energyProfile, motion.display, parameters, reject]);
  const configure = useCallback((config: SimulationConfig) => {
    try { validateCandidate(parameters, config, energyProfile, energySource, price); }
    catch (cause) { setEnergyError(validationMessage(cause)); throw cause; }
    motion.configure(config);
    setSourceExample(null);
    setEnergyError(null);
  }, [motion, parameters, energyProfile, energySource, price]);

  const selectExperimentalExample = useCallback(() => {
    try { validateCandidate(EXPERIMENTAL_PHYSICS, EXPERIMENTAL_EXAMPLE, null, energySource, price); }
    catch (cause) { return reject(cause); }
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
    setEnergyError(null);
    setSourceExample("experimental");
    return true;
  }, [motion, sourceExample, energySource, price, reject]);

  const selectVehicle = useCallback((vehicle: VehicleRecord) => {
    if (vehicle.availability !== "available" || !vehicle.asset || !vehicle.scientificProfile) return false;
    try { validateCandidate(vehicle.scientificProfile.parameters, vehicle.scientificProfile.config, null, energySource, price); }
    catch (cause) { return reject(cause); }
    const changesScenario = vehicleId !== vehicle.id || loadedUrl !== vehicle.asset.url;
    if (!changesScenario) return true;
    if (!window.confirm("Criar um novo cenário para este veículo? A execução e os resultados intermediários atuais serão descartados.")) return false;
    motion.reset();
    setParametersState({ ...vehicle.scientificProfile.parameters });
    motion.configure(vehicle.scientificProfile.config);
    setVehicleId(vehicle.id);
    setEnergyProfileId(null);
    setEnergyError(null);
    setLabel(vehicle.title);
    setId(window.crypto.randomUUID());
    setSourceExample(vehicle.id === EXPERIMENTAL_VEHICLE.id ? "experimental" : null);
    return true;
  }, [loadedUrl, motion, vehicleId, energySource, price, reject]);

  const value = useMemo(() => ({ id, label, vehicleId, sourceExample, motion, parameters, configure, selectExperimentalExample, selectVehicle, loadedUrl, energyProfile, energySource, price, energyResult, energyError: energyError ?? evaluatedEnergy.error, selectEnergyProfile, selectEnergySource, setEnergyPrice, mathStudy, updateMathStudy, importSimulationToStudy, applyStudyToSimulation }),
    [id, label, vehicleId, sourceExample, motion, parameters, configure, selectExperimentalExample, selectVehicle, energyProfile, energySource, price, energyResult, energyError, evaluatedEnergy.error, selectEnergyProfile, selectEnergySource, setEnergyPrice, mathStudy, updateMathStudy, importSimulationToStudy, applyStudyToSimulation]);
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
  energyError: string | null;
  selectEnergyProfile: (profileId: string | null) => boolean;
  selectEnergySource: (source: EnergySource) => boolean;
  setEnergyPrice: (value: number) => boolean;
  mathStudy: MathStudy;
  updateMathStudy: (input: StudyInput) => void;
  importSimulationToStudy: () => StudyInput | string;
  applyStudyToSimulation: (target: "comparison" | "optimum") => string | null;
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
