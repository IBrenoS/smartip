"use client";
import { wheelNames } from "@/lib/asset";
import type { AssetMetrics } from "@/lib/asset";
import { sample } from "@/lib/kinematics";
import type { SimulationState } from "@/lib/kinematics";
import type { FrameStats } from "@/lib/studio-types";
import type { PhysicsParameters, PhysicsResult } from "@/lib/physics";
import { PhysicsPanel } from "./physics-panel";

const fmt = (value: number, places = 2) =>
  value.toLocaleString("pt-BR", {
    minimumFractionDigits: places,
    maximumFractionDigits: places,
  });
const statuses = {
  ready: "PRONTO",
  running: "EM EXECUÇÃO",
  paused: "PAUSADO",
  completed: "CONCLUÍDO",
};

export function InspectorPanel({
  asset,
  simulation,
  stats,
  parameters,
  physics,
}: {
  asset: AssetMetrics | null;
  simulation: SimulationState;
  stats: FrameStats | null;
  parameters: PhysicsParameters;
  physics: PhysicsResult;
}) {
  const motion = sample(simulation);
  const { config } = simulation;
  return (
    <aside className="panel inspector">
      <section>
        <div className="sectionhead">
          <span>TELEMETRIA / ESTADO ÚNICO</span>
          <h2>{statuses[simulation.status]}</h2>
        </div>
        <div className="assetname">
          Velocidade configurada: {fmt(config.speedKmh, 2)} km/h{" "}
          <small>
            {fmt(motion.speedMs, 3)} m/s · escala temporal {config.timeScale}×
          </small>
        </div>
        <div className="progress">
          <div style={{ width: `${Math.min(100, motion.progress * 100)}%` }} />
        </div>
        <p className="hint">Progresso: {fmt(motion.progress * 100, 1)}%</p>
        <div className="metricgrid">
          <div>
            <span>Distância percorrida</span>
            <strong>{fmt(motion.distanceM, 3)} m</strong>
          </div>
          <div>
            <span>Restante</span>
            <strong>{fmt(motion.remainingM, 3)} m</strong>
          </div>
          <div>
            <span>Tempo simulado</span>
            <strong>{fmt(simulation.simulatedSeconds, 3)} s</strong>
          </div>
          <div>
            <span>Tempo real ativo</span>
            <strong>{fmt(simulation.realSeconds, 3)} s</strong>
          </div>
          <div>
            <span>Velocidade angular do cenário</span>
            <strong>{fmt(motion.omegaRadS, 3)} rad/s</strong>
          </div>
          <div>
            <span>Velocidade angular da reprodução</span>
            <strong>{fmt(motion.effectiveOmegaRadS, 3)} rad/s</strong>
          </div>
          <div>
            <span>Ângulo acumulado</span>
            <strong>{fmt(motion.thetaZRad, 3)} rad</strong>
          </div>
          <div>
            <span>Voltas</span>
            <strong>{fmt(motion.revolutions, 3)}</strong>
          </div>
          <div>
            <span>RPM da reprodução</span>
            <strong>{fmt(motion.effectiveRpm, 2)}</strong>
          </div>
        </div>
      </section>
      <PhysicsPanel parameters={parameters} result={physics} speedKmh={config.speedKmh}
        totalDistanceM={config.totalDistanceM} distanceM={motion.distanceM} />
      <section>
        <div className="sectionhead">
          <span>CÁLCULO EM TEMPO REAL</span>
          <h2>Modelo cinemático</h2>
        </div>
        <div className="equations">
          <p>
            <code>u = v / 3,6</code>
            <span>
              {fmt(config.speedKmh)} / 3,6 = <b>{fmt(motion.speedMs, 3)} m/s</b>
            </span>
          </p>
          <p>
            <code>s(t) = min(u·t, S)</code>
            <span>
              min({fmt(motion.speedMs, 3)} ×{" "}
              {fmt(simulation.simulatedSeconds, 3)},{" "}
              {fmt(config.totalDistanceM, 2)}) ={" "}
              <b>{fmt(motion.distanceM, 3)} m</b>
            </span>
          </p>
          <p>
            <code>ω = u / r</code>
            <span>
              {fmt(motion.speedMs, 3)} / {fmt(config.radiusM, 2)} ={" "}
              <b>{fmt(motion.omegaRadS, 3)} rad/s</b>
            </span>
          </p>
          <p>
            <code>θz = −s / r</code>
            <span>
              −{fmt(motion.distanceM, 3)} / {fmt(config.radiusM, 2)} ={" "}
              <b>{fmt(motion.thetaZRad, 3)} rad</b>
            </span>
          </p>
          <p>
            <code>N = |θz| / 2π</code>
            <span>{fmt(motion.revolutions, 3)} voltas</span>
          </p>
          <p>
            <code>RPM = 60ω / 2π</code>
            <span>{fmt(motion.rpm, 2)} RPM</span>
          </p>
        </div>
      </section>
      <section>
        <div className="sectionhead">
          <span>ASSET INSPECTOR</span>
          <h2>Cena carregada</h2>
        </div>
        <div className="assetname">
          smarttrip-vehicle.glb<small>Fonte: Blender / contrato do asset</small>
        </div>
        <div className="metricgrid">
          <div>
            <span>Dimensões XYZ</span>
            <strong>
              {asset?.dimensions.map((n) => fmt(n, 3)).join(" × ") ?? "—"} m
            </strong>
          </div>
          <div>
            <span>Geometrias Three.js</span>
            <strong>{asset?.geometryCount ?? "—"}</strong>
          </div>
          <div>
            <span>Mesh instanciados</span>
            <strong>{asset?.meshInstances ?? "—"}</strong>
          </div>
          <div>
            <span>Triângulos da cena</span>
            <strong>{asset?.triangles ?? "—"}</strong>
          </div>
          <div>
            <span>Meshes / primitivas glTF</span>
            <strong>
              {asset ? `${asset.gltfMeshes} / ${asset.gltfPrimitives}` : "—"}
            </strong>
          </div>
          <div>
            <span>Distância entre eixos</span>
            <strong>{asset ? fmt(asset.wheelbase, 3) : "—"} m</strong>
          </div>
        </div>
        <div className="tree">
          {asset?.hierarchy.map((item, index) => (
            <div
              key={index}
              style={{ paddingLeft: Math.min(item.depth, 5) * 10 }}
              className={
                item.name === "Vehicle_Root" ||
                wheelNames.some((n) => n === item.name)
                  ? "important"
                  : ""
              }
            >
              {item.name}
              <small>{item.type}</small>
            </div>
          )) ?? <span>Carregando…</span>}
        </div>
        <ul className="materials">
          {asset?.materials.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
      </section>
      <section>
        <div className="sectionhead">
          <span>RENDERER</span>
          <h2>Quadro atual</h2>
        </div>
        <div className="metricgrid">
          <div>
            <span>FPS estimado</span>
            <strong>{stats ? fmt(stats.fps, 1) : "—"}</strong>
          </div>
          <div>
            <span>Draw calls</span>
            <strong>{stats?.drawCalls ?? "—"}</strong>
          </div>
          <div>
            <span>Triângulos renderizados</span>
            <strong>{stats?.renderedTriangles ?? "—"}</strong>
          </div>
          <div>
            <span>Tempo médio / frame</span>
            <strong>{stats ? fmt(stats.frameMs, 1) : "—"} ms</strong>
          </div>
        </div>
      </section>
    </aside>
  );
}
