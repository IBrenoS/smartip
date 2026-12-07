import type { OrsRoute } from "./ors.ts";
import { waytypeLabel } from "./ors.ts";
import type { Coordinate } from "./places.ts";
import { haversineMeters } from "./places.ts";

export type RouteTravelSegment = {
  index: number;
  startCoordIndex: number;
  endCoordIndex: number;
  coordinates: Coordinate[];
  waytypeCode: number;
  waytypeLabel: string;
  roadName: string;
  geometryDistanceM: number;
  distanceM: number;
  startCumulativeM: number;
  endCumulativeM: number;
  orsEstimatedDurationS: number;
};

export type SegmentedRoute = {
  route: OrsRoute;
  cumulativeMeters: number[];
  geometryTotalM: number;
  orsSummaryDistanceM: number;
  reconciliationDeltaM: number;
  reconciliationFactor: number;
  segments: RouteTravelSegment[];
};

export function routeCumulativeMeters(coordinates: readonly Coordinate[]): number[] {
  const cumulative = [0];
  for (let i = 1; i < coordinates.length; i++) {
    cumulative.push(cumulative[i - 1] + haversineMeters(coordinates[i - 1], coordinates[i]));
  }
  return cumulative;
}

export function routePosition(
  coordinates: readonly Coordinate[],
  cumulative: readonly number[],
  fraction: number,
): { coordinate: Coordinate; bearingDeg: number; distanceM: number } {
  if (coordinates.length < 2 || cumulative.length !== coordinates.length) {
    throw new RangeError("Trajeto sem geometria suficiente.");
  }
  const total = cumulative[cumulative.length - 1];
  const target = Math.max(0, Math.min(1, fraction)) * total;
  let index = 1;
  while (index < cumulative.length - 1 && cumulative[index] < target) index++;
  const start = coordinates[index - 1];
  const end = coordinates[index];
  const segment = cumulative[index] - cumulative[index - 1];
  const t = segment > 0 ? (target - cumulative[index - 1]) / segment : 0;
  const coordinate: Coordinate = [start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t];
  let dirStart = start;
  let dirEnd = end;
  if (dirStart[0] === dirEnd[0] && dirStart[1] === dirEnd[1]) {
    let next = index;
    while (next < coordinates.length - 1 && coordinates[next][0] === dirStart[0] && coordinates[next][1] === dirStart[1]) {
      next++;
    }
    if (coordinates[next][0] !== dirStart[0] || coordinates[next][1] !== dirStart[1]) {
      dirEnd = coordinates[next];
    } else {
      let prev = index - 1;
      while (prev > 0 && coordinates[prev][0] === dirEnd[0] && coordinates[prev][1] === dirEnd[1]) prev--;
      dirStart = coordinates[prev];
    }
  }
  const latitude = (coordinate[1] * Math.PI) / 180;
  const east = (dirEnd[0] - dirStart[0]) * Math.cos(latitude);
  const north = dirEnd[1] - dirStart[1];
  return { coordinate, bearingDeg: (Math.atan2(east, north) * 180) / Math.PI, distanceM: target };
}

export function routePositionAtDistance(
  coordinates: readonly Coordinate[],
  cumulative: readonly number[],
  distanceM: number,
): { coordinate: Coordinate; bearingDeg: number; distanceM: number } {
  const total = cumulative[cumulative.length - 1] ?? 0;
  if (total <= 0) return routePosition(coordinates, cumulative, 0);
  return routePosition(coordinates, cumulative, distanceM / total);
}

type RawInterval = { start: number; end: number; waytypeCode: number };

function normalizeIntervals(raw: readonly RawInterval[], maxIndex: number): RawInterval[] {
  const sorted = [...raw]
    .map((item) => ({
      start: Math.max(0, Math.min(maxIndex, item.start)),
      end: Math.max(0, Math.min(maxIndex, item.end)),
      waytypeCode: item.waytypeCode,
    }))
    .filter((item) => item.end > item.start)
    .sort((a, b) => a.start - b.start);

  if (sorted.length === 0) return [{ start: 0, end: maxIndex, waytypeCode: 0 }];

  const filled: RawInterval[] = [];
  let cursor = 0;
  for (const item of sorted) {
    if (item.start > cursor) {
      filled.push({ start: cursor, end: item.start, waytypeCode: item.waytypeCode });
    }
    const clampedStart = Math.max(cursor, item.start);
    if (item.end > clampedStart) {
      filled.push({ start: clampedStart, end: item.end, waytypeCode: item.waytypeCode });
      cursor = item.end;
    }
  }
  if (cursor < maxIndex) {
    const lastCode = filled[filled.length - 1]?.waytypeCode ?? 0;
    filled.push({ start: cursor, end: maxIndex, waytypeCode: lastCode });
  }
  return filled;
}

