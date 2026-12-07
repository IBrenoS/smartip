import { SALVADOR_BOUNDS, isWithinSalvadorArea } from "@/lib/navigation/places";

const NOMINATIM_SEARCH = "https://nominatim.openstreetmap.org/search";
const CACHE_TTL_MS = 15 * 60 * 1000;
const MIN_NOMINATIM_GAP_MS = 1100;

export type GeocodeCandidate = {
  label: string;
  address: string;
  coordinates: readonly [number, number];
  osmRef: string;
  source: "nominatim";
};

const geocodeCache = new Map<string, { expiresAt: number; results: GeocodeCandidate[] }>();
let lastUpstreamCallAt = 0;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawQuery = (searchParams.get("q") ?? "").trim();
  if (rawQuery.length < 2 || rawQuery.length > 80) {
    return Response.json({ error: "Informe entre 2 e 80 caracteres para pesquisar locais em Salvador." }, { status: 400 });
  }

  const normalized = rawQuery.toLowerCase();
  const cached = geocodeCache.get(normalized);
  if (cached && cached.expiresAt > Date.now()) {
    return Response.json({ results: cached.results, attribution: "Data © OpenStreetMap contributors (Nominatim)" });
  }

  const now = Date.now();
  const waitMs = MIN_NOMINATIM_GAP_MS - (now - lastUpstreamCallAt);
  if (waitMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }
  lastUpstreamCallAt = Date.now();

  const url = new URL(NOMINATIM_SEARCH);
  url.searchParams.set("q", `${rawQuery}, Salvador, Bahia`);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "5");
  url.searchParams.set("countrycodes", "br");
  url.searchParams.set(
    "viewbox",
    `${SALVADOR_BOUNDS.minLon},${SALVADOR_BOUNDS.maxLat},${SALVADOR_BOUNDS.maxLon},${SALVADOR_BOUNDS.minLat}`,
  );
  url.searchParams.set("bounded", "1");

  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "SmartTrip-Academic/1.0 (https://smartrip.local)",
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(8000)]),
    });
    if (!response.ok) {
      return Response.json(
        { error: `Serviço de geocodificação indisponível (HTTP ${response.status}).` },
        { status: response.status === 429 ? 429 : 503 },
      );
    }
    const items: unknown = await response.json();
    if (!Array.isArray(items)) {
      return Response.json({ error: "Resposta inválida do serviço de geocodificação." }, { status: 502 });
    }
    const results: GeocodeCandidate[] = [];
    for (const raw of items) {
      if (!raw || typeof raw !== "object") continue;
      const item = raw as Record<string, unknown>;
      const lon = Number(item.lon);
      const lat = Number(item.lat);
      if (!Number.isFinite(lon) || !Number.isFinite(lat) || !isWithinSalvadorArea([lon, lat])) continue;
      const displayName = typeof item.display_name === "string" ? item.display_name : "";
      const shortName =
        typeof item.name === "string" && item.name.trim()
          ? item.name.trim()
          : displayName.split(",")[0]?.trim() || "Local em Salvador";
      const osmType = typeof item.osm_type === "string" ? item.osm_type : "node";
      const osmId = typeof item.osm_id === "number" || typeof item.osm_id === "string" ? String(item.osm_id) : "0";
      results.push({
        label: shortName,
        address: displayName,
        coordinates: [lon, lat],
        osmRef: `${osmType}/${osmId}`,
        source: "nominatim",
      });
    }
    geocodeCache.set(normalized, { expiresAt: Date.now() + CACHE_TTL_MS, results });
    return Response.json({ results, attribution: "Data © OpenStreetMap contributors (Nominatim)" });
  } catch {
    return Response.json({ error: "Falha de conexão com o serviço de geocodificação." }, { status: 502 });
  }
}
