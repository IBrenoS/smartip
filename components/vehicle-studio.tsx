"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrthographicCamera, PerspectiveCamera, Vector3 } from "three";
import type { Object3D } from "three";
import { AxisBadge, AxisButton, AxisCameraToolbar, AxisScientificViewport, AxisSurface, useAxisTheme } from "@/components/axis";
import { useSharedScenario } from "@/components/scenario-provider";
import type { AssetMetrics } from "@/lib/asset";
import { VEHICLES } from "@/lib/vehicle-catalog";
import type { VehicleCategory, VehicleRecord } from "@/lib/vehicle-catalog";
import { MARKET_PRICES } from "@/lib/scientific-market-data";
import { createSimulation } from "@/lib/kinematics";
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
const categoryLabels: Record<VehicleCategory, string> = {
  hatchback: "Hatch compacto",
  sedan: "Sedã",
  pickup: "Picape",
};

function Catalog({ activeId, onSelect }: { activeId: string; onSelect: (vehicle: VehicleRecord) => void }) {
  return (
    <section className="vehicle-studio__catalog" aria-labelledby="vehicle-catalog-title">
      <div className="vehicle-studio__catalog-head">
        <h2 id="vehicle-catalog-title" className="axis-text-heading-3">
          Escolha um veículo
        </h2>
        <span className="axis-text-caption">Quatro modelos disponíveis para viagem e estudo matemático</span>
      </div>
      <div className="vehicle-studio__catalog-grid">
        {VEHICLES.map((item) => {
          const isSelected = activeId === item.id;
          return (
            <AxisSurface
              as="article"
              key={item.id}
              padding="sm"
              className={`vehicle-studio__catalog-item ${isSelected ? "vehicle-studio__catalog-item--selected" : ""}`}
            >
              <div className="vehicle-studio__catalog-visual">
                <Image
                  src={`/images/vehicles/${item.id}.png`}
                  alt={`Miniatura 3D de ${item.title}`}
                  width={280}
                  height={160}
                />
              </div>
              <div className="vehicle-studio__catalog-copy">
                <h3 className="axis-text-label">{item.title}</h3>
                <p className="axis-text-caption">
                  {categoryLabels[item.category]} · {item.scientificProfile.powertrain}
                </p>
                <p className="axis-text-caption">
                  {item.scientificProfile.sources.map((s) => MARKET_PRICES[s].label).join(" · ")}
                </p>
              </div>
              <AxisButton
                size="small"
                variant={isSelected ? "secondary" : "ghost"}
                aria-current={isSelected ? "true" : undefined}
                onClick={() => onSelect(item)}
              >
                {isSelected ? "Selecionado" : "Explorar modelo"}
              </AxisButton>
            </AxisSurface>
          );
        })}
      </div>
    </section>
  );
}

