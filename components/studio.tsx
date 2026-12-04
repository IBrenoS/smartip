"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, useGLTF } from "@react-three/drei";
import { Component, Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Box3, BoxHelper, Color, MathUtils, Mesh, Object3D, OrthographicCamera, PerspectiveCamera, PMREMGenerator, Quaternion, Vector3, WebGLRenderer } from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { countGltfInventory, inspectAsset, wheelNames } from "@/lib/asset";
import type { AssetMetrics, WheelName } from "@/lib/asset";

type ViewName = "threeQuarter" | "rear" | "side" | "front" | "top";
type StudioState = { metrics: AssetMetrics | null; scene: Object3D | null; error: string | null; status: "carregando" | "pronto" | "erro" };
type FrameStats = { fps: number; drawCalls: number; renderedTriangles: number; frameMs: number };
const labels: Record<ViewName, string> = { threeQuarter: "Frontal ¾", rear: "Traseira ¾", side: "Lateral", front: "Frontal", top: "Superior" };
const initial: StudioState = { metrics: null, scene: null, error: null, status: "carregando" };

declare global { interface Window { __smarttrip?: { scene: Object3D; metrics: AssetMetrics; renderer: WebGLRenderer; camera: PerspectiveCamera | OrthographicCamera; controls: { target: Vector3; update: () => void } | null } } }

class ModelErrorBoundary extends Component<{ children: ReactNode; onError: (error: Error) => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) { this.props.onError(error); }
  render() { return this.state.failed ? null : this.props.children; }
}

function StudioEnvironment() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room);
    scene.environment = env.texture;
    scene.background = new Color("#e8edf0");
    return () => { scene.environment = null; env.dispose(); room.dispose(); pmrem.dispose(); };
  }, [gl, scene]);
  return <><hemisphereLight intensity={0.9} color="#ffffff" groundColor="#81909a" /><ambientLight intensity={0.25} /><directionalLight castShadow position={[4, 8, 5]} intensity={2} shadow-mapSize={[2048, 2048]} shadow-camera-left={-5} shadow-camera-right={5} shadow-camera-top={5} shadow-camera-bottom={-5} shadow-bias={-0.0001} /><directionalLight position={[-5, 4, -4]} intensity={1.1} /><mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]}><planeGeometry args={[200, 200]} /><meshStandardMaterial color="#dce3e7" roughness={0.85} /></mesh></>;
}

function Vehicle({ angles, selected, wireframe, bounding, onReady, url }: { angles: Record<WheelName, number>; selected: WheelName | null; wireframe: boolean; bounding: boolean; onReady: (scene: Object3D, metrics: AssetMetrics) => void; url: string }) {
  const gltf = useGLTF(url);
  const model = useMemo(() => {
    const copy = gltf.scene.clone(true);
    copy.traverse((node) => { if (node instanceof Mesh) { node.material = Array.isArray(node.material) ? node.material.map((m) => m.clone()) : node.material.clone(); node.castShadow = true; node.receiveShadow = true; } });
    return copy;
  }, [gltf.scene]);
  const originals = useMemo(() => Object.fromEntries(wheelNames.map((name) => [name, model.getObjectByName(name)?.quaternion.clone()])) as Record<WheelName, Quaternion | undefined>, [model]);
  useEffect(() => {
    onReady(model, inspectAsset(model, countGltfInventory(gltf.parser.json)));
  }, [model, gltf.parser, onReady]);
  useEffect(() => {
    for (const name of wheelNames) {
      const pivot = model.getObjectByName(name);
      const original = originals[name];
      if (pivot && original) pivot.quaternion.copy(original).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -MathUtils.degToRad(angles[name])));
    }
    model.updateMatrixWorld(true);
  }, [angles, model, originals]);
  useEffect(() => { model.traverse((node) => { if (node instanceof Mesh) for (const material of Array.isArray(node.material) ? node.material : [node.material]) material.wireframe = wireframe; }); }, [model, wireframe]);
  return <><primitive object={model} />{selected && <SelectionBox model={model} selected={selected} />}</>;
}

function SelectionBox({ model, selected }: { model: Object3D; selected: WheelName }) {
  const target = model.getObjectByName(selected);
  const helper = useMemo(() => target ? new BoxHelper(target, 0xe87731) : null, [target]);
  useFrame(() => helper?.update());
  useEffect(() => () => { helper?.geometry.dispose(); (helper?.material as { dispose?: () => void } | undefined)?.dispose?.(); }, [helper]);
  return helper ? <primitive object={helper} /> : null;
}

