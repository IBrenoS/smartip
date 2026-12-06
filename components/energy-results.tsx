"use client";
import { useSharedScenario } from "./scenario-provider";
import { sample } from "@/lib/kinematics";
import { MARKET_PRICES } from "@/lib/scientific-market-data";

const fmt = (value: number, digits = 3) => value.toLocaleString("pt-BR", { maximumFractionDigits: digits });

export function EnergyResults() {
  const { motion, energyProfile, energySource, energyResult } = useSharedScenario();
  const { config } = motion.display;
  if (!energyProfile) return <section><div className="sectionhead"><span>ENERGIA E CUSTO</span><h2>Dados indisponíveis</h2></div><p className="hint">Selecione um perfil energético para estimar consumo e custo. O hatchback experimental não tem parâmetros energéticos próprios.</p></section>;
  if (!energyResult) return <section><div className="sectionhead"><span>ENERGIA E CUSTO</span><h2>Fora do domínio</h2></div><p className="hint">O consumo por distância exige velocidade positiva.</p></section>;
  const ratio = config.totalDistanceM === 0 ? 0 : sample(motion.display).distanceM / config.totalDistanceM;
  return <section className="energy-results">
    <div className="sectionhead"><span>ENERGIA E CUSTO</span><h2>Estimativa do percurso</h2></div>
    <p className="hint">{energyProfile.name} · {MARKET_PRICES[energySource].label} · parâmetros estimados, sem calibração comercial.</p>
    <div className="metricgrid">
      <div><span>Consumo previsto</span><strong>{fmt(energyResult.consumedQuantity, 5)} {energyResult.unit}</strong></div>
      <div><span>Consumo acumulado</span><strong>{fmt(energyResult.consumedQuantity * ratio, 5)} {energyResult.unit}</strong></div>
      <div><span>Custo previsto</span><strong>R$ {fmt(energyResult.totalCost, 2)}</strong></div>
      <div><span>Custo acumulado</span><strong>R$ {fmt(energyResult.totalCost * ratio, 2)}</strong></div>
    </div>
    <p className="hint">PBEV refere-se a ciclos urbanos e rodoviários; estes valores são do modelo simplificado a velocidade constante.</p>
  </section>;
}
