"use client";
import { useMemo } from "react";
import { physicsCurve, workForDistance } from "@/lib/physics";
import type { PhysicsParameters, PhysicsResult } from "@/lib/physics";

const fmt = (value: number, digits = 2) => value.toLocaleString("pt-BR", { maximumFractionDigits: digits, minimumFractionDigits: digits });
type Props = { parameters: PhysicsParameters; result: PhysicsResult; speedKmh: number; totalDistanceM: number; distanceM: number };

function PhysicsChart({ scenario, speedKmh }: { scenario: PhysicsParameters & { speedKmh: number; totalDistanceM: number }; speedKmh: number }) {
  const samples = useMemo(() => physicsCurve(scenario), [scenario.massKg, scenario.rollingCoefficient, scenario.dragCoefficient,
    scenario.frontalAreaM2, scenario.airDensityKgM3, scenario.gravityMs2, scenario.speedKmh, scenario.totalDistanceM]);
  const series = [
    { key: "rollingN", label: "Rolamento (N)", color: "#c77c39" },
    { key: "aerodynamicN", label: "Arrasto (N)", color: "#438fbe" },
    { key: "totalN", label: "Total (N)", color: "#1e556a" },
    { key: "powerW", label: "Potência (W)", color: "#55a47a" },
  ] as const;
  const maxSpeed = samples.at(-1)!.speedKmh;
  return <div className="physicscharts">
    <p className="hint">Curvas geradas pelo motor físico; faixa experimental 1–{fmt(maxSpeed, 0)} km/h. Cada painel possui escala própria.</p>
    {series.map(({ key, label, color }) => {
      const maxValue = Math.max(...samples.map((point) => point.result[key]), 1);
      const points = samples.map((point) => `${(point.speedKmh - 1) / (maxSpeed - 1) * 260},${80 - point.result[key] / maxValue * 72}`).join(" ");
      const markerX = (speedKmh - 1) / (maxSpeed - 1) * 260;
      return <div className="physicschart" key={key}>
        <strong>{label}</strong>
        <svg viewBox="0 0 280 96" role="img" aria-label={`${label} em função da velocidade; velocidade configurada ${fmt(speedKmh)} km/h`}>
          <line x1="0" y1="80" x2="260" y2="80" stroke="#b8cbd4" />
          <polyline points={points} fill="none" stroke={color} strokeWidth="2" />
          {speedKmh >= 1 && <line x1={markerX} y1="4" x2={markerX} y2="80" stroke="#8b6472" strokeDasharray="3 3" />}
          <text x="0" y="93" fontSize="9">1</text><text x="226" y="93" fontSize="9">{fmt(maxSpeed, 0)} km/h</text>
        </svg>
        <small>Máximo da escala: {fmt(maxValue, 1)} {key === "powerW" ? "W" : "N"}</small>
      </div>;
    })}
  </div>;
}

export function PhysicsPanel({ parameters: p, result: r, speedKmh, totalDistanceM, distanceM }: Props) {
  const scenario = { ...p, speedKmh, totalDistanceM };
  const work = workForDistance(r, distanceM);
  return <>
    <section>
      <div className="sectionhead"><span>PHYSICS LAB / RESULTADOS</span><h2>Forças e trabalho</h2></div>
      {r.domain === "stationary" ? <p className="hint" role="status">Fora do domínio do modelo em deslocamento. {r.reason} A cinemática em 0 km/h permanece válida.</p> : <>
        <div className="metricgrid">
          <div><span>Rolamento</span><strong>{fmt(r.rollingN)} N</strong></div>
          <div><span>Arrasto</span><strong>{fmt(r.aerodynamicN)} N</strong></div>
          <div><span>Resistência total</span><strong>{fmt(r.totalN)} N</strong></div>
          <div><span>Tração necessária</span><strong>{fmt(r.tractionN)} N</strong></div>
          <div><span>Força líquida</span><strong>{fmt(r.netN)} N</strong></div>
          <div><span>Potência nas rodas</span><strong>{fmt(r.powerW)} W</strong></div>
          <div><span>Trabalho acumulado</span><strong>{fmt(work ?? 0)} J</strong></div>
          <div><span>Trabalho previsto</span><strong>{fmt(r.predictedWorkJ)} J</strong></div>
        </div>
        <p className="hint">Composição: rolamento {fmt(r.rollingShare * 100, 1)}%; arrasto {fmt(r.aerodynamicShare * 100, 1)}%.</p>
        <p className="hint">Vetores: 250 N/m, limitados a 2,5 m na cena. Valores numéricos sem limitação. Rolamento é uma única resultante junto aos pneus.</p>
      </>}
      <p className="hint">Hipóteses: pista plana, ar parado, parâmetros constantes, movimento uniforme positivo. Fluxo de ar e plano frontal são ilustrativos; sem CFD.</p>
    </section>
    <section>
      <div className="sectionhead"><span>DEMONSTRAÇÃO DINÂMICA</span><h2>Equações físicas</h2></div>
      {r.domain === "moving" ? <div className="equations">
        <p><code>u = v / 3,6</code><span>v: velocidade configurada. {fmt(speedKmh)} / 3,6 = <b>{fmt(r.speedMs, 4)} m/s</b>. Conversão para SI.</span></p>
        <p><code>Fᵣ = Crr · m · g</code><span>Crr: coeficiente de rolamento; m: massa; g: gravidade. {fmt(p.rollingCoefficient, 4)} × {fmt(p.massKg)} × {fmt(p.gravityMs2)} = <b>{fmt(r.rollingN)} N</b>. Resistência aproximada constante em pista plana.</span></p>
        <p><code>Fₐ = ρ · Cd · A · u² / 2</code><span>ρ: densidade do ar; Cd: arrasto; A: área frontal; u: velocidade SI. {fmt(p.airDensityKgM3)} × {fmt(p.dragCoefficient, 4)} × {fmt(p.frontalAreaM2)} × {fmt(r.speedMs, 4)}² / 2 = <b>{fmt(r.aerodynamicN)} N</b>. Cresce com o quadrado da velocidade.</span></p>
        <p><code>Ftotal = Fᵣ + Fₐ</code><span>{fmt(r.rollingN)} + {fmt(r.aerodynamicN)} = <b>{fmt(r.totalN)} N</b>. Duas resistências incluídas.</span></p>
        <p><code>Ftração = Ftotal; Flíquida = Ftração − Ftotal</code><span>{fmt(r.tractionN)} − {fmt(r.totalN)} = <b>{fmt(r.netN)} N</b>. Equilíbrio longitudinal apenas em movimento uniforme.</span></p>
        <p><code>P = Ftração · u</code><span>{fmt(r.tractionN)} × {fmt(r.speedMs, 4)} = <b>{fmt(r.powerW)} W</b>. Potência mecânica nas rodas.</span></p>
        <p><code>W = Ftração · s</code><span>s: distância efetivamente percorrida. {fmt(r.tractionN)} × {fmt(distanceM, 3)} = <b>{fmt(work ?? 0)} J</b>; para {fmt(totalDistanceM, 3)} m: <b>{fmt(r.predictedWorkJ)} J</b>. Trabalho da tração.</span></p>
      </div> : <p className="hint">As relações de equilíbrio em movimento não são aplicadas ao veículo parado.</p>}
    </section>
    <section><div className="sectionhead"><span>INTERPRETAÇÃO GRÁFICA</span><h2>Velocidade e forças</h2></div>
      <PhysicsChart scenario={scenario} speedKmh={speedKmh} />
    </section>
  </>;
}
