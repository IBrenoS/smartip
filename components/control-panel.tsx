"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { validateConfig } from "@/lib/kinematics";
import type { SimulationConfig, SimulationStatus } from "@/lib/kinematics";
import { useSharedScenario } from "./scenario-provider";
import { EnergyConfiguration } from "./energy-configuration";

type Props = {
  status: SimulationStatus;
  assetReady: boolean;
  config: SimulationConfig;
  onScenario: (config: SimulationConfig) => void;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onReset: () => void;
};

export function ControlPanel(props: Props) {
  const router = useRouter();
  const { importSimulationToStudy, applyStudyToSimulation } = useSharedScenario();
  const [speed, setSpeed] = useState(String(props.config.speedKmh));
  const [distance, setDistance] = useState(String(props.config.totalDistanceM));
  const [scale, setScale] = useState(String(props.config.timeScale));
  const [error, setError] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  useEffect(() => {
    setSpeed(String(props.config.speedKmh));
    setDistance(String(props.config.totalDistanceM));
    setScale(String(props.config.timeScale));
  }, [props.config.speedKmh, props.config.totalDistanceM, props.config.timeScale]);

  const editable = props.status === "ready";
  function apply(): boolean {
    try {
      if (!speed.trim() || !distance.trim()) throw new RangeError("Preencha velocidade e distância");
      props.onScenario(
        validateConfig({
          speedKmh: Number(speed),
          totalDistanceM: Number(distance),
          timeScale: Number(scale),
          radiusM: props.config.radiusM,
        }),
      );
      setError(null);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Cenário inválido");
      return false;
    }
  }

  return (
    <aside className="panel controls">
      <section>
        <div className="sectionhead">
          <span>01 / PERCURSO</span>
          <h2>Configurar deslocamento</h2>
        </div>
        <div className="fieldrow fieldrow--three">
          <label>
            Velocidade (km/h)
            <input
              aria-label="Velocidade de deslocamento km/h"
              type="number"
              min="0"
              step="any"
              value={speed}
              disabled={!editable}
              onChange={(event) => setSpeed(event.target.value)}
            />
          </label>
          <label>
            Distância (m)
            <input
              aria-label="Distância da viagem m"
              type="number"
              min="0"
              step="any"
              value={distance}
              disabled={!editable}
              onChange={(event) => setDistance(event.target.value)}
            />
          </label>
          <label>
            Escala
            <select
              aria-label="Escala temporal"
              value={scale}
              disabled={!editable}
              onChange={(event) => setScale(event.target.value)}
            >
              {[1, 2, 5, 10].map((value) => (
                <option key={value} value={value}>
                  {value}×
                </option>
              ))}
            </select>
          </label>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          <button
            className="primary"
            disabled={!editable || !props.assetReady}
            onClick={() => {
              if (apply()) props.onStart();
            }}
          >
            Iniciar
          </button>
          <button disabled={props.status !== "running"} onClick={props.onPause}>
            Pausar
          </button>
          <button disabled={props.status !== "paused"} onClick={props.onResume}>
            Retomar
          </button>
          <button
            onClick={() => {
              props.onReset();
              setError(null);
            }}
          >
            Reiniciar
          </button>
        </div>
        <p className="hint">Velocidade constante durante a reprodução. Reinicie para alterar o cenário.</p>
      </section>

      <EnergyConfiguration />

      <section>
        <div className="sectionhead">
          <span>03 / LABORATÓRIO</span>
          <h2>Integração matemática</h2>
        </div>
        <div className="actions">
          <button
            type="button"
            className="secondary"
            onClick={() => {
              const out = importSimulationToStudy();
              if (typeof out === "string") {
                setSyncNotice(out);
                return;
              }
              router.push("/mathematics");
            }}
          >
            Estudar no laboratório
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              const msg = applyStudyToSimulation("optimum");
              setSyncNotice(msg ?? "Solução otimizada do laboratório aplicada à pista uniforme.");
            }}
          >
            Utilizar solução otimizada
          </button>
        </div>
        {syncNotice && (
          <p className="hint" role="status">
            {syncNotice}
          </p>
        )}
      </section>
    </aside>
  );
}
