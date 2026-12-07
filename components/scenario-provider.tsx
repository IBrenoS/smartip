"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { validateCalculatedScenario } from "@/lib/physics";
import type { PhysicsParameters } from "@/lib/physics";
import { validateConfig } from "@/lib/kinematics";
import type { SimulationConfig } from "@/lib/kinematics";
import { useSimulation } from "@/lib/use-simulation";
import { DEFAULT_VEHICLE, getVehicleById } from "@/lib/vehicle-catalog";
import type { VehicleRecord } from "@/lib/vehicle-catalog";
import { MARKET_PRICES } from "@/lib/scientific-market-data";
import type { CommercialProfile, EnergySource } from "@/lib/scientific-market-data";
import { calculateEnergy } from "@/lib/energy";
import { evaluateStudy, INITIAL_STUDY_INPUT } from "@/lib/math-study";
import type { MathStudy, StudyInput } from "@/lib/math-study";
import type { ConfirmedTripPlan } from "@/lib/navigation/m06-contract";

export type RouteSegmentOriginContext = {
  routeId: string;
  routeLabel: string;
  routeSource: "ors-live" | "offline-contingency";
  originLabel: string;
  destinationLabel: string;
  segmentIndex: number;
  segmentCount: number;
  roadName: string;
  waytypeLabel: string;
  trafficConditionLabel: string;
  tripSummary: {
    totalDistanceKm: number;
    comparisonTotalQuantity: number;
    optimumTotalQuantity: number;
    unit: "L" | "kWh";
    stopCount: number;
  };
};

function validateCandidate(
  parameters: PhysicsParameters,
  config: SimulationConfig,
  profile: CommercialProfile,
  source: EnergySource,
  price: number,
) {
  if (!Number.isFinite(price) || price < 0) throw new RangeError("Preço deve ser finito e não negativo");
  validateConfig(config);
  validateCalculatedScenario({ ...parameters, ...config }, config.radiusM);
  return calculateEnergy({ profile, source, scenario: { ...parameters, ...config }, price });
}

function validationMessage(cause: unknown) {
  if (cause instanceof RangeError && cause.message === "Resultados energéticos excedem a faixa numérica finita")
    return "Este preço gera um custo fora da faixa numérica calculável. O cenário anterior foi mantido.";
  return cause instanceof Error ? cause.message : "Não foi possível validar o cenário. O cenário anterior foi mantido.";
}

