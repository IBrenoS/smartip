import { angularPosition, linearSpeed, revolutions } from "./kinematics.ts";

/** Perfil sintético de demonstração; não representa nem calibra o GLB atual. */
export const EXPERIMENTAL_PHYSICS = Object.freeze({
  massKg: 1500,
  rollingCoefficient: 0.01,
  dragCoefficient: 0.325,
  frontalAreaM2: 2,
  airDensityKgM3: 1.2,
  gravityMs2: 9.81,
});

export type PhysicsParameters = {
  massKg: number;
  rollingCoefficient: number;
  dragCoefficient: number;
  frontalAreaM2: number;
  airDensityKgM3: number;
  gravityMs2: number;
};
export type PhysicalScenario = PhysicsParameters & { speedKmh: number; totalDistanceM: number };
export type PhysicsResult =
  | { domain: "stationary"; speedMs: 0; reason: string }
  | {
      domain: "moving";
      speedMs: number;
      rollingN: number;
      aerodynamicN: number;
      totalN: number;
      tractionN: number;
      netN: number;
      powerW: number;
      predictedWorkJ: number;
      rollingShare: number;
      aerodynamicShare: number;
    };

const positive = (value: number, name: string) => {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError(`${name} deve ser finito e positivo`);
};
const nonnegative = (value: number, name: string) => {
  if (!Number.isFinite(value) || value < 0) throw new RangeError(`${name} deve ser finito e não negativo`);
};

export function validatePhysicalScenario(scenario: PhysicalScenario): PhysicalScenario {
  positive(scenario.massKg, "Massa");
  nonnegative(scenario.rollingCoefficient, "Crr");
  nonnegative(scenario.dragCoefficient, "Cd");
  positive(scenario.frontalAreaM2, "Área frontal");
  positive(scenario.airDensityKgM3, "Densidade do ar");
  positive(scenario.gravityMs2, "Gravidade");
  linearSpeed(scenario.speedKmh);
  nonnegative(scenario.totalDistanceM, "Distância");
  return scenario;
}

export function calculatePhysics(scenario: PhysicalScenario): PhysicsResult {
  validatePhysicalScenario(scenario);
  const speedMs = linearSpeed(scenario.speedKmh);
  if (speedMs === 0) return {
    domain: "stationary", speedMs: 0,
    reason: "Equilíbrio longitudinal em deslocamento exige velocidade positiva; o modelo não infere tração estática.",
  };
  const rollingN = scenario.rollingCoefficient * scenario.massKg * scenario.gravityMs2;
  const aerodynamicN = scenario.airDensityKgM3 * scenario.dragCoefficient * scenario.frontalAreaM2 * speedMs ** 2 / 2;
  const totalN = rollingN + aerodynamicN;
  const tractionN = totalN;
  const powerW = tractionN * speedMs;
  const predictedWorkJ = tractionN * scenario.totalDistanceM;
  if (![rollingN, aerodynamicN, totalN, powerW, predictedWorkJ].every(Number.isFinite))
    throw new RangeError("Resultados físicos excedem a faixa numérica finita");
  return {
    domain: "moving", speedMs, rollingN, aerodynamicN, totalN, tractionN,
    netN: tractionN - totalN,
    powerW,
    predictedWorkJ,
    rollingShare: totalN === 0 ? 0 : rollingN / totalN,
    aerodynamicShare: totalN === 0 ? 0 : aerodynamicN / totalN,
  };
}

export function workForDistance(result: PhysicsResult, distanceM: number): number | null {
  nonnegative(distanceM, "Distância percorrida");
  if (result.domain !== "moving") return null;
  const work = result.tractionN * distanceM;
  if (!Number.isFinite(work)) throw new RangeError("Trabalho excede a faixa numérica finita");
  return work;
}

/** Faixa padrão da interface; velocidades positivas menores que 1 são incluídas. */
export const ANALYSIS_RANGE_KMH = { min: 1, max: 180 } as const;
export function physicsCurve(scenario: PhysicalScenario, steps = 60) {
  if (!Number.isInteger(steps) || steps < 2) throw new RangeError("Amostragem inválida");
  const max = Math.max(ANALYSIS_RANGE_KMH.max, scenario.speedKmh);
  const min = scenario.speedKmh > 0 ? Math.min(ANALYSIS_RANGE_KMH.min, scenario.speedKmh) : ANALYSIS_RANGE_KMH.min;
  return Array.from({ length: steps + 1 }, (_, index) => {
    const speedKmh = min + (max - min) * index / steps;
    const result = calculatePhysics({ ...scenario, speedKmh });
    if (result.domain !== "moving") throw new Error("Amostra fora do domínio");
    return { speedKmh, result };
  });
}

/** Validação única para todas as entradas do cenário compartilhado e dos gráficos. */
export function validateCalculatedScenario(scenario: PhysicalScenario, radiusM?: number): PhysicalScenario {
  validatePhysicalScenario(scenario);
  // A finitude das entradas não garante a finitude das grandezas derivadas.
  // O raio padrão pertence somente ao contrato geométrico do asset atual.
  const angle = angularPosition(scenario.totalDistanceM, radiusM);
  revolutions(angle);
  if (scenario.speedKmh > 0 && !Number.isFinite(scenario.totalDistanceM / linearSpeed(scenario.speedKmh)))
    throw new RangeError("Duração do percurso excede a faixa numérica finita");
  const selected = calculatePhysics(scenario);
  const curve = physicsCurve(scenario);
  // Limites de leitura dos eixos SVG da interface; não restringem o modelo matemático.
  const chartLimit = 1e9;
  if (scenario.speedKmh > 1e6 || [selected, ...curve.map(({ result }) => result)].some((result) =>
    result.domain === "moving" && [result.totalN, result.powerW / 1000, result.predictedWorkJ / 1000].some((value) => value > chartLimit))) {
    throw new RangeError("Valores excedem a faixa de exibição dos gráficos (limite operacional, não físico)");
  }
  return scenario;
}
