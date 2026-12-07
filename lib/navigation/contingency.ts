import rawContingency from "./salvador-contingency-data.json" with { type: "json" };
import { mergeDistinctOrsRoutes, parseOrsDirections } from "./ors.ts";
import type { OrsDirectionsResult } from "./ors.ts";
import { SUGGESTED_PLACES } from "./places.ts";
import type { SelectedPoint } from "./places.ts";

export type ContingencyScenarioId = "unijorge-salvador-shopping" | "unijorge-parque-da-cidade";

export type ContingencyScenarioSummary = {
  id: ContingencyScenarioId;
  title: string;
  origin: SelectedPoint;
  destination: SelectedPoint;
  fetchedDate: string;
  attribution: string;
};

function placeById(id: string): SelectedPoint {
  const found = SUGGESTED_PLACES.find((item) => item.id === id);
  if (!found) throw new Error(`Local sugerido ausente: ${id}`);
  return {
    label: found.label,
    coordinates: found.coordinates,
    source: "suggested",
    osmRef: found.osmRef,
  };
}

export const CONTINGENCY_SCENARIOS: readonly ContingencyScenarioSummary[] = [
  {
    id: "unijorge-salvador-shopping",
    title: "Unijorge · Paralela → Salvador Shopping (contingência 07/12/2026)",
    origin: placeById("unijorge-paralela"),
    destination: placeById("salvador-shopping"),
    fetchedDate: rawContingency.fetchedDate,
    attribution: rawContingency.attribution,
  },
  {
    id: "unijorge-parque-da-cidade",
    title: "Unijorge · Paralela → Parque da Cidade (alternativas, 07/12/2026)",
    origin: placeById("unijorge-paralela"),
    destination: placeById("parque-da-cidade"),
    fetchedDate: rawContingency.fetchedDate,
    attribution: rawContingency.attribution,
  },
];

export function loadContingencyScenario(id: ContingencyScenarioId): {
  summary: ContingencyScenarioSummary;
  directions: OrsDirectionsResult;
} {
  const summary = CONTINGENCY_SCENARIOS.find((item) => item.id === id);
  const raw = rawContingency.scenarios.find((item) => item.id === id);
  if (!summary || !raw) {
    throw new Error(`Cenário de contingência não encontrado: ${id}`);
  }
  const recommended = parseOrsDirections(raw.recommended, "recommended");
  const shortest = parseOrsDirections(raw.shortest, "shortest");
  const routes = mergeDistinctOrsRoutes(recommended, shortest);
  return {
    summary,
    directions: {
      routes,
      singleRouteNote:
        routes.length === 1
          ? "O provedor retornou apenas um trajeto viário para este par origem-destino."
          : null,
      source: "offline-contingency",
      fetchedAtIso: `${rawContingency.fetchedDate}T13:43:00-03:00`,
    },
  };
}

/**
 * Estilo mínimo local para MapLibre quando tiles externos (OpenFreeMap) estiverem indisponíveis.
 * Permite exibir a geometria da rota, trechos coloridos por trânsito, paradas e modelo 3D sem rede.
 */
export function buildLocalFallbackMapStyle(theme: "light" | "dark") {
  return {
    version: 8 as const,
    name: "SmartTrip Local Schematic Fallback",
    sources: {},
    layers: [
      {
        id: "local-background",
        type: "background" as const,
        paint: {
          "background-color": theme === "dark" ? "#10161b" : "#eef2f4",
        },
      },
    ],
  };
}
