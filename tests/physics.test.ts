import { test } from "node:test";
import assert from "node:assert/strict";
import { calculatePhysics, EXPERIMENTAL_PHYSICS, physicsCurve, validateCalculatedScenario, validatePhysicalScenario, workForDistance } from "../lib/physics.ts";
import { createSimulation, pauseSimulation, resumeSimulation, sample, startSimulation, tickSimulation } from "../lib/kinematics.ts";

const scenario = { ...EXPERIMENTAL_PHYSICS, speedKmh: 72, totalDistanceM: 100 };
const near = (actual: number, expected: number, tolerance = 1e-9) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} ≠ ${expected}, tolerância absoluta ${tolerance}`);
const moving = (speedKmh: number) => {
  const result = calculatePhysics({ ...scenario, speedKmh });
  assert.equal(result.domain, "moving");
  if (result.domain !== "moving") throw new Error("Fora do domínio");
  return result;
};

test("casos de referência A, B e C", () => {
  for (const [speed, rolling, drag, total, power] of [
    [36, 147.15, 39, 186.15, 1861.5],
    [72, 147.15, 156, 303.15, 6063],
    [108, 147.15, 351, 498.15, 14944.5],
  ]) {
    const r = moving(speed);
    near(r.rollingN, rolling); near(r.aerodynamicN, drag); near(r.totalN, total); near(r.powerW, power);
    near(r.tractionN, total); near(r.netN, 0);
  }
  near(moving(72).predictedWorkJ, 30315);
});

test("caso sintético independente DE-04: 72 km/h, Cd 0,30 e área 2,20 m²", () => {
  const reference = { speedKmh: 72, totalDistanceM: 100, massKg: 1500, gravityMs2: 9.81, rollingCoefficient: 0.01, airDensityKgM3: 1.2, dragCoefficient: 0.3, frontalAreaM2: 2.2 };
  const result = calculatePhysics(reference);
  assert.equal(result.domain, "moving");
  if (result.domain !== "moving") return;
  near(result.speedMs, 20);
  near(result.rollingN, 147.15);
  near(result.aerodynamicN, 158.4);
  near(result.totalN, 305.55);
  near(result.tractionN, 305.55);
  near(result.netN, 0);
  near(result.powerW, 6111);
  near(result.predictedWorkJ, 30555);
  const longer = calculatePhysics({ ...reference, totalDistanceM: 200 });
  assert.equal(longer.domain, "moving");
  if (longer.domain !== "moving") return;
  near(longer.powerW, result.powerW);
  near(longer.predictedWorkJ, 2 * result.predictedWorkJ);
});

test("propriedades das forças, potência e trabalho", () => {
  const a = moving(36), b = moving(72);
  near(b.aerodynamicN, 4 * a.aerodynamicN);
  const mass = calculatePhysics({ ...scenario, massKg: 2000 });
  const cd = calculatePhysics({ ...scenario, dragCoefficient: 0.5 });
  assert.equal(mass.domain, "moving"); assert.equal(cd.domain, "moving");
  if (mass.domain !== "moving" || cd.domain !== "moving") return;
  near(mass.aerodynamicN, b.aerodynamicN); near(cd.rollingN, b.rollingN);
  near(workForDistance(b, 200)!, 2 * workForDistance(b, 100)!);
  near(b.rollingShare + b.aerodynamicShare, 1);
  const curve = physicsCurve(scenario);
  assert.equal(curve.length, 61);
  near(curve[0].result.rollingN, curve.at(-1)!.result.rollingN);
  assert.ok(curve.at(-1)!.result.powerW > curve[0].result.powerW);
});

test("escala temporal, pausa e conclusão usam a distância efetiva", () => {
  const result = moving(72);
  for (const scale of [1, 2, 5, 10]) {
    const config = { speedKmh: 72, totalDistanceM: 100, timeScale: scale, radiusM: 0.32 };
    let state = startSimulation(createSimulation(config), 0);
    state = pauseSimulation(state, 100);
    const pausedWork = workForDistance(result, sample(state).distanceM);
    near(workForDistance(result, sample(tickSimulation(state, 10000)).distanceM)!, pausedWork!);
    state = resumeSimulation(state, 10000);
    state = tickSimulation(state, 10000 + 10000 / scale);
    assert.equal(state.status, "completed");
    near(workForDistance(result, sample(state).distanceM)!, result.predictedWorkJ);
    near(result.powerW, 6063);
  }
});

test("domínio matemático e entradas inválidas", () => {
  for (const key of Object.keys(EXPERIMENTAL_PHYSICS) as (keyof typeof EXPERIMENTAL_PHYSICS)[]) {
    for (const value of [-1, NaN, Infinity]) assert.throws(() => validatePhysicalScenario({ ...scenario, [key]: value }), RangeError);
  }
  for (const key of ["massKg", "frontalAreaM2", "airDensityKgM3", "gravityMs2"] as const)
    assert.throws(() => validatePhysicalScenario({ ...scenario, [key]: 0 }), RangeError);
  for (const key of ["speedKmh", "totalDistanceM"] as const)
    for (const value of [-1, NaN, Infinity]) assert.throws(() => calculatePhysics({ ...scenario, [key]: value }), RangeError);
  const stationary = calculatePhysics({ ...scenario, speedKmh: 0 });
  assert.equal(stationary.domain, "stationary");
  assert.equal(workForDistance(stationary, 100), null);
  assert.throws(() => workForDistance(moving(72), -1), RangeError);
  assert.throws(() => physicsCurve(scenario, 1), RangeError);
  assert.throws(() => calculatePhysics({ ...scenario, massKg: 1e308 }), RangeError);
  assert.throws(() => calculatePhysics({ ...scenario, totalDistanceM: 1e308 }), RangeError);
});

test("0,5 km/h permanece no domínio móvel e no gráfico", () => {
  const selected = { ...scenario, speedKmh: 0.5 };
  const result = calculatePhysics(selected);
  assert.equal(result.domain, "moving");
  const curve = physicsCurve(selected);
  assert.equal(curve[0].speedKmh, 0.5);
  assert.equal(curve[0].result.domain, "moving");
  assert.equal(curve.at(-1)?.speedKmh, 180);
});

test("decimais precisos usam os operandos originais e rejeitam derivados não finitos", () => {
  const precise = { ...scenario, speedKmh: 0.56789, massKg: 1500.12345, rollingCoefficient: 0.01234567, dragCoefficient: 0.3256789, frontalAreaM2: 2.1234567, airDensityKgM3: 1.2345678, gravityMs2: 9.8123456 };
  const result = calculatePhysics(validateCalculatedScenario(precise));
  assert.equal(result.domain, "moving");
  if (result.domain !== "moving") return;
  const speedMs = precise.speedKmh / 3.6;
  near(result.rollingN, precise.rollingCoefficient * precise.massKg * precise.gravityMs2);
  near(result.aerodynamicN, precise.airDensityKgM3 * precise.dragCoefficient * precise.frontalAreaM2 * speedMs ** 2 / 2);
  assert.throws(() => validateCalculatedScenario({ ...scenario, massKg: 1e308 }), RangeError);
  assert.throws(() => validateCalculatedScenario({ ...scenario, speedKmh: 0, dragCoefficient: 1e308 }), RangeError);
  assert.throws(() => validateCalculatedScenario({ ...scenario, totalDistanceM: 1e10 }), /limite operacional/);
  assert.throws(() => workForDistance(result, 1e308), RangeError);
});
