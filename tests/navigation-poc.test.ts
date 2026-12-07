import { strict as assert } from "node:assert";
import { test } from "node:test";
import { NAVIGATION_POINTS, haversineMeters, parseDirections, routeCumulativeMeters, routePosition } from "../lib/navigation-poc.ts";

const directions = { type: "FeatureCollection", features: [{ type: "Feature", properties: {
  summary: { distance: 1200, duration: 90 }, segments: [{ distance: 1200, duration: 90,
    steps: [{ instruction: "Continue", distance: 1200, duration: 90 }] }] },
  geometry: { type: "LineString", coordinates: [[-38.41, -12.94], [-38.415, -12.94], [-38.415, -12.945]] } }] };

test("preserva geometria, resumo, segmentos e instruções ORS", () => {
  const { routes } = parseDirections(directions);
  assert.equal(routes[0].distanceM, 1200);
  assert.equal(routes[0].durationS, 90);
  assert.equal(routes[0].segments[0].steps[0].instruction, "Continue");
  assert.deepEqual(routes[0].coordinates[1], [-38.415, -12.94]);
});

test("rejeita resposta sem rota viária utilizável", () => {
  assert.throws(() => parseDirections({ type: "FeatureCollection", features: [] }));
  assert.throws(() => parseDirections({ ...directions, features: [{ ...directions.features[0],
    geometry: { type: "LineString", coordinates: [[-38.41, -12.94]] } }] }));
});

test("amostra três posições da geometria, com direção de deslocamento e distância", () => {
  const coordinates = parseDirections(directions).routes[0].coordinates;
  const cumulative = routeCumulativeMeters(coordinates);
  const start = routePosition(coordinates, cumulative, 0);
  const middle = routePosition(coordinates, cumulative, 0.5);
  const end = routePosition(coordinates, cumulative, 1);
  assert.deepEqual(start.coordinate, coordinates[0]);
  assert.equal(start.distanceM, 0);
  assert.notDeepEqual(middle.coordinate, start.coordinate);
  assert.notDeepEqual(middle.coordinate, end.coordinate);
  assert.ok(middle.distanceM > 0 && middle.distanceM < cumulative[cumulative.length - 1]);
  assert.deepEqual(end.coordinate, coordinates.at(-1));
  assert.equal(end.distanceM, cumulative[cumulative.length - 1]);
  assert.ok(Math.abs(start.bearingDeg + 90) < 1);
  assert.ok(Math.abs(end.bearingDeg - 180) < 1);
});

test("preserva direção válida em vértice duplicado e mantém pontos em Salvador", () => {
  const coords = [[-38.41, -12.94], [-38.41, -12.94], [-38.415, -12.94]] as const;
  const cumulative = routeCumulativeMeters(coords);
  const pos = routePosition(coords, cumulative, 0);
  assert.ok(Math.abs(pos.bearingDeg + 90) < 1);
  assert.ok(haversineMeters(NAVIGATION_POINTS.origin.coordinates, NAVIGATION_POINTS.destination.coordinates) > 5000);
});
