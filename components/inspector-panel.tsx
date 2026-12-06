"use client";
import { sample } from "@/lib/kinematics";
import type { SimulationState } from "@/lib/kinematics";
import { EnergyResults } from "./energy-results";

const fmt = (value: number, places = 2) => value.toLocaleString("pt-BR", { minimumFractionDigits: places, maximumFractionDigits: places });
const statuses = { ready: "PRONTO", running: "EM EXECUÇÃO", paused: "PAUSADO", completed: "CONCLUÍDO" };

export function InspectorPanel({ simulation }: { simulation: SimulationState }) {
  const motion = sample(simulation);
  return <aside className="panel inspector">
    <section>
      <div className="sectionhead"><span>RESULTADOS DO PERCURSO</span><h2>{statuses[simulation.status]}</h2></div>
      <div className="progress" role="progressbar" aria-label="Progresso do percurso" aria-valuenow={Math.round(motion.progress * 100)} aria-valuemin={0} aria-valuemax={100}><div style={{ width: `${motion.progress * 100}%` }} /></div>
      <div className="metricgrid">
        <div><span>Velocidade</span><strong>{fmt(simulation.config.speedKmh)} km/h</strong></div>
        <div><span>Distância percorrida</span><strong>{fmt(motion.distanceM)} m</strong></div>
        <div><span>Tempo simulado</span><strong>{fmt(simulation.simulatedSeconds)} s</strong></div>
        <div><span>Progresso</span><strong>{fmt(motion.progress * 100, 1)}%</strong></div>
      </div>
    </section>
    <EnergyResults />
  </aside>;
}
