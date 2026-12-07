"use client";
import { useSharedScenario } from "./scenario-provider";
import { sample } from "@/lib/kinematics";
import { MARKET_PRICES } from "@/lib/scientific-market-data";

const fmt = (value: number, digits = 3) => value.toLocaleString("pt-BR", { maximumFractionDigits: digits });

export function EnergyResults() {
  const { motion, vehicle, energyProfile, energySource, energyResult } = useSharedScenario();
  const { config } = motion.display;
  if (!energyResult) {
    return (
      <section>
        <div className="sectionhead">
          <span>ENERGIA E CUSTO</span>
          <h2>Fora do domínio</h2>
        </div>
        <p className="hint">O consumo por distância exige velocidade positiva.</p>
      </section>
    );
  }
  const ratio = config.totalDistanceM === 0 ? 0 : sample(motion.display).distanceM / config.totalDistanceM;
  return (
    <section className="energy-results">
      <div className="sectionhead">
        <span>ENERGIA E CUSTO</span>
        <h2>Estimativa do percurso</h2>
      </div>
      <p className="hint">
        {vehicle.title} ({energyProfile.powertrain}) · {MARKET_PRICES[energySource].label} · velocidade constante.
      </p>
      <div className="metricgrid">
        <div>
          <span>Consumo previsto</span>
          <strong>
            {fmt(energyResult.consumedQuantity, 5)} {energyResult.unit}
          </strong>
        </div>
        <div>
          <span>Consumo acumulado</span>
          <strong>
            {fmt(energyResult.consumedQuantity * ratio, 5)} {energyResult.unit}
          </strong>
        </div>
        <div>
          <span>Custo previsto</span>
          <strong>R$ {fmt(energyResult.totalCost, 2)}</strong>
        </div>
        <div>
          <span>Custo acumulado</span>
          <strong>R$ {fmt(energyResult.totalCost * ratio, 2)}</strong>
        </div>
      </div>
    </section>
  );
}
