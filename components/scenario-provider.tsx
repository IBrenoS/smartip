"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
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
import type { OrsDirectionsResult, OrsRoute } from "@/lib/navigation/ors";
import { DEFAULT_DESTINATION, DEFAULT_ORIGIN, isSameSelectedPoint } from "@/lib/navigation/places";
import type { SelectedPoint } from "@/lib/navigation/places";
import { segmentRoute } from "@/lib/navigation/segmentation";
import type { SegmentedRoute } from "@/lib/navigation/segmentation";
import { buildRouteStopEvents } from "@/lib/navigation/stops";
import type { OsmTrafficSignal, RouteStopEvent } from "@/lib/navigation/stops";
import { DEFAULT_TRAFFIC_CUSTOM } from "@/lib/navigation/traffic";
import type { TrafficCondition, TrafficCustomConfig } from "@/lib/navigation/traffic";
import { evaluateTrip } from "@/lib/navigation/trip-math";
import type { TripEvaluation } from "@/lib/navigation/trip-math";

export type SimulationMode = "planner" | "uniform";

export type RouteSegmentOriginContext = {
  routeIdentityKey: string;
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
  importedInput: StudyInput;
  tripSummary: {
    totalDistanceKm: number;
    comparisonTotalQuantity: number;
    optimumTotalQuantity: number;
    unit: "L" | "kWh";
    gridTotalComparisonKwh: number | null;
    gridTotalOptimumKwh: number | null;
    stopCount: number;
  };
};

export type ResolvedRouteBundle = {
  routeIdentityKey: string;
  origin: SelectedPoint;
  destination: SelectedPoint;
  directions: OrsDirectionsResult;
  osmSignals: OsmTrafficSignal[];
  signalsNote: string | null;
  signalsStatus: "loading" | "complete";
  routeLatencyMs: number | null;
  contingencyBanner: string | null;
};

export type EvaluatedRouteAlternative = {
  route: OrsRoute;
  segmented: SegmentedRoute;
  stops: RouteStopEvent[];
  evaluation: TripEvaluation;
};

