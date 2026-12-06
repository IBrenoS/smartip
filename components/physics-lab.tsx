"use client";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { Box3, Vector3 } from "three";
import type { Object3D } from "three";
import { AxisAlert, AxisButton, AxisCameraToolbar, AxisContextTabs, AxisEquationBlock, AxisParameterSlider, AxisScientificChart, AxisScientificMetric, AxisScientificNumberInput, AxisScientificViewport, AxisSurface, AxisSwitch, useAxisTheme } from "@/components/axis";
import { useSharedScenario } from "./scenario-provider";
import { calculatePhysics, EXPERIMENTAL_PHYSICS, physicsCurve } from "@/lib/physics";
import type { PhysicsParameters, PhysicsResult } from "@/lib/physics";
import type { AssetMetrics } from "@/lib/asset";
import { VEHICLES } from "@/lib/vehicle-catalog";
import type { ViewName } from "@/lib/studio-types";
import { CameraRig } from "./camera-rig";
import { StudioEnvironment } from "./environment";
import { ModelErrorBoundary } from "./model-error-boundary";
import { PhysicsEffects } from "./physics-effects";
import type { EffectVisibility } from "./physics-effects";
import { Vehicle } from "./vehicle";
import "./physics-lab.css";

type Mode = "aerodynamics" | "forces" | "power";
const modes = [{ id: "aerodynamics", label: "Aerodinâmica" }, { id: "forces", label: "Forças" }, { id: "power", label: "Potência" }] as const;
const cameras = [{ id: "threeQuarter", label: "Orbital" }, { id: "front", label: "Frontal" }, { id: "side", label: "Lateral" }, { id: "top", label: "Superior" }] as const;
const fmt = (n: number, digits = 2) => n.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const operand = (n: number) => String(n).replace(".", ",");
const noopCamera = () => {};
const initialLayers: EffectVisibility = { airflow: true, aerodynamic: false, rolling: false, traction: false, frontalArea: false };

function RenderDiagnostics() {
  const { gl } = useThree();
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("diagnostics")) return;
    const publish = () => {
      gl.domElement.dataset.renderFrames = String(gl.info.render.frame);
      gl.domElement.dataset.drawCalls = String(gl.info.render.calls);
      gl.domElement.dataset.triangles = String(gl.info.render.triangles);
    };
    publish();
    const interval = window.setInterval(publish, 250);
    return () => window.clearInterval(interval);
  }, [gl]);
  return null;
}

function Parameter({ label, unit, value, positive, onCommit, disabled = false }: { label: string; unit: string; value: number; positive: boolean; onCommit: (value: number) => void; disabled?: boolean }) {
  const [draft, setDraft] = useState(String(value));
  const [error, setError] = useState("");
  useEffect(() => { setDraft(String(value)); setError(""); }, [value]);
  function commit() {
    const parsed = Number(draft.replace(",", "."));
    if (!draft.trim() || !Number.isFinite(parsed) || (positive ? parsed <= 0 : parsed < 0)) { setError(positive ? "Informe um número maior que zero." : "Informe um número não negativo."); return; }
    try { onCommit(parsed); setError(""); } catch (cause) { setError(cause instanceof Error ? cause.message : "Valor inválido."); }
  }
  return <AxisScientificNumberInput label={label} unit={unit} type="text" inputMode="decimal" value={draft} disabled={disabled} error={error} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />;
}

