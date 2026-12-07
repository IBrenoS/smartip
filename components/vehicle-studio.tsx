"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrthographicCamera, PerspectiveCamera, Vector3 } from "three";
import type { Object3D } from "three";
import { AxisButton, AxisCameraToolbar, AxisScientificViewport, AxisSurface, useAxisTheme } from "@/components/axis";
import { useSharedScenario } from "@/components/scenario-provider";
import type { AssetMetrics } from "@/lib/asset";
import { VEHICLES } from "@/lib/vehicle-catalog";
import type { VehicleRecord } from "@/lib/vehicle-catalog";
import { MARKET_PRICES } from "@/lib/scientific-market-data";
import { viewLabels } from "@/lib/studio-types";
import type { ViewName } from "@/lib/studio-types";
import { CameraRig } from "./camera-rig";
import { StudioEnvironment } from "./environment";
import { ModelErrorBoundary } from "./model-error-boundary";
import { Vehicle } from "./vehicle";
import "./vehicle-studio.css";

type LoadState = {
  status: "loading" | "ready" | "error" | "incompatible";
  metrics: AssetMetrics | null;
  error?: string;
};
const emptyLoad: LoadState = { status: "loading", metrics: null };
const cameraItems = [
  { id: "threeQuarter", label: "Orbital" },
  { id: "front", label: "Frontal" },
  { id: "side", label: "Lateral" },
  { id: "top", label: "Superior" },
] as const;

function formatMetric(value: number, digits: number, unit = "") {
  return `${value.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits })}${unit ? ` ${unit}` : ""}`;
}

function SpecificationRow({ label, value }: { label: string; value: string }) {
  return <div className="vehicle-studio__spec-row"><dt>{label}</dt><dd>{value}</dd></div>;
}

function Catalog({ activeId, onSelect }: { activeId: string; onSelect: (vehicle: VehicleRecord) => void }) {
  const availableCount = VEHICLES.filter((v) => v.availability === "available").length;
  const unavailableCount = VEHICLES.length - availableCount;
  return (
    <section className="vehicle-studio__catalog" aria-labelledby="vehicle-catalog-title">
      <div className="vehicle-studio__catalog-head">
        <h2 id="vehicle-catalog-title" className="axis-text-heading-3">Catálogo de veículos</h2>
        <span className="axis-text-caption">{availableCount} modelos 3D homologados · {unavailableCount} perfis sem GLB</span>
      </div>
      <div className="vehicle-studio__catalog-grid">
        {VEHICLES.map((item) => {
          const isAvailable = item.availability === "available" && Boolean(item.asset);
          const isSelected = activeId === item.id;
          return (
            <AxisSurface
              as="article"
              key={item.id}
              padding="sm"
              className={`vehicle-studio__catalog-item ${isSelected ? "vehicle-studio__catalog-item--selected" : ""}`}
            >
              <div className="vehicle-studio__catalog-visual" aria-hidden="true">
                {isAvailable ? "GLB HOMOLOGADO" : "3D INDISPONÍVEL"}
              </div>
              <h3 className="axis-text-label">{item.title}</h3>
              <p className="axis-text-caption">
                {isAvailable
                  ? `${item.scientificProfile.powertrain} · ${item.scientificProfile.sources.map((s) => MARKET_PRICES[s].label.split(" ")[0]).join(" / ")}`
                  : "Sem modelo 3D homologado · disponível na matemática"}
              </p>
              {isAvailable ? (
                <AxisButton
                  size="small"
                  variant="ghost"
                  aria-current={isSelected ? "true" : undefined}
                  onClick={() => onSelect(item)}
                >
                  {isSelected ? "Selecionado" : "Selecionar"}
                </AxisButton>
              ) : (
                <Link href="/mathematics" className="axis-button axis-button--ghost axis-button--small">
                  Ver na matemática
                </Link>
              )}
            </AxisSurface>
          );
        })}
      </div>
    </section>
  );
}

