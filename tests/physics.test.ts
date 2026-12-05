import { test } from "node:test";
import assert from "node:assert/strict";
import { calculatePhysics, EXPERIMENTAL_PHYSICS, physicsCurve, validatePhysicalScenario, workForDistance } from "../lib/physics.ts";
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
});
