import assert from "node:assert/strict";
import test from "node:test";
import { calculateEnergy } from "../lib/energy.ts";
import { COMMERCIAL_PROFILES } from "../lib/scientific-market-data.ts";
import { createSimulation, sample, startSimulation, tickSimulation, validateConfig } from "../lib/kinematics.ts";
import { validateCalculatedScenario } from "../lib/physics.ts";

const close = (actual: number, expected: number, tolerance = 1e-11) =>
  assert.ok(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)), `${actual} ≠ ${expected}`);
const profile = COMMERCIAL_PROFILES[0];
const scenario = { massKg: 1000, rollingCoefficient: 0.01, dragCoefficient: 0.30, frontalAreaM2: 2,
  airDensityKgM3: 1.2, gravityMs2: 10, speedKmh: 72, totalDistanceM: 100_000 };

test("combustão: caso independente, q(v), custo e unidades", () => {
  const r = calculateEnergy({ profile, source: "gasoline-c", scenario, price: 6, efficiency: 0.25, basalRate: 0.4, fuelKwhL: 8 });
  assert.ok(r);
  const force = 0.01 * 1000 * 10 + (1.2 * 0.30 * 2 * 20 ** 2) / 2;
  const wheel = force * 100 / 3600;
  close(r.wheelKwh, wheel);
  close(r.durationH, 100 / 72);
  close(r.tractionQuantity, wheel / (0.25 * 8));
  close(r.basalQuantity, 0.4 * 100 / 72);
  close(r.consumedQuantity, 100 * r.specificQuantity);
  close(r.totalCost, r.consumedQuantity * 6);
  close(r.costPerKm, r.totalCost / 100);
});

test("elétrico separa energia das rodas, bateria e rede", () => {
  const r = calculateEnergy({ profile: COMMERCIAL_PROFILES[1], source: "electricity", scenario, price: 1,
    efficiency: 0.8, basalRate: 0.5, chargeEfficiency: 0.9 });
  assert.ok(r);
  close(r.consumedQuantity, r.wheelKwh / 0.8 + 0.5 * r.durationH);
  close(r.gridKwh!, r.consumedQuantity / 0.9);
  close(r.totalCost, r.gridKwh!);
  close(r.consumedQuantity, r.specificQuantity * 100);
});

test("domínio inválido, zero e resultados extremos", () => {
  assert.equal(calculateEnergy({ profile, source: "gasoline-c", scenario: { ...scenario, speedKmh: 0 }, price: 6 }), null);
  const zero = calculateEnergy({ profile, source: "gasoline-c", scenario: { ...scenario, totalDistanceM: 0 }, price: 6 });
  assert.equal(zero?.totalCost, 0);
  assert.throws(() => calculateEnergy({ profile, source: "electricity", scenario, price: 6 }), RangeError);
  assert.throws(() => calculateEnergy({ profile, source: "gasoline-c", scenario, price: -1 }), RangeError);
  assert.throws(() => calculateEnergy({ profile, source: "gasoline-c", scenario, price: 6, efficiency: 0 }), RangeError);
  assert.throws(() => calculateEnergy({ profile, source: "gasoline-c", scenario, price: 6, fuelKwhL: Infinity }), RangeError);
  assert.throws(() => calculateEnergy({ profile, source: "gasoline-c", scenario: { ...scenario, totalDistanceM: 1e308 }, price: 6 }), RangeError);
  assert.throws(() => calculateEnergy({ profile, source: "gasoline-c", scenario: { ...scenario, speedKmh: 36 }, price: 1e308 }), /Resultados energéticos excedem a faixa numérica finita/);
  assert.equal(calculateEnergy({ profile, source: "gasoline-c", scenario: { ...scenario, speedKmh: 36 }, price: 0 })?.totalCost, 0);
});

test("QA-08 rejeita ângulo derivado infinito antes de alterar o cenário", () => {
  const config = { speedKmh: 72, totalDistanceM: 1e308, radiusM: 0.32, timeScale: 1 };
  assert.throws(() => validateConfig(config), /Ângulo deve ser finito/);
  assert.throws(() => validateCalculatedScenario({ ...profile.physics, speedKmh: 72, totalDistanceM: 1e308 }, 0.32), /Ângulo deve ser finito/);
  const previous = createSimulation({ ...config, totalDistanceM: 100 });
  assert.equal(sample(previous).distanceM, 0);
});

test("escala temporal só altera reprodução, sem afetar resultado final", () => {
  const results = [1, 2, 10].map((timeScale) => {
    const state = tickSimulation(startSimulation(createSimulation({ speedKmh: 72, totalDistanceM: 100, radiusM: 0.32, timeScale }), 0), 10_000 / timeScale);
    assert.equal(state.status, "completed");
    return { distanceM: sample(state).distanceM, energy: calculateEnergy({ profile, source: "gasoline-c", scenario: { ...scenario, totalDistanceM: sample(state).distanceM }, price: 6 }) };
  });
  for (const item of results) { assert.equal(item.distanceM, 100); close(item.energy!.totalCost, results[0].energy!.totalCost); }
});
