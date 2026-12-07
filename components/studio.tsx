"use client";
import { Canvas } from "@react-three/fiber";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Group, Object3D, OrthographicCamera, PCFShadowMap, PerspectiveCamera, Vector3, WebGLRenderer } from "three";
import type { AssetMetrics } from "@/lib/asset";
import { sample } from "@/lib/kinematics";
import { useSharedScenario } from "./scenario-provider";
import { viewLabels } from "@/lib/studio-types";
import type { AssetState, ViewName } from "@/lib/studio-types";
import { CameraRig } from "./camera-rig";
import { ControlPanel } from "./control-panel";
import { ModularRoad, StudioEnvironment } from "./environment";
import { InspectorPanel } from "./inspector-panel";
import { ModelErrorBoundary } from "./model-error-boundary";
import { SimulationDriver } from "./simulation-driver";
import { Vehicle } from "./vehicle";
import "./simulation-lab.css";

const diagnosticsEnabled = () =>
  process.env.NODE_ENV !== "production" && new URLSearchParams(window.location.search).has("diagnostics");
const emptyAsset: AssetState = { metrics: null, scene: null, status: "loading", error: null, compatible: false };

export default function Studio() {
  const { motion, configure, vehicle, loadedUrl } = useSharedScenario();
  const [asset, setAsset] = useState<AssetState>(emptyAsset);
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState<ViewName>("threeQuarter");
  const [cameraReset, setCameraReset] = useState(0);
  const rendererRef = useRef<WebGLRenderer | null>(null);
  const cameraRef = useRef<PerspectiveCamera | OrthographicCamera | null>(null);
  const controlsRef = useRef<{ target: Vector3; update: () => void } | null>(null);
  const roadRef = useRef<Group | null>(null);

  const activeUrlRef = useRef(loadedUrl);
  activeUrlRef.current = loadedUrl;

  useEffect(() => {
    window.__smarttrip = undefined;
    setAsset(emptyAsset);
  }, [loadedUrl, vehicle.id]);

  const onReady = useCallback(
    (reportedUrl: string, scene: Object3D, metrics: AssetMetrics) => {
      if (reportedUrl !== activeUrlRef.current) return;
      const compatible = reportedUrl === vehicle.asset.url && vehicle.asset.validate(metrics);
      setAsset({ scene, metrics, status: "ready", error: null, compatible });
    },
    [vehicle.asset],
  );

  const onError = useCallback((reportedUrl: string, error: Error) => {
    if (reportedUrl !== activeUrlRef.current) return;
    window.__smarttrip = undefined;
    setAsset({ scene: null, metrics: null, status: "error", error: error.message, compatible: false });
  }, []);

  const onCamera = useCallback(
    (camera: PerspectiveCamera | OrthographicCamera, controls: { target: Vector3; update: () => void } | null) => {
      cameraRef.current = camera;
      controlsRef.current = controls;
      if (window.__smarttrip) {
        window.__smarttrip.camera = camera;
        window.__smarttrip.controls = controls;
      }
    },
    [],
  );

  const onRoad = useCallback((road: Group | null) => {
    roadRef.current = road;
    if (window.__smarttrip) window.__smarttrip.road = road;
  }, []);

  useEffect(() => {
    window.__smarttrip =
      diagnosticsEnabled() && asset.scene && asset.metrics && asset.compatible && rendererRef.current && cameraRef.current
        ? {
            scene: asset.scene,
            metrics: asset.metrics,
            renderer: rendererRef.current,
            camera: cameraRef.current,
            controls: controlsRef.current,
            road: roadRef.current,
            simulation: motion.simulation,
          }
        : undefined;
  }, [asset, motion.simulation]);

  const pauseSimulation = motion.pause;
  useEffect(
    () => () => {
      window.__smarttrip = undefined;
      pauseSimulation();
    },
    [pauseSimulation],
  );

  const physical = sample(motion.display);
  const assetReady = asset.status === "ready" && asset.compatible;

  return (
    <div className="studio">
      <header className="topbar">
        <div>
          <span className="eyebrow">SMARTTRIP / EXPERIMENTO COMPLEMENTAR</span>
          <h1>Experimento de movimento uniforme</h1>
          <p>
            Simulação complementar em pista reta a velocidade constante para {vehicle.title}.
          </p>
        </div>
      </header>
      <div className="workspace">
        <div className="viewport-column">
          <div className="viewport">
            <div className="simulation-hud" aria-label="Velocidade de deslocamento">
              <span>VELOCIDADE DE DESLOCAMENTO</span>
              <strong>{motion.display.config.speedKmh.toLocaleString("pt-BR")}</strong>
              <span> km/h</span>
              <small>Movimento uniforme · {vehicle.title}</small>
            </div>
            <div className="viewportbadge">{viewLabels[view].toUpperCase()}</div>
            {asset.status !== "ready" && (
              <div className="overlay" role="status">
                {asset.status === "error" ? `Falha ao carregar: ${asset.error}` : "Carregando modelo 3D…"}
                {asset.status === "error" && (
                  <button
                    type="button"
                    className="secondary full"
                    onClick={() => {
                      setAsset(emptyAsset);
                      setAttempt((value) => value + 1);
                    }}
                  >
                    Tentar novamente
                  </button>
                )}
              </div>
            )}
            {asset.status === "ready" && !asset.compatible && (
              <div className="asset-warning" role="status">
                O modelo 3D carregado não é compatível com {vehicle.title}.
              </div>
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
              <ModelErrorBoundary key={`${loadedUrl}-${attempt}`} onError={(err) => onError(loadedUrl, err)}>
                <Suspense fallback={null}>
                  <Vehicle url={loadedUrl} simulation={motion.simulation} onReady={onReady} onError={onError} />
                </Suspense>
              </ModelErrorBoundary>
              <CameraRig view={view} reset={cameraReset} model={assetReady ? asset.scene : null} onCamera={onCamera} />
            </Canvas>
            <div className="viewportfooter">
              <span>
                PERCURSO {physical.distanceM.toFixed(1)} / {motion.display.config.totalDistanceM.toFixed(1)} m
              </span>
              <span>
                {vehicle.title} · {(physical.progress * 100).toFixed(0)}%
              </span>
            </div>
          </div>

          <div className="viewport-camera-bar" role="region" aria-label="Controles de câmera 3D">
            <div className="viewgrid">
              {(Object.keys(viewLabels) as ViewName[]).map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={view === name}
                  onClick={() => setView(name)}
                >
                  {viewLabels[name]}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="secondary"
              onClick={() => setCameraReset((value) => value + 1)}
            >
              Restaurar câmera
            </button>
          </div>
        </div>

        <ControlPanel
          status={motion.display.status}
          assetReady={assetReady}
          config={motion.display.config}
          onScenario={configure}
          onStart={motion.start}
          onPause={motion.pause}
          onResume={motion.resume}
          onReset={motion.reset}
        />

        <InspectorPanel simulation={motion.display} />
      </div>
    </div>
  );
}
