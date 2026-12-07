"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Map as MapLibreMap, CustomLayerInterface } from "maplibre-gl";
import {
  AmbientLight,
  BufferGeometry,
  Camera,
  DirectionalLight,
  Group,
  HemisphereLight,
  Material,
  Matrix4,
  Mesh,
  Object3D,
  PMREMGenerator,
  Quaternion,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { AxisButton, useAxisTheme } from "@/components/axis";
import { countGltfInventory, inspectAsset, wheelNames } from "@/lib/asset";
import type { WheelName } from "@/lib/asset";
import { evaluateStudy } from "@/lib/math-study";
import { MARKET_PRICES } from "@/lib/scientific-market-data";
import { NAVIGATION_POINTS, haversineMeters, routeCumulativeMeters, routePosition } from "@/lib/navigation-poc";
import type { Coordinate, NavigationResponse, NavigationRoute } from "@/lib/navigation-poc";
import { POLO_HIGHLINE_2025 } from "@/lib/vehicle-catalog";

type MaplibreModule = typeof import("maplibre-gl");
type VehiclePose = { coordinate: Coordinate; bearingDeg: number; distanceM: number };
type VehicleLayer = {
  layer: CustomLayerInterface;
  setPose: (pose: VehiclePose | null) => void;
};

const Z_AXIS = new Vector3(0, 0, 1);
const WHEEL_QUAT = new Quaternion();
const format = (value: number, digits = 2) =>
  new Intl.NumberFormat("pt-BR", { maximumFractionDigits: digits }).format(value);

function disposeObject3D(root: Object3D) {
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    if (node.geometry instanceof BufferGeometry) node.geometry.dispose();
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      if (material instanceof Material) material.dispose();
    }
  });
}

function createVehicleLayer(
  maplibre: MaplibreModule,
  onReady: (contractOk: boolean) => void,
  onError: () => void,
): VehicleLayer {
  const scene = new Scene();
  scene.add(new HemisphereLight(0xffffff, 0x6a7479, 0.9));
  scene.add(new AmbientLight(0xffffff, 0.35));
  const keyLight = new DirectionalLight(0xffffff, 2.2);
  keyLight.position.set(8, -12, 18);
  scene.add(keyLight);
  const fillLight = new DirectionalLight(0xffffff, 1.1);
  fillLight.position.set(-10, 10, 10);
  scene.add(fillLight);

  const camera = new Camera();
  let renderer: WebGLRenderer | null = null;
  let model: Group | null = null;
  let pivots: Record<WheelName, { pivot: Object3D; original: Quaternion }> | null = null;
  let envDispose: (() => void) | null = null;
  let active = true;
  let pose: VehiclePose | null = null;
  let map: MapLibreMap | null = null;

  const layer: CustomLayerInterface = {
    id: "poc-polo",
    type: "custom",
    renderingMode: "3d",
    onAdd(addedMap, gl) {
      map = addedMap;
      renderer = new WebGLRenderer({ canvas: addedMap.getCanvas(), context: gl, antialias: true });
      renderer.autoClear = false;
      const pmrem = new PMREMGenerator(renderer);
      const room = new RoomEnvironment();
      const env = pmrem.fromScene(room);
      scene.environment = env.texture;
      renderer.resetState();
      envDispose = () => {
        scene.environment = null;
        env.dispose();
        room.dispose();
        pmrem.dispose();
      };

      new GLTFLoader().load(
        POLO_HIGHLINE_2025.asset.url,
        (gltf) => {
          if (!active) {
            disposeObject3D(gltf.scene);
            return;
          }
          const loaded = gltf.scene;
          const metrics = inspectAsset(loaded, countGltfInventory(gltf.parser.json));
          const contractOk = POLO_HIGHLINE_2025.asset.validate(metrics);
          loaded.traverse((node) => {
            if (node instanceof Mesh) node.frustumCulled = false;
          });
          pivots = Object.fromEntries(
            wheelNames.map((name) => {
              const pivot = loaded.getObjectByName(name);
              if (!pivot) throw new Error(`Pivô ausente: ${name}`);
              return [name, { pivot, original: pivot.quaternion.clone() }];
            }),
          ) as Record<WheelName, { pivot: Object3D; original: Quaternion }>;
          model = loaded;
          scene.add(loaded);
          onReady(contractOk);
          map?.triggerRepaint();
        },
        undefined,
        () => {
          if (active) onError();
        },
      );
    },
    render(_gl, options) {
      if (!renderer || !model || !pose) return;
      if (pivots) {
        const angle = -pose.distanceM / POLO_HIGHLINE_2025.asset.radiusM;
        for (const name of wheelNames) {
          const { pivot, original } = pivots[name];
          pivot.quaternion.copy(original).multiply(WHEEL_QUAT.setFromAxisAngle(Z_AXIS, angle));
        }
        model.updateMatrixWorld(true);
      }
      const position = maplibre.MercatorCoordinate.fromLngLat(
        { lng: pose.coordinate[0], lat: pose.coordinate[1] },
        0,
      );
      const scale = position.meterInMercatorCoordinateUnits();
      const localToMap = new Matrix4()
        .makeTranslation(position.x, position.y, position.z)
        .multiply(new Matrix4().makeRotationZ(((pose.bearingDeg - 90) * Math.PI) / 180))
        .multiply(new Matrix4().makeScale(scale, -scale, scale))
        .multiply(new Matrix4().makeRotationX(Math.PI / 2));
      camera.projectionMatrix.fromArray(options.defaultProjectionData.mainMatrix).multiply(localToMap);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      renderer.resetState();
      renderer.render(scene, camera);
      renderer.resetState();
    },
    onRemove() {
      active = false;
      if (model) {
        scene.remove(model);
        disposeObject3D(model);
        model = null;
      }
      pivots = null;
      envDispose?.();
      envDispose = null;
      renderer?.dispose();
      renderer = null;
      map = null;
    },
  };

  return {
    layer,
    setPose(next) {
      pose = next;
      map?.triggerRepaint();
    },
  };
}

