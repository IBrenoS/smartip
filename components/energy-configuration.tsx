"use client";
import { useEffect, useState } from "react";
import { useSharedScenario } from "./scenario-provider";
import { MARKET_PRICES } from "@/lib/scientific-market-data";
import { VEHICLES } from "@/lib/vehicle-catalog";

export function EnergyConfiguration() {
  const {
    motion,
    vehicleId,
    energyProfile,
    energySource,
    price,
    energyError,
    energyNotice,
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
    <section className="energy-config" aria-label="Veículo e combustível ou energia">
      <div className="sectionhead">
        <span>02 / VEÍCULO E ENERGIA</span>
        <h2>Veículo e combustível</h2>
      </div>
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
            <option key={item.id} value={item.id}>
              {item.title} · {item.scientificProfile.powertrain}
            </option>
          ))}
        </select>
      </label>
      <div className="fieldrow" style={{ marginTop: 10 }}>
        <label>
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
              <option key={source} value={source}>
                {MARKET_PRICES[source].label}
              </option>
            ))}
          </select>
        </label>
        <label>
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
      </div>
      {(error || energyError) && (
        <p className="error" role="alert">
          {error || energyError}
        </p>
      )}
      {energyNotice && (
        <p className="hint" role="status">
          {energyNotice}
        </p>
      )}
      <p className="hint">
        Referência: {MARKET_PRICES[energySource].location} ({MARKET_PRICES[energySource].period}).{" "}
        <a href={MARKET_PRICES[energySource].citation} target="_blank" rel="noreferrer">
          Fonte
        </a>
        . Parâmetros físicos internos são estimativas didáticas.
      </p>
    </section>
  );
}
