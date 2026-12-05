"use client";
import { Canvas } from "@react-three/fiber";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
  Group,
  Object3D,
  OrthographicCamera,
  PCFShadowMap,
  PerspectiveCamera,
  Vector3,
  WebGLRenderer,
} from "three";
import { matchesVehicleContract } from "@/lib/asset";
import type { AssetMetrics, WheelName } from "@/lib/asset";
import { sample } from "@/lib/kinematics";
import { calculatePhysics, EXPERIMENTAL_PHYSICS } from "@/lib/physics";
import type { PhysicsParameters } from "@/lib/physics";
import { useSimulation } from "@/lib/use-simulation";
import { viewLabels } from "@/lib/studio-types";
import type { AssetState, FrameStats, ViewName } from "@/lib/studio-types";
import { CameraRig } from "./camera-rig";
import { ControlPanel } from "./control-panel";
import { ReferenceHelpers } from "./diagnostics";
import { ModularRoad, StudioEnvironment } from "./environment";
import { InspectorPanel } from "./inspector-panel";
import { ModelErrorBoundary } from "./model-error-boundary";
import { PerformanceMonitor } from "./performance-monitor";
import { SimulationDriver } from "./simulation-driver";
import { Vehicle } from "./vehicle";
import { PhysicsEffects } from "./physics-effects";

const zeroAngles: Record<WheelName, number> = {
  Wheel_FL: 0,
  Wheel_FR: 0,
  Wheel_RL: 0,
  Wheel_RR: 0,
};
const diagnosticsEnabled = () => new URLSearchParams(window.location.search).has("diagnostics");
const emptyAsset: AssetState = {
  metrics: null,
  scene: null,
  status: "loading",
  error: null,
  compatible: false,
};

