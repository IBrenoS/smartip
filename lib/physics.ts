import { linearSpeed } from "./kinematics.ts";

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
  return {
    domain: "moving", speedMs, rollingN, aerodynamicN, totalN, tractionN,
    netN: tractionN - totalN,
    powerW: tractionN * speedMs,
    predictedWorkJ: tractionN * scenario.totalDistanceM,
    rollingShare: totalN === 0 ? 0 : rollingN / totalN,
    aerodynamicShare: totalN === 0 ? 0 : aerodynamicN / totalN,
  };
}

export function workForDistance(result: PhysicsResult, distanceM: number): number | null {
  nonnegative(distanceM, "Distância percorrida");
  return result.domain === "moving" ? result.tractionN * distanceM : null;
}

/** Faixa experimental da interface: 1–180 km/h. Não é limite matemático. */
export const ANALYSIS_RANGE_KMH = { min: 1, max: 180 } as const;
export function physicsCurve(scenario: PhysicalScenario, steps = 60) {
  if (!Number.isInteger(steps) || steps < 2) throw new RangeError("Amostragem inválida");
  const max = Math.max(ANALYSIS_RANGE_KMH.max, scenario.speedKmh);
  return Array.from({ length: steps + 1 }, (_, index) => {
    const speedKmh = ANALYSIS_RANGE_KMH.min + (max - ANALYSIS_RANGE_KMH.min) * index / steps;
    const result = calculatePhysics({ ...scenario, speedKmh });
    if (result.domain !== "moving") throw new Error("Amostra fora do domínio");
    return { speedKmh, result };
  });
}
