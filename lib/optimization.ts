import { calculateEnergy } from "./energy.ts";
import type { EnergyInput, EnergyResult } from "./energy.ts";

export type SpeedInterval = Readonly<{ minKmh: number; maxKmh: number }>;
export type OptimizationInput = EnergyInput & { interval: SpeedInterval };
export type OptimizationPoint = {
  speedKmh: number; specificQuantity: number; totalQuantity: number; durationH: number;
  cost: number; first: { specific: number; total: number; duration: number; cost: number };
  second: { specific: number; total: number; duration: number; cost: number };
};
export type OptimizationResult = {
  coefficients: EnergyResult["coefficients"];
  domain: "v > 0 km/h"; interval: SpeedInterval; distanceKm: number;
  profileId: string; source: EnergyInput["source"]; kind: EnergyResult["kind"];
  unit: EnergyResult["unit"]; price: number; priceUnit: "R$/L" | "R$/kWh";
  costQuantity: "consumed" | "grid"; chargeEfficiency: number | null;
  reference: OptimizationPoint; endpoints: { min: OptimizationPoint; max: OptimizationPoint };
  critical: { mathematicalSpeedKmh: number | null; admissibleSpeedKmh: number | null;
    classification: "minimum" | "none"; reason: string };
  monotonic: readonly { interval: SpeedInterval; behavior: "increasing" | "decreasing" | "constant" }[];
  concavity: "strictly-convex" | "flat";
  minimum: OptimizationPoint; maximum: OptimizationPoint;
  minimumSpeeds: readonly number[] | "entire-interval";
  maximumSpeeds: readonly number[] | "entire-interval";
  savings: { absolute: number; percent: number | null;
    financialAbsolute: number; financialPercent: number | null };
  proof: string; assumptions: readonly string[];
};

function finite(value: number, name: string): number {
  if (!Number.isFinite(value)) throw new RangeError(`${name} excede a faixa numérica finita`);
  return value;
}

function nonnegativeSavings(reference: number, optimum: number, name: string): number {
  const difference = finite(reference - optimum, name);
  if (difference >= 0) return difference;
  // Subtrações de valores quase iguais podem divergir em poucos ULPs.
  const roundingLimit = 16 * Number.EPSILON * Math.max(Math.abs(reference), Math.abs(optimum));
  if (-difference <= roundingLimit) return 0;
  throw new RangeError(`${name} negativo excede o erro de arredondamento`);
}

function point(speedKmh: number, coefficients: EnergyResult["coefficients"], distanceKm: number,
  price: number, chargeEfficiency: number | null): OptimizationPoint {
  if (!Number.isFinite(speedKmh) || speedKmh <= 0) throw new RangeError("Velocidade deve ser finita e positiva");
  const { a, b, c } = coefficients;
  const specificQuantity = finite(a + b * speedKmh ** 2 + c / speedKmh, "Consumo específico");
  const totalQuantity = finite(distanceKm * specificQuantity, "Consumo total");
  const durationH = finite(distanceKm / speedKmh, "Tempo");
  const costFactor = finite(price / (chargeEfficiency ?? 1), "Preço efetivo");
  const cost = finite(costFactor * totalQuantity, "Custo");
  const specificFirst = finite(2 * b * speedKmh - c / speedKmh ** 2, "Primeira derivada");
  const specificSecond = finite(2 * b + 2 * c / speedKmh ** 3, "Segunda derivada");
  const totalFirst = finite(distanceKm * specificFirst, "Derivada do consumo total");
  const totalSecond = finite(distanceKm * specificSecond, "Segunda derivada do consumo total");
  return {
    speedKmh, specificQuantity, totalQuantity, durationH, cost,
    first: { specific: specificFirst, total: totalFirst,
      duration: finite(-distanceKm / speedKmh ** 2, "Derivada do tempo"),
      cost: finite(costFactor * totalFirst, "Derivada do custo") },
    second: { specific: specificSecond, total: totalSecond,
      duration: finite(2 * distanceKm / speedKmh ** 3, "Segunda derivada do tempo"),
      cost: finite(costFactor * totalSecond, "Segunda derivada do custo") },
  };
}

/** Avalia as quatro funções e suas derivadas dentro do intervalo admissível. */
export function evaluateOptimization(result: OptimizationResult, speedKmh: number): OptimizationPoint {
  if (speedKmh < result.interval.minKmh || speedKmh > result.interval.maxKmh)
    throw new RangeError("Velocidade fora do intervalo admissível");
  return point(speedKmh, result.coefficients, result.distanceKm, result.price, result.chargeEfficiency);
}

/** Avalia o domínio matemático completo v>0, inclusive fora do intervalo de cenário. */
export function evaluateMathematicalModel(result: OptimizationResult, speedKmh: number): OptimizationPoint {
  return point(speedKmh, result.coefficients, result.distanceKm, result.price, result.chargeEfficiency);
}