function SharedScenarioProviderInner({ children }: { children: React.ReactNode }) {
  const motion = useSimulation();
  const [mathStudy, setMathStudy] = useState<MathStudy>(() => ({
    id: "study-initial",
    input: INITIAL_STUDY_INPUT,
    result: evaluateStudy(INITIAL_STUDY_INPUT),
  }));
  const [importedSegmentContext, setImportedSegmentContext] = useState<RouteSegmentOriginContext | null>(null);
  const [confirmedTripPlan, setConfirmedTripPlan] = useState<ConfirmedTripPlan | null>(null);

  const updateMathStudy = useCallback((input: StudyInput) => {
    const result = evaluateStudy(input);
    setMathStudy((current) => ({ ...current, input, result }));
    setImportedSegmentContext(null);
  }, []);

  const importRouteSegmentToStudy = useCallback(
    (input: StudyInput, context: RouteSegmentOriginContext): StudyInput | string => {
      try {
        const result = evaluateStudy(input);
        setMathStudy((current) => ({ ...current, input, result }));
        setImportedSegmentContext(context);
        return input;
      } catch (cause) {
        return validationMessage(cause);
      }
    },
    [],
  );

  const confirmTripPlan = useCallback(
    (plan: ConfirmedTripPlan): string | null => {
      if (motion.display.status === "running" || motion.display.status === "paused") {
        setConfirmedTripPlan(plan);
        return "Plano de viagem confirmado para o M06. A execução uniforme em andamento foi preservada.";
      }
      setConfirmedTripPlan(plan);
      return null;
    },
    [motion.display.status],
  );

  const [id, setId] = useState("session-initial");
  const [vehicleId, setVehicleId] = useState<string>(DEFAULT_VEHICLE.id);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(DEFAULT_VEHICLE.id);
  const [energySource, setEnergySource] = useState<EnergySource>(DEFAULT_VEHICLE.scientificProfile.sources[0]);
  const [customPrices, setCustomPrices] = useState<Partial<Record<EnergySource, number>>>({});
  const [energyError, setEnergyError] = useState<string | null>(null);
  const [energyNotice, setEnergyNotice] = useState<string | null>(null);
  const [catalogNotice, setCatalogNotice] = useState<string | null>(null);

  const vehicle: VehicleRecord = getVehicleById(vehicleId) ?? DEFAULT_VEHICLE;
  const selectedVehicle: VehicleRecord = getVehicleById(selectedVehicleId) ?? DEFAULT_VEHICLE;
  const loadedUrl = vehicle.asset.url;
  const energyProfile = vehicle.scientificProfile;
  const parameters = energyProfile.physics;
  const label = vehicle.title;

  const price = customPrices[energySource] ?? MARKET_PRICES[energySource].value;
  const evaluatedEnergy = useMemo(() => {
    try {
      return {
        result: validateCandidate(parameters, motion.display.config, energyProfile, energySource, price),
        error: null,
      };
    } catch (cause) {
      return { result: null, error: validationMessage(cause) };
    }
  }, [parameters, motion.display.config, energyProfile, energySource, price]);
  const energyResult = evaluatedEnergy.result;

  const reject = useCallback((cause: unknown) => {
    setEnergyError(validationMessage(cause));
    return false;
  }, []);

  const transitionVehicle = useCallback(
    (targetId: string, options?: { requireReady?: boolean }): boolean => {
      const target = getVehicleById(targetId);
      if (!target) {
        setEnergyError("Veículo não encontrado no catálogo.");
        return false;
      }
      if (options?.requireReady && motion.display.status !== "ready") {
        setEnergyError("Reinicie a simulação antes de alterar o veículo ativo.");
        return false;
      }
      const nextSource = target.scientificProfile.sources.includes(energySource)
        ? energySource
        : target.scientificProfile.sources[0];
      const nextPrice = customPrices[nextSource] ?? MARKET_PRICES[nextSource].value;
      const nextConfig: SimulationConfig = {
        ...motion.display.config,
        radiusM: target.asset.radiusM,
      };
      try {
        validateCandidate(target.scientificProfile.physics, nextConfig, target.scientificProfile, nextSource, nextPrice);
      } catch (cause) {
        return reject(cause);
      }
      if (target.id === vehicle.id) {
        setEnergyError(null);
        setEnergyNotice(null);
        return true;
      }
      if (motion.display.status !== "ready") {
        if (!window.confirm("Criar um novo cenário para este veículo? A execução e os resultados intermediários atuais serão descartados.")) {
          return false;
        }
      }
      motion.replaceConfig(nextConfig);
      setVehicleId(target.id);
      setSelectedVehicleId(target.id);
      setEnergySource(nextSource);
      setEnergyError(null);
      setEnergyNotice(nextSource === energySource ? null : `Fonte alterada para ${MARKET_PRICES[nextSource].label}, compatível com ${target.title}.`);
      setId(window.crypto.randomUUID());
      return true;
    },
    [customPrices, energySource, motion, reject, vehicle.id],
  );

  const selectVehicle = useCallback(
    (nextVehicle: VehicleRecord | string) => {
      const targetId = typeof nextVehicle === "string" ? nextVehicle : nextVehicle.id;
      return transitionVehicle(targetId, { requireReady: true });
    },
    [transitionVehicle],
  );

  const selectEnergyProfile = useCallback(
    (profileId: string | null) => {
      if (motion.display.status !== "ready") return false;
      if (!profileId) {
        setEnergyError("Selecione um veículo do catálogo.");
        return false;
      }
      return transitionVehicle(profileId, { requireReady: true });
    },
    [motion.display.status, transitionVehicle],
  );

  const selectEnergySource = useCallback(
    (source: EnergySource) => {
      if (motion.display.status !== "ready" || !energyProfile.sources.includes(source)) return false;
      try {
        validateCandidate(
          parameters,
          motion.display.config,
          energyProfile,
          source,
          customPrices[source] ?? MARKET_PRICES[source].value,
        );
      } catch (cause) {
        return reject(cause);
      }
      setEnergySource(source);
      setEnergyError(null);
      setEnergyNotice(null);
      return true;
    },
    [customPrices, energyProfile, motion.display.status, motion.display.config, parameters, reject],
  );

  const setEnergyPrice = useCallback(
    (value: number) => {
      if (motion.display.status !== "ready") return false;
      try {
        validateCandidate(parameters, motion.display.config, energyProfile, energySource, value);
      } catch (cause) {
        return reject(cause);
      }
      setCustomPrices((previous) => ({ ...previous, [energySource]: value }));
      setEnergyError(null);
      return true;
    },
    [energyProfile, energySource, motion.display.status, motion.display.config, parameters, reject],
  );

  const configure = useCallback(
    (config: SimulationConfig) => {
      const alignedConfig: SimulationConfig = { ...config, radiusM: vehicle.asset.radiusM };
      try {
        validateCandidate(parameters, alignedConfig, energyProfile, energySource, price);
      } catch (cause) {
        setEnergyError(validationMessage(cause));
        throw cause;
      }
      motion.configure(alignedConfig);
      setEnergyError(null);
    },
    [energyProfile, energySource, motion, parameters, price, vehicle.asset.radiusM],
  );

  const importSimulationToStudy = useCallback((): StudyInput | string => {
    const speed = motion.display.config.speedKmh;
    if (speed <= 0) return "A simulação precisa de velocidade positiva para o estudo matemático.";
    const candidate: StudyInput = {
      ...mathStudy.input,
      profileId: vehicle.id,
      source: energySource,
      distanceKm: motion.display.config.totalDistanceM / 1000,
      referenceKmh: speed,
      minKmh: Math.min(mathStudy.input.minKmh, speed),
      maxKmh: Math.max(mathStudy.input.maxKmh, speed),
      price,
    };
    try {
      const result = evaluateStudy(candidate);
      setMathStudy((current) => ({ ...current, input: candidate, result }));
      setImportedSegmentContext(null);
      return candidate;
    } catch (cause) {
      return validationMessage(cause);
    }
  }, [energySource, mathStudy.input, motion.display.config, price, vehicle.id]);

  const applyStudyToSimulation = useCallback(
    (target: "comparison" | "optimum"): string | null => {
      if (motion.display.status !== "ready") {
        return "A simulação está em andamento, pausada ou concluída. Reinicie-a explicitamente antes de aplicar outro cenário.";
      }
      if (target === "optimum" && mathStudy.result.minimumSpeeds === "entire-interval") {
        return "Toda a faixa minimiza o consumo. Escolha a comparação ou defina uma distância positiva antes de aplicar uma condição ótima isolada.";
      }
      const input = mathStudy.input;
      const studyVehicle = getVehicleById(input.profileId);
      if (!studyVehicle) {
        return "Veículo do estudo não encontrado no catálogo.";
      }
      if (!studyVehicle.scientificProfile.sources.includes(input.source)) {
        return "O perfil confirmado não pode ser representado na simulação.";
      }
      const speedKmh = target === "comparison" ? input.referenceKmh : mathStudy.result.minimum.speedKmh;
      const config: SimulationConfig = {
        ...motion.display.config,
        speedKmh,
        totalDistanceM: input.distanceKm * 1000,
        radiusM: studyVehicle.asset.radiusM,
      };
      try {
        validateCandidate(studyVehicle.scientificProfile.physics, config, studyVehicle.scientificProfile, input.source, input.price);
      } catch (cause) {
        return validationMessage(cause);
      }
      motion.replaceConfig(config);
      if (studyVehicle.id !== vehicle.id) {
        setVehicleId(studyVehicle.id);
        setSelectedVehicleId(studyVehicle.id);
        setId(window.crypto.randomUUID());
      }
      setEnergySource(input.source);
      setCustomPrices((previous) => ({ ...previous, [input.source]: input.price }));
      setEnergyError(null);
      setEnergyNotice(null);
      return null;
    },
    [mathStudy, motion, vehicle.id],
  );

  const selectCatalogVehicle = useCallback((targetId: string): boolean => {
    if (!getVehicleById(targetId)) return false;
    setSelectedVehicleId(targetId);
    setCatalogNotice(null);
    return true;
  }, []);

  const applySelectedToStudy = useCallback((): string | null => {
    const source = selectedVehicle.scientificProfile.sources.includes(mathStudy.input.source)
      ? mathStudy.input.source : selectedVehicle.scientificProfile.sources[0];
    const candidate: StudyInput = {
      ...mathStudy.input,
      profileId: selectedVehicle.id,
      source,
      price: source === mathStudy.input.source ? mathStudy.input.price : customPrices[source] ?? MARKET_PRICES[source].value,
    };
    try {
      const result = evaluateStudy(candidate);
      setMathStudy((current) => ({ ...current, input: candidate, result }));
      setImportedSegmentContext(null);
      setCatalogNotice(source === mathStudy.input.source
        ? `${selectedVehicle.title} aplicado ao estudo matemático confirmado.`
        : `${selectedVehicle.title} aplicado ao estudo; fonte alterada para ${MARKET_PRICES[source].label}.`);
      return null;
    } catch (cause) {
      const message = validationMessage(cause);
      setCatalogNotice(message);
      return message;
    }
  }, [selectedVehicle, mathStudy.input, customPrices]);

  const applySelectedToSimulation = useCallback((): string | null => {
    if (motion.display.status !== "ready") {
      const message = "A simulação está em andamento, pausada ou concluída. Reinicie-a antes de aplicar o veículo selecionado.";
      setCatalogNotice(message);
      return message;
    }
    if (!transitionVehicle(selectedVehicle.id, { requireReady: true })) {
      const message = "O veículo selecionado não pôde ser aplicado à simulação; o cenário anterior foi mantido.";
      setCatalogNotice(message);
      return message;
    }
    setCatalogNotice(`${selectedVehicle.title} aplicado à simulação.`);
    return null;
  }, [motion.display.status, selectedVehicle, transitionVehicle]);

  const value = useMemo(
    () => ({
      id,
      label,
      vehicleId: vehicle.id,
      vehicle,
      selectedVehicle,
      selectCatalogVehicle,
      applySelectedToStudy,
      applySelectedToSimulation,
      catalogNotice,
      motion,
      parameters,
      configure,
      selectVehicle,
      loadedUrl,
      energyProfile,
      energySource,
      price,
      energyResult,
      energyError: energyError ?? evaluatedEnergy.error,
      energyNotice,
      selectEnergyProfile,
      selectEnergySource,
      setEnergyPrice,
      mathStudy,
      updateMathStudy,
      importSimulationToStudy,
      applyStudyToSimulation,
      importedSegmentContext,
      importRouteSegmentToStudy,
      confirmedTripPlan,
      confirmTripPlan,
    }),
    [
      id,
      label,
      vehicle,
      selectedVehicle,
      selectCatalogVehicle,
      applySelectedToStudy,
      applySelectedToSimulation,
      catalogNotice,
      motion,
      parameters,
      configure,
      selectVehicle,
      loadedUrl,
      energyProfile,
      energySource,
      price,
      energyResult,
      energyError,
      energyNotice,
      evaluatedEnergy.error,
      selectEnergyProfile,
      selectEnergySource,
      setEnergyPrice,
      mathStudy,
      updateMathStudy,
      importSimulationToStudy,
      applyStudyToSimulation,
      importedSegmentContext,
      importRouteSegmentToStudy,
      confirmedTripPlan,
      confirmTripPlan,
    ],
  );

  return <SharedScenarioContext.Provider value={value}>{children}</SharedScenarioContext.Provider>;
}

