"use client";

import Link from "next/link";
import { Suspense, useCallback, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrthographicCamera, PerspectiveCamera, Vector3 } from "three";
import type { Object3D } from "three";
import { AxisButton, AxisCameraToolbar, AxisScientificViewport, AxisSurface, useAxisTheme } from "@/components/axis";
import { useSharedScenario } from "@/components/scenario-provider";
import type { AssetMetrics } from "@/lib/asset";
import { EXPERIMENTAL_VEHICLE, VEHICLES } from "@/lib/vehicle-catalog";
import type { VehicleRecord } from "@/lib/vehicle-catalog";
import { viewLabels } from "@/lib/studio-types";
import type { ViewName } from "@/lib/studio-types";
import { CameraRig } from "./camera-rig";
import { StudioEnvironment } from "./environment";
import { ModelErrorBoundary } from "./model-error-boundary";
import { Vehicle } from "./vehicle";
import "./vehicle-studio.css";

type LoadState = { status: "loading" | "ready" | "error" | "incompatible"; metrics: AssetMetrics | null; error?: string };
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
  return <section className="vehicle-studio__catalog" aria-labelledby="vehicle-catalog-title">
    <div className="vehicle-studio__catalog-head"><h2 id="vehicle-catalog-title" className="axis-text-heading-3">Catálogo de veículos</h2><span className="axis-text-caption">1 perfil disponível · 3 planejados</span></div>
    <div className="vehicle-studio__catalog-grid">{VEHICLES.map((vehicle) => <AxisSurface as="article" key={vehicle.id} padding="sm" className={`vehicle-studio__catalog-item ${activeId === vehicle.id ? "vehicle-studio__catalog-item--selected" : ""}`}>
      <div className="vehicle-studio__catalog-visual" aria-hidden="true">{vehicle.availability === "planned" ? "EM PLANEJAMENTO" : "GLB EXPERIMENTAL"}</div>
      <h3 className="axis-text-label">{vehicle.title}</h3>
      <p className="axis-text-caption">{vehicle.availability === "planned" ? "Em planejamento · asset indisponível" : "Perfil experimental · asset disponível"}</p>
      {vehicle.availability === "available" && <AxisButton size="small" variant="ghost" aria-current={activeId === vehicle.id ? "true" : undefined} onClick={() => onSelect(vehicle)}>{activeId === vehicle.id ? "Selecionado" : "Selecionar"}</AxisButton>}
    </AxisSurface>)}</div>
  </section>;
}

