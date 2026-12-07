import type { Coordinate } from "./places.ts";
import { haversineMeters } from "./places.ts";
import { routePositionAtDistance } from "./segmentation.ts";
import type { SegmentedRoute } from "./segmentation.ts";
import type { TrafficCondition, TrafficCustomConfig } from "./traffic.ts";
import { DEFAULT_TRAFFIC_CUSTOM, TRAFFIC_PROFILES } from "./traffic.ts";

export type OsmTrafficSignal = {
  osmId: number;
  coordinate: Coordinate;
};

export type StopEventKind = "osm-traffic-signal" | "simulated-congestion" | "custom-stop";

export type RouteStopEvent = {
  id: string;
  kind: StopEventKind;
  label: string;
  coordinate: Coordinate;
  atDistanceM: number;
  waitS: number;
  osmId: number | null;
};

function projectPointToSegment(
  point: Coordinate,
  start: Coordinate,
  end: Coordinate,
): { closest: Coordinate; t: number; distanceM: number } {
  const latMid = (((start[1] + end[1]) / 2) * Math.PI) / 180;
  const cosLat = Math.cos(latMid);
  const ax = start[0] * cosLat;
  const ay = start[1];
  const bx = end[0] * cosLat;
  const by = end[1];
  const px = point[0] * cosLat;
  const py = point[1];
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  const closest: Coordinate = [start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t];
  return { closest, t, distanceM: haversineMeters(point, closest) };
}

/**
 * Associa apenas semáforos OSM realmente próximos à polilinha (<= 30 m)
 * e deduplica nós de um mesmo cruzamento (< 55 m ao longo da rota) para não contar duas vezes.
 */
export function buildRouteStopEvents(
  segmented: SegmentedRoute,
  osmSignals: readonly OsmTrafficSignal[],
  condition: TrafficCondition,
  custom: TrafficCustomConfig = DEFAULT_TRAFFIC_CUSTOM,
): RouteStopEvent[] {
  const profile = TRAFFIC_PROFILES[condition];
  const coords = segmented.route.coordinates;
  const cumulative = segmented.cumulativeMeters;
  const totalGeomM = segmented.geometryTotalM;

  const matchedSignals: { osmId: number; coordinate: Coordinate; atDistanceM: number }[] = [];
  for (const signal of osmSignals) {
    let bestDist = Infinity;
    let bestAlong = 0;
    let bestCoord: Coordinate = signal.coordinate;
    for (let i = 1; i < coords.length; i++) {
      const proj = projectPointToSegment(signal.coordinate, coords[i - 1], coords[i]);
      if (proj.distanceM < bestDist) {
        bestDist = proj.distanceM;
        bestCoord = proj.closest;
        bestAlong = cumulative[i - 1] + (cumulative[i] - cumulative[i - 1]) * proj.t;
      }
    }
    if (bestDist <= 30 && bestAlong > 25 && bestAlong < totalGeomM - 25) {
      matchedSignals.push({ osmId: signal.osmId, coordinate: bestCoord, atDistanceM: bestAlong });
    }
  }

  matchedSignals.sort((a, b) => a.atDistanceM - b.atDistanceM);

  const deduplicatedSignals: RouteStopEvent[] = [];
  for (const item of matchedSignals) {
    const prev = deduplicatedSignals[deduplicatedSignals.length - 1];
    if (prev && Math.abs(item.atDistanceM - prev.atDistanceM) < 55) continue;
    deduplicatedSignals.push({
      id: `osm-signal-${item.osmId}`,
      kind: "osm-traffic-signal",
      label: `Semáforo OSM #${item.osmId} (espera simulada)`,
      coordinate: item.coordinate,
      atDistanceM: item.atDistanceM,
      waitS: profile.signalWaitS,
      osmId: item.osmId,
    });
  }

  const events: RouteStopEvent[] = [...deduplicatedSignals];

  // Quando não há dados suficientes de semáforos OSM, ou em condição moderada/intensa, adiciona paradas hipotéticas identificadas.
  if (deduplicatedSignals.length === 0) {
    const fallbackSpacing = condition === "free" ? 4200 : profile.congestionStopSpacingM ?? 3200;
    const fallbackWait = condition === "free" ? profile.signalWaitS : profile.congestionStopWaitS;
    const count = Math.max(1, Math.floor(totalGeomM / fallbackSpacing));
    for (let k = 1; k <= count; k++) {
      const atM = (totalGeomM * k) / (count + 1);
      const pos = routePositionAtDistance(coords, cumulative, atM);
      events.push({
        id: `sim-stop-${k}`,
        kind: "simulated-congestion",
        label: condition === "free" ? "Parada simulada em cruzamento" : "Parada hipotética por retenção",
        coordinate: pos.coordinate,
        atDistanceM: atM,
        waitS: fallbackWait,
        osmId: null,
      });
    }
  } else if (profile.congestionStopSpacingM && profile.congestionStopWaitS > 0) {
    const extraCount = Math.floor(totalGeomM / profile.congestionStopSpacingM);
    for (let k = 1; k <= extraCount; k++) {
      const atM = (totalGeomM * k) / (extraCount + 1);
      if (events.some((ev) => Math.abs(ev.atDistanceM - atM) < 90)) continue;
      const pos = routePositionAtDistance(coords, cumulative, atM);
      events.push({
        id: `sim-congestion-${k}`,
        kind: "simulated-congestion",
        label: "Parada hipotética por congestionamento",
        coordinate: pos.coordinate,
        atDistanceM: atM,
        waitS: profile.congestionStopWaitS,
        osmId: null,
      });
    }
  }

  const customCount = Math.max(0, Math.min(10, Math.round(custom.extraStopCount)));
  const customWait = Math.max(0, Math.min(300, custom.extraStopWaitS));
  if (customCount > 0 && customWait > 0) {
    for (let k = 1; k <= customCount; k++) {
      const atM = (totalGeomM * k) / (customCount + 1);
      const offsetAtM = events.some((ev) => Math.abs(ev.atDistanceM - atM) < 40)
        ? Math.min(totalGeomM - 30, atM + 45)
        : atM;
      const pos = routePositionAtDistance(coords, cumulative, offsetAtM);
      events.push({
        id: `custom-stop-${k}`,
        kind: "custom-stop",
        label: "Parada adicional configurada (simulada)",
        coordinate: pos.coordinate,
        atDistanceM: offsetAtM,
        waitS: customWait,
        osmId: null,
      });
    }
  }

  return events.sort((a, b) => a.atDistanceM - b.atDistanceM);
}
