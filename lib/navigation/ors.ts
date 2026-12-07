import type { Coordinate } from "./places.ts";
import { isValidCoordinate } from "./places.ts";

export type OrsWaytypeCode = number;

/**
 * Classificação oficial `extra_info.waytype` do OpenRouteService (códigos 0 a 10 derivados de tags OSM `highway`).
 * Representa a categoria estrutural da via no provedor de rotas, não limites legais de velocidade do CTB.
 */
export const WAYTYPE_LABELS: Readonly<Record<number, string>> = {
  0: "Via não classificada (ORS Unknown)",
  1: "Via expressa ou arterial principal (ORS State Road)",
  2: "Via principal ou coletora (ORS Road)",
  3: "Rua ou via local (ORS Street)",
  4: "Caminho (ORS Path)",
  5: "Via não pavimentada (ORS Track)",
  6: "Ciclovia (ORS Cycleway)",
  7: "Via de pedestres (ORS Footway)",
  8: "Escadaria (ORS Steps)",
  9: "Travessia por balsa (ORS Ferry)",
  10: "Via em obras (ORS Construction)",
};

export function waytypeLabel(code: number): string {
  return WAYTYPE_LABELS[code] ?? `Classe viária ORS (${code})`;
}

export type OrsStep = {
  instruction: string;
  distanceM: number;
  durationS: number;
  name: string;
  type: number | null;
  wayPoints: readonly [number, number] | null;
};

export type OrsSegment = {
  distanceM: number;
  durationS: number;
  steps: OrsStep[];
};

export type OrsExtraInterval = readonly [startIndex: number, endIndex: number, code: number];

export type OrsExtraSummaryItem = {
  value: number;
  distanceM: number;
  amountPct: number;
};

export type OrsMetadata = {
  attribution: string | null;
  service: string | null;
  engineVersion: string | null;
  timestamp: number | null;
};

export type OrsPreference = "recommended" | "alternative" | "shortest";

export type OrsRoute = {
  id: string;
  preference: OrsPreference;
  label: string;
  coordinates: Coordinate[];
  distanceM: number;
  durationS: number;
  segments: OrsSegment[];
  waytypes: OrsExtraInterval[];
  waytypeSummary: OrsExtraSummaryItem[];
  waycategories: OrsExtraInterval[];
  bbox: readonly [number, number, number, number] | null;
  metadata: OrsMetadata;
};

export type OrsDirectionsResult = {
  routes: OrsRoute[];
  singleRouteNote: string | null;
  source: "ors-live" | "offline-contingency";
  fetchedAtIso: string;
};