export type TripPlannerState = {
  draftOrigin: SelectedPoint;
  draftDestination: SelectedPoint;
  vehicleId: string;
  energySource: EnergySource;
  customPrices: Partial<Record<EnergySource, number>>;
  trafficCondition: TrafficCondition;
  customTraffic: TrafficCustomConfig;
  resolvedRoute: ResolvedRouteBundle | null;
  selectedRouteIndex: number;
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

function validateTripCandidate(
  resolvedRoute: ResolvedRouteBundle | null,
  osmSignals: readonly OsmTrafficSignal[],
  profileId: string,
  source: EnergySource,
  price: number,
  condition: TrafficCondition,
  customTraffic: TrafficCustomConfig,
): EvaluatedRouteAlternative[] {
  if (!Number.isFinite(price) || price < 0) {
    throw new RangeError("Informe um preço finito e não negativo.");
  }
  // Valida também no estudo base para rejeitar preços extremos mesmo antes de haver rota consultada.
  evaluateStudy({
    profileId,
    source,
    distanceKm: 10,
    referenceKmh: 60,
    minKmh: 20,
    maxKmh: 100,
    price,
  });
  if (!resolvedRoute) return [];
  return resolvedRoute.directions.routes.map((route) => {
    const segmented = segmentRoute(route);
    const stops = buildRouteStopEvents(segmented, osmSignals, condition, customTraffic);
    const evaluation = evaluateTrip({
      segmented,
      stops,
      profileId,
      source,
      price,
      condition,
      customTraffic,
    });
    return { route, segmented, stops, evaluation };
  });
}

function validationMessage(cause: unknown) {
  if (cause instanceof RangeError && /faixa numérica finita|excedem a faixa/i.test(cause.message))
    return "Este preço gera um custo fora da faixa numérica calculável. O cenário anterior foi mantido.";
  return cause instanceof Error ? cause.message : "Não foi possível validar o cenário. O cenário anterior foi mantido.";
}

function SharedScenarioProviderInner({ children }: { children: React.ReactNode }) {
  const motion = useSimulation();
  const [simulationMode, setSimulationMode] = useState<SimulationMode>("planner");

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
  }, []);

  const restoreInitialMathStudy = useCallback(() => {
    const result = evaluateStudy(INITIAL_STUDY_INPUT);
    setMathStudy((current) => ({ ...current, input: INITIAL_STUDY_INPUT, result }));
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
        return "Plano da viagem confirmado. A execução em andamento no experimento uniforme foi preservada.";
      }
      setConfirmedTripPlan(plan);
      return null;
    },
    [motion.display.status],
  );

  // Estado independente do planejamento geográfico em Salvador (preservado na navegação entre ambientes)
  const [tripPlanner, setTripPlanner] = useState<TripPlannerState>({
    draftOrigin: DEFAULT_ORIGIN,
    draftDestination: DEFAULT_DESTINATION,
    vehicleId: DEFAULT_VEHICLE.id,
    energySource: DEFAULT_VEHICLE.scientificProfile.sources[0],
    customPrices: {},
    trafficCondition: "moderate",
    customTraffic: DEFAULT_TRAFFIC_CUSTOM,
    resolvedRoute: null,
    selectedRouteIndex: 0,
  });
  // A referência é atualizada no mesmo evento que muda o cenário. Respostas assíncronas
  // consultam esta versão, inclusive antes do próximo render do React.
  const tripPlannerRef = useRef(tripPlanner);
  const commitTripPlanner = useCallback((update: (current: TripPlannerState) => TripPlannerState) => {
    const next = update(tripPlannerRef.current);
    tripPlannerRef.current = next;
    setTripPlanner(next);
  }, []);
  const [tripEvaluationError, setTripEvaluationError] = useState<string | null>(null);

  const tripVehicle: VehicleRecord = useMemo(
    () => getVehicleById(tripPlanner.vehicleId) ?? DEFAULT_VEHICLE,
    [tripPlanner.vehicleId],
  );
  const tripPrice = tripPlanner.customPrices[tripPlanner.energySource] ?? MARKET_PRICES[tripPlanner.energySource].value;

  const tripEvaluated = useMemo<{
    alternatives: EvaluatedRouteAlternative[];
    error: string | null;
  }>(() => {
    if (!tripPlanner.resolvedRoute) return { alternatives: [], error: null };
    try {
      const alternatives = validateTripCandidate(
        tripPlanner.resolvedRoute,
        tripPlanner.resolvedRoute.osmSignals,
        tripVehicle.id,
        tripPlanner.energySource,
        tripPrice,
        tripPlanner.trafficCondition,
        tripPlanner.customTraffic,
      );
      return { alternatives, error: null };
    } catch (cause) {
      return { alternatives: [], error: validationMessage(cause) };
    }
  }, [
    tripPlanner.resolvedRoute,
    tripVehicle.id,
    tripPlanner.energySource,
    tripPrice,
    tripPlanner.trafficCondition,
    tripPlanner.customTraffic,
  ]);

  const hasPendingEndpointChange = useMemo(() => {
    if (!tripPlanner.resolvedRoute) return false;
    return (
      !isSameSelectedPoint(tripPlanner.draftOrigin, tripPlanner.resolvedRoute.origin) ||
      !isSameSelectedPoint(tripPlanner.draftDestination, tripPlanner.resolvedRoute.destination)
    );
  }, [tripPlanner.draftOrigin, tripPlanner.draftDestination, tripPlanner.resolvedRoute]);

  const setTripDraftEndpoints = useCallback(
    (next: { origin?: SelectedPoint; destination?: SelectedPoint }) => {
      commitTripPlanner((prev) => ({
        ...prev,
        draftOrigin: next.origin ?? prev.draftOrigin,
        draftDestination: next.destination ?? prev.draftDestination,
      }));
    },
    [],
  );

  const swapTripDraftEndpoints = useCallback(() => {
    commitTripPlanner((prev) => ({
      ...prev,
      draftOrigin: prev.draftDestination,
      draftDestination: prev.draftOrigin,
    }));
  }, []);

  const setTripResolvedRoute = useCallback(
    (bundle: ResolvedRouteBundle, syncDraftEndpoints = false): { ok: boolean; error?: string } => {
      const current = tripPlannerRef.current;
      if (!syncDraftEndpoints &&
        (!isSameSelectedPoint(current.draftOrigin, bundle.origin) ||
          !isSameSelectedPoint(current.draftDestination, bundle.destination))) {
        return { ok: false, error: "Origem ou destino mudaram durante a busca. Busque os trajetos novamente." };
      }
      try {
        validateTripCandidate(
          bundle,
          bundle.osmSignals,
          current.vehicleId,
          current.energySource,
          current.customPrices[current.energySource] ?? MARKET_PRICES[current.energySource].value,
          current.trafficCondition,
          current.customTraffic,
        );
      } catch (cause) {
        const message = `A nova rota não pode ser calculada com veículo, combustível, preço e trânsito atuais. ${validationMessage(cause)} O último planejamento válido foi mantido.`;
        setTripEvaluationError(message);
        return { ok: false, error: message };
      }
      commitTripPlanner((prev) => ({
        ...prev,
        draftOrigin: syncDraftEndpoints ? bundle.origin : prev.draftOrigin,
        draftDestination: syncDraftEndpoints ? bundle.destination : prev.draftDestination,
        resolvedRoute: bundle,
        selectedRouteIndex: 0,
      }));
      setTripEvaluationError(null);
      return { ok: true };
    },
    [commitTripPlanner],
  );

  const updateTripResolvedSignals = useCallback(
    (routeIdentityKey: string, signals: OsmTrafficSignal[], note: string | null) => {
      commitTripPlanner((prev) => {
        if (!prev.resolvedRoute || prev.resolvedRoute.routeIdentityKey !== routeIdentityKey) {
          return prev;
        }
        try {
          validateTripCandidate(
            prev.resolvedRoute,
            signals,
            prev.vehicleId,
            prev.energySource,
            prev.customPrices[prev.energySource] ?? MARKET_PRICES[prev.energySource].value,
            prev.trafficCondition,
            prev.customTraffic,
          );
        } catch (cause) {
          try {
            validateTripCandidate(
              prev.resolvedRoute, [], prev.vehicleId, prev.energySource,
              prev.customPrices[prev.energySource] ?? MARKET_PRICES[prev.energySource].value,
              prev.trafficCondition, prev.customTraffic,
            );
          } catch {
            setTripEvaluationError(`As condições de parada não podem ser calculadas. ${validationMessage(cause)}`);
            return prev;
          }
          signals = [];
          note = "Semáforos não calculáveis; utilizando paradas simuladas.";
        }
        setTripEvaluationError(null);
        return {
          ...prev,
          resolvedRoute: {
            ...prev.resolvedRoute,
            osmSignals: signals,
            signalsNote: note,
            signalsStatus: "complete",
          },
        };
      });
    },
    [commitTripPlanner],
  );

  const setTripSelectedRouteIndex = useCallback((index: number) => {
    commitTripPlanner((prev) => ({
      ...prev,
      selectedRouteIndex: Math.max(0, index),
    }));
  }, []);

  const selectTripVehicle = useCallback(
    (targetId: string): { ok: boolean; error?: string; notice?: string } => {
      const target = getVehicleById(targetId);
      if (!target) return { ok: false, error: "Veículo não encontrado no catálogo." };
      const nextSource = target.scientificProfile.sources.includes(tripPlanner.energySource)
        ? tripPlanner.energySource
        : target.scientificProfile.sources[0];
      const nextPrice = tripPlanner.customPrices[nextSource] ?? MARKET_PRICES[nextSource].value;
      try {
        validateTripCandidate(
          tripPlanner.resolvedRoute,
          tripPlanner.resolvedRoute?.osmSignals ?? [],
          target.id,
          nextSource,
          nextPrice,
          tripPlanner.trafficCondition,
          tripPlanner.customTraffic,
        );
      } catch (cause) {
        const message = validationMessage(cause);
        setTripEvaluationError(message);
        return { ok: false, error: message };
      }
      commitTripPlanner((prev) => ({
        ...prev,
        vehicleId: target.id,
        energySource: nextSource,
      }));
      setTripEvaluationError(null);
      return {
        ok: true,
        notice:
          nextSource === tripPlanner.energySource
            ? undefined
            : `Combustível ou energia alterado para ${MARKET_PRICES[nextSource].label}, compatível com ${target.title}.`,
      };
    },
    [
      tripPlanner.resolvedRoute,
      tripPlanner.energySource,
      tripPlanner.customPrices,
      tripPlanner.trafficCondition,
      tripPlanner.customTraffic,
    ],
  );

  const selectTripEnergySource = useCallback(
    (nextSource: EnergySource): { ok: boolean; error?: string } => {
      if (!tripVehicle.scientificProfile.sources.includes(nextSource)) {
        return { ok: false, error: "Combustível ou energia incompatível com o veículo." };
      }
      const nextPrice = tripPlanner.customPrices[nextSource] ?? MARKET_PRICES[nextSource].value;
      try {
        validateTripCandidate(
          tripPlanner.resolvedRoute,
          tripPlanner.resolvedRoute?.osmSignals ?? [],
          tripVehicle.id,
          nextSource,
          nextPrice,
          tripPlanner.trafficCondition,
          tripPlanner.customTraffic,
        );
      } catch (cause) {
        const message = validationMessage(cause);
        setTripEvaluationError(message);
        return { ok: false, error: message };
      }
      commitTripPlanner((prev) => ({ ...prev, energySource: nextSource }));
      setTripEvaluationError(null);
      return { ok: true };
    },
    [
      tripVehicle,
      tripPlanner.customPrices,
      tripPlanner.resolvedRoute,
      tripPlanner.trafficCondition,
      tripPlanner.customTraffic,
    ],
  );

  const setTripPrice = useCallback(
    (nextPrice: number): { ok: boolean; error?: string } => {
      try {
        validateTripCandidate(
          tripPlanner.resolvedRoute,
          tripPlanner.resolvedRoute?.osmSignals ?? [],
          tripVehicle.id,
          tripPlanner.energySource,
          nextPrice,
          tripPlanner.trafficCondition,
          tripPlanner.customTraffic,
        );
      } catch (cause) {
        const message = validationMessage(cause);
        setTripEvaluationError(message);
        return { ok: false, error: message };
      }
      commitTripPlanner((prev) => ({
        ...prev,
        customPrices: { ...prev.customPrices, [prev.energySource]: nextPrice },
      }));
      setTripEvaluationError(null);
      return { ok: true };
    },
    [
      tripPlanner.resolvedRoute,
      tripVehicle.id,
      tripPlanner.energySource,
      tripPlanner.trafficCondition,
      tripPlanner.customTraffic,
    ],
  );

  const setTripTrafficCondition = useCallback(
    (condition: TrafficCondition): { ok: boolean; error?: string } => {
      try {
        validateTripCandidate(
          tripPlanner.resolvedRoute,
          tripPlanner.resolvedRoute?.osmSignals ?? [],
          tripVehicle.id,
          tripPlanner.energySource,
          tripPrice,
          condition,
          tripPlanner.customTraffic,
        );
      } catch (cause) {
        const message = validationMessage(cause);
        setTripEvaluationError(message);
        return { ok: false, error: message };
      }
      commitTripPlanner((prev) => ({ ...prev, trafficCondition: condition }));
      setTripEvaluationError(null);
      return { ok: true };
    },
    [
      tripPlanner.resolvedRoute,
      tripVehicle.id,
      tripPlanner.energySource,
      tripPrice,
      tripPlanner.customTraffic,
    ],
  );

  const setTripCustomTraffic = useCallback(
    (custom: TrafficCustomConfig): { ok: boolean; error?: string } => {
      const normalized: TrafficCustomConfig = {
        speedOffsetKmh: Number.isFinite(custom.speedOffsetKmh) ? Math.max(-15, Math.min(20, custom.speedOffsetKmh)) : 0,
        extraStopCount: Number.isFinite(custom.extraStopCount) ? Math.max(0, Math.min(10, Math.round(custom.extraStopCount))) : 0,
        extraStopWaitS: Number.isFinite(custom.extraStopWaitS) ? Math.max(0, Math.min(300, custom.extraStopWaitS)) : 0,
      };
      try {
        validateTripCandidate(
          tripPlanner.resolvedRoute,
          tripPlanner.resolvedRoute?.osmSignals ?? [],
          tripVehicle.id,
          tripPlanner.energySource,
          tripPrice,
          tripPlanner.trafficCondition,
          normalized,
        );
      } catch (cause) {
        const message = validationMessage(cause);
        setTripEvaluationError(message);
        return { ok: false, error: message };
      }
      commitTripPlanner((prev) => ({ ...prev, customTraffic: normalized }));
      setTripEvaluationError(null);
      return { ok: true };
    },
    [
      tripPlanner.resolvedRoute,
      tripVehicle.id,
      tripPlanner.energySource,
      tripPrice,
      tripPlanner.trafficCondition,
    ],
  );

  // Estado da pista uniforme complementar (M01–M04)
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
        setEnergyError("Reinicie o experimento uniforme antes de alterar o veículo ativo.");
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
      setEnergyNotice(nextSource === energySource ? null : `Combustível ou energia alterado para ${MARKET_PRICES[nextSource].label}, compatível com ${target.title}.`);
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
    if (speed <= 0) return "O experimento uniforme precisa de velocidade positiva para o estudo matemático.";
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
        return "O experimento uniforme está em andamento, pausado ou concluído. Reinicie-o antes de aplicar outro cenário.";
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
        return "O veículo confirmado não pode ser representado neste experimento.";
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
      ? mathStudy.input.source
      : selectedVehicle.scientificProfile.sources[0];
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
      setCatalogNotice(
        source === mathStudy.input.source
          ? `${selectedVehicle.title} aplicado ao estudo matemático.`
          : `${selectedVehicle.title} aplicado ao estudo; combustível ou energia alterado para ${MARKET_PRICES[source].label}.`,
      );
      return null;
    } catch (cause) {
      const message = validationMessage(cause);
      setCatalogNotice(message);
      return message;
    }
  }, [selectedVehicle, mathStudy.input, customPrices]);

  const applySelectedToTrip = useCallback((): string | null => {
    const outcome = selectTripVehicle(selectedVehicle.id);
    if (!outcome.ok) {
      const msg = outcome.error ?? "Não foi possível aplicar o veículo à viagem.";
      setCatalogNotice(msg);
      return msg;
    }
    setSimulationMode("planner");
    setCatalogNotice(outcome.notice ?? `${selectedVehicle.title} selecionado para o planejamento da viagem.`);
    return null;
  }, [selectTripVehicle, selectedVehicle]);

  const applySelectedToSimulation = useCallback((): string | null => {
    if (motion.display.status !== "ready") {
      const message = "O experimento uniforme está em andamento, pausado ou concluído. Reinicie-o antes de aplicar outro veículo.";
      setCatalogNotice(message);
      return message;
    }
    if (!transitionVehicle(selectedVehicle.id, { requireReady: true })) {
      const message = "O veículo selecionado não pôde ser aplicado; o cenário anterior foi mantido.";
      setCatalogNotice(message);
      return message;
    }
    setCatalogNotice(`${selectedVehicle.title} aplicado ao experimento uniforme.`);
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
      applySelectedToTrip,
      applySelectedToSimulation,
      catalogNotice,
      simulationMode,
      setSimulationMode,
      tripPlanner,
      tripVehicle,
      tripPrice,
      tripEvaluatedAlternatives: tripEvaluated.alternatives,
      tripEvaluationError: tripEvaluationError ?? tripEvaluated.error,
      hasPendingEndpointChange,
      setTripDraftEndpoints,
      swapTripDraftEndpoints,
      setTripResolvedRoute,
      updateTripResolvedSignals,
      setTripSelectedRouteIndex,
      selectTripVehicle,
      selectTripEnergySource,
      setTripPrice,
      setTripTrafficCondition,
      setTripCustomTraffic,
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
      restoreInitialMathStudy,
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
      applySelectedToTrip,
      applySelectedToSimulation,
      catalogNotice,
      simulationMode,
      tripPlanner,
      tripVehicle,
      tripPrice,
      tripEvaluated.alternatives,
      tripEvaluated.error,
      tripEvaluationError,
      hasPendingEndpointChange,
      setTripDraftEndpoints,
      swapTripDraftEndpoints,
      setTripResolvedRoute,
      updateTripResolvedSignals,
      setTripSelectedRouteIndex,
      selectTripVehicle,
      selectTripEnergySource,
      setTripPrice,
      setTripTrafficCondition,
      setTripCustomTraffic,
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
      restoreInitialMathStudy,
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
  applySelectedToTrip: () => string | null;
  applySelectedToSimulation: () => string | null;
  catalogNotice: string | null;
  simulationMode: SimulationMode;
  setSimulationMode: (mode: SimulationMode) => void;
  tripPlanner: TripPlannerState;
  tripVehicle: VehicleRecord;
  tripPrice: number;
  tripEvaluatedAlternatives: EvaluatedRouteAlternative[];
  tripEvaluationError: string | null;
  hasPendingEndpointChange: boolean;
  setTripDraftEndpoints: (next: { origin?: SelectedPoint; destination?: SelectedPoint }) => void;
  swapTripDraftEndpoints: () => void;
  setTripResolvedRoute: (bundle: ResolvedRouteBundle, syncDraftEndpoints?: boolean) => { ok: boolean; error?: string };
  updateTripResolvedSignals: (routeIdentityKey: string, signals: OsmTrafficSignal[], note: string | null) => void;
  setTripSelectedRouteIndex: (index: number) => void;
  selectTripVehicle: (targetId: string) => { ok: boolean; error?: string; notice?: string };
  selectTripEnergySource: (source: EnergySource) => { ok: boolean; error?: string };
  setTripPrice: (price: number) => { ok: boolean; error?: string };
  setTripTrafficCondition: (condition: TrafficCondition) => { ok: boolean; error?: string };
  setTripCustomTraffic: (custom: TrafficCustomConfig) => { ok: boolean; error?: string };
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
  restoreInitialMathStudy: () => void;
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