function responseRoutes(value: unknown): NavigationRoute[] {
  if (!value || typeof value !== "object" || !("routes" in value) || !Array.isArray(value.routes))
    throw new Error("Resposta local de rota inválida.");
  const routes: unknown[] = value.routes;
  if (
    !routes.length ||
    !routes.every(
      (route) =>
        route &&
        typeof route === "object" &&
        "coordinates" in route &&
        Array.isArray(route.coordinates) &&
        route.coordinates.length >= 2 &&
        "distanceM" in route &&
        typeof route.distanceM === "number" &&
        Number.isFinite(route.distanceM) &&
        route.distanceM > 0 &&
        "durationS" in route &&
        typeof route.durationS === "number" &&
        Number.isFinite(route.durationS),
    )
  )
    throw new Error("Resposta local de rota incompleta.");
  return (value as NavigationResponse).routes;
}

export function NavigationPoc() {
  const { resolvedTheme } = useAxisTheme();
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const layerRef = useRef<VehicleLayer | null>(null);
  const [map, setMap] = useState<MapLibreMap | null>(null);
  const [maplibre, setMaplibre] = useState<MaplibreModule | null>(null);
  const [mapStatus, setMapStatus] = useState("Inicializando mapa…");
  const [vehicleStatus, setVehicleStatus] = useState("Carregando GLB do Polo…");
  const [routeStatus, setRouteStatus] = useState("Aguardando consulta ao ORS");
  const [routeLatencyMs, setRouteLatencyMs] = useState<number | null>(null);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [routes, setRoutes] = useState<NavigationRoute[]>([]);
  const [selected, setSelected] = useState(0);
  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [closeZoom, setCloseZoom] = useState(false);

  const route = routes[selected] ?? null;
  const cumulative = useMemo(() => (route ? routeCumulativeMeters(route.coordinates) : null), [route]);
  const source = POLO_HIGHLINE_2025.scientificProfile.sources[0];
  const study = useMemo(
    () =>
      route
        ? evaluateStudy({
            profileId: POLO_HIGHLINE_2025.id,
            source,
            distanceKm: route.distanceM / 1000,
            referenceKmh: 50,
            minKmh: 20,
            maxKmh: 100,
            price: MARKET_PRICES[source].value,
          })
        : null,
    [route, source],
  );
  const snapDistances = useMemo(() => {
    if (!route) return null;
    const start = route.coordinates[0];
    const end = route.coordinates[route.coordinates.length - 1];
    return {
      originM: haversineMeters(NAVIGATION_POINTS.origin.coordinates, start),
      destinationM: haversineMeters(NAVIGATION_POINTS.destination.coordinates, end),
    };
  }, [route]);
  const allSteps = useMemo(
    () => (route ? route.segments.flatMap((segment) => segment.steps) : []),
    [route],
  );

  useEffect(() => {
    let cancelled = false;
    let current: MapLibreMap | null = null;
    setMapStatus("Inicializando mapa…");
    setVehicleStatus("Carregando GLB do Polo…");
    void import("maplibre-gl")
      .then((library) => {
        if (cancelled || !container.current) return;
        if (!document.createElement("canvas").getContext("webgl2")) {
          setMapStatus("WebGL2 indisponível neste navegador.");
          return;
        }
        library.setWorkerUrl("/maplibre-gl-worker.mjs");
        setMaplibre(library);
        current = new library.Map({
          container: container.current,
          center: [-38.432, -12.957],
          zoom: 12.5,
          pitch: 48,
          bearing: -18,
          maxPitch: 75,
          style: `https://tiles.openfreemap.org/styles/${resolvedTheme === "dark" ? "dark" : "liberty"}`,
          canvasContextAttributes: { antialias: true },
        });
        mapRef.current = current;
        current.addControl(new library.NavigationControl({ visualizePitch: true }), "top-right");
        current.on("load", () => {
          if (cancelled || !current) return;
          if (!current.getLayer("building-3d") && current.getSource("openmaptiles")) {
            current.addLayer({
              id: "poc-buildings-3d",
              type: "fill-extrusion",
              source: "openmaptiles",
              "source-layer": "building",
              minzoom: 14,
              filter: ["!=", ["get", "hide_3d"], true],
              paint: {
                "fill-extrusion-color": resolvedTheme === "dark" ? "#586879" : "#b6c6d1",
                "fill-extrusion-opacity": 0.68,
                "fill-extrusion-height": ["coalesce", ["get", "render_height"], 0],
                "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
              },
            });
          }
          const vehicleLayer = createVehicleLayer(
            library,
            (contractOk) =>
              setVehicleStatus(contractOk ? "GLB do Polo validado" : "GLB carregado com divergência de contrato"),
            () => setVehicleStatus("Falha ao carregar o GLB do Polo"),
          );
          layerRef.current = vehicleLayer;
          current.addLayer(vehicleLayer.layer);
          setMapStatus("Estilo carregado; carregando tiles…");
          current.once("idle", () => {
            if (!cancelled) setMapStatus("Mapa vetorial carregado");
          });
          setMap(current);
        });
        current.on("error", (event) => {
          if (!cancelled) setMapStatus(`Falha de recurso cartográfico: ${event.error?.message ?? "desconhecida"}`);
        });
      })
      .catch(() => {
        if (!cancelled) setMapStatus("Falha ao inicializar MapLibre.");
      });
    return () => {
      cancelled = true;
      layerRef.current = null;
      setMap(null);
      current?.remove();
      mapRef.current = null;
    };
  }, [resolvedTheme]);

  useEffect(() => {
    if (!map || !maplibre || !route) return;
    const beforeId = map.getLayer("poc-polo") ? "poc-polo" : undefined;
    const routeFeature = {
      type: "Feature" as const,
      properties: {},
      geometry: {
        type: "LineString" as const,
        coordinates: route.coordinates.map(([lon, lat]) => [lon, lat]),
      },
    };
    const endpointsData = {
      type: "FeatureCollection" as const,
      features: [
        {
          type: "Feature" as const,
          properties: { kind: "origin" },
          geometry: { type: "Point" as const, coordinates: [route.coordinates[0][0], route.coordinates[0][1]] },
        },
        {
          type: "Feature" as const,
          properties: { kind: "destination" },
          geometry: {
            type: "Point" as const,
            coordinates: [
              route.coordinates[route.coordinates.length - 1][0],
              route.coordinates[route.coordinates.length - 1][1],
            ],
          },
        },
      ],
    };

    map.addSource("poc-route", { type: "geojson", data: routeFeature });
    map.addSource("poc-endpoints", { type: "geojson", data: endpointsData });
    map.addLayer(
      {
        id: "poc-route-halo",
        type: "line",
        source: "poc-route",
        paint: { "line-color": "#ffffff", "line-width": 9, "line-opacity": 0.9 },
      },
      beforeId,
    );
    map.addLayer(
      {
        id: "poc-route-line",
        type: "line",
        source: "poc-route",
        paint: { "line-color": "#08766b", "line-width": 5 },
      },
      beforeId,
    );
    map.addLayer(
      {
        id: "poc-endpoints-circle",
        type: "circle",
        source: "poc-endpoints",
        paint: {
          "circle-radius": 5,
          "circle-opacity": 0.85,
          "circle-color": ["match", ["get", "kind"], "origin", "#08766b", "#b91c1c"],
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 2,
        },
      },
      beforeId,
    );

    const bounds = route.coordinates.reduce(
      (box, [lon, lat]) => box.extend([lon, lat]),
      new maplibre.LngLatBounds(
        [route.coordinates[0][0], route.coordinates[0][1]],
        [route.coordinates[0][0], route.coordinates[0][1]],
      ),
    );
    map.fitBounds(bounds, { padding: 65, maxZoom: 15, duration: 0 });

    return () => {
      layerRef.current?.setPose(null);
      for (const id of ["poc-endpoints-circle", "poc-route-line", "poc-route-halo"]) {
        if (map.getLayer(id)) map.removeLayer(id);
      }
      if (map.getSource("poc-endpoints")) map.removeSource("poc-endpoints");
      if (map.getSource("poc-route")) map.removeSource("poc-route");
    };
  }, [map, maplibre, route]);

  useEffect(() => {
    if (!route || !cumulative) {
      layerRef.current?.setPose(null);
      return;
    }
    const pose = routePosition(route.coordinates, cumulative, progress);
    layerRef.current?.setPose(pose);
  }, [route, cumulative, progress, map]);

  useEffect(() => {
    if (!playing || !route || !cumulative) return;
    let frame = 0;
    let previous = performance.now();
    let lastCommit = previous;
    let fraction = progress;
    const zoom = closeZoom ? 20.5 : 19.2;
    const tick = (now: number) => {
      const elapsed = Math.min((now - previous) / 1000, 0.1);
      previous = now;
      fraction = Math.min(1, fraction + elapsed / 24);
      const pose = routePosition(route.coordinates, cumulative, fraction);
      layerRef.current?.setPose(pose);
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
  }, [playing, route, cumulative, closeZoom]);

  async function requestRoute() {
    if (loadingRoute) return;
    setLoadingRoute(true);
    setRouteStatus("Consultando ORS…");
    setRouteLatencyMs(null);
    setPlaying(false);
    const startedAt = performance.now();
    try {
      const response = await fetch("/api/navigation-poc", { cache: "no-store" });
      const payload: unknown = await response.json();
      if (!response.ok) {
        const message =
          payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
            ? payload.error
            : "ORS indisponível.";
        throw new Error(message);
      }
      const next = responseRoutes(payload);
      setRouteLatencyMs(Math.round(performance.now() - startedAt));
      setRoutes(next);
      setSelected(0);
      setProgress(0);
      setRouteStatus(`${next.length} trajeto(s) recebido(s) do ORS`);
    } catch (cause) {
      setRoutes([]);
      setRouteStatus(cause instanceof Error ? cause.message : "Falha ao consultar o ORS.");
    } finally {
      setLoadingRoute(false);
    }
  }

  function goTo(fraction: number, zoomOverride?: number) {
    if (!route || !cumulative) return;
    setPlaying(false);
    setProgress(fraction);
    const pose = routePosition(route.coordinates, cumulative, fraction);
    const targetZoom = zoomOverride ?? (closeZoom ? 20.5 : 19.2);
    mapRef.current?.easeTo({
      center: [pose.coordinate[0], pose.coordinate[1]],
      zoom: targetZoom,
      pitch: 62,
      bearing: pose.bearingDeg - 25,
      duration: 650,
    });
  }

  function overviewRoute() {
    if (!mapRef.current || !maplibre || !route) return;
    setPlaying(false);
    const bounds = route.coordinates.reduce(
      (box, [lon, lat]) => box.extend([lon, lat]),
      new maplibre.LngLatBounds(
        [route.coordinates[0][0], route.coordinates[0][1]],
        [route.coordinates[0][0], route.coordinates[0][1]],
      ),
    );
    mapRef.current.fitBounds(bounds, { padding: 65, maxZoom: 15, duration: 500 });
  }

  return (
    <div className="navigation-poc">
      <header className="navigation-poc__header">
        <div>
          <span className="navigation-poc__eyebrow">M05.POC · EXPERIMENTO</span>
          <h1>Navegação real em Salvador</h1>
          <p>
            Unijorge · Campus Paralela → Salvador Shopping. Geografia OpenStreetMap, rotas ORS e modelo próprio
            inspirado no Polo.
          </p>
        </div>
        <AxisButton disabled={loadingRoute} onClick={() => void requestRoute()}>
          Consultar rota real
        </AxisButton>
      </header>
      <div className="navigation-poc__grid">
        <section className="navigation-poc__map-panel" aria-label="Mapa experimental de Salvador">
          <div
            ref={container}
            className="navigation-poc__map"
            role="img"
            aria-label="Mapa interativo de Salvador com rota e veículo quando disponíveis"
          />
          <div className="navigation-poc__map-status" role="status">
            {mapStatus} · {vehicleStatus}
          </div>
        </section>
        <aside className="navigation-poc__details">
          <section className="navigation-poc__card">
            <span className="navigation-poc__eyebrow">ROTA / DADOS DO PROVEDOR</span>
            <h2>Trajeto viário</h2>
            <p>
              {NAVIGATION_POINTS.origin.label}
              <br />→ {NAVIGATION_POINTS.destination.label}
            </p>
            <p role="status">
              {routeStatus}
              {routeLatencyMs !== null ? ` (${routeLatencyMs} ms)` : ""}
            </p>
            {route && (
              <>
                <label>
                  Alternativa
                  <select
                    value={selected}
                    onChange={(event) => {
                      setSelected(Number(event.target.value));
                      setProgress(0);
                      setPlaying(false);
                    }}
                  >
                    {routes.map((item, index) => (
                      <option key={index} value={index}>
                        Rota {index + 1} · {format(item.distanceM / 1000)} km
                      </option>
                    ))}
                  </select>
                </label>
                <dl className="navigation-poc__metrics">
                  <div>
                    <dt>Distância ORS</dt>
                    <dd>{format(route.distanceM / 1000)} km</dd>
                  </div>
                  <div>
                    <dt>Duração ORS</dt>
                    <dd>{format(route.durationS / 60, 1)} min</dd>
                  </div>
                  <div>
                    <dt>Segmentos</dt>
                    <dd>{route.segments.length}</dd>
                  </div>
                  <div>
                    <dt>Instruções</dt>
                    <dd>{allSteps.length}</dd>
                  </div>
                  {snapDistances && (
                    <>
                      <div>
                        <dt>Snap origem (via)</dt>
                        <dd>{format(snapDistances.originM, 0)} m</dd>
                      </div>
                      <div>
                        <dt>Snap destino (via)</dt>
                        <dd>{format(snapDistances.destinationM, 0)} m</dd>
                      </div>
                    </>
                  )}
                </dl>
                <div className="navigation-poc__controls">
                  <AxisButton variant="secondary" onClick={() => goTo(0)}>
                    Início
                  </AxisButton>
                  <AxisButton variant="secondary" onClick={() => goTo(0.5)}>
                    Meio
                  </AxisButton>
                  <AxisButton variant="secondary" onClick={() => goTo(1)}>
                    Fim
                  </AxisButton>
                  <AxisButton variant="secondary" onClick={overviewRoute}>
                    Visão geral
                  </AxisButton>
                </div>
                <div className="navigation-poc__controls navigation-poc__controls--spaced">
                  <AxisButton
                    variant="secondary"
                    onClick={() => {
                      if (progress >= 1) setProgress(0);
                      setPlaying(!playing);
                    }}
                  >
                    {playing ? "Pausar veículo" : "Percorrer rota"}
                  </AxisButton>
                  <AxisButton
                    variant="secondary"
                    onClick={() => {
                      const next = !closeZoom;
                      setCloseZoom(next);
                      goTo(progress, next ? 20.5 : 19.2);
                    }}
                  >
                    {closeZoom ? "Afastar câmera" : "Aproximar veículo"}
                  </AxisButton>
                </div>
                <label>
                  Posição no percurso · {format(progress * 100, 0)}%
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={Math.round(progress * 100)}
                    onChange={(event) => goTo(Number(event.target.value) / 100)}
                  />
                </label>
                <p className="navigation-poc__note">
                  O GLB percorre a geometria GeoJSON. A animação comprime o trajeto para 24 s; não representa o tempo de
                  viagem.
                </p>
                {allSteps.length > 0 && (
                  <details className="navigation-poc__steps">
                    <summary>Instruções ORS ({allSteps.length})</summary>
                    <ol>
                      {allSteps.map((step, index) => (
                        <li key={index}>
                          <span>{step.instruction}</span>
                          <small>
                            {step.distanceM >= 1000
                              ? `${format(step.distanceM / 1000)} km`
                              : `${format(step.distanceM, 0)} m`}{" "}
                            · {format(step.durationS / 60, 1)} min
                          </small>
                        </li>
                      ))}
                    </ol>
                  </details>
                )}
              </>
            )}
          </section>
          <section className="navigation-poc__card">
            <span className="navigation-poc__eyebrow">MOTOR MATEMÁTICO EXISTENTE</span>
            <h2>Comparação energética</h2>
            {study && route ? (
              <>
                <dl className="navigation-poc__metrics">
                  <div>
                    <dt>Distância total</dt>
                    <dd>{format(study.distanceKm)} km</dd>
                  </div>
                  <div>
                    <dt>Velocidade comparação</dt>
                    <dd>{format(study.reference.speedKmh, 0)} km/h</dd>
                  </div>
                  <div>
                    <dt>Faixa analisada</dt>
                    <dd>
                      {study.interval.minKmh}–{study.interval.maxKmh} km/h
                    </dd>
                  </div>
                  <div>
                    <dt>Ótima por derivadas</dt>
                    <dd>{format(study.minimum.speedKmh)} km/h</dd>
                  </div>
                  <div>
                    <dt>Consumo (50 km/h)</dt>
                    <dd>
                      {format(study.reference.totalQuantity)} {study.unit}
                    </dd>
                  </div>
                  <div>
                    <dt>Consumo ótimo</dt>
                    <dd>
                      {format(study.minimum.totalQuantity)} {study.unit}
                    </dd>
                  </div>
                  <div>
                    <dt>Economia energética</dt>
                    <dd>
                      {format(study.savings.absolute)} {study.unit} (
                      {study.savings.percent === null ? "—" : `${format(study.savings.percent)}%`})
                    </dd>
                  </div>
                  <div>
                    <dt>Custo (comparação → ótimo)</dt>
                    <dd>
                      R$ {format(study.reference.cost)} → R$ {format(study.minimum.cost)}
                    </dd>
                  </div>
                  <div>
                    <dt>Duração ORS (provedor)</dt>
                    <dd>{format(route.durationS / 60, 1)} min</dd>
                  </div>
                  <div>
                    <dt>Tempo SmartTrip (v ótima)</dt>
                    <dd>{format(study.minimum.durationH * 60, 1)} min</dd>
                  </div>
                </dl>
                <p className="navigation-poc__note">
                  Diferença de tempo: o ORS estima {format(route.durationS / 60, 1)} min pela velocidade viária dos
                  trechos; o SmartTrip calcula {format(study.minimum.durationH * 60, 1)} min à velocidade ótima (e{" "}
                  {format(study.reference.durationH * 60, 1)} min a 50 km/h) sob hipótese explícita de velocidade
                  uniforme em toda a distância, sem trânsito urbano, paradas ou calibração real.
                </p>
              </>
            ) : (
              <p>Disponível após receber uma distância viária real do ORS.</p>
            )}
          </section>
        </aside>
      </div>
      <p className="navigation-poc__footer">
        Mapa: © OpenStreetMap contributors · © OpenMapTiles · OpenFreeMap. Rotas:{" "}
        <a href="https://openrouteservice.org/" target="_blank" rel="noreferrer">
          © openrouteservice / HeiGIT
        </a>
        , quando disponíveis. Extrusões representam alturas disponíveis nos dados vetoriais, não uma reprodução
        fotográfica.
      </p>
    </div>
  );
}