/** Minimiza consumo da fonte por uma distância fixa; preços e parâmetros são constantes. */
export function optimizeEnergy({ interval, ...input }: OptimizationInput): OptimizationResult {
  const { minKmh, maxKmh } = interval;
  if (![minKmh, maxKmh].every(Number.isFinite) || minKmh <= 0 || maxKmh < minKmh)
    throw new RangeError("Intervalo deve ser fechado, finito e estritamente positivo");
  const referenceSpeed = input.scenario.speedKmh;
  if (referenceSpeed < minKmh || referenceSpeed > maxKmh)
    throw new RangeError("Velocidade de referência fora do intervalo admissível");
  const referenceEnergy = calculateEnergy(input);
  if (!referenceEnergy) throw new RangeError("Otimização exige velocidade positiva");
  // Verifica que o modelo físico e energético também é calculável nas fronteiras.
  for (const speedKmh of [minKmh, maxKmh])
    calculateEnergy({ ...input, scenario: { ...input.scenario, speedKmh } });
  const distanceKm = finite(input.scenario.totalDistanceM / 1000, "Distância");
  const chargeEfficiency = referenceEnergy.kind === "electric"
    ? (input.chargeEfficiency ?? (input.profile.energy.kind === "electric" ? input.profile.energy.chargeEfficiency.value : null))
    : null;
  const coefficients = referenceEnergy.coefficients;
  const reference = point(referenceSpeed, coefficients, distanceKm, input.price, chargeEfficiency);
  const min = point(minKmh, coefficients, distanceKm, input.price, chargeEfficiency);
  const max = point(maxKmh, coefficients, distanceKm, input.price, chargeEfficiency);
  const { b, c } = coefficients;
  let mathematicalSpeedKmh: number | null = null;
  if (b > 0 && c > 0) {
    // cbrt(c / 2b) pode sofrer overflow intermediário embora a raiz seja finita.
    mathematicalSpeedKmh = finite(Math.exp((Math.log(c) - Math.log(2) - Math.log(b)) / 3), "Ponto crítico");
  }
  const interior = mathematicalSpeedKmh !== null && mathematicalSpeedKmh > minKmh && mathematicalSpeedKmh < maxKmh
    ? point(mathematicalSpeedKmh, coefficients, distanceKm, input.price, chargeEfficiency) : null;
  const constant = distanceKm === 0 || (b === 0 && c === 0) || minKmh === maxKmh;
  // Para Q=Dq, D>0, o sinal de q' determina o mínimo, sem comparar valores
  // arredondados muito próximos da raiz. As fronteiras e o crítico são avaliados acima.
  const minimum = constant ? min : interior ??
    (b === 0 ? max : c === 0 || mathematicalSpeedKmh === null || mathematicalSpeedKmh <= minKmh ? min : max);
  // q(max)-q(min) tem o sinal de b*min*max*(min+max)-c. A igualdade
  // algébrica, e não a igualdade de consumos arredondados, define o empate.
  const crossover = b * minKmh * maxKmh * (minKmh + maxKmh);
  const tiedMaximum = !constant && crossover > 0 && Number.isFinite(crossover) && c === crossover;
  const maximum = constant ? max : c > crossover ? min : max;
  const minimumSpeeds = constant && minKmh !== maxKmh ? "entire-interval" as const : [minimum.speedKmh];
  const maximumSpeeds = constant && minKmh !== maxKmh ? "entire-interval" as const
    : tiedMaximum ? [minKmh, maxKmh] : [maximum.speedKmh];
  const monotonic: OptimizationResult["monotonic"] = constant ? [{ interval, behavior: "constant" }] : interior
    ? [{ interval: { minKmh, maxKmh: interior.speedKmh }, behavior: "decreasing" },
       { interval: { minKmh: interior.speedKmh, maxKmh }, behavior: "increasing" }]
    : [{ interval, behavior: b === 0 ? "decreasing" : c === 0 ? "increasing"
      : mathematicalSpeedKmh !== null && mathematicalSpeedKmh >= maxKmh ? "decreasing" : "increasing" }];
  const absolute = nonnegativeSavings(reference.totalQuantity, minimum.totalQuantity, "Economia energética");
  const percent = reference.totalQuantity === 0 ? null
    : finite(absolute / reference.totalQuantity * 100, "Economia percentual");
  const financialAbsolute = nonnegativeSavings(reference.cost, minimum.cost, "Economia financeira");
  const financialPercent = reference.cost === 0 ? null
    : finite(financialAbsolute / reference.cost * 100, "Economia financeira percentual");
  return {
    coefficients, domain: "v > 0 km/h", interval: { ...interval }, distanceKm,
    profileId: input.profile.id, source: input.source, kind: referenceEnergy.kind, unit: referenceEnergy.unit,
    price: input.price, priceUnit: referenceEnergy.unit === "L" ? "R$/L" : "R$/kWh",
    costQuantity: chargeEfficiency === null ? "consumed" : "grid", chargeEfficiency,
    reference, endpoints: { min, max },
    critical: { mathematicalSpeedKmh, admissibleSpeedKmh: mathematicalSpeedKmh !== null && mathematicalSpeedKmh >= minKmh && mathematicalSpeedKmh <= maxKmh ? mathematicalSpeedKmh : null,
      classification: mathematicalSpeedKmh === null ? "none" : "minimum",
      reason: mathematicalSpeedKmh === null ? (b === 0 && c === 0 ? "Consumo específico constante." : "Não há raiz positiva de q'(v).")
        : "q'(v) muda de negativo para positivo e q''(v) > 0 no ponto crítico." },
    monotonic, concavity: b === 0 && c === 0 ? "flat" : "strictly-convex",
    minimum, maximum, minimumSpeeds, maximumSpeeds, savings: { absolute, percent, financialAbsolute, financialPercent },
    proof: constant ? "Q é constante no intervalo; todas as velocidades admissíveis são ótimas."
      : "q é convexa em v>0; o mínimo decorre do sinal de q' e o máximo da comparação algébrica das fronteiras do intervalo fechado.",
    assumptions: ["Velocidade constante em pista plana, sem vento ou trânsito variável.",
      "Massa, eficiências e cargas auxiliares constantes; parâmetros comerciais estimados e não calibrados.",
      "Consumo elétrico em kWh da bateria; custo elétrico em kWh da rede após eficiência de recarga."],
  };
}