function ReferenceHelpers({ grid, axes, bounds, model }: { grid: boolean; axes: boolean; bounds: boolean; model: Object3D | null }) {
  const box = useMemo(() => model ? new BoxHelper(model, 0xe59b43) : null, [model]);
  useEffect(() => () => { box?.geometry.dispose(); (box?.material as { dispose?: () => void } | undefined)?.dispose?.(); }, [box]);
  return <>{grid && <gridHelper args={[10, 20, "#597689", "#b2c1c9"]} position={[0, 0.003, 0]} />}{axes && <axesHelper args={[2.8]} />}{bounds && box && <primitive object={box} />}</>;
}

function CameraRig({ view, reset, model, onCamera, onFrame }: { view: ViewName; reset: number; model: Object3D | null; onCamera: (camera: PerspectiveCamera | OrthographicCamera, controls: { target: Vector3; update: () => void } | null) => void; onFrame: (stats: FrameStats) => void }) {
  const { gl, scene, set } = useThree();
  const perspective = useMemo(() => new PerspectiveCamera(42, 1, 0.01, 100), [reset]);
  const orthographic = useMemo(() => new OrthographicCamera(-3, 3, 3, -3, 0.01, 100), [reset]);
  const camera = view === "threeQuarter" || view === "rear" ? perspective : orthographic;
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null);
  const last = useRef(0);
  const frames = useRef<number[]>([]);
  useEffect(() => {
    set({ camera });
    if (!model) return;
    const box = new Box3().setFromObject(model);
    const center = box.getCenter(new Vector3());
    const size = box.getSize(new Vector3());
    const extent = Math.max(size.x, size.y, size.z);
    const directions: Record<ViewName, Vector3> = { threeQuarter: new Vector3(1.8, 0.85, 1.45), rear: new Vector3(-1.8, 0.85, -1.45), side: new Vector3(0, 0.2, 1), front: new Vector3(1, 0.18, 0), top: new Vector3(0.001, 1, 0) };
    camera.position.copy(center).add(directions[view].normalize().multiplyScalar(extent * (camera instanceof PerspectiveCamera ? 1.65 : 2)));
    if (camera instanceof OrthographicCamera) { const aspect = gl.domElement.clientWidth / Math.max(1, gl.domElement.clientHeight); const half = extent * 0.68; camera.left = -half * aspect; camera.right = half * aspect; camera.top = half; camera.bottom = -half; camera.zoom = 1; }
    camera.up.set(view === "top" ? 1 : 0, view === "top" ? 0 : 1, 0);
    camera.lookAt(center); camera.updateProjectionMatrix();
    controls.current?.target.copy(center); controls.current?.update();
    onCamera(camera, controls.current);
  }, [view, reset, model, camera, gl, set, onCamera]);
  useFrame((state, delta) => {
    frames.current.push(delta * 1000); if (frames.current.length > 120) frames.current.shift();
    if (state.clock.elapsedTime - last.current >= 1) {
      const values = frames.current;
      const avg = values.reduce((a, b) => a + b, 0) / values.length;
      onFrame({ fps: avg ? 1000 / avg : 0, frameMs: avg, drawCalls: gl.info.render.calls, renderedTriangles: gl.info.render.triangles });
      last.current = state.clock.elapsedTime;
    }
  });
  return <OrbitControls key={camera.uuid} ref={controls} camera={camera} enableDamping dampingFactor={0.08} minDistance={1} maxDistance={25} maxPolarAngle={Math.PI * 0.97} onChange={() => onCamera(camera, controls.current)} />;
}

