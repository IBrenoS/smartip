import type { EnergySource } from "../scientific-market-data.ts";
import { getVehicleById } from "../vehicle-catalog.ts";
import type { Coordinate, SelectedPoint } from "./places.ts";
import type { SegmentedRoute } from "./segmentation.ts";
import type { TrafficCondition } from "./traffic.ts";
import type { EvaluatedStopEvent, EvaluatedTripSegment, TripEvaluation, TripScenarioTotals } from "./trip-math.ts";

/**
 * Contrato confirmado de viagem do M05 para execução temporal no M06.
 * Independe do relógio de execução: armazena geometria, trechos, distâncias acumuladas,
 * velocidades, paradas, durações, consumos, custos e hipóteses para o cenário confirmado.
 */
export type ConfirmedTripPlan = {
  planId: string;
  confirmedAtIso: string;
  routeId: string;
  routeLabel: string;
  routeSource: "ors-live" | "offline-contingency";
  origin: SelectedPoint;
  destination: SelectedPoint;
  vehicle: {
    id: string;
    title: string;
    assetUrl: string;
    radiusM: number;
  };
  energySource: EnergySource;
  kind: "combustion" | "electric";
  unit: "L" | "kWh";
  price: number;
  priceUnit: "R$/L" | "R$/kWh";
  trafficCondition: TrafficCondition;
  // As distâncias acumuladas e as posições dos eventos usam o eixo geodésico
  // da polilinha. A distância matemática de cada trecho é reconciliada pelo fator.
  // Ver docs/architecture/m06-distance-contract.md antes da execução temporal.
  geometry: {
    coordinates: Coordinate[];
    cumulativeMeters: number[];
    geometryTotalM: number;
    orsSummaryDistanceM: number;
    reconciliationFactor: number;
  };
  segments: readonly EvaluatedTripSegment[];
  stopEvents: readonly EvaluatedStopEvent[];
  orsEstimatedDurationS: number;
  comparison: TripScenarioTotals;
  optimum: TripScenarioTotals;
  savings: TripEvaluation["savings"];
  assumptions: readonly string[];
  limitations: readonly string[];
};

export function buildConfirmedTripPlan({
  planId,
  confirmedAtIso = new Date().toISOString(),
  routeSource,
  origin,
  destination,
  segmented,
  evaluation,
}: {
  planId: string;
  confirmedAtIso?: string;
  routeSource: "ors-live" | "offline-contingency";
  origin: SelectedPoint;
  destination: SelectedPoint;
  segmented: SegmentedRoute;
  evaluation: TripEvaluation;
}): ConfirmedTripPlan {
  const vehicle = getVehicleById(evaluation.profileId);
  if (!vehicle) throw new RangeError(`Veículo não encontrado para plano M06: ${evaluation.profileId}`);

  return {
    planId,
    confirmedAtIso,
    routeId: segmented.route.id,
    routeLabel: segmented.route.label,
    routeSource,
    origin,
    destination,
    vehicle: {
      id: vehicle.id,
      title: vehicle.title,
      assetUrl: vehicle.asset.url,
      radiusM: vehicle.asset.radiusM,
    },
    energySource: evaluation.source,
    kind: evaluation.kind,
    unit: evaluation.unit,
    price: evaluation.price,
    priceUnit: evaluation.priceUnit,
    trafficCondition: evaluation.trafficCondition,
    geometry: {
      coordinates: segmented.route.coordinates,
      cumulativeMeters: segmented.cumulativeMeters,
      geometryTotalM: segmented.geometryTotalM,
      orsSummaryDistanceM: segmented.orsSummaryDistanceM,
      reconciliationFactor: segmented.reconciliationFactor,
    },
    segments: evaluation.segments,
    stopEvents: evaluation.stops,
    orsEstimatedDurationS: evaluation.orsEstimatedDurationS,
    comparison: evaluation.comparison,
    optimum: evaluation.optimum,
    savings: evaluation.savings,
    assumptions: evaluation.assumptions,
    limitations: evaluation.limitations,
  };
}
