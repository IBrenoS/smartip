import assert from "node:assert/strict";
import test from "node:test";
import { calculateEnergy } from "../lib/energy.ts";
import { optimalSpeedSummary, percentageSummary } from "../lib/math-summary.ts";
import { evaluateMathematicalModel, evaluateOptimization, optimizeEnergy } from "../lib/optimization.ts";
import { COMMERCIAL_PROFILES, MARKET_PRICES } from "../lib/scientific-market-data.ts";

const close = (actual: number, expected: number, tolerance = 1e-8) =>
  assert.ok(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)), `${actual} ≠ ${expected}`);
const closeDerivative = (actual: number, expected: number, relative = 5e-4, absolute = 1e-8) =>
  assert.ok(Math.abs(actual - expected) <= absolute + relative * Math.abs(expected), `${actual} ≠ ${expected}`);
const profile = COMMERCIAL_PROFILES[0];
const input = { profile, source: "gasoline-c" as const, scenario: { ...profile.physics, speedKmh: 72, totalDistanceM: 100_000 },
  price: MARKET_PRICES["gasoline-c"].value, interval: { minKmh: 30, maxKmh: 120 } };

test("equivalência com energia e derivadas analíticas verificadas por diferenças centrais", () => {
  for (const current of COMMERCIAL_PROFILES) for (const source of current.sources) {
    const data = { ...input, profile: current, source,
      scenario: { ...current.physics, speedKmh: input.scenario.speedKmh, totalDistanceM: input.scenario.totalDistanceM },
      price: MARKET_PRICES[source].value };
    const result = optimizeEnergy(data);
    assert.equal(result.profileId, current.id);
    assert.deepEqual(result.coefficients, calculateEnergy(data)!.coefficients);
    assert.ok(result.minimum.totalQuantity <= result.endpoints.min.totalQuantity + 1e-12);
    assert.ok(result.minimum.totalQuantity <= result.endpoints.max.totalQuantity + 1e-12);
    if (result.critical.admissibleSpeedKmh !== null)
      assert.equal(result.minimum.speedKmh, result.critical.admissibleSpeedKmh);
    else assert.ok([30, 120].includes(result.minimum.speedKmh));
    for (const speed of [30, 50, 72, 120]) {
      const point = evaluateOptimization(result, speed);
      const energy = calculateEnergy({ ...data, scenario: { ...data.scenario, speedKmh: speed } });
      assert.ok(energy);
      close(point.specificQuantity, energy.specificQuantity);
      close(point.totalQuantity, energy.consumedQuantity);
      close(point.durationH, energy.durationH);
      close(point.cost, energy.totalCost);
      const h = 0.01;
      const plus = calculateEnergy({ ...data, scenario: { ...data.scenario, speedKmh: speed + h } })!;
      const minus = calculateEnergy({ ...data, scenario: { ...data.scenario, speedKmh: speed - h } })!;
      const first = (plusValue: number, minusValue: number) => (plusValue - minusValue) / (2 * h);
      const second = (plusValue: number, centerValue: number, minusValue: number) =>
        (plusValue - 2 * centerValue + minusValue) / h ** 2;
      closeDerivative(point.first.specific, first(plus.specificQuantity, minus.specificQuantity));
      closeDerivative(point.second.specific, second(plus.specificQuantity, energy.specificQuantity, minus.specificQuantity));
      closeDerivative(point.first.total, first(plus.consumedQuantity, minus.consumedQuantity));
      closeDerivative(point.second.total, second(plus.consumedQuantity, energy.consumedQuantity, minus.consumedQuantity));
      closeDerivative(point.first.duration, first(plus.durationH, minus.durationH));
      closeDerivative(point.second.duration, second(plus.durationH, energy.durationH, minus.durationH));
      closeDerivative(point.first.cost, first(plus.totalCost, minus.totalCost));
      closeDerivative(point.second.cost, second(plus.totalCost, energy.totalCost, minus.totalCost));
      assert.equal(point.totalQuantity >= 0, true);
    }
    assert.equal(result.unit, source === "electricity" ? "kWh" : "L");
  }
});