function Scene({ result, mode, layers, speed, area }: { result: PhysicsResult; mode: Mode; layers: EffectVisibility; speed: number; area: number }) {
  const { loadedUrl, manualAngles, motion, vehicleId } = useSharedScenario();
  const { resolvedTheme } = useAxisTheme();
  const [model, setModel] = useState<Object3D | null>(null);
  const [load, setLoad] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState<ViewName>("threeQuarter");
  const [reset, setReset] = useState(0);
  const [webgl, setWebgl] = useState<boolean | null>(null);
  useEffect(() => { const c = document.createElement("canvas"); setWebgl(Boolean(c.getContext("webgl2") || c.getContext("webgl"))); }, []);
  const onReady = useCallback((scene: Object3D, metrics: AssetMetrics) => {
    const asset = VEHICLES.find((item) => item.id === vehicleId)?.asset;
    if (!asset || loadedUrl !== asset.url || !asset.validate(metrics)) { setModel(null); setLoad("error"); setError("Asset incompatível com o contrato veicular."); return; }
    setModel(scene); setLoad("ready");
  }, [loadedUrl, vehicleId]);
  const onError = useCallback((cause: Error) => { setLoad("error"); setError(cause.message); }, []);
  const effects = layers;
  const span = model ? new Box3().setFromObject(model).getSize(new Vector3()).x : 4.3;
  const vectorScale = result.domain === "moving" ? Math.max(250, result.tractionN / (span * 0.42)) : 250;
  return <AxisScientificViewport className="physics-lab__viewport" title={{ aerodynamics: "Túnel de vento virtual", forces: "Equilíbrio longitudinal", power: "Potência e trabalho" }[mode]} subtitle={`${operand(speed)} km/h · cenário experimental`} toolbar={<div className="physics-lab__toolbar"><AxisCameraToolbar items={cameras} activeId={view} onSelect={(id) => setView(id as ViewName)} resetLabel="Restaurar" onReset={() => { setView("threeQuarter"); setReset((n) => n + 1); }} /><span className="axis-text-caption">{mode === "aerodynamics" ? "Fluxo ilustrativo · sem CFD" : `Vetores · escala comum ${fmt(vectorScale, 0)} N/m`}</span></div>} footerLeft="GLB experimental · perfil hipotético" footerRight="+X movimento · resistência −X">
    <div className="physics-lab__scene" role="img" aria-label="Veículo 3D experimental; tração no sentido do movimento e resistências no sentido oposto.">
      {!webgl ? <div className="physics-lab__load" role="status">{webgl === null ? "Verificando WebGL…" : "WebGL indisponível neste navegador."}</div> : <>
        {load !== "ready" && <div className="physics-lab__load" role="status">{load === "loading" ? "Carregando modelo 3D…" : `Falha ao carregar o GLB: ${error}`}{load === "error" && <AxisButton size="small" variant="secondary" onClick={() => { useGLTF.clear(loadedUrl); setLoad("loading"); setAttempt((n) => n + 1); }}>Tentar novamente</AxisButton>}</div>}
        <Canvas frameloop="demand" dpr={[1, 2]} gl={{ antialias: true }}>
          <RenderDiagnostics />
          <StudioEnvironment background={resolvedTheme === "dark" ? "#252b30" : "#d8dfe3"} />
          <ModelErrorBoundary key={`${loadedUrl}-${attempt}`} onError={onError}><Suspense fallback={null}><Vehicle url={loadedUrl} manualAngles={manualAngles} selected={null} wireframe={false} simulation={motion.simulation} onReady={onReady} /></Suspense></ModelErrorBoundary>
          <CameraRig view={view} reset={reset} model={model} onCamera={noopCamera} tightFit />
          <PhysicsEffects result={result} speedKmh={speed} frontalAreaM2={area} effects={effects} model={model} view={view} />
        </Canvas>
        {mode === "power" && result.domain === "moving" && <div className="physics-lab__power-overlay"><span>POTÊNCIA NAS RODAS</span><strong>{fmt(result.powerW / 1000, 3)} kW</strong></div>}
        {result.domain === "moving" && (layers.aerodynamic || layers.rolling || layers.traction) && <div className="physics-lab__force-overlay" aria-label="Legenda dos vetores de força">{layers.aerodynamic && <span className="physics-lab__drag">Arrasto · {fmt(result.aerodynamicN)} N · −X</span>}{layers.rolling && <span className="physics-lab__roll">Rolamento · {fmt(result.rollingN)} N · −X</span>}{layers.traction && <span className="physics-lab__traction">Tração · {fmt(result.tractionN)} N · +X</span>}</div>}
      </>}
    </div>
  </AxisScientificViewport>;
}