export function VehicleStudio() {
  const {
    selectedVehicle: vehicle,
    selectCatalogVehicle,
    applySelectedToStudy,
    applySelectedToTrip,
    catalogNotice,
  } = useSharedScenario();
  const router = useRouter();
  const loadedUrl = vehicle.asset.url;
  const previewSimulation = useMemo(() => ({ current: createSimulation(vehicle.defaultSimulationConfig) }), [vehicle]);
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
    if (next.id === vehicle.id) return;
    if (selectCatalogVehicle(next.id)) {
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

  return (
    <div className="vehicle-studio">
      <header className="vehicle-studio__heading">
        <div>
          <p className="axis-text-caption vehicle-studio__eyebrow">SMARTTRIP / VEÍCULOS</p>
          <h1 className="axis-text-heading-1">Veículos</h1>
          <p className="axis-text-body-small">
            Explore os quatro veículos em 3D, consulte seus combustíveis compatíveis e escolha onde utilizá-los.
          </p>
        </div>
        <Link href="/simulation" className="axis-button axis-button--secondary axis-button--medium">
          Ir para planejamento da viagem
        </Link>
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
                  <AxisButton
                    size="small"
                    variant="secondary"
                    aria-label="Aproximar câmera"
                    onClick={() => zoom(0.8)}
                    disabled={!camera?.controls || load.status !== "ready"}
                  >
                    +
                  </AxisButton>
                  <AxisButton
                    size="small"
                    variant="secondary"
                    aria-label="Afastar câmera"
                    onClick={() => zoom(1.25)}
                    disabled={!camera?.controls || load.status !== "ready"}
                  >
                    −
                  </AxisButton>
                </div>
              </div>
            }
            footerLeft="Arraste para orbitar · role para ampliar"
            footerRight={
              vehicle.visualFidelity === "approximate"
                ? "Ilustração 3D aproximada de categoria"
                : "Modelo 3D ilustrativo inspirado na versão 2025"
            }
          >
            <div
              className="vehicle-studio__scene"
              role="img"
              aria-label={`${vehicle.title} em 3D; arraste para orbitar e use a rolagem para ampliar`}
            >
              {load.status !== "ready" && (
                <div className="vehicle-studio__load" role="status">
                  {load.status === "loading"
                    ? "Carregando modelo 3D…"
                    : load.status === "incompatible"
                      ? "Não foi possível validar a visualização deste modelo 3D."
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
                    <Vehicle url={loadedUrl} simulation={previewSimulation} onReady={onReady} onError={onModelError} />
                  </Suspense>
                </ModelErrorBoundary>
                <CameraRig view={view} reset={reset} model={scene} onCamera={onCamera} framingScale={0.7} />
              </Canvas>
            </div>
          </AxisScientificViewport>

          <Catalog activeId={vehicle.id} onSelect={select} />
        </div>

        <AxisSurface as="aside" radius="lg" padding="md" className="vehicle-studio__details">
          <p className="axis-text-caption vehicle-studio__eyebrow">VEÍCULO SELECIONADO</p>
          <h2 className="axis-text-heading-2">{vehicle.title}</h2>

          <dl className="vehicle-studio__meta">
            <div>
              <dt>Fabricante e modelo</dt>
              <dd>
                {vehicle.manufacturer} {vehicle.model}
              </dd>
            </div>
            <div>
              <dt>Versão</dt>
              <dd>{vehicle.trim}</dd>
            </div>
            <div>
              <dt>Ano</dt>
              <dd>{vehicle.modelYear}</dd>
            </div>
            <div>
              <dt>Categoria</dt>
              <dd>{categoryLabels[vehicle.category]}</dd>
            </div>
            <div>
              <dt>Motorização</dt>
              <dd>{vehicle.scientificProfile.powertrain}</dd>
            </div>
          </dl>

          <div className="vehicle-studio__fuels">
            <span className="axis-text-caption">Combustíveis ou energia compatíveis</span>
            <div className="vehicle-studio__fuel-badges">
              {vehicle.scientificProfile.sources.map((source) => (
                <AxisBadge key={source} tone="accent" showDot={false}>
                  {MARKET_PRICES[source].label}
                </AxisBadge>
              ))}
            </div>
          </div>

          <div className="vehicle-studio__actions">
            <AxisButton
              variant="primary"
              onClick={() => {
                if (!applySelectedToTrip()) router.push("/simulation");
              }}
            >
              Usar na viagem
            </AxisButton>
            <AxisButton
              variant="secondary"
              onClick={() => {
                if (!applySelectedToStudy()) router.push("/mathematics");
              }}
            >
              Usar no estudo matemático
            </AxisButton>
          </div>

          {catalogNotice && (
            <p className="axis-text-caption vehicle-studio__notice" role="status">
              {catalogNotice}
            </p>
          )}

          <div className="vehicle-studio__transparency">
            <h3 className="axis-text-label">Sobre os modelos e estimativas</h3>
            <p className="axis-text-caption">
              As visualizações 3D são representações próprias do projeto: Polo e Corolla são inspirados nas versões brasileiras de 2025, enquanto Dolphin e Hilux utilizam formas aproximadas de categoria. Os cálculos de consumo e custo utilizam parâmetros didáticos estimados, sem calibração em pista ou medição oficial de fabricante.
            </p>
          </div>
        </AxisSurface>
      </div>
    </div>
  );
}