test("crítico regular, monotonia, concavidade e extremos absolutos", () => {
  const result = optimizeEnergy(input);
  const critical = result.critical.admissibleSpeedKmh!;
  close(critical, Math.cbrt(result.coefficients.c / (2 * result.coefficients.b)));
  close(evaluateOptimization(result, critical).first.specific, 0);
  assert.ok(evaluateOptimization(result, critical).second.specific > 0);
  assert.equal(result.minimum.speedKmh, critical);
  assert.equal(result.monotonic[0].behavior, "decreasing");
  assert.equal(result.monotonic[1].behavior, "increasing");
  assert.equal(result.maximum.speedKmh, result.endpoints.max.totalQuantity > result.endpoints.min.totalQuantity ? 120 : 30);
  close(evaluateMathematicalModel(result, 20).specificQuantity,
    result.coefficients.a + result.coefficients.b * 20 ** 2 + result.coefficients.c / 20);
  assert.throws(() => evaluateOptimization(result, 20), RangeError);
  assert.throws(() => evaluateMathematicalModel(result, 0), RangeError);
  close(result.savings.absolute, result.reference.totalQuantity - result.minimum.totalQuantity);
  close(result.savings.percent!, result.savings.absolute / result.reference.totalQuantity * 100);
  close(result.savings.financialAbsolute, result.reference.cost - result.minimum.cost);
  close(result.savings.financialPercent!, result.savings.financialAbsolute / result.reference.cost * 100);
});

test("mínimos nas fronteiras e intervalo pontual", () => {
  const low = optimizeEnergy({ ...input, scenario: { ...input.scenario, speedKmh: 80 }, interval: { minKmh: 80, maxKmh: 120 } });
  assert.equal(low.minimum.speedKmh, 80);
  assert.equal(low.critical.admissibleSpeedKmh, null);
  const high = optimizeEnergy({ ...input, scenario: { ...input.scenario, speedKmh: 20 }, interval: { minKmh: 10, maxKmh: 20 } });
  assert.equal(high.minimum.speedKmh, 20);
  const single = optimizeEnergy({ ...input, interval: { minKmh: 72, maxKmh: 72 } });
  assert.equal(single.minimum.speedKmh, single.maximum.speedKmh);
});

test("degenerações físicas admitidas, distância zero e preço zero", () => {
  const noDrag = optimizeEnergy({ ...input, scenario: { ...input.scenario, dragCoefficient: 0 } });
  assert.equal(noDrag.critical.mathematicalSpeedKmh, null);
  assert.equal(noDrag.minimum.speedKmh, 120);
  const noBasal = optimizeEnergy({ ...input, basalRate: 0 });
  assert.equal(noBasal.minimum.speedKmh, 30);
  const flat = optimizeEnergy({ ...input, basalRate: 0, scenario: { ...input.scenario, dragCoefficient: 0 } });
  assert.equal(flat.minimumSpeeds, "entire-interval");
  const zeroDistance = optimizeEnergy({ ...input, scenario: { ...input.scenario, totalDistanceM: 0 } });
  assert.equal(zeroDistance.minimumSpeeds, "entire-interval");
  assert.equal(zeroDistance.savings.percent, null);
  assert.equal(zeroDistance.savings.financialPercent, null);
  const free = optimizeEnergy({ ...input, price: 0 });
  assert.equal(free.minimum.cost, 0);
  assert.equal(free.savings.financialAbsolute, 0);
  assert.equal(free.savings.financialPercent, null);
});