function Parameters({ layers, setLayers }: { layers: EffectVisibility; setLayers: (next: EffectVisibility) => void }) {
  const { parameters, setParameters, motion, configure, updateScenario } = useSharedScenario();
  const config = motion.display.config;
  const ready = motion.display.status === "ready";
  function physical(key: keyof PhysicsParameters, value: number) { setParameters({ ...parameters, [key]: value }); }
  function kinetic(key: "speedKmh" | "totalDistanceM", value: number) { if (ready) configure({ ...config, [key]: value }); }
  return <AxisSurface as="aside" radius="lg" padding="md" className="physics-lab__parameters">
    <p className="axis-text-caption physics-lab__eyebrow">CENÁRIO ATIVO</p><h2 className="axis-text-heading-2">Parâmetros físicos</h2><p className="axis-text-caption physics-lab__muted">Perfil hipotético · pista plana</p>
    <div className="physics-lab__parameter-fields">
      <AxisParameterSlider label="Velocidade" min={0} max={180} value={config.speedKmh} formatValue={(n) => `${operand(n)} km/h`} onChange={(n) => kinetic("speedKmh", n)} disabled={!ready || config.speedKmh > 180} />
      <Parameter label="Velocidade precisa" unit="km/h" value={config.speedKmh} positive={false} onCommit={(n) => kinetic("speedKmh", n)} disabled={!ready} />
      <Parameter label="Massa" unit="kg" value={parameters.massKg} positive disabled={!ready} onCommit={(n) => physical("massKg", n)} />
      <Parameter label="Coeficiente Cd" unit="" value={parameters.dragCoefficient} positive={false} disabled={!ready} onCommit={(n) => physical("dragCoefficient", n)} />
      <Parameter label="Área frontal" unit="m²" value={parameters.frontalAreaM2} positive disabled={!ready} onCommit={(n) => physical("frontalAreaM2", n)} />
      <Parameter label="Rolamento Crr" unit="" value={parameters.rollingCoefficient} positive={false} disabled={!ready} onCommit={(n) => physical("rollingCoefficient", n)} />
      <Parameter label="Densidade do ar" unit="kg/m³" value={parameters.airDensityKgM3} positive disabled={!ready} onCommit={(n) => physical("airDensityKgM3", n)} />
      <Parameter label="Distância" unit="m" value={config.totalDistanceM} positive={false} onCommit={(n) => kinetic("totalDistanceM", n)} disabled={!ready} />
      <Parameter label="Gravidade" unit="m/s²" value={parameters.gravityMs2} positive disabled={!ready} onCommit={(n) => physical("gravityMs2", n)} />
    </div>
    {!ready && <p className="axis-text-caption physics-lab__muted">Reinicie a simulação para editar velocidade ou distância.</p>}
    <div className="physics-lab__layers"><h3 className="axis-text-label">Camadas de visualização</h3><AxisSwitch label="Fluxo de ar ilustrativo" checked={layers.airflow} onChange={(v) => setLayers({ ...layers, airflow: v })} /><AxisSwitch label="Vetores de força" checked={layers.aerodynamic && layers.rolling && layers.traction} onChange={(v) => setLayers({ ...layers, aerodynamic: v, rolling: v, traction: v })} /><AxisSwitch label="Área frontal" checked={layers.frontalArea} onChange={(v) => setLayers({ ...layers, frontalArea: v })} /></div>
    <AxisButton size="small" variant="secondary" disabled={!ready} onClick={() => updateScenario({ ...config, speedKmh: 36, totalDistanceM: 100 }, { ...EXPERIMENTAL_PHYSICS })}>Restaurar parâmetros</AxisButton>
  </AxisSurface>;
}

function Metrics({ result, mode }: { result: PhysicsResult; mode: Mode }) {
  if (result.domain === "stationary") return <AxisAlert kind="information" title="Veículo parado">{result.reason}</AxisAlert>;
  return <div className="physics-lab__metrics"><AxisScientificMetric kind="drag" layout="compact" label="Arrasto" value={fmt(result.aerodynamicN)} unit="N" /><AxisScientificMetric kind="rolling" layout="compact" label="Rolamento" value={fmt(result.rollingN)} unit="N" /><AxisScientificMetric kind="traction" layout="compact" label="Tração" value={fmt(result.tractionN)} unit="N" /><AxisScientificMetric kind="power" layout="compact" label={mode === "power" ? "Trabalho previsto" : "Potência"} value={mode === "power" ? fmt(result.predictedWorkJ / 1000, 3) : fmt(result.powerW / 1000, 3)} unit={mode === "power" ? "kJ" : "kW"} /></div>;
}