export function VehicleStudio() {
  const { vehicleId, selectVehicle, loadedUrl, motion, parameters, manualAngles } = useSharedScenario();
  const { resolvedTheme } = useAxisTheme();
  const vehicle = VEHICLES.find((entry) => entry.id === vehicleId) ?? EXPERIMENTAL_VEHICLE;
  const [load, setLoad] = useState<LoadState>(emptyLoad);
  const [scene, setScene] = useState<Object3D | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState<ViewName>("threeQuarter");
  const [reset, setReset] = useState(0);
  const [camera, setCamera] = useState<{ camera: PerspectiveCamera | OrthographicCamera; controls: { target: Vector3; update: () => void } | null; invalidate: () => void } | null>(null);
  const onReady = useCallback((scene: Object3D, metrics: AssetMetrics) => {
    const compatible = loadedUrl === vehicle.asset?.url && vehicle.asset.validate(metrics);
    setLoad({ status: compatible ? "ready" : "incompatible", metrics });
    setScene(scene);
  }, [loadedUrl, vehicle.asset?.url]);
  const onError = useCallback((error: Error) => { setScene(null); setLoad({ status: "error", metrics: null, error: error.message }); }, []);
  const onCamera = useCallback((nextCamera: PerspectiveCamera | OrthographicCamera, controls: { target: Vector3; update: () => void } | null, invalidate: () => void) => {
    setCamera((current) => current?.camera === nextCamera && current.controls === controls ? current : { camera: nextCamera, controls, invalidate });
  }, []);
  function select(next: VehicleRecord) {
    if (selectVehicle(next) && next.id !== vehicleId) { setScene(null); setLoad(emptyLoad); setAttempt((value) => value + 1); setView("threeQuarter"); }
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
  const physical = vehicle.scientificProfile ? parameters : null;
  return <div className="vehicle-studio">
    <header className="vehicle-studio__heading"><div><p className="axis-text-caption vehicle-studio__eyebrow">VEHICLE ENGINEERING</p><h1 className="axis-text-heading-1">Vehicle Studio</h1><p className="axis-text-body-small">Explore o veículo e as propriedades do cenário.</p></div><Link href="/simulation" className="axis-button axis-button--secondary axis-button--medium">Configurar cenário</Link></header>
    <div className="vehicle-studio__layout">
      <div className="vehicle-studio__main">
        <AxisScientificViewport className="vehicle-studio__viewport" title="Estúdio automotivo" subtitle={viewLabels[view]} toolbar={<div className="vehicle-studio__toolbar"><AxisCameraToolbar items={cameraItems} activeId={view} onSelect={(id) => setView(id as ViewName)} resetLabel="Restaurar" onReset={() => { setView("threeQuarter"); setReset((value) => value + 1); }} /><div className="vehicle-studio__zoom"><AxisButton size="small" variant="secondary" aria-label="Aproximar câmera" onClick={() => zoom(0.8)} disabled={!camera?.controls || load.status !== "ready"}>+</AxisButton><AxisButton size="small" variant="secondary" aria-label="Afastar câmera" onClick={() => zoom(1.25)} disabled={!camera?.controls || load.status !== "ready"}>−</AxisButton></div></div>} footerLeft="Escala métrica · +X frente · +Y cima" footerRight="Modelo GLB experimental · inspeção real">
          <div className="vehicle-studio__scene" role="img" aria-label={`Modelo tridimensional do ${vehicle.title}; arraste para orbitar e use a rolagem para ampliar`}>
            {load.status !== "ready" && <div className="vehicle-studio__load" role="status">{load.status === "loading" ? "Carregando modelo 3D…" : load.status === "incompatible" ? "Asset incompatível com o contrato veicular." : `Falha ao carregar o modelo: ${load.error ?? "erro desconhecido"}`}{load.status === "error" && <AxisButton size="small" variant="secondary" onClick={() => { setScene(null); setLoad(emptyLoad); setAttempt((value) => value + 1); }}>Tentar novamente</AxisButton>}</div>}
            <Canvas key={vehicle.id} frameloop="demand" dpr={[1, 2]} gl={{ antialias: true, powerPreference: "high-performance" }}>
              <StudioEnvironment background={resolvedTheme === "dark" ? "#252b30" : "#d8dfe3"} />
              <ModelErrorBoundary key={`${loadedUrl}-${attempt}`} onError={onError}><Suspense fallback={null}><Vehicle url={loadedUrl} manualAngles={manualAngles} selected={null} wireframe={false} simulation={motion.simulation} onReady={onReady} /></Suspense></ModelErrorBoundary>
              <CameraRig view={view} reset={reset} model={scene} onCamera={onCamera} framingScale={0.7} />
            </Canvas>
          </div>
        </AxisScientificViewport>
        <Catalog activeId={vehicleId} onSelect={select} />
      </div>
      <AxisSurface as="aside" radius="lg" padding="md" className="vehicle-studio__details">
        <p className="axis-text-caption vehicle-studio__eyebrow">VEÍCULO SELECIONADO</p><h2 className="axis-text-heading-3">{vehicle.title}</h2><p className="axis-text-caption">{vehicle.scientificOrigin === "hypothetical" ? "Perfil experimental · não calibrado" : `Perfil ${vehicle.scientificOrigin}`}</p>
        <div className="vehicle-studio__section"><h3 className="axis-text-heading-3">Propriedades físicas</h3><p className="axis-text-caption">{vehicle.scientificProfile?.source ?? "Dados científicos indisponíveis."}</p><dl>
          <SpecificationRow label="Massa" value={physical ? formatMetric(physical.massKg, 0, "kg") : "Indisponível"} />
          <SpecificationRow label="Coeficiente de arrasto" value={physical ? formatMetric(physical.dragCoefficient, 3) : "Indisponível"} />
          <SpecificationRow label="Área frontal" value={physical ? formatMetric(physical.frontalAreaM2, 2, "m²") : "Indisponível"} />
          <SpecificationRow label="Rolamento (Crr)" value={physical ? formatMetric(physical.rollingCoefficient, 3) : "Indisponível"} />
          <SpecificationRow label="Raio da roda" value={formatMetric(motion.display.config.radiusM, 2, "m")} />
        </dl></div>
        <div className="vehicle-studio__section"><h3 className="axis-text-heading-3">Geometria do protótipo</h3><p className="axis-text-caption">Dimensões medidas no GLB carregado.</p><dl>
          <SpecificationRow label="Comprimento" value={dimensions ? formatMetric(dimensions[0], 2, "m") : "Indisponível"} />
          <SpecificationRow label="Largura total" value={dimensions ? formatMetric(dimensions[2], 2, "m") : "Indisponível"} />
          <SpecificationRow label="Altura" value={dimensions ? formatMetric(dimensions[1], 2, "m") : "Indisponível"} />
        </dl></div>
        <div className="vehicle-studio__section"><h3 className="axis-text-label">Origem dos dados</h3><p className="axis-text-caption">Geometria: contrato {vehicle.asset?.contractId ?? "indisponível"}, versão {vehicle.asset?.version ?? "—"}. Física: {vehicle.scientificProfile?.source ?? "indisponível"}</p></div>
        <Link href="/physics" className="axis-button axis-button--primary axis-button--medium vehicle-studio__action">Explorar física</Link>
        <Link href="/simulation" className="axis-button axis-button--secondary axis-button--medium vehicle-studio__action">Inspeção avançada</Link>
      </AxisSurface>
    </div>
  </div>;
}