export default function Studio() {
  const [asset, setAsset] = useState<StudioState>(initial);
  const [url, setUrl] = useState("/smarttrip-vehicle.glb");
  const [retry, setRetry] = useState(0);
  const [view, setView] = useState<ViewName>("threeQuarter");
  const [reset, setReset] = useState(0);
  const [selected, setSelected] = useState<WheelName | null>("Wheel_FL");
  const [angles, setAngles] = useState<Record<WheelName, number>>({ Wheel_FL: 0, Wheel_FR: 0, Wheel_RL: 0, Wheel_RR: 0 });
  const [sharedAngle, setSharedAngle] = useState(0);
  const [wireframe, setWireframe] = useState(false);
  const [grid, setGrid] = useState(false);
  const [axes, setAxes] = useState(false);
  const [bounding, setBounding] = useState(false);
  const [stats, setStats] = useState<FrameStats | null>(null);
  const rendererRef = useRef<WebGLRenderer | null>(null);
  const cameraRef = useRef<PerspectiveCamera | OrthographicCamera | null>(null);
  const controlsRef = useRef<{ target: Vector3; update: () => void } | null>(null);
  const onReady = useMemo(() => (scene: Object3D, metrics: AssetMetrics) => { performance.mark("spk04-asset-ready"); setAsset({ scene, metrics, error: null, status: "pronto" }); }, []);
  const onCamera = useMemo(() => (camera: PerspectiveCamera | OrthographicCamera, controls: { target: Vector3; update: () => void } | null) => { cameraRef.current = camera; controlsRef.current = controls; if (window.__smarttrip) { window.__smarttrip.camera = camera; window.__smarttrip.controls = controls; } }, []);
  const onFrame = useMemo(() => (value: FrameStats) => setStats(value), []);
  useEffect(() => { if (asset.scene && asset.metrics && rendererRef.current && cameraRef.current) window.__smarttrip = { scene: asset.scene, metrics: asset.metrics, renderer: rendererRef.current, camera: cameraRef.current, controls: controlsRef.current }; }, [asset]);
  const changeAngle = (name: WheelName, angle: number) => setAngles((old) => ({ ...old, [name]: angle }));
  const retryLoad = () => { setAsset(initial); setRetry((n) => n + 1); };
  return <main className="studio"><header className="topbar"><div><span className="eyebrow">SMARTTRIP / LABORATÓRIO 04</span><h1>Vehicle Studio</h1><p>Bancada de homologação do asset GLB</p></div><div className="topstatus"><span className={`dot ${asset.status}`} />{asset.status.toUpperCase()}<small>SPK-04 · glTF 2.0</small></div></header><div className="workspace"><aside className="panel controls"><section><div className="sectionhead"><span>01 / CÂMERA</span><h2>Perspectivas</h2></div><div className="viewgrid">{(Object.keys(labels) as ViewName[]).map((name) => <button key={name} aria-pressed={view === name} onClick={() => setView(name)}>{labels[name]}</button>)}</div><button className="secondary full" onClick={() => setReset((n) => n + 1)}>Restaurar câmera</button><p className="hint">Arraste para orbitar · role para aproximar</p></section><section><div className="sectionhead"><span>02 / DIAGNÓSTICO</span><h2>Camadas de inspeção</h2></div>{([ ["wireframe", wireframe, setWireframe, "Wireframe"], ["grid", grid, setGrid, "Grade de referência"], ["axes", axes, setAxes, "Eixos XYZ"], ["bounding", bounding, setBounding, "Bounding box"] ] as const).map(([key, checked, setter, label]) => <label className="toggle" key={key}><span>{label}</span><input type="checkbox" checked={checked} onChange={(e) => setter(e.target.checked)} /></label>)}</section><section><div className="sectionhead"><span>03 / RIG</span><h2>Controle de rodas</h2></div><p className="hint">Rolagem em +X: rotação negativa no Z local</p>{wheelNames.map((name) => <div className={`wheel ${selected === name ? "selected" : ""}`} key={name}><div className="wheelhead"><button onClick={() => setSelected(name)} aria-pressed={selected === name}>{name}</button><strong>{angles[name]}°</strong></div><input aria-label={`Ângulo ${name}`} type="range" min="0" max="360" step="1" value={angles[name]} onChange={(e) => changeAngle(name, Number(e.target.value))} /><button className="textbutton" onClick={() => changeAngle(name, 0)}>Restaurar</button></div>)}<div className="shared"><label htmlFor="shared">Quatro rodas <strong>{sharedAngle}°</strong></label><input id="shared" aria-label="Ângulo das quatro rodas" type="range" min="0" max="360" value={sharedAngle} onChange={(e) => { const value = Number(e.target.value); setSharedAngle(value); setAngles({ Wheel_FL: value, Wheel_FR: value, Wheel_RL: value, Wheel_RR: value }); }} /><button className="secondary full" onClick={() => { setAngles({ Wheel_FL: 0, Wheel_FR: 0, Wheel_RL: 0, Wheel_RR: 0 }); setSharedAngle(0); }}>Restaurar todas</button></div></section><section><div className="sectionhead"><span>04 / FALHAS</span><h2>Carregamento</h2></div><input aria-label="URL do GLB" className="url" value={url} onChange={(e) => setUrl(e.target.value)} /><button className="secondary full" onClick={retryLoad}>Carregar URL</button></section></aside><div className="viewport"><div className="viewportbadge">SCENE 01 <span>·</span> {labels[view].toUpperCase()} <span>·</span> {view === "threeQuarter" || view === "rear" ? "PERSPECTIVA" : "ORTOGRÁFICA"}</div>{asset.status !== "pronto" && <div className="overlay" role="status">{asset.status === "erro" ? `Falha ao carregar: ${asset.error}` : "Carregando e processando o GLB…"}</div>}<Canvas shadows dpr={[1, 2]} frameloop="always" gl={{ antialias: true, powerPreference: "high-performance" }} onCreated={({ gl }) => { rendererRef.current = gl; }}><StudioEnvironment /><ModelErrorBoundary key={`${url}-${retry}`} onError={(error) => setAsset({ metrics: null, scene: null, status: "erro", error: error.message })}><Suspense fallback={null}><Vehicle key={`${url}-${retry}`} url={url} angles={angles} selected={selected} wireframe={wireframe} bounding={bounding} onReady={onReady} /></Suspense></ModelErrorBoundary><ReferenceHelpers model={asset.scene} grid={grid} axes={axes} bounds={bounding} /><CameraRig view={view} reset={reset} model={asset.scene} onCamera={onCamera} onFrame={onFrame} /></Canvas><div className="viewportfooter"><span>+X FRENTE</span><span>+Y CIMA</span><span>−Z ESQUERDA</span><span>1 UNIDADE = 1 m</span></div></div><aside className="panel inspector"><section><div className="sectionhead"><span>ASSET INSPECTOR</span><h2>Telemetria da cena</h2></div><div className="assetname">smarttrip-vehicle.glb<small>Fonte: Blender / SPK-03</small></div><div className="metricgrid"><div><span>Dimensões XYZ</span><strong>{asset.metrics?.dimensions.map((n) => n.toFixed(3)).join(" × ") ?? "—"} m</strong></div><div><span>Geometrias Three.js</span><strong>{asset.metrics?.geometryCount ?? "—"}</strong></div><div><span>Mesh instanciados</span><strong>{asset.metrics?.meshInstances ?? "—"}</strong></div><div><span>Triângulos da cena</span><strong>{asset.metrics?.triangles ?? "—"}</strong></div><div><span>Meshes / primitivas glTF</span><strong>{asset.metrics ? `${asset.metrics.gltfMeshes} / ${asset.metrics.gltfPrimitives}` : "—"}</strong></div><div><span>Distância entre eixos</span><strong>{asset.metrics?.wheelbase.toFixed(3) ?? "—"} m</strong></div></div><p className="hint">Inventário glTF extraído do documento carregado; contagens Three.js e dimensões medidas na cena.</p></section><section><div className="sectionhead"><span>ESTRUTURA</span><h2>Hierarquia</h2></div><div className="tree">{asset.metrics?.hierarchy.map((item, index) => <div key={index} style={{ paddingLeft: Math.min(item.depth, 5) * 10 }} className={item.name === "Vehicle_Root" || wheelNames.some((n) => n === item.name) ? "important" : ""}>{item.name}<small>{item.type}</small></div>) ?? <span>Carregando…</span>}</div></section><section><div className="sectionhead"><span>MATERIAIS</span><h2>Identificados</h2></div><ul className="materials">{asset.metrics?.materials.map((name) => <li key={name}>{name}</li>)}</ul></section><section><div className="sectionhead"><span>RENDERER</span><h2>Quadro atual</h2></div><div className="metricgrid"><div><span>FPS estimado</span><strong>{stats?.fps.toFixed(1) ?? "—"}</strong></div><div><span>Draw calls</span><strong>{stats?.drawCalls ?? "—"}</strong></div><div><span>Triângulos renderizados</span><strong>{stats?.renderedTriangles ?? "—"}</strong></div><div><span>Tempo médio / frame</span><strong>{stats?.frameMs.toFixed(1) ?? "—"} ms</strong></div></div></section></aside></div></main>;
}
