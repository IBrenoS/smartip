import { evaluateStudy } from "../math-study.ts";
import type { EnergySource } from "../scientific-market-data.ts";
import { getVehicleById } from "../vehicle-catalog.ts";
import type { SegmentedRoute } from "./segmentation.ts";
import type { RouteStopEvent } from "./stops.ts";
import type { SegmentSpeedBand, TrafficCondition, TrafficCustomConfig } from "./traffic.ts";
import { DEFAULT_TRAFFIC_CUSTOM, resolveSegmentSpeedBand } from "./traffic.ts";

export type SegmentOptimizationPoint = {
  speedKmh: number;
  specificQuantity: number;
  quantity: number;
  gridKwh: number | null;
  durationH: number;
  cost: number;
};

export type EvaluatedTripSegment = {
  index: number;
  startCoordIndex: number;
  endCoordIndex: number;
  waytypeCode: number;
  waytypeLabel: string;
  roadName: string;
  geometryDistanceM: number;
  distanceM: number;
  distanceKm: number;
  startCumulativeM: number;
  endCumulativeM: number;
  orsEstimatedDurationS: number;
  band: SegmentSpeedBand;
  criticalMathematicalKmh: number | null;
  optimumAtBoundary: boolean;
  comparison: SegmentOptimizationPoint;
  optimum: SegmentOptimizationPoint;
};

export type EvaluatedStopEvent = RouteStopEvent & {
  stopDurationH: number;
  consumedQuantity: number;
  gridKwh: number | null;
  cost: number;
};

export type TripScenarioTotals = {
  movingQuantity: number;
  stopQuantity: number;
  totalQuantity: number;
  movingGridKwh: number | null;
  stopGridKwh: number | null;
  totalGridKwh: number | null;
  movingDurationH: number;
  stopDurationH: number;
  totalDurationH: number;
  movingCost: number;
  stopCost: number;
  totalCost: number;
};

export type TripEvaluation = {
  profileId: string;
  vehicleTitle: string;
  source: EnergySource;
  kind: "combustion" | "electric";
  unit: "L" | "kWh";
  price: number;
  priceUnit: "R$/L" | "R$/kWh";
  chargeEfficiency: number | null;
  basalRateC: number;
  trafficCondition: TrafficCondition;
  distanceKm: number;
  geometryDistanceKm: number;
  reconciliationDeltaM: number;
  orsEstimatedDurationS: number;
  segments: EvaluatedTripSegment[];
  stops: EvaluatedStopEvent[];
  comparison: TripScenarioTotals;
  optimum: TripScenarioTotals;
  savings: {
    absoluteQuantity: number;
    percentQuantity: number | null;
    absoluteGridKwh: number | null;
    absoluteCost: number;
    percentCost: number | null;
  };
  assumptions: readonly string[];
  limitations: readonly string[];
};

function clampSavings(reference: number, optimum: number): number {
  const diff = reference - optimum;
  if (diff >= 0) return diff;
  const eps = 16 * Number.EPSILON * Math.max(Math.abs(reference), Math.abs(optimum));
  if (-diff <= eps) return 0;
  return 0;
}