function Demonstration({ mode, result, p, speed, distance, onAnalysis }: { mode: Mode; result: PhysicsResult; p: PhysicsParameters; speed: number; distance: number; onAnalysis: () => void }) {
  if (result.domain === "stationary") return <AxisSurface padding="md" className="physics-lab__demonstration"><p>As relações de equilíbrio em movimento não se aplicam a 0 km/h.</p><AxisButton variant="secondary" onClick={onAnalysis}>Ver cálculos e gráficos</AxisButton></AxisSurface>;
  const content = mode === "aerodynamics" ? { formula: "Fₐ = ρ · Cd · A · u² / 2", variables: "ρ: densidade do ar; Cd: coeficiente de arrasto; A: área frontal; u: velocidade em m/s.", detail: `${operand(p.airDensityKgM3)} × ${operand(p.dragCoefficient)} × ${operand(p.frontalAreaM2)} × ${operand(result.speedMs)}² / 2 ≈ ${fmt(result.aerodynamicN)} N`, note: "O arrasto cresce com o quadrado da velocidade." } : mode === "forces" ? { formula: `Ftração = Fr + Fa ≈ ${fmt(result.tractionN)} N`, variables: "Fr = Crr · m · g; Crr: rolamento; m: massa; g: gravidade; Fa: arrasto.", detail: `${operand(p.rollingCoefficient)} × ${operand(p.massKg)} × ${operand(p.gravityMs2)} ≈ ${fmt(result.rollingN)} N; ${operand(result.rollingN)} + ${operand(result.aerodynamicN)} ≈ ${fmt(result.totalN)} N`, note: `Força longitudinal líquida ≈ ${fmt(result.netN)} N.` } : { formula: `P = Ftotal · u ≈ ${fmt(result.powerW / 1000, 3)} kW`, variables: "Ftotal: força resistiva total; u: velocidade em m/s; s: distância; W: trabalho mecânico.", detail: `${operand(result.totalN)} × ${operand(result.speedMs)} ≈ ${fmt(result.powerW)} W; W = ${operand(result.totalN)} × ${operand(distance)} ≈ ${fmt(result.predictedWorkJ / 1000, 3)} kJ`, note: "Trabalho mecânico não representa energia consumida pela fonte." };
  return <AxisSurface padding="md" className="physics-lab__demonstration"><div><p className="axis-text-caption physics-lab__eyebrow">DEMONSTRAÇÃO MATEMÁTICA</p><h2 className="axis-text-heading-3">{content.formula}</h2><p className="axis-text-caption physics-lab__muted">{content.variables}</p><p className="axis-text-caption physics-lab__muted">u = {operand(speed)} / 3,6 = {operand(result.speedMs)} m/s · {content.detail}</p><p className="axis-text-caption physics-lab__muted">{content.note}</p></div><AxisButton variant="secondary" onClick={onAnalysis}>Ver cálculos e gráficos</AxisButton></AxisSurface>;
}