export default function Studio() {
  const motion = useSimulation();
  const [parameters, setParameters] = useState<PhysicsParameters>({ ...EXPERIMENTAL_PHYSICS });
  const [effects, setEffects] = useState({ aerodynamic: true, rolling: true, traction: true, airflow: false, frontalArea: false });
  const [asset, setAsset] = useState<AssetState>(emptyAsset);
  const [draftUrl, setDraftUrl] = useState("/smarttrip-vehicle.glb");
  const [loadedUrl, setLoadedUrl] = useState("/smarttrip-vehicle.glb");
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState<ViewName>("threeQuarter");
  const [viewAligned, setViewAligned] = useState(true);
  const [cameraReset, setCameraReset] = useState(0);
  const [manualAngles, setManualAngles] =
    useState<Record<WheelName, number>>(zeroAngles);
  const [selected, setSelected] = useState<WheelName | null>("Wheel_FL");
  const [wireframe, setWireframe] = useState(false);
  const [grid, setGrid] = useState(false);
  const [axes, setAxes] = useState(false);
  const [bounds, setBounds] = useState(false);
  const [stats, setStats] = useState<FrameStats | null>(null);
  const rendererRef = useRef<WebGLRenderer | null>(null);
  const cameraRef = useRef<PerspectiveCamera | OrthographicCamera | null>(null);
  const controlsRef = useRef<{ target: Vector3; update: () => void } | null>(
    null,
  );
  const roadRef = useRef<Group | null>(null);

  const onReady = useCallback((scene: Object3D, metrics: AssetMetrics) => {
    if (diagnosticsEnabled()) performance.mark("simulation-lab-asset-ready");
    setAsset({ scene, metrics, status: "ready", error: null,
      compatible: loadedUrl === "/smarttrip-vehicle.glb" && matchesVehicleContract(metrics) });
  }, [loadedUrl]);
  const onError = useCallback((error: Error) => {
    window.__smarttrip = undefined;
    setAsset({
      scene: null,
      metrics: null,
      status: "error",
      error: error.message,
      compatible: false,
    });
  }, []);
  const onCamera = useCallback(
    (
      camera: PerspectiveCamera | OrthographicCamera,
      controls: { target: Vector3; update: () => void } | null,
    ) => {
      cameraRef.current = camera;
      controlsRef.current = controls;
      if (camera instanceof OrthographicCamera) {
        const expected = view === "side" ? new Vector3(0, 0, -1) : view === "front" ? new Vector3(-1, 0, 0) : new Vector3(0, -1, 0);
        setViewAligned(camera.getWorldDirection(new Vector3()).distanceTo(expected) < 1e-4);
      } else setViewAligned(true);
      if (window.__smarttrip) {
        window.__smarttrip.camera = camera;
        window.__smarttrip.controls = controls;
      }
    },
    [view],
  );
  const onRoad = useCallback((road: Group | null) => {
    roadRef.current = road;
    if (window.__smarttrip) window.__smarttrip.road = road;
  }, []);
  useEffect(() => {
    if (
      asset.scene &&
      asset.metrics &&
      rendererRef.current &&
      cameraRef.current
    )
      window.__smarttrip = diagnosticsEnabled() ? {
        scene: asset.scene,
        metrics: asset.metrics,
        renderer: rendererRef.current,
        camera: cameraRef.current,
        controls: controlsRef.current,
        road: roadRef.current,
        simulation: motion.simulation,
      } : undefined;
    else window.__smarttrip = undefined;
  }, [asset, motion.simulation]);
  useEffect(
    () => () => {
      window.__smarttrip = undefined;
    },
    [],
  );

  function loadAsset() {
    motion.reset();
    setManualAngles(zeroAngles);
    setAsset(emptyAsset);
    window.__smarttrip = undefined;
    setLoadedUrl(draftUrl.trim());
    setAttempt((value) => value + 1);
  }
  function resetScenario() {
    motion.reset();
    setManualAngles(zeroAngles);
  }
  const physical = sample(motion.display);
  const physics = calculatePhysics({ ...parameters, speedKmh: motion.display.config.speedKmh, totalDistanceM: motion.display.config.totalDistanceM });

  return (
    <main className="studio">
      <header className="topbar">
        <div>
          <span className="eyebrow">SMARTTRIP / SIMULATION LAB</span>
          <h1>Simulation Lab</h1>
          <p>Velocidade constante · rolagem ideal · deslocamento relativo</p>
        </div>
        <div className="topstatus">
          <span
            className={`dot ${asset.status === "ready" ? "pronto" : asset.status === "error" ? "erro" : ""}`}
          />
          {asset.status === "ready"
            ? "ASSET PRONTO"
            : asset.status === "error"
              ? "ERRO NO ASSET"
              : "CARREGANDO"}
          <small>glTF 2.0 · raio {motion.display.config.radiusM.toLocaleString("pt-BR", { minimumFractionDigits: 2 })} m</small>
        </div>
      </header>
      <div className="workspace">
        <ControlPanel
          status={motion.display.status}
          assetReady={asset.status === "ready" && asset.compatible}
          config={motion.display.config}
          onConfigure={motion.configure}
          onStart={motion.start}
          onPause={motion.pause}
          onResume={motion.resume}
          onReset={resetScenario}
          view={view}
          onView={setView}
          onCameraReset={() => setCameraReset((value) => value + 1)}
          wireframe={wireframe}
          grid={grid}
          axes={axes}
          bounds={bounds}
          onWireframe={setWireframe}
          onGrid={setGrid}
          onAxes={setAxes}
          onBounds={setBounds}
          manualAngles={manualAngles}
          selected={selected}
          onSelect={setSelected}
          onWheel={(name, angle) =>
            setManualAngles((previous) => ({ ...previous, [name]: angle }))
          }
          onAllWheels={(angle) =>
            setManualAngles({
              Wheel_FL: angle,
              Wheel_FR: angle,
              Wheel_RL: angle,
              Wheel_RR: angle,
            })
          }
          draftUrl={draftUrl}
          onDraftUrl={setDraftUrl}
          onLoad={loadAsset}
          physicsParameters={parameters}
          onPhysicsParameters={setParameters}
          effects={effects}
          onEffects={setEffects}
        />
        <div className="viewport">
          <div className="viewportbadge">
            CENA 01 <span>·</span> {viewLabels[view].toUpperCase()}{" "}
            <span>·</span>{" "}
            {view === "threeQuarter" || view === "rear"
              ? "PERSPECTIVA"
              : viewAligned ? "ORTOGRÁFICA ALINHADA" : "ORTOGRÁFICA · ORIENTAÇÃO LIVRE"}
          </div>
          {asset.status !== "ready" && (
            <div className="overlay" role="status">
              {asset.status === "error"
                ? `Falha ao carregar: ${asset.error}`
                : "Carregando e processando o GLB…"}
            </div>
          )}
          {asset.status === "ready" && !asset.compatible && (
            <div className="asset-warning" role="status">Asset disponível para inspeção. Simulação bloqueada: o veículo carregado não corresponde ao contrato ativo.</div>
          )}
          <Canvas
            shadows={{ type: PCFShadowMap }}
            dpr={[1, 2]}
            frameloop="always"
            gl={{ antialias: true, powerPreference: "high-performance" }}
            onCreated={({ gl }) => {
              rendererRef.current = gl;
            }}
          >
            <StudioEnvironment />
            <SimulationDriver tick={motion.tick} />
            <ModularRoad simulation={motion.simulation} onRoad={onRoad} />
            <ModelErrorBoundary
              key={`${loadedUrl}-${attempt}`}
              onError={onError}
            >
              <Suspense fallback={null}>
                <Vehicle
                  url={loadedUrl}
                  manualAngles={manualAngles}
                  selected={selected}
                  wireframe={wireframe}
                  simulation={motion.simulation}
                  onReady={onReady}
                />
              </Suspense>
            </ModelErrorBoundary>
            <ReferenceHelpers
              model={asset.scene}
              grid={grid}
              axes={axes}
              bounds={bounds}
            />
            {asset.compatible && <PhysicsEffects result={physics} speedKmh={motion.display.config.speedKmh} frontalAreaM2={parameters.frontalAreaM2} effects={effects} />}
            <CameraRig
              view={view}
              reset={cameraReset}
              model={asset.scene}
              onCamera={onCamera}
            />
            <PerformanceMonitor onFrame={setStats} />
          </Canvas>
          <div className="viewportfooter">
            <span>+X FRENTE</span>
            <span>+Y CIMA</span>
            <span>−Z ESQUERDA</span>
            <span>PISTA: −{physical.distanceM.toFixed(1)} m RELATIVOS</span>
          </div>
        </div>
        <InspectorPanel
          asset={asset.metrics}
          simulation={motion.display}
          stats={stats}
          parameters={parameters}
          physics={physics}
        />
      </div>
    </main>
  );
}
