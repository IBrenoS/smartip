import { NAVIGATION_POINTS, parseDirections } from "@/lib/navigation-poc";

const ENDPOINT = "https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson";

export async function GET() {
  const key = process.env.ORS_API_KEY;
  if (!key) return Response.json({ error: "ORS_API_KEY não configurada no servidor." }, { status: 503 });
  try {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { Authorization: key, "Content-Type": "application/json", Accept: "application/geo+json" },
      body: JSON.stringify({ coordinates: [NAVIGATION_POINTS.origin.coordinates, NAVIGATION_POINTS.destination.coordinates],
        instructions: true, language: "pt", alternative_routes: { target_count: 2, share_factor: 0.6, weight_factor: 1.4 } }),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) {
      const status = response.status === 429 ? 429 : response.status === 401 || response.status === 403 ? 502 : 503;
      return Response.json({ error: response.status === 429 ? "Limite de requisições do ORS atingido."
        : response.status === 401 || response.status === 403 ? "Credencial ORS rejeitada pelo provedor."
          : `ORS indisponível (HTTP ${response.status}).` }, { status });
    }
    const payload: unknown = await response.json();
    return Response.json(parseDirections(payload), { headers: { "Cache-Control": "no-store" } });
  } catch (cause) {
    return Response.json({ error: cause instanceof Error && cause.message.includes("trajeto")
      ? "Resposta de trajeto inválida do ORS." : "Falha de conexão ou resposta inválida do ORS." }, { status: 502 });
  }
}
