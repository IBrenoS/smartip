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

function finite(value: number, name: string): number {
  if (!Number.isFinite(value)) {
    throw new RangeError(`${name} excede a faixa numérica finita.`);
  }
  return value;
}

function nonnegativeFinite(value: number, name: string): number {
  const checked = finite(value, name);
  if (checked < 0) {
    throw new RangeError(`${name} deve ser finito e não negativo.`);
  }
  return checked;
}

/**
 * Normaliza somente resíduos negativos de ponto flutuante compatíveis com o acúmulo entre trechos.
 * Rejeita diferenças negativas matematicamente significativas.
 */
export function nonnegativeSavings(
  reference: number,
  optimum: number,
  name: string,
  termCount = 1,
): number {
  const ref = nonnegativeFinite(reference, `${name} (referência)`);
  const opt = nonnegativeFinite(optimum, `${name} (ótimo)`);
  const diff = finite(ref - opt, name);
  if (diff >= 0) return diff;
  const roundingLimit =
    (16 + Math.max(1, termCount) * 4) * Number.EPSILON * Math.max(Math.abs(ref), Math.abs(opt));
  if (-diff <= roundingLimit) return 0;
  throw new RangeError(`${name} negativa excede a tolerância de arredondamento.`);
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
  if (segmented.segments.length === 0) {
    throw new RangeError("Trajeto sem trechos válidos para avaliação.");
  }
  const distanceKmTotal = nonnegativeFinite(segmented.orsSummaryDistanceM / 1000, "Distância da rota");
  const geometryDistanceKmTotal = nonnegativeFinite(segmented.geometryTotalM / 1000, "Comprimento da polilinha");
  const reconciliationDeltaM = finite(segmented.reconciliationDeltaM, "Diferença de reconciliação");
  const orsEstimatedDurationS = nonnegativeFinite(segmented.route.durationS, "Duração estimada pelo ORS");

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
    const distanceKm = nonnegativeFinite(segment.distanceM / 1000, `Distância do trecho ${segment.index + 1}`);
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
    basalRateC = nonnegativeFinite(result.coefficients.c, "Taxa basal");

    const toPoint = (pt: typeof result.reference, label: string): SegmentOptimizationPoint => {
      const gridKwh =
        chargeEfficiency !== null
          ? nonnegativeFinite(pt.totalQuantity / chargeEfficiency, `Energia da rede (${label})`)
          : null;
      return {
        speedKmh: nonnegativeFinite(pt.speedKmh, `Velocidade (${label})`),
        specificQuantity: nonnegativeFinite(pt.specificQuantity, `Consumo específico (${label})`),
        quantity: nonnegativeFinite(pt.totalQuantity, `Consumo (${label})`),
        gridKwh,
        durationH: nonnegativeFinite(pt.durationH, `Duração (${label})`),
        cost: nonnegativeFinite(pt.cost, `Custo (${label})`),
      };
    };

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
      comparison: toPoint(result.reference, `trecho ${segment.index + 1} comparação`),
      optimum: toPoint(result.minimum, `trecho ${segment.index + 1} ótimo`),
    };
  });

  // Paradas: Q_parada = c * t_parado (t_parado em horas). Nunca avalia q(v) em v = 0.
  const evaluatedStops: EvaluatedStopEvent[] = stops.map((stop, idx) => {
    const waitS = nonnegativeFinite(stop.waitS, `Tempo de espera da parada ${idx + 1}`);
    const stopDurationH = nonnegativeFinite(waitS / 3600, `Duração da parada ${idx + 1}`);
    const consumedQuantity = nonnegativeFinite(basalRateC * stopDurationH, `Consumo da parada ${idx + 1}`);
    const gridKwh =
      kind === "electric" && chargeEfficiency !== null
        ? nonnegativeFinite(consumedQuantity / chargeEfficiency, `Energia da rede da parada ${idx + 1}`)
        : null;
    const cost = nonnegativeFinite(price * (gridKwh ?? consumedQuantity), `Custo da parada ${idx + 1}`);
    return {
      ...stop,
      waitS,
      stopDurationH,
      consumedQuantity,
      gridKwh,
      cost,
    };
  });

  const stopQuantity = nonnegativeFinite(
    evaluatedStops.reduce((sum, s) => sum + s.consumedQuantity, 0),
    "Consumo total em paradas",
  );
  const stopDurationH = nonnegativeFinite(
    evaluatedStops.reduce((sum, s) => sum + s.stopDurationH, 0),
    "Duração total em paradas",
  );
  const stopGridKwh =
    kind === "electric"
      ? nonnegativeFinite(
          evaluatedStops.reduce((sum, s) => sum + (s.gridKwh ?? 0), 0),
          "Energia da rede em paradas",
        )
      : null;
  const stopCost = nonnegativeFinite(
    evaluatedStops.reduce((sum, s) => sum + s.cost, 0),
    "Custo total em paradas",
  );

  const aggregate = (pick: "comparison" | "optimum", label: string): TripScenarioTotals => {
    const movingQuantity = nonnegativeFinite(
      evaluatedSegments.reduce((sum, seg) => sum + seg[pick].quantity, 0),
      `Consumo em movimento (${label})`,
    );
    const movingDurationH = nonnegativeFinite(
      evaluatedSegments.reduce((sum, seg) => sum + seg[pick].durationH, 0),
      `Duração em movimento (${label})`,
    );
    const movingCost = nonnegativeFinite(
      evaluatedSegments.reduce((sum, seg) => sum + seg[pick].cost, 0),
      `Custo em movimento (${label})`,
    );
    const movingGridKwh =
      kind === "electric"
        ? nonnegativeFinite(
            evaluatedSegments.reduce((sum, seg) => sum + (seg[pick].gridKwh ?? 0), 0),
            `Energia da rede em movimento (${label})`,
          )
        : null;
    return {
      movingQuantity,
      stopQuantity,
      totalQuantity: nonnegativeFinite(movingQuantity + stopQuantity, `Consumo total (${label})`),
      movingGridKwh,
      stopGridKwh,
      totalGridKwh:
        movingGridKwh !== null && stopGridKwh !== null
          ? nonnegativeFinite(movingGridKwh + stopGridKwh, `Energia total da rede (${label})`)
          : null,
      movingDurationH,
      stopDurationH,
      totalDurationH: nonnegativeFinite(movingDurationH + stopDurationH, `Duração total (${label})`),
      movingCost,
      stopCost,
      totalCost: nonnegativeFinite(movingCost + stopCost, `Custo total (${label})`),
    };
  };

  const comparison = aggregate("comparison", "comparação");
  const optimum = aggregate("optimum", "ótimo");

  const termCount = evaluatedSegments.length + evaluatedStops.length;
  const absoluteQuantity = nonnegativeSavings(
    comparison.totalQuantity,
    optimum.totalQuantity,
    "Economia energética",
    termCount,
  );
  const percentQuantity =
    comparison.totalQuantity > 0
      ? nonnegativeFinite((absoluteQuantity / comparison.totalQuantity) * 100, "Economia percentual")
      : null;
  const absoluteGridKwh =
    comparison.totalGridKwh !== null && optimum.totalGridKwh !== null
      ? nonnegativeSavings(
          comparison.totalGridKwh,
          optimum.totalGridKwh,
          "Economia na rede elétrica",
          termCount,
        )
      : null;
  const absoluteCost = nonnegativeSavings(
    comparison.totalCost,
    optimum.totalCost,
    "Economia financeira",
    termCount,
  );
  const percentCost =
    comparison.totalCost > 0
      ? nonnegativeFinite((absoluteCost / comparison.totalCost) * 100, "Economia financeira percentual")
      : null;

  const assumptions = [
    "Otimização independente por trecho pressupõe ausência de restrições globais que acoplem as velocidades entre trechos (como prazo máximo de chegada ou tempos de parada dependentes da velocidade).",
    kind === "combustion"
      ? `Durante as paradas (${evaluatedStops.length} evento(s)), aplica-se Q_parada = c · t_parado (${basalRateC.toFixed(2)} L/h) sob hipótese explícita de motor ligado em marcha lenta, sem sistema start-stop.`
      : `Durante as paradas (${evaluatedStops.length} evento(s)), aplica-se Q_parada = c · t_parado (${basalRateC.toFixed(2)} kW) para carga auxiliar da bateria; o consumo faturado na tomada considera η_recarga = ${((chargeEfficiency ?? 1) * 100).toFixed(0)}%.`,
    "Em cada trecho móvel, considera-se velocidade uniforme dentro da faixa simulada atribuída à classe viária ORS, utilizando a função homologada q(v) = a + bv² + c/v.",
    "Condições de trânsito (livre, moderado, intenso) e faixas de velocidade são modelos didáticos simulados, não medições ao vivo nem limites legais de velocidade.",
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
    distanceKm: distanceKmTotal,
    geometryDistanceKm: geometryDistanceKmTotal,
    reconciliationDeltaM,
    orsEstimatedDurationS,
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