export function VehicleStudio() {
  const { vehicle, vehicleId, selectVehicle, loadedUrl, motion } = useSharedScenario();
  const { resolvedTheme } = useAxisTheme();
  const [load, setLoad] = useState<LoadState>(emptyLoad);
  const [scene, setScene] = useState<Object3D | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState<ViewName>("threeQuarter");
  const [reset, setReset] = useState(0);
  const [camera, setCamera] = useState<{
    camera: PerspectiveCamera | OrthographicCamera;
    controls: { target: Vector3; update: () => void } | null;
    invalidate: () => void;
  } | null>(null);

  const activeUrlRef = useRef(loadedUrl);
  activeUrlRef.current = loadedUrl;

  useEffect(() => {
    setScene(null);
    setLoad(emptyLoad);
    setView("threeQuarter");
  }, [loadedUrl, vehicle.id]);

  const onReady = useCallback(
    (reportedUrl: string, nextScene: Object3D, metrics: AssetMetrics) => {
      if (reportedUrl !== activeUrlRef.current) return;
      const compatible = reportedUrl === vehicle.asset.url && vehicle.asset.validate(metrics);
      setLoad({ status: compatible ? "ready" : "incompatible", metrics });
      setScene(nextScene);
    },
    [vehicle.asset],
  );

  const onModelError = useCallback((reportedUrl: string, error: Error) => {
    if (reportedUrl !== activeUrlRef.current) return;
    setScene(null);
    setLoad({ status: "error", metrics: null, error: error.message });
  }, []);

  const onCamera = useCallback(
    (
      nextCamera: PerspectiveCamera | OrthographicCamera,
      controls: { target: Vector3; update: () => void } | null,
      invalidate: () => void,
    ) => {
      setCamera((current) =>
        current?.camera === nextCamera && current.controls === controls ? current : { camera: nextCamera, controls, invalidate },
      );
    },
    [],
  );

  function select(next: VehicleRecord) {
    if (next.id === vehicleId) return;
    if (selectVehicle(next)) {
      setScene(null);
      setLoad(emptyLoad);
      setAttempt((value) => value + 1);
      setView("threeQuarter");
    }
  }

  function zoom(factor: number) {
    if (!camera?.controls) return;
    if (camera.camera instanceof OrthographicCamera) {
      camera.camera.zoom = Math.max(0.4, Math.min(5, camera.camera.zoom / factor));
      camera.camera.updateProjectionMatrix();
    } else {
      const offset = camera.camera.position.clone().sub(camera.controls.target).multiplyScalar(factor);
      camera.camera.position.copy(camera.controls.target).add(offset);
    }
    camera.controls.update();
    camera.invalidate();
  }

  const dimensions = load.status === "ready" ? load.metrics?.dimensions : null;
  const wheelbase = load.status === "ready" ? load.metrics?.wheelbase : null;
  const radius = load.status === "ready" ? load.metrics?.radii.Wheel_FL : null;

  return (
    <div className="vehicle-studio">
      <header className="vehicle-studio__heading">
        <div>
          <p className="axis-text-caption vehicle-studio__eyebrow">SMARTTRIP / VEÍCULOS</p>
          <h1 className="axis-text-heading-1">Veículos</h1>
          <p className="axis-text-body-small">Inspecione os modelos 3D homologados, seus contratos geométricos e sua origem científica.</p>
        </div>
        <Link href="/simulation" className="axis-button axis-button--secondary axis-button--medium">Configurar cenário</Link>
      </header>
      <div className="vehicle-studio__layout">
        <div className="vehicle-studio__main">
          <AxisScientificViewport
            className="vehicle-studio__viewport"
            title={vehicle.title}
            subtitle={viewLabels[view]}
            toolbar={
              <div className="vehicle-studio__toolbar">
                <AxisCameraToolbar
                  items={cameraItems}
                  activeId={view}
                  onSelect={(id) => setView(id as ViewName)}
                  resetLabel="Restaurar"
                  onReset={() => {
                    setView("threeQuarter");
                    setReset((value) => value + 1);
                  }}
                />
                <div className="vehicle-studio__zoom">
                  <AxisButton size="small" variant="secondary" aria-label="Aproximar câmera" onClick={() => zoom(0.8)} disabled={!camera?.controls || load.status !== "ready"}>+</AxisButton>
                  <AxisButton size="small" variant="secondary" aria-label="Afastar câmera" onClick={() => zoom(1.25)} disabled={!camera?.controls || load.status !== "ready"}>−</AxisButton>
                </div>
              </div>
            }
            footerLeft="Escala métrica · +X frente · +Y cima"
            footerRight={`GLB ${vehicle.asset.checkpoint} · v${vehicle.asset.version}`}
          >
            <div className="vehicle-studio__scene" role="img" aria-label={`${vehicle.title} em 3D; arraste para orbitar e use a rolagem para ampliar`}>
              {load.status !== "ready" && (
                <div className="vehicle-studio__load" role="status">
                  {load.status === "loading"
                    ? "Carregando modelo 3D…"
                    : load.status === "incompatible"
                      ? "Asset incompatível com o contrato veicular."
                      : `Falha ao carregar o modelo: ${load.error ?? "erro desconhecido"}`}
                  {load.status === "error" && (
                    <AxisButton
                      size="small"
                      variant="secondary"
                      onClick={() => {
                        setScene(null);
                        setLoad(emptyLoad);
                        setAttempt((value) => value + 1);
                      }}
                    >
                      Tentar novamente
                    </AxisButton>
                  )}
                </div>
              )}
              <Canvas frameloop="demand" dpr={[1, 2]} gl={{ antialias: true, powerPreference: "high-performance" }}>
                <StudioEnvironment background={resolvedTheme === "dark" ? "#252b30" : "#d8dfe3"} />
                <ModelErrorBoundary key={`${loadedUrl}-${attempt}`} onError={(err) => onModelError(loadedUrl, err)}>
                  <Suspense fallback={null}>
                    <Vehicle url={loadedUrl} simulation={motion.simulation} onReady={onReady} onError={onModelError} />
                  </Suspense>
                </ModelErrorBoundary>
                <CameraRig view={view} reset={reset} model={scene} onCamera={onCamera} framingScale={0.7} />
              </Canvas>
            </div>
          </AxisScientificViewport>
          <Catalog activeId={vehicleId} onSelect={select} />
        </div>
        <AxisSurface as="aside" radius="lg" padding="md" className="vehicle-studio__details">
          <p className="axis-text-caption vehicle-studio__eyebrow">VEÍCULO SELECIONADO</p>
          <h2 className="axis-text-heading-3">{vehicle.title}</h2>
          <p className="axis-text-caption">{vehicle.scientificProfile.powertrain} · modelo {vehicle.scientificProfile.modelYear} · parâmetros estimados</p>
          <div className="vehicle-studio__section">
            <h3 className="axis-text-heading-3">Geometria homologada</h3>
            <p className="axis-text-caption">Dimensões medidas diretamente no GLB carregado.</p>
            <dl>
              <SpecificationRow label="Comprimento" value={dimensions ? formatMetric(dimensions[0], 3, "m") : "Indisponível"} />
              <SpecificationRow label="Largura total" value={dimensions ? formatMetric(dimensions[2], 3, "m") : "Indisponível"} />
              <SpecificationRow label="Altura" value={dimensions ? formatMetric(dimensions[1], 3, "m") : "Indisponível"} />
              <SpecificationRow label="Entre-eixos" value={wheelbase ? formatMetric(wheelbase, 3, "m") : "Indisponível"} />
              <SpecificationRow label="Raio das rodas" value={radius ? formatMetric(radius, 5, "m") : "Indisponível"} />
            </dl>
          </div>
          <div className="vehicle-studio__section">
            <h3 className="axis-text-label">Origem dos dados</h3>
            <p className="axis-text-caption">
              Geometria: contrato {vehicle.asset.contractId} ({vehicle.asset.checkpoint}), versão {vehicle.asset.version}, SHA-256 {vehicle.asset.contract.glb_sha256.slice(0, 12)}…. Física e energia: {vehicle.scientificSummary}
            </p>
          </div>
          <Link href="/simulation" className="axis-button axis-button--primary axis-button--medium vehicle-studio__action">Abrir simulação</Link>
        </AxisSurface>
      </div>
    </div>
  );
}