test("mínimo analítico e economia residual junto ao crítico", () => {
  const regular = optimizeEnergy(input);
  const critical = regular.critical.mathematicalSpeedKmh!;
  const narrow = optimizeEnergy({ ...input, scenario: { ...input.scenario, speedKmh: critical - 3.2e-7 },
    interval: { minKmh: critical - 4e-7, maxKmh: critical + 4e-7 } });
  assert.equal(narrow.minimum.speedKmh, critical);
  assert.equal(narrow.critical.admissibleSpeedKmh, critical);
  assert.deepEqual(narrow.monotonic.map((part) => part.behavior), ["decreasing", "increasing"]);
  assert.ok(narrow.savings.absolute >= 0);
  assert.ok(narrow.savings.financialAbsolute >= 0);
  const reported = optimizeEnergy({ ...input, scenario: { ...input.scenario, speedKmh: 32.55020663463647 } });
  assert.equal(reported.minimum.speedKmh, critical);
  assert.equal(reported.savings.absolute, 0);
  assert.ok(reported.savings.financialAbsolute >= 0);
});

test("crítico na fronteira e empate algébrico dos máximos", () => {
  const critical = optimizeEnergy(input).critical.mathematicalSpeedKmh!;
  const boundary = optimizeEnergy({ ...input, scenario: { ...input.scenario, speedKmh: critical },
    interval: { minKmh: critical, maxKmh: 120 } });
  assert.equal(boundary.critical.admissibleSpeedKmh, critical);
  assert.equal(boundary.minimum.speedKmh, critical);
  assert.equal(boundary.monotonic[0].behavior, "increasing");
  const b = optimizeEnergy(input).coefficients.b;
  const basalRate = b * 30 * 120 * (30 + 120);
  const tied = optimizeEnergy({ ...input, basalRate });
  assert.deepEqual(tied.maximumSpeeds, [30, 120]);
  assert.equal(tied.minimum.speedKmh, tied.critical.admissibleSpeedKmh);
  const almostTied = optimizeEnergy({ ...input, basalRate: basalRate + Number.EPSILON * basalRate });
  assert.deepEqual(almostTied.maximumSpeeds, [30]);
  const roundedEqual = optimizeEnergy({ ...input,
    scenario: { ...input.scenario, massKg: 1e18, rollingCoefficient: 1 } });
  assert.equal(roundedEqual.endpoints.min.totalQuantity, roundedEqual.endpoints.max.totalQuantity);
  assert.deepEqual(roundedEqual.maximumSpeeds, [120]);
});

test("rejeita domínio, referência e resultados não finitos", () => {
  for (const interval of [{ minKmh: 0, maxKmh: 10 }, { minKmh: -1, maxKmh: 10 },
    { minKmh: 100, maxKmh: 20 }, { minKmh: 1, maxKmh: Infinity }])
    assert.throws(() => optimizeEnergy({ ...input, interval }), RangeError);
  assert.throws(() => optimizeEnergy({ ...input, interval: { minKmh: 1, maxKmh: 70 } }), RangeError);
  assert.throws(() => optimizeEnergy({ ...input, scenario: { ...input.scenario, speedKmh: 0 } }), RangeError);
  assert.throws(() => optimizeEnergy({ ...input, scenario: { ...input.scenario, totalDistanceM: -1 } }), RangeError);
  assert.throws(() => optimizeEnergy({ ...input, price: -1 }), RangeError);
  assert.throws(() => optimizeEnergy({ ...input, price: 1e308 }), RangeError);
  assert.throws(() => optimizeEnergy({ ...input, interval: { minKmh: 30, maxKmh: 1e308 } }), RangeError);
});

test("resumos distinguem percentual indisponível, função constante e velocidade única", () => {
  const format = (value: number, digits: number) => value.toFixed(digits);
  assert.equal(percentageSummary(null, format), "Indisponível");
  assert.equal(percentageSummary(0, format), "0.0%");
  const constant = optimizeEnergy({ ...input, scenario: { ...input.scenario, totalDistanceM: 0 } });
  assert.equal(optimalSpeedSummary(constant, format), "Toda a faixa admissível");
  const single = optimizeEnergy({ ...input, scenario: { ...input.scenario, speedKmh: 72 }, interval: { minKmh: 72, maxKmh: 72 } });
  assert.equal(optimalSpeedSummary(single, format), "72.00 km/h (única admissível)");
});
