"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Map as MapLibreMap } from "maplibre-gl";
import { AxisBadge, AxisButton, useAxisTheme } from "@/components/axis";
import { useSharedScenario } from "@/components/scenario-provider";
import type { EvaluatedRouteAlternative } from "@/components/scenario-provider";
import { CONTINGENCY_SCENARIOS, buildLocalFallbackMapStyle, loadContingencyScenario } from "@/lib/navigation/contingency";
import type { ContingencyScenarioId } from "@/lib/navigation/contingency";
import { buildConfirmedTripPlan } from "@/lib/navigation/m06-contract";
import type { OrsDirectionsResult, OrsRoute } from "@/lib/navigation/ors";
import {
  SALVADOR_CENTER,
  SUGGESTED_PLACES,
  formatCoordinateLabel,
  haversineMeters,
  isWithinSalvadorArea,
} from "@/lib/navigation/places";
import type { Coordinate, SelectedPoint } from "@/lib/navigation/places";
import { routePosition } from "@/lib/navigation/segmentation";
import type { OsmTrafficSignal } from "@/lib/navigation/stops";
import { TRAFFIC_PROFILES } from "@/lib/navigation/traffic";
import type { TrafficCondition } from "@/lib/navigation/traffic";
import type { EvaluatedTripSegment } from "@/lib/navigation/trip-math";
import { MARKET_PRICES } from "@/lib/scientific-market-data";
import type { EnergySource } from "@/lib/scientific-market-data";
import { VEHICLES } from "@/lib/vehicle-catalog";
import { createVehicleMapLayer } from "./vehicle-layer";
import type { VehicleMapLayer } from "./vehicle-layer";
import "./navigation-planner.css";

type MaplibreModule = typeof import("maplibre-gl");
type DrawerTab = "plan" | "segments" | "stops" | "explore";
type MapPickMode = "none" | "origin" | "destination";

type GeocodeCandidate = {
  label: string;
  address: string;
  coordinates: Coordinate;
  osmRef: string;
};

const fmt = (value: number, digits = 2) =>
  new Intl.NumberFormat("pt-BR", { maximumFractionDigits: digits }).format(value);

const fmtMin = (seconds: number) => `${fmt(seconds / 60, 1)} min`;

function bboxFromCoordinates(coords: readonly Coordinate[]): [number, number, number, number] {
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  for (const [lon, lat] of coords) {
    if (lon < minLon) minLon = lon;
    if (lat < minLat) minLat = lat;
    if (lon > maxLon) maxLon = lon;
    if (lat > maxLat) maxLat = lat;
  }
  return [minLon, minLat, maxLon, maxLat];
}

function attachBuildingsIfNeeded(map: MapLibreMap, theme: "light" | "dark", visible: boolean) {
  if (!map.getLayer("building-3d") && map.getSource("openmaptiles")) {
    map.addLayer({
      id: "smarttrip-buildings-3d",
      type: "fill-extrusion",
      source: "openmaptiles",
      "source-layer": "building",
      minzoom: 14,
      filter: ["!=", ["get", "hide_3d"], true],
      paint: {
        "fill-extrusion-color": theme === "dark" ? "#586879" : "#b6c6d1",
        "fill-extrusion-opacity": 0.68,
        "fill-extrusion-height": ["coalesce", ["get", "render_height"], 0],
        "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
      },
    });
  }
  setBuildingLayersVisible(map, visible);
}

function setBuildingLayersVisible(map: MapLibreMap, visible: boolean) {
  for (const id of ["building-3d", "smarttrip-buildings-3d"]) {
    if (map.getLayer(id)) {
      map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
    }
  }
}

function createFallbackStyleIcon(): ImageData {
  const size = 2;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Não foi possível gerar o ícone cartográfico alternativo.");
  context.clearRect(0, 0, size, size);
  return context.getImageData(0, 0, size, size);
}

