import { mergeDistinctOrsRoutes, parseOrsDirections } from "@/lib/navigation/ors";
import type { OrsDirectionsResult, OrsPreference } from "@/lib/navigation/ors";
import { validateRouteEndpoints } from "@/lib/navigation/places";

const ENDPOINT = "https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson";
const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 50;
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_REQUESTS = 24;

type CacheEntry = { expiresAt: number; payload: OrsDirectionsResult };
const routeCache = new Map<string, CacheEntry>();
const requestTimestamps: number[] = [];

function checkRateLimit(): boolean {
  const now = Date.now();
  while (requestTimestamps.length > 0 && now - requestTimestamps[0] > RATE_WINDOW_MS) {
    requestTimestamps.shift();
  }
  if (requestTimestamps.length >= RATE_MAX_REQUESTS) return false;
  requestTimestamps.push(now);
  return true;
}

function cacheKey(origin: readonly [number, number], destination: readonly [number, number]): string {
  return `${origin[0].toFixed(5)},${origin[1].toFixed(5)}->${destination[0].toFixed(5)},${destination[1].toFixed(5)}`;
}

function setCached(key: string, payload: OrsDirectionsResult) {
  if (routeCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = routeCache.keys().next().value;
    if (oldest) routeCache.delete(oldest);
  }
  routeCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, payload });
}

async function queryOrs(
  key: string,
  coordinates: readonly [readonly [number, number], readonly [number, number]],
  preference: OrsPreference,
  signal: AbortSignal,
) {
  const body: Record<string, unknown> = {
    coordinates,
    instructions: true,
    language: "pt",
    extra_info: ["waytype", "waycategory"],
    preference: preference === "shortest" ? "shortest" : "recommended",
  };
  if (preference !== "shortest") {
    body.alternative_routes = { target_count: 2, share_factor: 0.6, weight_factor: 1.4 };
  }
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: key,
      "Content-Type": "application/json",
      Accept: "application/geo+json",
    },
    body: JSON.stringify(body),
    cache: "no-store",
    signal,
  });
  return response;
}

export async function POST(request: Request) {
  const apiKey = process.env.ORS_API_KEY;
  if (!apiKey) {
    return Response.json({ error: "ORS_API_KEY não configurada no servidor." }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Corpo JSON inválido para consulta de trajeto." }, { status: 400 });
  }

  let validated: ReturnType<typeof validateRouteEndpoints>;
  try {
    const record = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    validated = validateRouteEndpoints(record.origin, record.destination);
  } catch (cause) {
    return Response.json(
      { error: cause instanceof Error ? cause.message : "Parâmetros de origem e destino inválidos." },
      { status: 400 },
    );
  }

  const key = cacheKey(validated.origin, validated.destination);
  const cached = routeCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return Response.json(cached.payload, {
      headers: { "Cache-Control": "no-store", "X-SmartTrip-Route-Cache": "HIT" },
    });
  }

  if (!checkRateLimit()) {
    return Response.json(
      { error: "Limite local de consultas ao ORS atingido. Aguarde alguns segundos antes de tentar novamente." },
      { status: 429 },
    );
  }

  const combinedSignal = AbortSignal.any([request.signal, AbortSignal.timeout(15000)]);

  try {
    const primaryRes = await queryOrs(apiKey, [validated.origin, validated.destination], "recommended", combinedSignal);
    if (!primaryRes.ok) {
      const status =
        primaryRes.status === 429 ? 429 : primaryRes.status === 401 || primaryRes.status === 403 ? 502 : 503;
      const error =
        primaryRes.status === 429
          ? "Limite de requisições do ORS atingido."
          : primaryRes.status === 401 || primaryRes.status === 403
            ? "Credencial ORS rejeitada pelo provedor."
            : primaryRes.status === 404 || primaryRes.status === 400
              ? "Não foi possível conectar os pontos selecionados à malha viária."
              : `ORS indisponível (HTTP ${primaryRes.status}).`;
      return Response.json({ error }, { status });
    }

    const primaryJson: unknown = await primaryRes.json();
    let routes = parseOrsDirections(primaryJson, "recommended");

    // Se a consulta recomendada retornar apenas um trajeto, busca também menor distância para ampliar alternativas reais.
    if (routes.length < 2) {
      try {
        const shortestRes = await queryOrs(
          apiKey,
          [validated.origin, validated.destination],
          "shortest",
          combinedSignal,
        );
        if (shortestRes.ok) {
          const shortestJson: unknown = await shortestRes.json();
          const shortestRoutes = parseOrsDirections(shortestJson, "shortest");
          routes = mergeDistinctOrsRoutes(routes, shortestRoutes);
        }
      } catch {
        // Mantém a rota recomendada se a consulta complementar falhar ou atingir timeout.
      }
    }

    const payload: OrsDirectionsResult = {
      routes,
      singleRouteNote:
        routes.length === 1
          ? "O provedor retornou apenas um trajeto viário distinto para este par origem-destino."
          : null,
      source: "ors-live",
      fetchedAtIso: new Date().toISOString(),
    };
    setCached(key, payload);
    return Response.json(payload, {
      headers: { "Cache-Control": "no-store", "X-SmartTrip-Route-Cache": "MISS" },
    });
  } catch (cause) {
    if (cause instanceof Error && cause.name === "AbortError") {
      return Response.json({ error: "Consulta cancelada ou tempo limite excedido." }, { status: 408 });
    }
    return Response.json(
      {
        error:
          cause instanceof Error && cause.message.includes("trajeto")
            ? "Resposta de trajeto inválida do ORS."
            : "Falha de conexão ou tempo limite ao consultar o ORS.",
      },
      { status: 502 },
    );
  }
}
