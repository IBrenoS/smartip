"use client";
import { useEffect, useState } from "react";
import { useSharedScenario } from "./scenario-provider";
import { FUEL_BLEND, FUEL_ENERGY_KWH_L, MARKET_PRICES } from "@/lib/scientific-market-data";
import { VEHICLES } from "@/lib/vehicle-catalog";

export function EnergyConfiguration() {
  const {
    motion,
    vehicleId,
    energyProfile,
    energySource,
    price,
    energyError,
    selectVehicle,
    selectEnergySource,
    setEnergyPrice,
  } = useSharedScenario();
  const [draftPrice, setDraftPrice] = useState(String(price));
  const [error, setError] = useState<string | null>(null);
  const editable = motion.display.status === "ready";
  useEffect(() => setDraftPrice(String(price)), [price]);

  function applyPrice() {
    const value = Number(draftPrice);
    if (!draftPrice.trim()) {
      setError("Informe um preço finito e não negativo");
      return;
    }
    setError(null);
    setEnergyPrice(value);
  }

  return (
    <section className="energy-config" aria-label="Veículo e fonte energética">
      <div className="sectionhead">
        <span>02 / VEÍCULO E ENERGIA</span>
        <h2>Veículo e fonte</h2>
      </div>
      <p className="hint">
        A seleção define conjuntamente o modelo 3D, o raio das rodas e o perfil físico-energético. Perfis sem GLB homologado permanecem disponíveis apenas no laboratório matemático.
      </p>
      <label className="fullfield">
        Veículo da simulação
        <select
          aria-label="Veículo da simulação"
          value={vehicleId}
          disabled={!editable}
          onChange={(event) => {
            selectVehicle(event.target.value);
            setError(null);
          }}
        >
          {VEHICLES.map((item) => (
            <option key={item.id} value={item.id} disabled={item.availability !== "available"}>
              {item.availability === "available"
                ? `${item.title} · ${item.scientificProfile.powertrain}`
                : `${item.title} · 3D indisponível (apenas matemática)`}
            </option>
          ))}
        </select>
      </label>
      {(error || energyError) && <p className="error" role="alert">{error || energyError}</p>}
      <label className="fullfield">
        Combustível ou energia
        <select
          aria-label="Combustível ou energia"
          value={energySource}
          disabled={!editable}
          onChange={(event) => {
            selectEnergySource(event.target.value as typeof energySource);
            setError(null);
          }}
        >
          {energyProfile.sources.map((source) => (
            <option key={source} value={source}>{MARKET_PRICES[source].label}</option>
          ))}
        </select>
      </label>
      <label className="fullfield">
        Preço ({MARKET_PRICES[energySource].unit})
        <input
          aria-label="Preço energético"
          type="number"
          min="0"
          step="any"
          value={draftPrice}
          disabled={!editable}
          onChange={(event) => setDraftPrice(event.target.value)}
          onBlur={applyPrice}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
        />
      </label>
      <p className="hint">
        Preço de referência: {MARKET_PRICES[energySource].location}, {MARKET_PRICES[energySource].period}.{" "}
        <a href={MARKET_PRICES[energySource].citation} target="_blank" rel="noreferrer">Fonte</a>. {MARKET_PRICES[energySource].excludes}
      </p>
      <p className="hint">
        Parâmetros físicos e energéticos internos são estimativas de demonstração; o modelo 3D não constitui calibração comercial. PBEV descreve ciclos de ensaio.
      </p>
      {energySource !== "electricity" && energySource !== "ethanol" && (
        <p className="hint">
          Mistura {FUEL_BLEND[energySource].label}: {FUEL_BLEND[energySource].renewableVolumeFraction * 100}% renovável em volume.{" "}
          <a href={FUEL_BLEND[energySource].citation} target="_blank" rel="noreferrer">Composição ANP</a>.
        </p>
      )}
      {energyProfile.pbev[energySource] && (
        <p className="hint">
          Referência de ciclo: cidade {energyProfile.pbev[energySource].urban} e estrada {energyProfile.pbev[energySource].highway}{" "}
          {energyProfile.pbev[energySource].unit}.{" "}
          <a href={energyProfile.pbev[energySource].citation} target="_blank" rel="noreferrer">Fonte PBEV</a>
        </p>
      )}
      <details className="energy-sources">
        <summary>Origem e limites dos parâmetros</summary>
        <ul>
          {Object.entries(energyProfile.evidence).map(([key, item]) => (
            <li key={key}>
              <strong>{key}</strong>: {item.value} {item.unit} · {item.classification === "estimated" ? "estimado" : "oficial"}. {item.method}
            </li>
          ))}
          <li>Eficiência: {energyProfile.energy.efficiency.value} · estimada. {energyProfile.energy.efficiency.method}</li>
          <li>
            {energyProfile.energy.kind === "electric" ? "Potência auxiliar" : "Consumo basal"}:{" "}
            {energyProfile.energy.kind === "electric" ? energyProfile.energy.auxiliaryKw.value : energyProfile.energy.basalLh.value} · estimado.
          </li>
          {energyProfile.energy.kind === "electric" && (
            <li>Eficiência de recarga: {energyProfile.energy.chargeEfficiency.value} · estimada.</li>
          )}
          {energySource !== "electricity" && (
            <li>Conteúdo energético: {FUEL_ENERGY_KWH_L[energySource].value} kWh/L · estimado. {FUEL_ENERGY_KWH_L[energySource].method}</li>
          )}
        </ul>
      </details>
    </section>
  );
}