export function evaluateTrip({
  segmented,
  stops,
  profileId,
  source,
  price,
  condition,
  customTraffic = DEFAULT_TRAFFIC_CUSTOM,
}: {
  segmented: SegmentedRoute;
  stops: readonly RouteStopEvent[];
  profileId: string;
  source: EnergySource;
  price: number;
  condition: TrafficCondition;
  customTraffic?: TrafficCustomConfig;
}): TripEvaluation {
  const vehicle = getVehicleById(profileId);
  if (!vehicle || !vehicle.scientificProfile.sources.includes(source)) {
    throw new RangeError("Veículo e fonte energética incompatíveis.");
  }
  if (!Number.isFinite(price) || price < 0) {
    throw new RangeError("Preço energético deve ser finito e não negativo.");
  }

  let kind: "combustion" | "electric" = vehicle.scientificProfile.energy.kind;
  let unit: "L" | "kWh" = kind === "electric" ? "kWh" : "L";
  let priceUnit: "R$/L" | "R$/kWh" = kind === "electric" ? "R$/kWh" : "R$/L";
  let chargeEfficiency: number | null =
    vehicle.scientificProfile.energy.kind === "electric" ? vehicle.scientificProfile.energy.chargeEfficiency.value : null;
  let basalRateC =
    vehicle.scientificProfile.energy.kind === "electric"
      ? vehicle.scientificProfile.energy.auxiliaryKw.value
      : vehicle.scientificProfile.energy.basalLh.value;

  const evaluatedSegments: EvaluatedTripSegment[] = segmented.segments.map((segment) => {
    const band = resolveSegmentSpeedBand(segment.waytypeCode, condition, customTraffic);
    const distanceKm = segment.distanceM / 1000;
    const result = evaluateStudy({
      profileId,
      source,
      distanceKm,
      referenceKmh: band.comparisonKmh,
      minKmh: band.minKmh,
      maxKmh: band.maxKmh,
      price,
    });
    kind = result.kind;
    unit = result.unit;
    priceUnit = result.priceUnit;
    chargeEfficiency = result.chargeEfficiency;
    basalRateC = result.coefficients.c;

    const toPoint = (pt: typeof result.reference): SegmentOptimizationPoint => ({
      speedKmh: pt.speedKmh,
      specificQuantity: pt.specificQuantity,
      quantity: pt.totalQuantity,
      gridKwh: chargeEfficiency !== null ? pt.totalQuantity / chargeEfficiency : null,
      durationH: pt.durationH,
      cost: pt.cost,
    });

    const optimumAtBoundary =
      result.minimum.speedKmh === result.interval.minKmh || result.minimum.speedKmh === result.interval.maxKmh;

    return {
      index: segment.index,
      startCoordIndex: segment.startCoordIndex,
      endCoordIndex: segment.endCoordIndex,
      waytypeCode: segment.waytypeCode,
      waytypeLabel: segment.waytypeLabel,
      roadName: segment.roadName,
      geometryDistanceM: segment.geometryDistanceM,
      distanceM: segment.distanceM,
      distanceKm,
      startCumulativeM: segment.startCumulativeM,
      endCumulativeM: segment.endCumulativeM,
      orsEstimatedDurationS: segment.orsEstimatedDurationS,
      band,
      criticalMathematicalKmh: result.critical.mathematicalSpeedKmh,
      optimumAtBoundary,
      comparison: toPoint(result.reference),
      optimum: toPoint(result.minimum),
    };
  });

  // Paradas: Q_parada = c * t_parado (t_parado em horas). Nunca avalia q(v) em v = 0.
  const evaluatedStops: EvaluatedStopEvent[] = stops.map((stop) => {
    const stopDurationH = stop.waitS / 3600;
    const consumedQuantity = basalRateC * stopDurationH;
    const gridKwh = kind === "electric" && chargeEfficiency !== null ? consumedQuantity / chargeEfficiency : null;
    const cost = price * (gridKwh ?? consumedQuantity);
    return {
      ...stop,
      stopDurationH,
      consumedQuantity,
      gridKwh,
      cost,
    };
  });

  const stopQuantity = evaluatedStops.reduce((sum, s) => sum + s.consumedQuantity, 0);
  const stopDurationH = evaluatedStops.reduce((sum, s) => sum + s.stopDurationH, 0);
  const stopGridKwh =
    kind === "electric" ? evaluatedStops.reduce((sum, s) => sum + (s.gridKwh ?? 0), 0) : null;
  const stopCost = evaluatedStops.reduce((sum, s) => sum + s.cost, 0);

  const aggregate = (pick: "comparison" | "optimum"): TripScenarioTotals => {
    const movingQuantity = evaluatedSegments.reduce((sum, seg) => sum + seg[pick].quantity, 0);
    const movingDurationH = evaluatedSegments.reduce((sum, seg) => sum + seg[pick].durationH, 0);
    const movingCost = evaluatedSegments.reduce((sum, seg) => sum + seg[pick].cost, 0);
    const movingGridKwh =
      kind === "electric" ? evaluatedSegments.reduce((sum, seg) => sum + (seg[pick].gridKwh ?? 0), 0) : null;
    return {
      movingQuantity,
      stopQuantity,
      totalQuantity: movingQuantity + stopQuantity,
      movingGridKwh,
      stopGridKwh,
      totalGridKwh: movingGridKwh !== null && stopGridKwh !== null ? movingGridKwh + stopGridKwh : null,
      movingDurationH,
      stopDurationH,
      totalDurationH: movingDurationH + stopDurationH,
      movingCost,
      stopCost,
      totalCost: movingCost + stopCost,
    };
  };

  const comparison = aggregate("comparison");
  const optimum = aggregate("optimum");

  const absoluteQuantity = clampSavings(comparison.totalQuantity, optimum.totalQuantity);
  const percentQuantity = comparison.totalQuantity > 0 ? (absoluteQuantity / comparison.totalQuantity) * 100 : null;
  const absoluteGridKwh =
    comparison.totalGridKwh !== null && optimum.totalGridKwh !== null
      ? clampSavings(comparison.totalGridKwh, optimum.totalGridKwh)
      : null;
  const absoluteCost = clampSavings(comparison.totalCost, optimum.totalCost);
  const percentCost = comparison.totalCost > 0 ? (absoluteCost / comparison.totalCost) * 100 : null;

  const assumptions = [
    "Otimização independente por trecho pressupõe ausência de restrições globais que acoplem as velocidades entre trechos (como prazo máximo de chegada ou tempos de parada dependentes da velocidade).",
    kind === "combustion"
      ? `Durante as paradas (${evaluatedStops.length} evento(s)), aplica-se Q_parada = c · t_parado (${basalRateC.toFixed(2)} L/h) sob hipótese explícita de motor ligado em marcha lenta, sem sistema start-stop.`
      : `Durante as paradas (${evaluatedStops.length} evento(s)), aplica-se Q_parada = c · t_parado (${basalRateC.toFixed(2)} kW) para carga auxiliar da bateria; o consumo faturado na tomada considera η_recarga = ${((chargeEfficiency ?? 1) * 100).toFixed(0)}%.`,
    "Em cada trecho móvel, considera-se velocidade uniforme dentro da faixa simulada da classe viária, utilizando a função homologada q(v) = a + bv² + c/v.",
    "Condições de trânsito (livre, moderado, intenso) são modelos didáticos determinísticos, não medições ao vivo.",
  ];

  const limitations = [
    "Não modela aceleração, frenagem regenerativa, start-stop, declividade topográfica (relevo de Salvador) nem calibração experimental em pista.",
    "Semáforos obtidos do OpenStreetMap não possuem ciclos semafóricos reais; os tempos de espera e retenções são simulados.",
    "Preços de combustíveis e energia elétrica são referências cadastradas no catálogo científico, não consultas em tempo real.",
  ];

  return {
    profileId,
    vehicleTitle: vehicle.title,
    source,
    kind,
    unit,
    price,
    priceUnit,
    chargeEfficiency,
    basalRateC,
    trafficCondition: condition,
    distanceKm: segmented.orsSummaryDistanceM / 1000,
    geometryDistanceKm: segmented.geometryTotalM / 1000,
    reconciliationDeltaM: segmented.reconciliationDeltaM,
    orsEstimatedDurationS: segmented.route.durationS,
    segments: evaluatedSegments,
    stops: evaluatedStops,
    comparison,
    optimum,
    savings: {
      absoluteQuantity,
      percentQuantity,
      absoluteGridKwh,
      absoluteCost,
      percentCost,
    },
    assumptions,
    limitations,
  };
}