function asObject(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function nonnegative(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function parseExtraInfo(rawExtra: unknown): {
  values: OrsExtraInterval[];
  summary: OrsExtraSummaryItem[];
} {
  const extra = asObject(rawExtra);
  if (!extra) return { values: [], summary: [] };
  const values: OrsExtraInterval[] = [];
  if (Array.isArray(extra.values)) {
    for (const item of extra.values) {
      if (
        Array.isArray(item) &&
        item.length >= 3 &&
        Number.isInteger(item[0]) &&
        Number.isInteger(item[1]) &&
        typeof item[2] === "number" &&
        item[0] >= 0 &&
        item[1] > item[0]
      ) {
        values.push([item[0], item[1], item[2]]);
      }
    }
  }
  const summary: OrsExtraSummaryItem[] = [];
  if (Array.isArray(extra.summary)) {
    for (const item of extra.summary) {
      const obj = asObject(item);
      if (obj && typeof obj.value === "number" && nonnegative(obj.distance) && nonnegative(obj.amount)) {
        summary.push({ value: obj.value, distanceM: obj.distance, amountPct: obj.amount });
      }
    }
  }
  return { values, summary };
}

function parseWayPoints(raw: unknown, maxIndex: number): readonly [number, number] | null {
  if (!Array.isArray(raw) || raw.length < 2) return null;
  const start = raw[0];
  const end = raw[1];
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || end > maxIndex) {
    return null;
  }
  return [start, end];
}

function parseMetadata(root: Record<string, unknown>): OrsMetadata {
  const meta = asObject(root.metadata);
  const engine = asObject(meta?.engine);
  return {
    attribution: typeof meta?.attribution === "string" ? meta.attribution : null,
    service: typeof meta?.service === "string" ? meta.service : null,
    engineVersion: typeof engine?.version === "string" ? engine.version : null,
    timestamp: typeof meta?.timestamp === "number" && Number.isFinite(meta.timestamp) ? meta.timestamp : null,
  };
}

export function parseOrsDirections(
  value: unknown,
  preference: OrsPreference = "recommended",
): OrsRoute[] {
  const root = asObject(value);
  if (root?.type !== "FeatureCollection" || !Array.isArray(root.features) || root.features.length === 0) {
    throw new Error("Resposta GeoJSON sem trajetos.");
  }
  const metadata = parseMetadata(root);
  return root.features.map((feature, index): OrsRoute => {
    const entry = asObject(feature);
    const geometry = asObject(entry?.geometry);
    const properties = asObject(entry?.properties);
    const summary = asObject(properties?.summary);
    if (
      geometry?.type !== "LineString" ||
      !Array.isArray(geometry.coordinates) ||
      geometry.coordinates.length < 2 ||
      !geometry.coordinates.every(isValidCoordinate) ||
      !nonnegative(summary?.distance) ||
      !nonnegative(summary?.duration) ||
      summary.distance === 0
    ) {
      throw new Error("Geometria ou resumo de trajeto inválido.");
    }
    const coordinates = geometry.coordinates.map(([lon, lat]): Coordinate => [lon, lat]);
    const maxIndex = coordinates.length - 1;
    const segments = Array.isArray(properties?.segments)
      ? properties.segments.map((raw): OrsSegment => {
          const segment = asObject(raw);
          if (!nonnegative(segment?.distance) || !nonnegative(segment?.duration)) {
            throw new Error("Segmento de trajeto inválido.");
          }
          const steps = Array.isArray(segment.steps)
            ? segment.steps.map((rawStep): OrsStep => {
                const step = asObject(rawStep);
                if (typeof step?.instruction !== "string" || !nonnegative(step.distance) || !nonnegative(step.duration)) {
                  throw new Error("Instrução de trajeto inválida.");
                }
                return {
                  instruction: step.instruction,
                  distanceM: step.distance,
                  durationS: step.duration,
                  name: typeof step.name === "string" ? step.name : "-",
                  type: typeof step.type === "number" && Number.isFinite(step.type) ? step.type : null,
                  wayPoints: parseWayPoints(step.way_points, maxIndex),
                };
              })
            : [];
          return { distanceM: segment.distance, durationS: segment.duration, steps };
        })
      : [];
    const extras = asObject(properties?.extras);
    const waytypeInfo = parseExtraInfo(extras?.waytype);
    const waycategoryInfo = parseExtraInfo(extras?.waycategory);
    const rawBbox = entry?.bbox ?? root.bbox;
    const bbox =
      Array.isArray(rawBbox) && rawBbox.length >= 4 && rawBbox.slice(0, 4).every((n) => typeof n === "number" && Number.isFinite(n))
        ? ([rawBbox[0], rawBbox[1], rawBbox[2], rawBbox[3]] as const)
        : null;
    const routePreference: OrsPreference =
      preference === "shortest" ? "shortest" : index === 0 ? "recommended" : "alternative";
    const label =
      routePreference === "recommended"
        ? "Rota recomendada"
        : routePreference === "shortest"
          ? "Menor distância"
          : `Alternativa ${index}`;
    return {
      id: `${routePreference}-${index + 1}`,
      preference: routePreference,
      label,
      coordinates,
      distanceM: summary.distance,
      durationS: summary.duration,
      segments,
      waytypes: waytypeInfo.values,
      waytypeSummary: waytypeInfo.summary,
      waycategories: waycategoryInfo.values,
      bbox,
      metadata,
    };
  });
}

export function mergeDistinctOrsRoutes(
  primary: readonly OrsRoute[],
  companion: readonly OrsRoute[],
): OrsRoute[] {
  const merged = [...primary];
  for (const candidate of companion) {
    const duplicate = merged.some(
      (existing) =>
        Math.abs(existing.distanceM - candidate.distanceM) <= 5 &&
        Math.abs(existing.durationS - candidate.durationS) <= 5 &&
        existing.coordinates.length === candidate.coordinates.length,
    );
    if (!duplicate) {
      merged.push(candidate);
    }
  }
  return merged;
}
