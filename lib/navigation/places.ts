export type Coordinate = readonly [longitude: number, latitude: number];

export type SuggestedPlace = {
  id: string;
  label: string;
  address: string;
  coordinates: Coordinate;
  osmRef: string;
};

/**
 * Área geográfica de cobertura urbana de Salvador, BA e acessos imediatos.
 * Mantém folga suficiente para vias arteriais da região metropolitana imediata sem aceitar pontos arbitrários fora da região.
 */
export const SALVADOR_BOUNDS = {
  minLon: -38.58,
  maxLon: -38.28,
  minLat: -13.04,
  maxLat: -12.78,
} as const;

export const SALVADOR_CENTER: Coordinate = [-38.458, -12.968];

export const SUGGESTED_PLACES: readonly SuggestedPlace[] = [
  {
    id: "unijorge-paralela",
    label: "Unijorge · Campus Paralela",
    address: "Av. Luís Viana Filho, 6775 · Patamares, Salvador",
    coordinates: [-38.4106451, -12.9368039],
    osmRef: "way/1096965108",
  },
  {
    id: "salvador-shopping",
    label: "Salvador Shopping",
    address: "Av. Tancredo Neves, 3133 · Caminho das Árvores, Salvador",
    coordinates: [-38.4546549, -12.9785523],
    osmRef: "way/374614561",
  },
  {
    id: "parque-da-cidade",
    label: "Parque da Cidade",
    address: "Av. Antônio Carlos Magalhães · Pituba, Salvador",
    coordinates: [-38.4720876, -12.9999617],
    osmRef: "relation/20441303",
  },
  {
    id: "shopping-da-bahia",
    label: "Shopping da Bahia",
    address: "Av. Tancredo Neves, 148 · Caminho das Árvores, Salvador",
    coordinates: [-38.4642793, -12.9818497],
    osmRef: "way/44660315",
  },
  {
    id: "ufba-ondina",
    label: "UFBA · Campus Ondina",
    address: "Rua Macapá · Ondina, Salvador",
    coordinates: [-38.5087304, -13.0022979],
    osmRef: "relation/14272144",
  },
  {
    id: "mercado-modelo",
    label: "Mercado Modelo",
    address: "Rua da Bélgica · Comércio, Salvador",
    coordinates: [-38.5140097, -12.9729467],
    osmRef: "way/59392558",
  },
] as const;

export type SelectedPoint = {
  label: string;
  coordinates: Coordinate;
  source: "suggested" | "map" | "geocode";
  osmRef?: string;
};

export const DEFAULT_ORIGIN: SelectedPoint = {
  label: SUGGESTED_PLACES[0].label,
  coordinates: SUGGESTED_PLACES[0].coordinates,
  source: "suggested",
  osmRef: SUGGESTED_PLACES[0].osmRef,
};

export const DEFAULT_DESTINATION: SelectedPoint = {
  label: SUGGESTED_PLACES[1].label,
  coordinates: SUGGESTED_PLACES[1].coordinates,
  source: "suggested",
  osmRef: SUGGESTED_PLACES[1].osmRef,
};

export function isValidCoordinate(value: unknown): value is Coordinate {
  return (
    Array.isArray(value) &&
    value.length >= 2 &&
    typeof value[0] === "number" &&
    Number.isFinite(value[0]) &&
    Math.abs(value[0]) <= 180 &&
    typeof value[1] === "number" &&
    Number.isFinite(value[1]) &&
    Math.abs(value[1]) <= 90
  );
}

export function isWithinSalvadorArea([lon, lat]: Coordinate): boolean {
  return (
    lon >= SALVADOR_BOUNDS.minLon &&
    lon <= SALVADOR_BOUNDS.maxLon &&
    lat >= SALVADOR_BOUNDS.minLat &&
    lat <= SALVADOR_BOUNDS.maxLat
  );
}

export function haversineMeters([lonA, latA]: Coordinate, [lonB, latB]: Coordinate): number {
  const latDelta = ((latB - latA) * Math.PI) / 180;
  const lonDelta = ((lonB - lonA) * Math.PI) / 180;
  const a =
    Math.sin(latDelta / 2) ** 2 +
    Math.cos((latA * Math.PI) / 180) * Math.cos((latB * Math.PI) / 180) * Math.sin(lonDelta / 2) ** 2;
  return 6371008.8 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function validateRouteEndpoints(origin: unknown, destination: unknown): {
  origin: Coordinate;
  destination: Coordinate;
} {
  if (!isValidCoordinate(origin) || !isValidCoordinate(destination)) {
    throw new RangeError("Coordenadas de origem ou destino inválidas.");
  }
  if (!isWithinSalvadorArea(origin) || !isWithinSalvadorArea(destination)) {
    throw new RangeError("Selecione origem e destino dentro da área urbana de Salvador, BA.");
  }
  if (haversineMeters(origin, destination) < 50) {
    throw new RangeError("Origem e destino devem estar separados por pelo menos 50 m.");
  }
  return { origin: [origin[0], origin[1]], destination: [destination[0], destination[1]] };
}

export function formatCoordinateLabel([lon, lat]: Coordinate): string {
  return `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
}

export function isSameSelectedPoint(a: SelectedPoint, b: SelectedPoint): boolean {
  return (
    Math.abs(a.coordinates[0] - b.coordinates[0]) <= 1e-6 &&
    Math.abs(a.coordinates[1] - b.coordinates[1]) <= 1e-6 &&
    a.label === b.label
  );
}