function dominantRoadName(route: OrsRoute, start: number, end: number): string {
  const names = new Map<string, number>();
  for (const seg of route.segments) {
    for (const step of seg.steps) {
      if (!step.wayPoints || step.name === "-" || !step.name.trim()) continue;
      const overlap = Math.min(end, step.wayPoints[1]) - Math.max(start, step.wayPoints[0]);
      if (overlap > 0) {
        names.set(step.name, (names.get(step.name) ?? 0) + step.distanceM);
      }
    }
  }
  let best = "";
  let bestDist = -1;
  for (const [name, dist] of names) {
    if (dist > bestDist) {
      best = name;
      bestDist = dist;
    }
  }
  return best || "Via urbana";
}

function estimateOrsStepDuration(route: OrsRoute, start: number, end: number, fallbackShare: number): number {
  let matchedDuration = 0;
  let totalStepVertices = 0;
  for (const seg of route.segments) {
    for (const step of seg.steps) {
      if (!step.wayPoints) continue;
      const span = step.wayPoints[1] - step.wayPoints[0];
      if (span <= 0) continue;
      const overlap = Math.min(end, step.wayPoints[1]) - Math.max(start, step.wayPoints[0]);
      if (overlap > 0) {
        matchedDuration += step.durationS * (overlap / span);
        totalStepVertices += overlap;
      }
    }
  }
  return totalStepVertices > 0 ? matchedDuration : route.durationS * fallbackShare;
}

export function segmentRoute(route: OrsRoute): SegmentedRoute {
  const coordinates = route.coordinates;
  const maxIndex = coordinates.length - 1;
  const cumulativeMeters = routeCumulativeMeters(coordinates);
  const geometryTotalM = cumulativeMeters[maxIndex];
  if (geometryTotalM <= 0) {
    throw new RangeError("Polilinha do trajeto possui comprimento geodésico nulo.");
  }

  const rawSource: RawInterval[] =
    route.waytypes.length > 0
      ? route.waytypes.map(([start, end, waytypeCode]) => ({ start, end, waytypeCode }))
      : route.segments
          .flatMap((seg) => seg.steps)
          .filter((step) => step.wayPoints && step.wayPoints[1] > step.wayPoints[0])
          .map((step) => ({ start: step.wayPoints![0], end: step.wayPoints![1], waytypeCode: 2 }));

  const normalized = normalizeIntervals(rawSource, maxIndex);

  // Merge zero-length intervals into adjacent intervals so every moving segment has distance > 0.
  const positiveIntervals: RawInterval[] = [];
  for (const item of normalized) {
    const geomLen = cumulativeMeters[item.end] - cumulativeMeters[item.start];
    if (geomLen <= 0 && positiveIntervals.length > 0) {
      positiveIntervals[positiveIntervals.length - 1] = {
        ...positiveIntervals[positiveIntervals.length - 1],
        end: item.end,
      };
    } else if (geomLen <= 0) {
      // Carry into next segment by adjusting next start when pushed; handle after loop if needed.
      positiveIntervals.push(item);
    } else {
      if (positiveIntervals.length > 0 && cumulativeMeters[positiveIntervals[positiveIntervals.length - 1].end] - cumulativeMeters[positiveIntervals[positiveIntervals.length - 1].start] <= 0) {
        positiveIntervals[positiveIntervals.length - 1] = {
          start: positiveIntervals[positiveIntervals.length - 1].start,
          end: item.end,
          waytypeCode: item.waytypeCode,
        };
      } else {
        positiveIntervals.push(item);
      }
    }
  }

  const reconciliationFactor = route.distanceM / geometryTotalM;
  const reconciliationDeltaM = route.distanceM - geometryTotalM;

  const segments: RouteTravelSegment[] = positiveIntervals.map((interval, index) => {
    const startCumulativeM = cumulativeMeters[interval.start];
    const endCumulativeM = cumulativeMeters[interval.end];
    const geometryDistanceM = endCumulativeM - startCumulativeM;
    const distanceM = geometryDistanceM * reconciliationFactor;
    const share = geometryDistanceM / geometryTotalM;
    return {
      index,
      startCoordIndex: interval.start,
      endCoordIndex: interval.end,
      coordinates: coordinates.slice(interval.start, interval.end + 1),
      waytypeCode: interval.waytypeCode,
      waytypeLabel: waytypeLabel(interval.waytypeCode),
      roadName: dominantRoadName(route, interval.start, interval.end),
      geometryDistanceM,
      distanceM,
      startCumulativeM,
      endCumulativeM,
      orsEstimatedDurationS: estimateOrsStepDuration(route, interval.start, interval.end, share),
    };
  });

  return {
    route,
    cumulativeMeters,
    geometryTotalM,
    orsSummaryDistanceM: route.distanceM,
    reconciliationDeltaM,
    reconciliationFactor,
    segments,
  };
}
