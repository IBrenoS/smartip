import { SALVADOR_BOUNDS } from "@/lib/navigation/places";
import type { OsmTrafficSignal } from "@/lib/navigation/stops";

const OVERPASS_ENDPOINT = "https://overpass-api.de/api/interpreter";
const CACHE_TTL_MS = 30 * 60 * 1000;
const signalsCache = new Map<string, { expiresAt: number; available: boolean; signals: OsmTrafficSignal[]; note: string | null }>();

function validBbox(value: unknown): value is readonly [number, number, number, number] {
  if (!Array.isArray(value) || value.length < 4) return false;
  const [minLon, minLat, maxLon, maxLat] = value;
  return (
    [minLon, minLat, maxLon, maxLat].every((n) => typeof n === "number" && Number.isFinite(n)) &&
    minLon >= SALVADOR_BOUNDS.minLon - 0.02 &&
    maxLon <= SALVADOR_BOUNDS.maxLon + 0.02 &&
    minLat >= SALVADOR_BOUNDS.minLat - 0.02 &&
    maxLat <= SALVADOR_BOUNDS.maxLat + 0.02 &&
    maxLon > minLon &&
    maxLat > minLat &&
    maxLon - minLon <= 0.25 &&
    maxLat - minLat <= 0.25
  );
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ available: false, signals: [], note: "Bounding box inválido." }, { status: 400 });
  }

  const rawBbox = body && typeof body === "object" ? (body as Record<string, unknown>).bbox : null;
  if (!validBbox(rawBbox)) {
    return Response.json(
      { available: false, signals: [], note: "Área da rota fora dos limites permitidos para consulta de semáforos." },
      { status: 400 },
    );
  }

  const pad = 0.002;
  const south = Math.max(SALVADOR_BOUNDS.minLat, rawBbox[1] - pad);
  const west = Math.max(SALVADOR_BOUNDS.minLon, rawBbox[0] - pad);
  const north = Math.min(SALVADOR_BOUNDS.maxLat, rawBbox[3] + pad);
  const east = Math.min(SALVADOR_BOUNDS.maxLon, rawBbox[2] + pad);

  const key = `${south.toFixed(3)},${west.toFixed(3)},${north.toFixed(3)},${east.toFixed(3)}`;
  const cached = signalsCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return Response.json({ available: cached.available, signals: cached.signals, note: cached.note });
  }

  const query = `[out:json][timeout:6];node["highway"="traffic_signals"](${south.toFixed(5)},${west.toFixed(5)},${north.toFixed(5)},${east.toFixed(5)});out body;`;
  try {
    const response = await fetch(OVERPASS_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "SmartTrip-Academic/1.0 (https://smartrip.local)",
      },
      body: `data=${encodeURIComponent(query)}`,
      cache: "no-store",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(6500)]),
    });
    const text = await response.text();
    if (!response.ok || text.trimStart().startsWith("<")) {
      const note = "Semáforos OSM indisponíveis no momento (Overpass sobrecarregado); utilizando eventos simulados.";
      signalsCache.set(key, { expiresAt: Date.now() + 2 * 60 * 1000, available: false, signals: [], note });
      return Response.json({ available: false, signals: [], note });
    }
    const parsed: unknown = JSON.parse(text);
    const elements =
      parsed && typeof parsed === "object" && "elements" in parsed && Array.isArray(parsed.elements)
        ? parsed.elements
        : [];
    const signals: OsmTrafficSignal[] = [];
    for (const el of elements) {
      if (!el || typeof el !== "object") continue;
      const node = el as Record<string, unknown>;
      if (
        typeof node.id === "number" &&
        typeof node.lon === "number" &&
        typeof node.lat === "number" &&
        Number.isFinite(node.lon) &&
        Number.isFinite(node.lat)
      ) {
        signals.push({ osmId: node.id, coordinate: [node.lon, node.lat] });
      }
    }
    const note =
      signals.length > 0
        ? `${signals.length} semáforo(s) OSM no corredor avaliados para correspondência na geometria.`
        : "Nenhum semáforo OSM cadastrado no corredor; utilizando paradas simuladas quando aplicável.";
    signalsCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, available: true, signals, note });
    return Response.json({ available: true, signals, note });
  } catch {
    return Response.json({
      available: false,
      signals: [],
      note: "Consulta de semáforos OSM não respondeu a tempo; utilizando eventos simulados.",
    });
  }
}