function Analysis({ result, p, speed, distance, onBack }: { result: PhysicsResult; p: PhysicsParameters; speed: number; distance: number; onBack: () => void }) {
  const curve = useMemo(() => {
    const samples = physicsCurve({ ...p, speedKmh: speed, totalDistanceM: distance });
    if (speed > 0 && !samples.some((sample) => sample.speedKmh === speed)) {
      const selected = calculatePhysics({ ...p, speedKmh: speed, totalDistanceM: distance });
      if (selected.domain === "moving") samples.push({ speedKmh: speed, result: selected });
      samples.sort((a, b) => a.speedKmh - b.speedKmh);
    }
    return samples;
  }, [p, speed, distance]);
  const maxSpeed = curve.at(-1)?.speedKmh ?? 180;
  const minSpeed = curve[0]?.speedKmh ?? 1;
  const maxForce = Math.ceil(Math.max(...curve.map((point) => point.result.totalN)) / 100) * 100 || 1;
  const series = [
    { id: "drag", label: "Arrasto", tone: "drag" as const, points: curve.map(({ speedKmh: x, result: y }) => ({ x, y: y.aerodynamicN })), highlightValue: result.domain === "moving" ? `${fmt(result.aerodynamicN)} N` : "fora do domínio" },
    { id: "rolling", label: "Rolamento", tone: "rolling" as const, points: curve.map(({ speedKmh: x, result: y }) => ({ x, y: y.rollingN })), highlightValue: result.domain === "moving" ? `${fmt(result.rollingN)} N` : "fora do domínio" },
    { id: "traction", label: "Tração", tone: "traction" as const, points: curve.map(({ speedKmh: x, result: y }) => ({ x, y: y.totalN })), highlightValue: result.domain === "moving" ? `${fmt(result.tractionN)} N` : "fora do domínio" },
  ];
  const powerSeries = [{ id: "power", label: "Potência mecânica (kW)", tone: "accent" as const, points: curve.map(({ speedKmh: x, result: y }) => ({ x, y: y.powerW / 1000 })), highlightValue: result.domain === "moving" ? `${fmt(result.powerW / 1000, 3)} kW` : "fora do domínio" }];
  const workSeries = [{ id: "work", label: "Trabalho em distância fixa (kJ)", tone: "traction" as const, points: curve.map(({ speedKmh: x, result: y }) => ({ x, y: y.predictedWorkJ / 1000 })), highlightValue: result.domain === "moving" ? `${fmt(result.predictedWorkJ / 1000, 3)} kJ` : "fora do domínio" }];
  const maxPower = Math.ceil((curve.at(-1)?.result.powerW ?? 0) / 1000) || 1;
  const maxWork = Math.ceil((curve.at(-1)?.result.predictedWorkJ ?? 0) / 1000) || 1;
  return <><header className="physics-lab__heading"><div><p className="axis-text-caption physics-lab__eyebrow">PHYSICS LAB / ANÁLISE</p><h1 className="axis-text-heading-1">Cálculos e gráficos</h1><p className="axis-text-body-small physics-lab__muted">{operand(speed)} km/h · {operand(distance)} m · perfil hipotético · sem vento</p></div><AxisButton variant="secondary" onClick={onBack}>Voltar ao laboratório</AxisButton></header><div className="physics-lab__analysis"><div className="physics-lab__analysis-steps">
    {result.domain === "moving" ? <><AxisEquationBlock eyebrow="PHYSICS LAB / EQUATION 02" title="Resistência aerodinâmica" fraction={{ lhs: "Fₐ =", numerator: "ρ · Cd · A · u²", denominator: "2" }} substitution={`(${operand(p.airDensityKgM3)} × ${operand(p.dragCoefficient)} × ${operand(p.frontalAreaM2)} × ${operand(result.speedMs)}²) / 2`} resultValue={`≈ ${fmt(result.aerodynamicN)} N`} interpretation="O arrasto cresce com o quadrado da velocidade." />
      <AxisSurface padding="sm"><span className="axis-text-caption">CONVERSÃO DE VELOCIDADE</span><p className="axis-text-heading-3">u = {operand(speed)} / 3,6 = {operand(result.speedMs)} m/s</p></AxisSurface>
      <AxisSurface padding="sm"><span className="axis-text-caption">RESISTÊNCIA AO ROLAMENTO</span><p className="axis-text-heading-3">Fr = {operand(p.rollingCoefficient)} × {operand(p.massKg)} × {operand(p.gravityMs2)} ≈ {fmt(result.rollingN)} N</p></AxisSurface>
      <AxisSurface padding="sm"><span className="axis-text-caption">EQUILÍBRIO LONGITUDINAL</span><p className="axis-text-heading-3">Ftração = {operand(result.rollingN)} + {operand(result.aerodynamicN)} ≈ {fmt(result.tractionN)} N</p><p className="axis-text-caption">Fresultante ≈ {fmt(result.netN)} N</p></AxisSurface></> : <AxisAlert kind="information" title="Fora do domínio">{result.reason}</AxisAlert>}
  </div><div className="physics-lab__analysis-charts"><AxisScientificChart title="Forças (N) em função da velocidade" xAxisLabel="Velocidade (km/h)" xDomain={[minSpeed, maxSpeed]} yDomain={[0, maxForce]} xTicks={[minSpeed, Math.round(maxSpeed / 4), Math.round(maxSpeed / 2), Math.round(maxSpeed * 3 / 4), Math.round(maxSpeed)]} yTicks={[0, maxForce / 4, maxForce / 2, maxForce * 3 / 4, maxForce]} series={series} referenceX={speed > 0 ? speed : undefined} referenceLabel={speed > 0 ? `Seleção: ${operand(speed)} km/h` : "0 km/h fora do domínio"} />
    <AxisScientificChart title="Potência mecânica (kW)" xAxisLabel="Velocidade (km/h)" xDomain={[minSpeed, maxSpeed]} yDomain={[0, maxPower]} xTicks={[minSpeed, Math.round(maxSpeed / 2), Math.round(maxSpeed)]} yTicks={[0, maxPower / 2, maxPower]} series={powerSeries} referenceX={speed > 0 ? speed : undefined} referenceLabel={`Distância fixa: ${fmt(distance)} m`} />
    <AxisScientificChart title="Trabalho previsto (kJ)" xAxisLabel="Velocidade (km/h)" xDomain={[minSpeed, maxSpeed]} yDomain={[0, maxWork]} xTicks={[minSpeed, Math.round(maxSpeed / 2), Math.round(maxSpeed)]} yTicks={[0, maxWork / 2, maxWork]} series={workSeries} referenceX={speed > 0 ? speed : undefined} referenceLabel={`Distância fixa: ${fmt(distance)} m`} />
    {result.domain === "moving" && <><AxisSurface padding="sm"><span className="axis-text-caption">POTÊNCIA MECÂNICA NAS RODAS</span><p className="axis-text-heading-3">P = {operand(result.totalN)} × {operand(result.speedMs)} ≈ {fmt(result.powerW)} W</p></AxisSurface><AxisSurface padding="sm"><span className="axis-text-caption">TRABALHO PREVISTO EM {operand(distance)} M</span><p className="axis-text-heading-3">W = {operand(result.totalN)} × {operand(distance)} ≈ {fmt(result.predictedWorkJ / 1000, 3)} kJ</p></AxisSurface></>}
  </div></div><p className="axis-text-caption physics-lab__analysis-note">Domínio: {operand(minSpeed)}–{fmt(maxSpeed, 0)} km/h; demais parâmetros e distância constantes. P(v) = Ftotal(v) · v/3,6; W(v) = Ftotal(v) · {operand(distance)} m. Modelo longitudinal simplificado, sem calibração comercial. Trabalho mecânico não equivale ao consumo de combustível nem à energia retirada da bateria.</p></>;
}

