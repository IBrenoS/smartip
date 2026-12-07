export type Coordinate = readonly [longitude: number, latitude: number];

export const NAVIGATION_POINTS = {
  origin: { label: "Unijorge · Campus Paralela", coordinates: [-38.4106451, -12.9368039] as Coordinate },
  destination: { label: "Salvador Shopping", coordinates: [-38.4546549, -12.9785523] as Coordinate },
} as const;

export type RouteStep = { instruction: string; distanceM: number; durationS: number };
export type RouteSegment = { distanceM: number; durationS: number; steps: RouteStep[] };
export type NavigationRoute = {
  coordinates: Coordinate[];
  distanceM: number;
  durationS: number;
  segments: RouteSegment[];
};
export type NavigationResponse = { routes: NavigationRoute[] };

function object(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : null;
}
function nonnegative(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}
function coordinate(value: unknown): value is Coordinate {
  return Array.isArray(value) && value.length >= 2 &&
    typeof value[0] === "number" && Number.isFinite(value[0]) && Math.abs(value[0]) <= 180 &&
    typeof value[1] === "number" && Number.isFinite(value[1]) && Math.abs(value[1]) <= 90;
}

/** Accept only the ORS GeoJSON fields consumed by the experiment. */
export function parseDirections(value: unknown): NavigationResponse {
  const root = object(value);
  if (root?.type !== "FeatureCollection" || !Array.isArray(root.features) || root.features.length === 0)
    throw new Error("Resposta GeoJSON sem trajetos.");
  const routes = root.features.map((feature): NavigationRoute => {
    const entry = object(feature);
    const geometry = object(entry?.geometry);
    const properties = object(entry?.properties);
    const summary = object(properties?.summary);
    if (geometry?.type !== "LineString" || !Array.isArray(geometry.coordinates) ||
      geometry.coordinates.length < 2 || !geometry.coordinates.every(coordinate) ||
      !nonnegative(summary?.distance) || !nonnegative(summary?.duration) || summary.distance === 0)
      throw new Error("Geometria ou resumo de trajeto inválido.");
    const segments = Array.isArray(properties?.segments) ? properties.segments.map((raw): RouteSegment => {
      const segment = object(raw);
      if (!nonnegative(segment?.distance) || !nonnegative(segment?.duration))
        throw new Error("Segmento de trajeto inválido.");
      const steps = Array.isArray(segment.steps) ? segment.steps.map((rawStep): RouteStep => {
        const step = object(rawStep);
        if (typeof step?.instruction !== "string" || !nonnegative(step.distance) || !nonnegative(step.duration))
          throw new Error("Instrução de trajeto inválida.");
        return { instruction: step.instruction, distanceM: step.distance, durationS: step.duration };
      }) : [];
      return { distanceM: segment.distance, durationS: segment.duration, steps };
    }) : [];
    return { coordinates: geometry.coordinates, distanceM: summary.distance,
      durationS: summary.duration, segments };
  });
  return { routes };
}

export function haversineMeters([lonA, latA]: Coordinate, [lonB, latB]: Coordinate): number {
  const latDelta = (latB - latA) * Math.PI / 180;
  const lonDelta = (lonB - lonA) * Math.PI / 180;
  const a = Math.sin(latDelta / 2) ** 2 + Math.cos(latA * Math.PI / 180) *
    Math.cos(latB * Math.PI / 180) * Math.sin(lonDelta / 2) ** 2;
  return 6371008.8 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function routeCumulativeMeters(coordinates: readonly Coordinate[]): number[] {
  const cumulative = [0];
  for (let i = 1; i < coordinates.length; i++) {
    cumulative.push(cumulative[i - 1] + haversineMeters(coordinates[i - 1], coordinates[i]));
  }
  return cumulative;
}

export function routePosition(coordinates: readonly Coordinate[], cumulative: readonly number[], fraction: number):
  { coordinate: Coordinate; bearingDeg: number; distanceM: number } {
  if (coordinates.length < 2 || cumulative.length !== coordinates.length)
    throw new RangeError("Trajeto sem geometria suficiente.");
  const target = Math.max(0, Math.min(1, fraction)) * cumulative[cumulative.length - 1];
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
    while (next < coordinates.length - 1 && coordinates[next][0] === dirStart[0] && coordinates[next][1] === dirStart[1]) next++;
    if (coordinates[next][0] !== dirStart[0] || coordinates[next][1] !== dirStart[1]) {
      dirEnd = coordinates[next];
    } else {
      let prev = index - 1;
      while (prev > 0 && coordinates[prev][0] === dirEnd[0] && coordinates[prev][1] === dirEnd[1]) prev--;
      dirStart = coordinates[prev];
    }
  }
  const latitude = coordinate[1] * Math.PI / 180;
  const east = (dirEnd[0] - dirStart[0]) * Math.cos(latitude);
  const north = dirEnd[1] - dirStart[1];
  return { coordinate, bearingDeg: Math.atan2(east, north) * 180 / Math.PI, distanceM: target };
}