export function NavigationPlanner() {
  const router = useRouter();
  const { resolvedTheme } = useAxisTheme();
  const shared = useSharedScenario();

  const {
    tripPlanner,
    tripVehicle: activeVehicle,
    tripPrice: activePrice,
    tripEvaluatedAlternatives: evaluatedAlternatives,
    tripEvaluationError,
    hasPendingEndpointChange,
    setTripDraftEndpoints,
    swapTripDraftEndpoints,
    setTripResolvedRoute,
    updateTripResolvedSignals,
    setTripSelectedRouteIndex,
    selectTripVehicle,
    selectTripEnergySource,
    setTripPrice,
    setTripTrafficCondition,
    setTripCustomTraffic,
  } = shared;

  const {
    draftOrigin,
    draftDestination,
    energySource: activeSource,
    trafficCondition,
    customTraffic,
    resolvedRoute,
    selectedRouteIndex,
  } = tripPlanner;

  const mapContainer = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const maplibreRef = useRef<MaplibreModule | null>(null);
  const vehicleLayerRef = useRef<VehicleMapLayer | null>(null);
  const routeAbortRef = useRef<AbortController | null>(null);
  const signalsAbortRef = useRef<AbortController | null>(null);
  const pickModeRef = useRef<MapPickMode>("none");
  const routeRequestSeqRef = useRef(0);
  const activeVehicleRef = useRef(activeVehicle);
  activeVehicleRef.current = activeVehicle;

  const [mapReady, setMapReady] = useState(false);
  const [mapStyleVersion, setMapStyleVersion] = useState(0);
  const [mapTileFallback, setMapTileFallback] = useState(false);
  const [schematicView, setSchematicView] = useState(false);
  const schematicViewRef = useRef(schematicView);
  schematicViewRef.current = schematicView;
  const styleLoadedRef = useRef(false);
  const fallbackActiveRef = useRef(false);
  const tileErrorsRef = useRef(0);
  const [mapNotice, setMapNotice] = useState("Inicializando mapa de Salvador…");
  const [vehicleMessage, setVehicleMessage] = useState("Carregando modelo 3D…");

  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState(true);
  const [activeTab, setActiveTab] = useState<DrawerTab>("plan");

  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth <= 900) {
      setMobileExpanded(false);
    }
  }, []);

  const [pickMode, setPickMode] = useState<MapPickMode>("none");
  pickModeRef.current = pickMode;

  const [searchTarget, setSearchTarget] = useState<"origin" | "destination">("destination");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<GeocodeCandidate[]>([]);

  const [priceDraft, setPriceDraft] = useState<string>(() => String(activePrice));
  const [priceError, setPriceError] = useState<string | null>(null);
  const [vehicleNotice, setVehicleNotice] = useState<string | null>(null);

  useEffect(() => {
    setPriceDraft(String(activePrice));
    setPriceError(null);
  }, [activePrice, activeSource, activeVehicle.id]);

  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [closeZoom, setCloseZoom] = useState(false);
  const [planNotice, setPlanNotice] = useState<string | null>(null);

  const invalidateInFlightRouteRequests = useCallback(() => {
    routeAbortRef.current?.abort();
    signalsAbortRef.current?.abort();
    routeRequestSeqRef.current++;
    setRouteLoading(false);
    setPlaying(false);
  }, []);

  const updateDraftOrigin = useCallback(
    (point: SelectedPoint) => {
      invalidateInFlightRouteRequests();
      setTripDraftEndpoints({ origin: point });
      setRouteError(null);
      setPlanNotice(null);
    },
    [invalidateInFlightRouteRequests, setTripDraftEndpoints],
  );

  const updateDraftDestination = useCallback(
    (point: SelectedPoint) => {
      invalidateInFlightRouteRequests();
      setTripDraftEndpoints({ destination: point });
      setRouteError(null);
      setPlanNotice(null);
    },
    [invalidateInFlightRouteRequests, setTripDraftEndpoints],
  );

  const shortestAlternativeIndex = useMemo(() => {
    if (evaluatedAlternatives.length < 2) return null;
    let best = 0;
    for (let i = 1; i < evaluatedAlternatives.length; i++) {
      if (evaluatedAlternatives[i].route.distanceM < evaluatedAlternatives[best].route.distanceM) best = i;
    }
    return best;
  }, [evaluatedAlternatives]);

  const mostEconomicalAlternativeIndex = useMemo(() => {
    if (evaluatedAlternatives.length < 2) return null;
    let best = 0;
    for (let i = 1; i < evaluatedAlternatives.length; i++) {
      const cand = evaluatedAlternatives[i].evaluation;
      const cur = evaluatedAlternatives[best].evaluation;
      const candVal = cand.optimum.totalGridKwh ?? cand.optimum.totalQuantity;
      const curVal = cur.optimum.totalGridKwh ?? cur.optimum.totalQuantity;
      if (candVal < curVal) best = i;
    }
    return best;
  }, [evaluatedAlternatives]);

  const currentAlt: EvaluatedRouteAlternative | null =
    evaluatedAlternatives[selectedRouteIndex] ?? evaluatedAlternatives[0] ?? null;

  // Distâncias de acesso viário vinculadas estritamente à origem e destino do trajeto resolvido.
  const snapDistances = useMemo(() => {
    if (!currentAlt || !resolvedRoute) return null;
    const coords = currentAlt.route.coordinates;
    return {
      originM: haversineMeters(resolvedRoute.origin.coordinates, coords[0]),
      destinationM: haversineMeters(resolvedRoute.destination.coordinates, coords[coords.length - 1]),
    };
  }, [currentAlt, resolvedRoute]);

  const fetchSignalsForRoutes = useCallback(
    async (routes: readonly OrsRoute[], routeIdentityKey: string, targetSeq: number) => {
      signalsAbortRef.current?.abort();
      const controller = new AbortController();
      signalsAbortRef.current = controller;
      const allCoords = routes.flatMap((r) => r.coordinates);
      if (allCoords.length < 2) return;
      const bbox = bboxFromCoordinates(allCoords);
      try {
        const response = await fetch("/api/navigation/traffic-signals", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ bbox }),
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Consulta de semáforos indisponível.");
        const payload: unknown = await response.json();
        if (controller.signal.aborted || targetSeq !== routeRequestSeqRef.current) return;
        if (!payload || typeof payload !== "object") throw new Error("Resposta de semáforos inválida.");
        const record = payload as { available?: boolean; signals?: OsmTrafficSignal[]; note?: string };
        updateTripResolvedSignals(
          routeIdentityKey,
          record.available === false ? [] : Array.isArray(record.signals) ? record.signals : [],
          typeof record.note === "string" ? record.note :
            record.available === false ? "Semáforos OSM indisponíveis; utilizando paradas simuladas." :
              "Nenhum semáforo OSM informado; utilizando paradas simuladas.",
        );
      } catch {
        if (!controller.signal.aborted && targetSeq === routeRequestSeqRef.current) {
          updateTripResolvedSignals(
            routeIdentityKey,
            [],
            "Semáforos OSM indisponíveis; utilizando paradas simuladas.",
          );
        }
      }
    },
    [updateTripResolvedSignals],
  );

  const queryLiveRoutes = useCallback(
    async (reqOrigin: SelectedPoint, reqDestination: SelectedPoint) => {
      routeAbortRef.current?.abort();
      signalsAbortRef.current?.abort();
      const controller = new AbortController();
      routeAbortRef.current = controller;
      const seq = ++routeRequestSeqRef.current;

      setRouteLoading(true);
      setRouteError(null);
      setPlaying(false);
      const started = performance.now();

      try {
        const response = await fetch("/api/navigation/route", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            origin: reqOrigin.coordinates,
            destination: reqDestination.coordinates,
          }),
          cache: "no-store",
          signal: controller.signal,
        });
        const payload: unknown = await response.json();
        if (controller.signal.aborted || seq !== routeRequestSeqRef.current) return;
        if (!response.ok) {
          const message =
            payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
              ? payload.error
              : "Não foi possível consultar o OpenRouteService.";
          throw new Error(message);
        }
        const parsed = payload as OrsDirectionsResult;
        const routeIdentityKey = `${reqOrigin.coordinates[0].toFixed(5)},${reqOrigin.coordinates[1].toFixed(5)}->${reqDestination.coordinates[0].toFixed(5)},${reqDestination.coordinates[1].toFixed(5)}#${seq}`;
        const outcome = setTripResolvedRoute({
          routeIdentityKey,
          origin: reqOrigin,
          destination: reqDestination,
          directions: parsed,
          osmSignals: [],
          signalsNote: "Carregando semáforos e consolidando paradas…",
          signalsStatus: "loading",
          routeLatencyMs: Math.round(performance.now() - started),
          contingencyBanner: null,
        });
        if (!outcome.ok) {
          throw new Error(outcome.error ?? "Não foi possível avaliar os trechos desta rota.");
        }
        setProgress(0);
        setPlanNotice(null);
        void fetchSignalsForRoutes(parsed.routes, routeIdentityKey, seq);
      } catch (cause) {
        if (controller.signal.aborted || seq !== routeRequestSeqRef.current) return;
        // Preserva o último trajeto válido identificado corretamente em caso de falha.
        setRouteError(cause instanceof Error ? cause.message : "Falha ao consultar trajetos no ORS.");
      } finally {
        if (seq === routeRequestSeqRef.current) setRouteLoading(false);
      }
    },
    [fetchSignalsForRoutes, setTripResolvedRoute],
  );

  const activateContingency = useCallback(
    (scenarioId: ContingencyScenarioId) => {
      invalidateInFlightRouteRequests();
      const loaded = loadContingencyScenario(scenarioId);
      const routeIdentityKey = `contingency:${scenarioId}#${routeRequestSeqRef.current}`;
      const outcome = setTripResolvedRoute(
        {
          routeIdentityKey,
          origin: loaded.summary.origin,
          destination: loaded.summary.destination,
          directions: loaded.directions,
          osmSignals: [],
          signalsNote: "Modo offline: semáforos simulados sem consulta externa ao Overpass.",
          signalsStatus: "complete",
          routeLatencyMs: null,
          contingencyBanner: `Contingência offline ativa · trajeto real coletado em ${loaded.summary.fetchedDate} (${loaded.summary.attribution}).`,
        },
        true,
      );
      if (!outcome.ok) {
        setRouteError(outcome.error ?? "Falha ao carregar cenário de contingência.");
        return;
      }
      setProgress(0);
      setRouteError(null);
      setPlanNotice(null);
    },
    [invalidateInFlightRouteRequests, setTripResolvedRoute],
  );

  // Inicialização única do MapLibre + camada 3D compartilhada
  useEffect(() => {
    let cancelled = false;
    let instance: MapLibreMap | null = null;
    setMapReady(false);
    setMapNotice("Inicializando mapa de Salvador…");

    void import("maplibre-gl")
      .then((library) => {
        if (cancelled || !mapContainer.current) return;
        if (!document.createElement("canvas").getContext("webgl2")) {
          setMapNotice("WebGL2 indisponível neste navegador.");
          return;
        }
        library.setWorkerUrl("/maplibre-gl-worker.mjs");
        maplibreRef.current = library;
        const activeTheme = resolvedTheme === "dark" ? "dark" : "light";
        const styleSlug = activeTheme === "dark" ? "dark" : "liberty";
        const initialStyle = `https://tiles.openfreemap.org/styles/${styleSlug}`;
        instance = new library.Map({
          container: mapContainer.current,
          center: [SALVADOR_CENTER[0], SALVADOR_CENTER[1]],
          zoom: 12.2,
          pitch: 42,
          bearing: -15,
          maxPitch: 75,
          style: initialStyle,
          attributionControl: { compact: true },
          canvasContextAttributes: { antialias: true },
        });
        mapRef.current = instance;
        const fallbackIcon = createFallbackStyleIcon();
        instance.setMissingStyleImageResolver((id) => {
          if (!instance?.hasImage(id)) {
            instance?.addImage(id, fallbackIcon, { pixelRatio: 2 });
          }
        });
        instance.addControl(new library.NavigationControl({ visualizePitch: true }), "top-right");

        instance.on("click", (event) => {
          const mode = pickModeRef.current;
          if (mode === "none") return;
          const coords: Coordinate = [event.lngLat.lng, event.lngLat.lat];
          if (!isWithinSalvadorArea(coords)) {
            setRouteError("Ponto clicado fora da área urbana de Salvador, BA.");
            return;
          }
          const point: SelectedPoint = {
            label: `${mode === "origin" ? "Origem no mapa" : "Destino no mapa"} (${formatCoordinateLabel(coords)})`,
            coordinates: coords,
            source: "map",
          };
          if (mode === "origin") updateDraftOrigin(point);
          else updateDraftDestination(point);
          setPickMode("none");
        });

        instance.on("style.load", () => {
          if (cancelled || !instance) return;
          styleLoadedRef.current = true;
          tileErrorsRef.current = 0;
          const activeTheme = document.documentElement.getAttribute("data-axis-theme") === "dark" ? "dark" : "light";
          if (!fallbackActiveRef.current) {
            attachBuildingsIfNeeded(instance, activeTheme, !schematicViewRef.current);
          }
          instance.easeTo({
            pitch: schematicViewRef.current ? 0 : 42,
            bearing: schematicViewRef.current ? 0 : -15,
            duration: 0,
          });
          if (!instance.getLayer("smarttrip-vehicle-3d")) {
            const vLayer = createVehicleMapLayer(library, activeVehicleRef.current, (status) => {
              if (!cancelled) setVehicleMessage(status.message);
            });
            vehicleLayerRef.current = vLayer;
            instance.addLayer(vLayer.layer);
          } else {
            vehicleLayerRef.current?.setVehicle(activeVehicleRef.current);
          }
          setMapReady(true);
          setMapStyleVersion((v) => v + 1);
          setMapNotice(
            fallbackActiveRef.current
              ? "Base cartográfica indisponível; exibindo rota e paradas locais"
              : schematicViewRef.current
                ? "Mapa esquemático 2D de Salvador ativo"
                : "Mapa vetorial 3D de Salvador ativo",
          );
        });

        instance.on("error", (event) => {
          if (cancelled || !instance || fallbackActiveRef.current) return;
          const isStyleFailure = !styleLoadedRef.current && !("tile" in event);
          tileErrorsRef.current += 1;
          if (!isStyleFailure && tileErrorsRef.current < 8) return;
          fallbackActiveRef.current = true;
          setMapTileFallback(true);
          schematicViewRef.current = true;
          setSchematicView(true);
          const activeTheme = document.documentElement.getAttribute("data-axis-theme") === "dark" ? "dark" : "light";
          instance.setStyle(buildLocalFallbackMapStyle(activeTheme));
          setMapNotice("Modo esquemático local (tiles externos indisponíveis)");
        });
      })
      .catch(() => {
        if (!cancelled) setMapNotice("Falha ao carregar motor cartográfico.");
      });

    return () => {
      cancelled = true;
      routeAbortRef.current?.abort();
      signalsAbortRef.current?.abort();
      vehicleLayerRef.current = null;
      setMapReady(false);
      instance?.remove();
      mapRef.current = null;
    };
    // Monta o mapa uma única vez; mudanças de tema usam setStyle para manter o mesmo canvas e estado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Troca de tema preserva o mesmo <canvas> via setStyle
  const lastThemeRef = useRef(resolvedTheme);
  useEffect(() => {
    if (lastThemeRef.current === resolvedTheme) return;
    lastThemeRef.current = resolvedTheme;
    const map = mapRef.current;
    if (!map) return;
    const themeMode = resolvedTheme === "dark" ? "dark" : "light";
    const styleSlug = themeMode === "dark" ? "dark" : "liberty";
    styleLoadedRef.current = false;
    tileErrorsRef.current = 0;
    if (mapTileFallback) {
      map.setStyle(buildLocalFallbackMapStyle(themeMode));
    } else {
      map.setStyle(`https://tiles.openfreemap.org/styles/${styleSlug}`);
    }
  }, [resolvedTheme, mapTileFallback]);

  // Atualiza GLB apenas quando o veículo do trajeto muda
  useEffect(() => {
    vehicleLayerRef.current?.setVehicle(activeVehicle);
  }, [activeVehicle]);

  // Renderiza alternativas, trechos coloridos por condição de trânsito e paradas da rota resolvida
  useEffect(() => {
    const map = mapRef.current;
    const maplibre = maplibreRef.current;
    if (!map || !mapReady || !maplibre) return;

    const cleanupLayers = () => {
      for (const id of [
        "smarttrip-stops-circle",
        "smarttrip-endpoints-circle",
        "smarttrip-route-segments",
        "smarttrip-route-halo",
        "smarttrip-route-alt",
      ]) {
        if (map.getLayer(id)) map.removeLayer(id);
      }
      for (const src of [
        "smarttrip-stops-src",
        "smarttrip-endpoints-src",
        "smarttrip-segments-src",
        "smarttrip-alt-src",
      ]) {
        if (map.getSource(src)) map.removeSource(src);
      }
    };

    cleanupLayers();

    const beforeId = map.getLayer("smarttrip-vehicle-3d") ? "smarttrip-vehicle-3d" : undefined;
    const endpointsFeatures = [
      {
        type: "Feature" as const,
        properties: { kind: "origin" },
        geometry: {
          type: "Point" as const,
          coordinates: [
            currentAlt ? currentAlt.route.coordinates[0][0] : draftOrigin.coordinates[0],
            currentAlt ? currentAlt.route.coordinates[0][1] : draftOrigin.coordinates[1],
          ],
        },
      },
      {
        type: "Feature" as const,
        properties: { kind: "destination" },
        geometry: {
          type: "Point" as const,
          coordinates: [
            currentAlt
              ? currentAlt.route.coordinates[currentAlt.route.coordinates.length - 1][0]
              : draftDestination.coordinates[0],
            currentAlt
              ? currentAlt.route.coordinates[currentAlt.route.coordinates.length - 1][1]
              : draftDestination.coordinates[1],
          ],
        },
      },
    ];
    map.addSource("smarttrip-endpoints-src", {
      type: "geojson",
      data: { type: "FeatureCollection", features: endpointsFeatures },
    });

    if (currentAlt) {
      const altFeatures = evaluatedAlternatives
        .filter((_, idx) => idx !== selectedRouteIndex)
        .map((alt) => ({
          type: "Feature" as const,
          properties: { routeId: alt.route.id },
          geometry: {
            type: "LineString" as const,
            coordinates: alt.route.coordinates.map(([lon, lat]) => [lon, lat]),
          },
        }));
      if (altFeatures.length > 0) {
        map.addSource("smarttrip-alt-src", {
          type: "geojson",
          data: { type: "FeatureCollection", features: altFeatures },
        });
        map.addLayer(
          {
            id: "smarttrip-route-alt",
            type: "line",
            source: "smarttrip-alt-src",
            paint: {
              "line-color": resolvedTheme === "dark" ? "#7e8f9f" : "#64748b",
              "line-width": 3.5,
              "line-dasharray": [2, 2],
              "line-opacity": 0.72,
            },
          },
          beforeId,
        );
      }

      const trafficColor = TRAFFIC_PROFILES[trafficCondition].mapColor;
      const segmentFeatures = currentAlt.segmented.segments.map((seg) => ({
        type: "Feature" as const,
        properties: {
          index: seg.index,
          color: trafficColor,
        },
        geometry: {
          type: "LineString" as const,
          coordinates: seg.coordinates.map(([lon, lat]) => [lon, lat]),
        },
      }));
      map.addSource("smarttrip-segments-src", {
        type: "geojson",
        data: { type: "FeatureCollection", features: segmentFeatures },
      });
      map.addLayer(
        {
          id: "smarttrip-route-halo",
          type: "line",
          source: "smarttrip-segments-src",
          paint: {
            "line-color": resolvedTheme === "dark" ? "#0f172a" : "#ffffff",
            "line-width": 9,
            "line-opacity": 0.9,
          },
        },
        beforeId,
      );
      map.addLayer(
        {
          id: "smarttrip-route-segments",
          type: "line",
          source: "smarttrip-segments-src",
          paint: {
            "line-color": ["get", "color"],
            "line-width": 5,
          },
        },
        beforeId,
      );

      if (currentAlt.stops.length > 0) {
        map.addSource("smarttrip-stops-src", {
          type: "geojson",
          data: {
            type: "FeatureCollection",
            features: currentAlt.stops.map((stop) => ({
              type: "Feature" as const,
              properties: { kind: stop.kind },
              geometry: {
                type: "Point" as const,
                coordinates: [stop.coordinate[0], stop.coordinate[1]],
              },
            })),
          },
        });
        map.addLayer(
          {
            id: "smarttrip-stops-circle",
            type: "circle",
            source: "smarttrip-stops-src",
            paint: {
              "circle-radius": 5,
              "circle-color": ["match", ["get", "kind"], "osm-traffic-signal", "#f59e0b", "#7c3aed"],
              "circle-stroke-color": "#ffffff",
              "circle-stroke-width": 1.5,
            },
          },
          beforeId,
        );
      }
    }

    map.addLayer(
      {
        id: "smarttrip-endpoints-circle",
        type: "circle",
        source: "smarttrip-endpoints-src",
        paint: {
          "circle-radius": 6,
          "circle-color": ["match", ["get", "kind"], "origin", "#08766b", "#b91c1c"],
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 2,
        },
      },
      beforeId,
    );

    const firstOverlayLayer = [
      "smarttrip-route-alt",
      "smarttrip-route-halo",
      "smarttrip-endpoints-circle",
    ].find((id) => map.getLayer(id));
    if (map.getLayer("local-background") && firstOverlayLayer) {
      map.moveLayer("local-background", firstOverlayLayer);
      map.triggerRepaint();
    }

    return cleanupLayers;
  }, [
    mapReady,
    mapStyleVersion,
    currentAlt,
    evaluatedAlternatives,
    selectedRouteIndex,
    draftOrigin.coordinates,
    draftDestination.coordinates,
    trafficCondition,
    resolvedTheme,
  ]);

  // Ajusta câmera ao carregar ou restaurar uma rota
  const lastFittedRouteIdRef = useRef<string | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    const maplibre = maplibreRef.current;
    if (!map || !mapReady || !maplibre || !currentAlt || !resolvedRoute) return;
    const routeSignature = `${resolvedRoute.routeIdentityKey}:${currentAlt.route.id}`;
    if (lastFittedRouteIdRef.current === routeSignature) return;
    lastFittedRouteIdRef.current = routeSignature;
    const bounds = currentAlt.route.coordinates.reduce(
      (box, [lon, lat]) => box.extend([lon, lat]),
      new maplibre.LngLatBounds(
        [currentAlt.route.coordinates[0][0], currentAlt.route.coordinates[0][1]],
        [currentAlt.route.coordinates[0][0], currentAlt.route.coordinates[0][1]],
      ),
    );
    map.fitBounds(bounds, { padding: 70, maxZoom: 15, duration: 400 });
  }, [mapReady, currentAlt, resolvedRoute]);

  // Atualiza pose 3D do veículo sobre a geometria da rota ativa
  useEffect(() => {
    if (!currentAlt) {
      vehicleLayerRef.current?.setPose(null);
      return;
    }
    const pose = routePosition(currentAlt.route.coordinates, currentAlt.segmented.cumulativeMeters, progress);
    vehicleLayerRef.current?.setPose(pose);
  }, [currentAlt, progress, mapStyleVersion]);

  // Prévia visual ao longo do traçado (apenas inspeção geométrica; não representa tempo real nem simulação física)
  useEffect(() => {
    if (!playing || !currentAlt) return;
    let frame = 0;
    let previous = performance.now();
    let lastCommit = previous;
    let fraction = progress;
    const zoom = closeZoom ? 20.5 : 19.2;
    const tick = (now: number) => {
      const elapsed = Math.min((now - previous) / 1000, 0.1);
      previous = now;
      fraction = Math.min(1, fraction + elapsed / 24);
      const pose = routePosition(currentAlt.route.coordinates, currentAlt.segmented.cumulativeMeters, fraction);
      vehicleLayerRef.current?.setPose(pose);
      mapRef.current?.jumpTo({
        center: [pose.coordinate[0], pose.coordinate[1]],
        zoom,
        pitch: 62,
        bearing: pose.bearingDeg - 25,
      });
      if (now - lastCommit >= 100 || fraction === 1) {
        setProgress(fraction);
        lastCommit = now;
      }
      if (fraction === 1) {
        setPlaying(false);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, currentAlt, closeZoom]);

  function handleVehicleChange(nextId: string) {
    const outcome = selectTripVehicle(nextId);
    if (!outcome.ok) {
      setPriceError(outcome.error ?? "Não foi possível aplicar o veículo ao planejamento.");
      return;
    }
    setPriceError(null);
    setVehicleNotice(outcome.notice ?? null);
  }

  function handleSourceChange(nextSource: EnergySource) {
    const outcome = selectTripEnergySource(nextSource);
    if (!outcome.ok) {
      setPriceError(outcome.error ?? "Combustível ou energia incompatível.");
      return;
    }
    setPriceError(null);
    setVehicleNotice(null);
  }

  function handlePriceChange(raw: string) {
    setPriceDraft(raw);
    const parsed = raw.trim() === "" ? NaN : Number(raw.replace(",", "."));
    const outcome = setTripPrice(parsed);
    if (!outcome.ok) {
      setPriceError(outcome.error ?? "Informe um preço finito e não negativo. O último valor válido foi mantido.");
      return;
    }
    setPriceError(null);
  }

  function swapEndpoints() {
    invalidateInFlightRouteRequests();
    swapTripDraftEndpoints();
    setRouteError(null);
    setPlanNotice(null);
  }

  async function searchPlaces() {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchError("Informe pelo menos 2 caracteres para buscar em Salvador.");
      return;
    }
    setSearchLoading(true);
    setSearchError(null);
    try {
      const response = await fetch(`/api/navigation/geocode?q=${encodeURIComponent(q)}`, { cache: "no-store" });
      const payload: unknown = await response.json();
      if (!response.ok) {
        const msg =
          payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
            ? payload.error
            : "Falha ao pesquisar local.";
        throw new Error(msg);
      }
      const list =
        payload && typeof payload === "object" && "results" in payload && Array.isArray(payload.results)
          ? (payload.results as GeocodeCandidate[])
          : [];
      setSearchResults(list);
      if (list.length === 0) setSearchError("Nenhum local encontrado dentro da área urbana de Salvador.");
    } catch (cause) {
      setSearchResults([]);
      setSearchError(cause instanceof Error ? cause.message : "Erro ao consultar geocodificação.");
    } finally {
      setSearchLoading(false);
    }
  }

  function applySearchResult(candidate: GeocodeCandidate, target: "origin" | "destination") {
    const point: SelectedPoint = {
      label: candidate.label,
      coordinates: candidate.coordinates,
      source: "geocode",
      osmRef: candidate.osmRef,
    };
    if (target === "origin") updateDraftOrigin(point);
    else updateDraftDestination(point);
    setSearchResults([]);
    setSearchQuery("");
  }

  function goToPosition(fraction: number, zoomOverride?: number) {
    if (!currentAlt) return;
    setPlaying(false);
    setProgress(fraction);
    const pose = routePosition(currentAlt.route.coordinates, currentAlt.segmented.cumulativeMeters, fraction);
    mapRef.current?.easeTo({
      center: [pose.coordinate[0], pose.coordinate[1]],
      zoom: zoomOverride ?? (closeZoom ? 20.5 : 19.2),
      pitch: 62,
      bearing: pose.bearingDeg - 25,
      duration: 600,
    });
  }

  function overviewRoute() {
    if (!mapRef.current || !maplibreRef.current || !currentAlt) return;
    setPlaying(false);
    const bounds = currentAlt.route.coordinates.reduce(
      (box, [lon, lat]) => box.extend([lon, lat]),
      new maplibreRef.current.LngLatBounds(
        [currentAlt.route.coordinates[0][0], currentAlt.route.coordinates[0][1]],
        [currentAlt.route.coordinates[0][0], currentAlt.route.coordinates[0][1]],
      ),
    );
    mapRef.current.fitBounds(bounds, { padding: 70, maxZoom: 15, duration: 450 });
  }

  function studySegmentInLab(seg: EvaluatedTripSegment) {
    if (!currentAlt || !resolvedRoute) return;
    const studyInput = {
      profileId: activeVehicle.id,
      source: activeSource,
      distanceKm: seg.distanceKm,
      referenceKmh: seg.band.comparisonKmh,
      minKmh: seg.band.minKmh,
      maxKmh: seg.band.maxKmh,
      price: activePrice,
    };
    const outcome = shared.importRouteSegmentToStudy(studyInput, {
      routeIdentityKey: resolvedRoute.routeIdentityKey,
      routeId: currentAlt.route.id,
      routeLabel: currentAlt.route.label,
      routeSource: resolvedRoute.directions.source,
      originLabel: resolvedRoute.origin.label,
      destinationLabel: resolvedRoute.destination.label,
      segmentIndex: seg.index,
      segmentCount: currentAlt.evaluation.segments.length,
      roadName: seg.roadName,
      waytypeLabel: seg.waytypeLabel,
      trafficConditionLabel: TRAFFIC_PROFILES[trafficCondition].label,
      importedInput: studyInput,
      tripSummary: {
        totalDistanceKm: currentAlt.evaluation.distanceKm,
        comparisonTotalQuantity: currentAlt.evaluation.comparison.totalQuantity,
        optimumTotalQuantity: currentAlt.evaluation.optimum.totalQuantity,
        unit: currentAlt.evaluation.unit,
        gridTotalComparisonKwh: currentAlt.evaluation.comparison.totalGridKwh,
        gridTotalOptimumKwh: currentAlt.evaluation.optimum.totalGridKwh,
        stopCount: currentAlt.evaluation.stops.length,
      },
    });
    if (typeof outcome === "string") {
      setPlanNotice(outcome);
      return;
    }
    router.push("/mathematics");
  }

  function studyRepresentativeSegmentInLab() {
    if (!currentAlt) return;
    const longest = currentAlt.evaluation.segments.reduce((best, seg) =>
      seg.distanceKm > best.distanceKm ? seg : best,
    );
    studySegmentInLab(longest);
  }

  function confirmTripPlanAction() {
    if (!currentAlt || !resolvedRoute) return;
    if (resolvedRoute.signalsStatus !== "complete" || routeLoading) {
      setPlanNotice("Aguarde a consolidação das condições da rota antes de confirmar o plano.");
      return;
    }
    if (hasPendingEndpointChange) {
      setPlanNotice(
        "Origem ou destino foram alterados. Consulte a nova rota antes de confirmar o plano da viagem.",
      );
      return;
    }
    const plan = buildConfirmedTripPlan({
      planId: `plan-${Date.now()}`,
      routeSource: resolvedRoute.directions.source,
      origin: resolvedRoute.origin,
      destination: resolvedRoute.destination,
      segmented: currentAlt.segmented,
      evaluation: currentAlt.evaluation,
    });
    const warning = shared.confirmTripPlan(plan);
    setPlanNotice(
      warning ??
        `Plano da viagem confirmado (${plan.vehicle.title}, ${fmt(plan.geometry.orsSummaryDistanceM / 1000)} km, ${plan.segments.length} trechos e ${plan.stopEvents.length} paradas).`,
    );
  }

  const evalSummary = currentAlt?.evaluation ?? null;

  return (
    <div className={`nav-planner ${panelCollapsed ? "nav-planner--collapsed" : ""}`}>
      <div className="nav-planner__map-stage">
        <div
          ref={mapContainer}
          className="nav-planner__map"
          role="region"
          aria-label={
            schematicView
              ? "Mapa esquemático 2D de planejamento de trajetos em Salvador"
              : "Mapa vetorial 3D de planejamento de trajetos em Salvador"
          }
          data-map-view={schematicView ? "schematic" : "vector"}
        />
        <div className="nav-planner__map-overlay-top">
          <div className="nav-planner__legend" aria-label="Legenda cartográfica e trânsito simulado">
            <AxisBadge tone="accent" showDot={false}>
              {TRAFFIC_PROFILES[trafficCondition].label}
            </AxisBadge>
            {mapTileFallback && (
              <AxisBadge tone="warning" showDot={false}>
                Base cartográfica indisponível
              </AxisBadge>
            )}
            <span className="nav-planner__legend-items">
              <span>
                <i className="nav-planner__swatch" style={{ background: TRAFFIC_PROFILES[trafficCondition].mapColor }} />
                Rota ativa
              </span>
              {currentAlt?.stops.some((stop) => stop.kind === "osm-traffic-signal") && (
                <span>
                  <i className="nav-planner__swatch nav-planner__swatch--signal" />
                  Semáforo OSM
                </span>
              )}
              {currentAlt?.stops.some((stop) => stop.kind !== "osm-traffic-signal") && (
                <span>
                  <i className="nav-planner__swatch nav-planner__swatch--sim" />
                  Parada simulada
                </span>
              )}
            </span>
          </div>
          <AxisButton
            variant="secondary"
            size="small"
            onClick={() => {
              const map = mapRef.current;
              if (!map) return;
              if (fallbackActiveRef.current) {
                fallbackActiveRef.current = false;
                styleLoadedRef.current = false;
                tileErrorsRef.current = 0;
                schematicViewRef.current = true;
                setMapTileFallback(false);
                setSchematicView(true);
                const activeTheme = resolvedTheme === "dark" ? "dark" : "light";
                const styleSlug = activeTheme === "dark" ? "dark" : "liberty";
                map.setStyle(`https://tiles.openfreemap.org/styles/${styleSlug}`);
                return;
              }

              const nextSchematicView = !schematicViewRef.current;
              schematicViewRef.current = nextSchematicView;
              setSchematicView(nextSchematicView);
              setBuildingLayersVisible(map, !nextSchematicView);
              map.easeTo({
                pitch: nextSchematicView ? 0 : 42,
                bearing: nextSchematicView ? 0 : -15,
                duration: 350,
              });
              setMapNotice(
                nextSchematicView
                  ? "Mapa esquemático 2D de Salvador ativo"
                  : "Mapa vetorial 3D de Salvador ativo",
              );
            }}
          >
            {mapTileFallback
              ? "Tentar mapa vetorial"
              : schematicView
                ? "Vista vetorial 3D"
                : "Vista esquemática 2D"}
          </AxisButton>
          <AxisButton
            variant="secondary"
            size="small"
            className="nav-planner__panel-toggle"
            onClick={() => setPanelCollapsed((c) => !c)}
          >
            {panelCollapsed ? "Abrir planejamento" : "Recolher painel"}
          </AxisButton>
        </div>

        <div className="nav-planner__map-attribution-bar">
          <span>
            {mapNotice} · {vehicleMessage}
          </span>
          <span>
            {mapTileFallback
              ? "Base de ruas indisponível sem tiles · Rotas: © openrouteservice / HeiGIT"
              : "Mapa: © OpenStreetMap contributors · © OpenMapTiles · OpenFreeMap · Rotas: © openrouteservice / HeiGIT"}
          </span>
        </div>
      </div>

      <aside className={`nav-planner__drawer ${mobileExpanded ? "nav-planner__drawer--expanded" : ""}`}>
        <div className="nav-planner__drawer-header">
          <div>
            <span className="nav-planner__eyebrow">PLANEJAMENTO EM SALVADOR</span>
            <h2>Trajeto e otimização</h2>
          </div>
          <AxisButton
            variant="ghost"
            size="small"
            className="nav-planner__mobile-toggle"
            onClick={() => setMobileExpanded((v) => !v)}
          >
            {mobileExpanded ? "Recolher painel" : "Expandir painel"}
          </AxisButton>
        </div>

        {resolvedRoute && (
          <div
            className={`nav-planner__route-identity ${hasPendingEndpointChange ? "nav-planner__route-identity--stale" : ""}`}
            role="status"
          >
            <strong>
              Trajeto exibido: {resolvedRoute.origin.label} → {resolvedRoute.destination.label}
            </strong>
            {hasPendingEndpointChange && (
              <span>
                Edição pendente ({draftOrigin.label} → {draftDestination.label}). Consulte a nova rota para atualizar o mapa e os cálculos.
              </span>
            )}
          </div>
        )}

        {evalSummary && (
          <div className="nav-planner__kpis" aria-label="Resumo energético do trajeto">
            <div>
              <span>Distância</span>
              <strong>{fmt(evalSummary.distanceKm)} km</strong>
            </div>
            <div>
              <span>Duração (ORS → Ótimo)</span>
              <strong>
                {fmtMin(evalSummary.orsEstimatedDurationS)} → {fmt(evalSummary.optimum.totalDurationH * 60, 1)} min
              </strong>
            </div>
            <div>
              <span>Consumo total</span>
              <strong>
                {fmt(evalSummary.comparison.totalQuantity)} → {fmt(evalSummary.optimum.totalQuantity)} {evalSummary.unit}
              </strong>
            </div>
            <div>
              <span>Economia · Custo</span>
              <strong>
                {evalSummary.savings.percentQuantity === null ? "Indisponível" : `${fmt(evalSummary.savings.percentQuantity)}%`} · R${" "}
                {fmt(evalSummary.optimum.totalCost)}
              </strong>
            </div>
          </div>
        )}

        <div className="nav-planner__tabs" role="tablist" aria-label="Seções do planejamento">
          {(
            [
              ["plan", "Planejar"],
              ["segments", `Trechos (${evalSummary?.segments.length ?? 0})`],
              ["stops", `Paradas (${evalSummary?.stops.length ?? 0})`],
              ["explore", "Explorar trajeto"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              className={`nav-planner__tab ${activeTab === id ? "nav-planner__tab--active" : ""}`}
              onClick={() => setActiveTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="nav-planner__drawer-body">
          {activeTab === "plan" && (
            <div className="nav-planner__section">
              <div className="nav-planner__endpoints">
                <div className="nav-planner__two-col">
                  <label>
                    Origem
                    <select
                      aria-label="Origem sugerida"
                      value={SUGGESTED_PLACES.find((p) => p.label === draftOrigin.label)?.id ?? "custom"}
                      onChange={(event) => {
                        const found = SUGGESTED_PLACES.find((p) => p.id === event.target.value);
                        if (found)
                          updateDraftOrigin({
                            label: found.label,
                            coordinates: found.coordinates,
                            source: "suggested",
                            osmRef: found.osmRef,
                          });
                      }}
                    >
                      {SUGGESTED_PLACES.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                      {!SUGGESTED_PLACES.some((p) => p.label === draftOrigin.label) && (
                        <option value="custom">{draftOrigin.label}</option>
                      )}
                    </select>
                  </label>

                  <label>
                    Destino
                    <select
                      aria-label="Destino sugerido"
                      value={SUGGESTED_PLACES.find((p) => p.label === draftDestination.label)?.id ?? "custom"}
                      onChange={(event) => {
                        const found = SUGGESTED_PLACES.find((p) => p.id === event.target.value);
                        if (found)
                          updateDraftDestination({
                            label: found.label,
                            coordinates: found.coordinates,
                            source: "suggested",
                            osmRef: found.osmRef,
                          });
                      }}
                    >
                      {SUGGESTED_PLACES.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                      {!SUGGESTED_PLACES.some((p) => p.label === draftDestination.label) && (
                        <option value="custom">{draftDestination.label}</option>
                      )}
                    </select>
                  </label>
                </div>

                <div className="nav-planner__row">
                  <AxisButton variant="secondary" size="small" onClick={swapEndpoints}>
                    Inverter origem/destino
                  </AxisButton>
                  <AxisButton
                    variant={pickMode === "origin" ? "primary" : "secondary"}
                    size="small"
                    onClick={() => setPickMode(pickMode === "origin" ? "none" : "origin")}
                  >
                    {pickMode === "origin" ? "Clique no mapa (Origem)…" : "Marcar origem"}
                  </AxisButton>
                  <AxisButton
                    variant={pickMode === "destination" ? "primary" : "secondary"}
                    size="small"
                    onClick={() => setPickMode(pickMode === "destination" ? "none" : "destination")}
                  >
                    {pickMode === "destination" ? "Clique no mapa (Destino)…" : "Marcar destino"}
                  </AxisButton>
                </div>

                <div className="nav-planner__search">
                  <label>
                    Pesquisar local em Salvador
                    <div className="nav-planner__search-bar">
                      <select
                        aria-label="Aplicar busca em"
                        value={searchTarget}
                        onChange={(e) => setSearchTarget(e.target.value as "origin" | "destination")}
                      >
                        <option value="origin">Origem</option>
                        <option value="destination">Destino</option>
                      </select>
                      <input
                        type="search"
                        value={searchQuery}
                        placeholder="Ex.: Farol da Barra, Itaigara…"
                        onChange={(e) => setSearchQuery(e.target.value)}
                      />
                      <AxisButton variant="secondary" size="small" disabled={searchLoading} onClick={() => void searchPlaces()}>
                        {searchLoading ? "Buscando…" : "Buscar"}
                      </AxisButton>
                    </div>
                  </label>
                  {searchError && <p className="nav-planner__error">{searchError}</p>}
                  {searchResults.length > 0 && (
                    <ul className="nav-planner__search-results">
                      {searchResults.map((cand, idx) => (
                        <li key={idx}>
                          <div>
                            <strong>{cand.label}</strong>
                            <small>{cand.address}</small>
                          </div>
                          <AxisButton
                            variant="secondary"
                            size="small"
                            onClick={() => applySearchResult(cand, searchTarget)}
                          >
                            Aplicar
                          </AxisButton>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="nav-planner__actions">
                  <AxisButton onClick={() => void queryLiveRoutes(draftOrigin, draftDestination)}>
                    {routeLoading ? "Buscando trajetos…" : "Buscar trajetos"}
                  </AxisButton>
                  <select
                    aria-label="Contingência offline"
                    defaultValue=""
                    onChange={(event) => {
                      const val = event.target.value as ContingencyScenarioId | "";
                      if (val) activateContingency(val);
                      event.target.value = "";
                    }}
                  >
                    <option value="">Carregar trajeto salvo (offline)…</option>
                    {CONTINGENCY_SCENARIOS.map((sc) => (
                      <option key={sc.id} value={sc.id}>
                        {sc.title}
                      </option>
                    ))}
                  </select>
                </div>

                {routeError && (
                  <p className="nav-planner__error" role="alert">
                    {routeError}
                  </p>
                )}
                {resolvedRoute?.contingencyBanner && (
                  <p className="nav-planner__notice" role="status">
                    {resolvedRoute.contingencyBanner}
                  </p>
                )}
                {resolvedRoute?.directions.singleRouteNote && (
                  <p className="nav-planner__note">{resolvedRoute.directions.singleRouteNote}</p>
                )}
                {snapDistances && resolvedRoute && (
                  <p className="nav-planner__note">
                    Acesso viário ({resolvedRoute.origin.label} → {resolvedRoute.destination.label}): origem a{" "}
                    {fmt(snapDistances.originM, 0)} m · destino a {fmt(snapDistances.destinationM, 0)} m (
                    {resolvedRoute.routeLatencyMs !== null ? `${resolvedRoute.routeLatencyMs} ms` : "offline"}).
                  </p>
                )}
              </div>

              <div className="nav-planner__group">
                <h3>Veículo e combustível</h3>
                <div className="nav-planner__two-col">
                  <label>
                    Modelo do veículo
                    <select
                      aria-label="Veículo do trajeto"
                      value={activeVehicle.id}
                      onChange={(e) => handleVehicleChange(e.target.value)}
                    >
                      {VEHICLES.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Combustível ou energia
                    <select
                      aria-label="Combustível ou energia do trajeto"
                      value={activeSource}
                      onChange={(e) => handleSourceChange(e.target.value as EnergySource)}
                    >
                      {activeVehicle.scientificProfile.sources.map((src) => (
                        <option key={src} value={src}>
                          {MARKET_PRICES[src].label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label>
                  Preço unitário ({MARKET_PRICES[activeSource].unit} · referência em Salvador)
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    aria-label="Preço energético do trajeto"
                    value={priceDraft}
                    onChange={(e) => handlePriceChange(e.target.value)}
                  />
                </label>
                {vehicleNotice && (
                  <p className="nav-planner__note" role="status">
                    {vehicleNotice}
                  </p>
                )}
                {(priceError || tripEvaluationError) && (
                  <p className="nav-planner__error" role="alert">
                    {priceError ?? tripEvaluationError}
                  </p>
                )}
              </div>

              <div className="nav-planner__group">
                <h3>Condição de trânsito simulada</h3>
                <div className="nav-planner__traffic-pills" role="radiogroup" aria-label="Condição simulada de trânsito">
                  {(["free", "moderate", "intense"] as const).map((cond) => (
                    <button
                      key={cond}
                      type="button"
                      role="radio"
                      aria-checked={trafficCondition === cond}
                      className={`nav-planner__pill ${trafficCondition === cond ? "nav-planner__pill--active" : ""}`}
                      onClick={() => setTripTrafficCondition(cond)}
                    >
                      <i className="nav-planner__swatch" style={{ background: TRAFFIC_PROFILES[cond].mapColor }} />
                      {TRAFFIC_PROFILES[cond].shortLabel}
                    </button>
                  ))}
                </div>
                <p className="nav-planner__note">{TRAFFIC_PROFILES[trafficCondition].description}</p>

                <details className="nav-planner__details-box">
                  <summary>Ajuste complementar de velocidades e paradas</summary>
                  <div className="nav-planner__two-col">
                    <label>
                      Ajuste de velocidade (km/h)
                      <input
                        type="number"
                        min="-15"
                        max="20"
                        value={customTraffic.speedOffsetKmh}
                        onChange={(e) =>
                          setTripCustomTraffic({ ...customTraffic, speedOffsetKmh: Number(e.target.value) || 0 })
                        }
                      />
                    </label>
                    <label>
                      Paradas extras simuladas
                      <input
                        type="number"
                        min="0"
                        max="10"
                        value={customTraffic.extraStopCount}
                        onChange={(e) =>
                          setTripCustomTraffic({
                            ...customTraffic,
                            extraStopCount: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                      />
                    </label>
                  </div>
                  <label>
                    Espera por parada extra (s)
                    <input
                      type="number"
                      min="0"
                      max="300"
                      value={customTraffic.extraStopWaitS}
                      onChange={(e) =>
                        setTripCustomTraffic({
                          ...customTraffic,
                          extraStopWaitS: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                    />
                  </label>
                </details>
              </div>

              {evaluatedAlternatives.length > 0 && (
                <div className="nav-planner__group">
                  <h3>Alternativas de trajeto ({evaluatedAlternatives.length})</h3>
                  <div className="nav-planner__alternatives">
                    {evaluatedAlternatives.map((alt, idx) => {
                      const isShortest = shortestAlternativeIndex === idx;
                      const isEco = mostEconomicalAlternativeIndex === idx;
                      return (
                        <button
                          key={alt.route.id}
                          type="button"
                          className={`nav-planner__alt-card ${idx === selectedRouteIndex ? "nav-planner__alt-card--active" : ""}`}
                          onClick={() => {
                            setTripSelectedRouteIndex(idx);
                            setProgress(0);
                            setPlaying(false);
                          }}
                        >
                          <div className="nav-planner__alt-top">
                            <strong>{alt.route.label}</strong>
                            <span>
                              {isShortest && <em>Mais curta</em>}
                              {isEco && <em>Mais econômica</em>}
                            </span>
                          </div>
                          <div className="nav-planner__alt-metrics">
                            <span>{fmt(alt.evaluation.distanceKm)} km</span>
                            <span>{fmt(alt.evaluation.optimum.totalDurationH * 60, 1)} min</span>
                            <span>
                              Ótimo: {fmt(alt.evaluation.optimum.totalQuantity)} {alt.evaluation.unit}
                            </span>
                            <span>R$ {fmt(alt.evaluation.optimum.totalCost)}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {evalSummary && (
                <div className="nav-planner__group">
                  <h3>Resultado da viagem e cálculos</h3>
                  <dl className="nav-planner__breakdown">
                    <div>
                      <dt>Duração estimada (ORS · viagem original · otimizada)</dt>
                      <dd>
                        {fmtMin(evalSummary.orsEstimatedDurationS)} · {fmt(evalSummary.comparison.totalDurationH * 60, 1)} min →{" "}
                        {fmt(evalSummary.optimum.totalDurationH * 60, 1)} min
                      </dd>
                    </div>
                    <div>
                      <dt>Consumo em movimento (viagem original → otimizada)</dt>
                      <dd>
                        {fmt(evalSummary.comparison.movingQuantity)} → {fmt(evalSummary.optimum.movingQuantity)}{" "}
                        {evalSummary.unit}
                      </dd>
                    </div>
                    <div>
                      <dt>Consumo parado ({evalSummary.stops.length} parada(s))</dt>
                      <dd>
                        {fmt(evalSummary.optimum.stopQuantity)} {evalSummary.unit} (c = {fmt(evalSummary.basalRateC)}{" "}
                        {evalSummary.kind === "combustion" ? "L/h" : "kW"})
                      </dd>
                    </div>
                    {evalSummary.kind === "electric" && evalSummary.optimum.totalGridKwh !== null && (
                      <div>
                        <dt>Energia da rede (com η de recarga)</dt>
                        <dd>
                          {fmt(evalSummary.comparison.totalGridKwh ?? 0)} → {fmt(evalSummary.optimum.totalGridKwh)} kWh
                        </dd>
                      </div>
                    )}
                    <div>
                      <dt>Economia total (absoluta e %)</dt>
                      <dd>
                        {fmt(evalSummary.savings.absoluteQuantity)} {evalSummary.unit} (
                        {evalSummary.savings.percentQuantity === null
                          ? "Indisponível"
                          : `${fmt(evalSummary.savings.percentQuantity)}%`}
                        ) · R$ {fmt(evalSummary.savings.absoluteCost)}
                      </dd>
                    </div>
                  </dl>
                  <div className="nav-planner__actions">
                    <AxisButton onClick={studyRepresentativeSegmentInLab}>
                      Entender os cálculos no laboratório
                    </AxisButton>
                    <AxisButton variant="secondary" onClick={() => setActiveTab("segments")}>
                      Escolher trecho ({evalSummary.segments.length})
                    </AxisButton>
                  </div>
                  <details className="nav-planner__details-box">
                    <summary>Hipóteses e limites do cálculo</summary>
                    <ul className="nav-planner__hypotheses">
                      {evalSummary.assumptions.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </details>
                </div>
              )}
            </div>
          )}

          {activeTab === "segments" && (
            <div className="nav-planner__section">
              {evalSummary ? (
                <>
                  <p className="nav-planner__note">
                    Reconciliação geométrica: resumo ORS {fmt(evalSummary.distanceKm, 3)} km vs polilinha{" "}
                    {fmt(evalSummary.geometryDistanceKm, 3)} km (diferença {fmt(evalSummary.reconciliationDeltaM, 1)} m).
                  </p>
                  <div className="nav-planner__segment-list">
                    {evalSummary.segments.map((seg) => (
                      <article key={seg.index} className="nav-planner__segment-card">
                        <div className="nav-planner__segment-head">
                          <strong>
                            Trecho {seg.index + 1} · {seg.roadName}
                          </strong>
                          <span>{seg.waytypeLabel}</span>
                        </div>
                        <dl>
                          <div>
                            <dt>Distância</dt>
                            <dd>{fmt(seg.distanceKm, 3)} km</dd>
                          </div>
                          <div>
                            <dt>Faixa simulada / original</dt>
                            <dd>
                              {seg.band.minKmh}–{seg.band.maxKmh} ({seg.band.comparisonKmh} km/h)
                            </dd>
                          </div>
                          <div>
                            <dt>Velocidade ótima</dt>
                            <dd>
                              {fmt(seg.optimum.speedKmh)} km/h {seg.optimumAtBoundary ? "(fronteira)" : "(crítico)"}
                            </dd>
                          </div>
                          <div>
                            <dt>Consumo (original → ótimo)</dt>
                            <dd>
                              {fmt(seg.comparison.quantity, 3)} → {fmt(seg.optimum.quantity, 3)} {evalSummary.unit}
                            </dd>
                          </div>
                        </dl>
                        <AxisButton variant="secondary" size="small" onClick={() => studySegmentInLab(seg)}>
                          Estudar trecho no laboratório
                        </AxisButton>
                      </article>
                    ))}
                  </div>
                </>
              ) : (
                <p className="nav-planner__note">Consulte uma rota ou carregue um trajeto salvo para visualizar os trechos.</p>
              )}
            </div>
          )}

          {activeTab === "stops" && (
            <div className="nav-planner__section">
              {resolvedRoute?.signalsNote && <p className="nav-planner__note" role="status">{resolvedRoute.signalsNote}</p>}
              {evalSummary ? (
                <>
                  <h3>Eventos de parada ({evalSummary.stops.length})</h3>
                  {evalSummary.stops.length === 0 ? (
                    <p className="nav-planner__note">Nenhuma parada associada a este cenário.</p>
                  ) : (
                    <ul className="nav-planner__stop-list">
                      {evalSummary.stops.map((stop) => (
                        <li key={stop.id}>
                          <div>
                            <strong>{stop.label}</strong>
                            <small>
                              km {fmt(stop.atDistanceM / 1000, 2)} · espera {stop.waitS} s · consumo{" "}
                              {fmt(stop.consumedQuantity, 4)} {evalSummary.unit}
                            </small>
                          </div>
                          <AxisBadge
                            tone={stop.kind === "osm-traffic-signal" ? "warning" : "neutral"}
                            showDot={false}
                          >
                            {stop.kind === "osm-traffic-signal" ? "OSM" : "Simulada"}
                          </AxisBadge>
                        </li>
                      ))}
                    </ul>
                  )}
                  <h3>Instruções viárias ORS</h3>
                  <ol className="nav-planner__steps">
                    {currentAlt?.route.segments
                      .flatMap((s) => s.steps)
                      .map((step, i) => (
                        <li key={i}>
                          <span>{step.instruction}</span>
                          <small>
                            {step.distanceM >= 1000
                              ? `${fmt(step.distanceM / 1000)} km`
                              : `${fmt(step.distanceM, 0)} m`}
                          </small>
                        </li>
                      ))}
                  </ol>
                </>
              ) : (
                <p className="nav-planner__note">Consulte uma rota para inspecionar paradas e instruções.</p>
              )}
            </div>
          )}

          {activeTab === "explore" && (
            <div className="nav-planner__section">
              {currentAlt ? (
                <>
                  <h3>Explorar trajeto em 3D</h3>
                  <p className="nav-planner__note">
                    Inspeção espacial do {activeVehicle.title} sobre a geometria da rota. Esta prévia visual não
                    representa escala real de tempo nem simulação física sincronizada.
                  </p>
                  <div className="nav-planner__row">
                    <AxisButton variant="secondary" size="small" onClick={() => goToPosition(0)}>
                      Início
                    </AxisButton>
                    <AxisButton variant="secondary" size="small" onClick={() => goToPosition(0.5)}>
                      Meio
                    </AxisButton>
                    <AxisButton variant="secondary" size="small" onClick={() => goToPosition(1)}>
                      Fim
                    </AxisButton>
                    <AxisButton variant="secondary" size="small" onClick={overviewRoute}>
                      Visão geral
                    </AxisButton>
                  </div>
                  <div className="nav-planner__row">
                    <AxisButton
                      variant="secondary"
                      size="small"
                      onClick={() => {
                        if (progress >= 1) setProgress(0);
                        setPlaying((p) => !p);
                      }}
                    >
                      {playing ? "Pausar prévia" : "Percorrer prévia visual"}
                    </AxisButton>
                    <AxisButton
                      variant="secondary"
                      size="small"
                      onClick={() => {
                        const next = !closeZoom;
                        setCloseZoom(next);
                        goToPosition(progress, next ? 20.5 : 19.2);
                      }}
                    >
                      {closeZoom ? "Afastar câmera" : "Aproximar veículo"}
                    </AxisButton>
                  </div>
                  <label>
                    Posição no traçado · {fmt(progress * 100, 0)}%
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={Math.round(progress * 100)}
                      onChange={(e) => goToPosition(Number(e.target.value) / 100)}
                    />
                  </label>
                  <div className="nav-planner__group">
                    <h3>Plano da viagem</h3>
                    <p className="nav-planner__note">
                      Registra esta rota, velocidades por trecho, paradas, consumo e custo como viagem confirmada na sessão.
                    </p>
                    <AxisButton disabled={hasPendingEndpointChange || routeLoading || resolvedRoute?.signalsStatus !== "complete"} onClick={confirmTripPlanAction}>
                      Confirmar plano da viagem
                    </AxisButton>
                    {resolvedRoute?.signalsStatus === "loading" && (
                      <p className="nav-planner__note" role="status">Carregando semáforos e consolidando paradas. A confirmação ficará disponível quando os resultados estiverem completos.</p>
                    )}
                    {hasPendingEndpointChange && (
                      <p className="nav-planner__error" role="status">
                        Origem ou destino alterados. Consulte a nova rota antes de confirmar o plano da viagem.
                      </p>
                    )}
                    {planNotice && (
                      <p className="nav-planner__notice" role="status">
                        {planNotice}
                      </p>
                    )}
                    {shared.confirmedTripPlan && (
                      <p className="nav-planner__note">
                        Último plano confirmado: {shared.confirmedTripPlan.origin.label} →{" "}
                        {shared.confirmedTripPlan.destination.label} · {shared.confirmedTripPlan.vehicle.title} ·{" "}
                        {fmt(shared.confirmedTripPlan.geometry.orsSummaryDistanceM / 1000)} km.
                      </p>
                    )}
                  </div>
                </>
              ) : (
                <p className="nav-planner__note">Consulte uma rota para posicionar o veículo e confirmar o plano da viagem.</p>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