export function PhysicsLab() {
  const { parameters, motion } = useSharedScenario();
  const [mode, setMode] = useState<Mode>("aerodynamics");
  const [analysis, setAnalysis] = useState(false);
  const [layers, setLayers] = useState<EffectVisibility>(initialLayers);
  const config = motion.display.config;
  const result = useMemo(() => calculatePhysics({ ...parameters, speedKmh: config.speedKmh, totalDistanceM: config.totalDistanceM }), [parameters, config.speedKmh, config.totalDistanceM]);
  function changeMode(next: string) { const selected = modes.find((item) => item.id === next); if (!selected) return; setMode(selected.id); setLayers({ airflow: selected.id === "aerodynamics", aerodynamic: selected.id === "forces", rolling: selected.id === "forces", traction: selected.id === "forces", frontalArea: false }); }
  return <div className="physics-lab">{analysis ? <Analysis result={result} p={parameters} speed={config.speedKmh} distance={config.totalDistanceM} onBack={() => setAnalysis(false)} /> : <><header className="physics-lab__heading"><div><p className="axis-text-caption physics-lab__eyebrow">PHYSICS LAB</p><h1 className="axis-text-heading-1">Fenômenos físicos</h1><p className="axis-text-body-small physics-lab__muted">Investigue as forças que atuam no movimento uniforme.</p></div><Link href="/simulation" className="axis-button axis-button--secondary axis-button--medium">Simular percurso</Link></header><AxisContextTabs ariaLabel="Modos do Physics Lab" mode="selection" items={modes} value={mode} onChange={changeMode} /><div className="physics-lab__layout"><div className="physics-lab__main"><Scene result={result} mode={mode} layers={layers} speed={config.speedKmh} area={parameters.frontalAreaM2} /><Metrics result={result} mode={mode} /><Demonstration mode={mode} result={result} p={parameters} speed={config.speedKmh} distance={config.totalDistanceM} onAnalysis={() => setAnalysis(true)} /></div><Parameters layers={layers} setLayers={setLayers} /></div></>}</div>;
}