type SharedScenarioContextValue = {
  id: string;
  label: string;
  vehicleId: string;
  vehicle: VehicleRecord;
  selectedVehicle: VehicleRecord;
  selectCatalogVehicle: (id: string) => boolean;
  applySelectedToStudy: () => string | null;
  applySelectedToSimulation: () => string | null;
  catalogNotice: string | null;
  motion: ReturnType<typeof useSimulation>;
  parameters: PhysicsParameters;
  configure: (config: SimulationConfig) => void;
  selectVehicle: (vehicle: VehicleRecord | string) => boolean;
  loadedUrl: string;
  energyProfile: CommercialProfile;
  energySource: EnergySource;
  price: number;
  energyResult: ReturnType<typeof calculateEnergy>;
  energyError: string | null;
  energyNotice: string | null;
  selectEnergyProfile: (profileId: string | null) => boolean;
  selectEnergySource: (source: EnergySource) => boolean;
  setEnergyPrice: (value: number) => boolean;
  mathStudy: MathStudy;
  updateMathStudy: (input: StudyInput) => void;
  importSimulationToStudy: () => StudyInput | string;
  applyStudyToSimulation: (target: "comparison" | "optimum") => string | null;
  importedSegmentContext: RouteSegmentOriginContext | null;
  importRouteSegmentToStudy: (input: StudyInput, context: RouteSegmentOriginContext) => StudyInput | string;
  confirmedTripPlan: ConfirmedTripPlan | null;
  confirmTripPlan: (plan: ConfirmedTripPlan) => string | null;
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
