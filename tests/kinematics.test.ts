import { test } from "node:test";
import assert from "node:assert/strict";
import { angularPosition, angularSpeed, createSimulation, linearSpeed, pauseSimulation, resetSimulation, resumeSimulation, revolutions, rpm, sample, startSimulation, tickSimulation, travelDistance, wrappedAngle } from "../lib/kinematics.ts";
import contract from "../assets/asset-contract.json" with { type: "json" };

const base = { speedKmh: 36, totalDistanceM: 100, timeScale: 1, radiusM: contract.dimensions_m.wheel_radius_m };
const near = (actual: number, expected: number, tolerance = 1e-9) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} ≠ ${expected}`);

test("casos A, B, C e D", () => {
  near(linearSpeed(36), 10); near(travelDistance(36, 1), 10); near(angularSpeed(36), 31.25); near(angularPosition(10), -31.25);
  near(linearSpeed(72), 20); near(travelDistance(72, 5), 100); near(angularSpeed(72), 62.5); near(angularPosition(100), -312.5);
  near(linearSpeed(0), 0); near(travelDistance(0, 5), 0); near(angularSpeed(0), 0);
  const end = tickSimulation(startSimulation(createSimulation({ ...base, speedKmh: 60 }), 0), 6000);
  assert.equal(end.status, "completed"); near(end.simulatedSeconds, 6); near(sample(end).distanceM, 100); near(sample(end).thetaZRad, -312.5);
  near(revolutions(-Math.PI * 4), 2); near(rpm(36), 60 * 31.25 / (2 * Math.PI));
});

test("validação de entradas inválidas e zero válido", () => {
  for (const value of [-1, Infinity, NaN]) assert.throws(() => linearSpeed(value), RangeError);
  for (const value of [-1, Infinity, NaN]) assert.throws(() => travelDistance(36, value), RangeError);
  for (const value of [0, -1, Infinity, NaN]) assert.throws(() => angularSpeed(36, value), RangeError);
  for (const value of [0, -1, Infinity, NaN]) assert.throws(() => createSimulation({ ...base, timeScale: value }), RangeError);
  assert.throws(() => createSimulation({ ...base, totalDistanceM: -1 }), RangeError);
  const zero = tickSimulation(startSimulation(createSimulation({ ...base, speedKmh: 0 }), 100), 5100);
  assert.equal(zero.status, "running"); near(sample(zero).distanceM, 0); near(sample(zero).thetaZRad, 0);
});

test("pausa, retomada, reset e conclusão exata", () => {
  let state = startSimulation(createSimulation(base), 1000);
  state = pauseSimulation(state, 2000);
  near(sample(state).distanceM, 10);
  const paused = tickSimulation(state, 12000);
  assert.deepEqual(paused, state);
  state = resumeSimulation(paused, 12000);
  state = tickSimulation(state, 12500);
  near(state.simulatedSeconds, 1.5); near(sample(state).distanceM, 15);
  state = tickSimulation(state, 50000);
  assert.equal(state.status, "completed"); near(sample(state).distanceM, 100); near(sample(state).thetaZRad, -312.5); near(state.simulatedSeconds, 10);
  state = resetSimulation(state);
  assert.equal(state.status, "ready"); near(state.simulatedSeconds, 0); near(state.realSeconds, 0);
});

test("escala temporal e taxa de quadros não alteram a física", () => {
  const playback = sample(startSimulation(createSimulation({ ...base, timeScale: 5 }), 0));
  near(playback.omegaRadS, 31.25);
  near(playback.effectiveOmegaRadS, 156.25);
  near(playback.effectiveRpm, playback.rpm * 5);
  for (const scale of [1, 2, 5, 10]) {
    const expectedDistance = 10 * 2 * scale;
    for (const fps of [30, 60, 120, 144]) {
      let state = startSimulation(createSimulation({ ...base, totalDistanceM: 1000, timeScale: scale }), 0);
      for (let frame = 1; frame <= fps * 2; frame++) state = tickSimulation(state, frame * 2000 / (fps * 2));
      near(sample(state).distanceM, expectedDistance, 1e-8);
      near(sample(state).thetaZRad, -expectedDistance / 0.32, 1e-7);
    }
    let state = startSimulation(createSimulation({ ...base, totalDistanceM: 1000, timeScale: scale }), 0);
    for (const ms of [17, 51, 103, 209, 377, 511, 733, 1001, 1437, 2000]) state = tickSimulation(state, ms);
    near(sample(state).distanceM, expectedDistance, 1e-8);
  }
  near(wrappedAngle(-312.5), -312.5 % (2 * Math.PI));
});

test("timestamp não monotônico e percurso nulo", () => {
  const state = startSimulation(createSimulation(base), 100);
  assert.throws(() => tickSimulation(state, 99), RangeError);
  const complete = startSimulation(createSimulation({ ...base, totalDistanceM: 0 }), 100);
  assert.equal(complete.status, "completed"); near(sample(complete).progress, 1);
});

test("conclusão exata em percursos com resíduos de ponto flutuante", () => {
  for (const [speedKmh, totalDistanceM, timeScale] of [[1, 27, 1], [7, 13, 2], [36, 100, 5], [0.5, 0.1, 10]]) {
    const config = { ...base, speedKmh, totalDistanceM, timeScale };
    const finishMs = totalDistanceM / linearSpeed(speedKmh) / timeScale * 1000;
    const end = tickSimulation(startSimulation(createSimulation(config), 0), finishMs + 1000);
    const result = sample(end);
    assert.equal(end.status, "completed");
    assert.equal(result.distanceM, totalDistanceM);
    assert.equal(result.remainingM, 0);
    assert.equal(result.progress, 1);
    assert.equal(result.thetaZRad, -totalDistanceM / config.radiusM);
    assert.equal(result.effectiveOmegaRadS, 0);
    assert.equal(result.effectiveRpm, 0);
  }
});
