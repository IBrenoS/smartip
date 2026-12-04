"use client";
import { useState } from "react";
import { wheelNames } from "@/lib/asset";
import type { WheelName } from "@/lib/asset";
import { validateConfig } from "@/lib/kinematics";
import type { SimulationConfig, SimulationStatus } from "@/lib/kinematics";
import { viewLabels } from "@/lib/studio-types";
import type { ViewName } from "@/lib/studio-types";

type Props = {
  status: SimulationStatus;
  assetReady: boolean;
  config: SimulationConfig;
  onConfigure: (config: SimulationConfig) => void;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onReset: () => void;
  view: ViewName;
  onView: (view: ViewName) => void;
  onCameraReset: () => void;
  wireframe: boolean;
  grid: boolean;
  axes: boolean;
  bounds: boolean;
  onWireframe: (value: boolean) => void;
  onGrid: (value: boolean) => void;
  onAxes: (value: boolean) => void;
  onBounds: (value: boolean) => void;
  manualAngles: Record<WheelName, number>;
  selected: WheelName | null;
  onSelect: (name: WheelName) => void;
  onWheel: (name: WheelName, angle: number) => void;
  onAllWheels: (angle: number) => void;
  draftUrl: string;
  onDraftUrl: (value: string) => void;
  onLoad: () => void;
};

export function ControlPanel(props: Props) {
  const [speed, setSpeed] = useState(String(props.config.speedKmh));
  const [distance, setDistance] = useState(String(props.config.totalDistanceM));
  const [scale, setScale] = useState(String(props.config.timeScale));
  const [error, setError] = useState<string | null>(null);
  const editable = props.status === "ready";
  const commonAngle = wheelNames.every(
    (name) => props.manualAngles[name] === props.manualAngles.Wheel_FL,
  )
    ? props.manualAngles.Wheel_FL
    : null;
  const toggles: {
    label: string;
    checked: boolean;
    change: (value: boolean) => void;
  }[] = [
    { label: "Wireframe", checked: props.wireframe, change: props.onWireframe },
    { label: "Grade de referência", checked: props.grid, change: props.onGrid },
    { label: "Eixos XYZ", checked: props.axes, change: props.onAxes },
    { label: "Bounding box", checked: props.bounds, change: props.onBounds },
  ];

  function commit(): boolean {
    try {
      const config = validateConfig({
        speedKmh: Number(speed),
        totalDistanceM: Number(distance),
        timeScale: Number(scale),
        radiusM: props.config.radiusM,
      });
      if (speed.trim() === "" || distance.trim() === "")
        throw new RangeError("Preencha velocidade e distância");
      props.onConfigure(config);
      setError(null);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Parâmetros inválidos");
      return false;
    }
  }

  return (
    <aside className="panel controls">
      <section>
        <div className="sectionhead">
          <span>01 / RELÓGIO</span>
          <h2>Configuração cinemática</h2>
        </div>
        <div className="fieldrow">
          <label>
            Velocidade (km/h)
            <input
              aria-label="Velocidade km/h"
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
              aria-label="Distância total m"
              type="number"
              min="0"
              step="any"
              value={distance}
              disabled={!editable}
              onChange={(event) => setDistance(event.target.value)}
            />
          </label>
        </div>
        <label className="fullfield">
          Escala temporal
          <select
            aria-label="Escala temporal"
            value={scale}
            disabled={!editable}
            onChange={(event) => setScale(event.target.value)}
          >
            {[1, 2, 5, 10].map((value) => (
              <option value={value} key={value}>
                {value}×
              </option>
            ))}
          </select>
        </label>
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
              if (commit()) props.onStart();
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
        <p className="hint">
          A velocidade é fixa durante a execução. Para outra velocidade,
          reinicie. Em 0 km/h o cenário permanece parado até o reinício.
        </p>
      </section>
      <section>
        <div className="sectionhead">
          <span>02 / CÂMERA</span>
          <h2>Perspectivas</h2>
        </div>
        <div className="viewgrid">
          {(Object.keys(viewLabels) as ViewName[]).map((name) => (
            <button
              key={name}
              aria-pressed={props.view === name}
              onClick={() => props.onView(name)}
            >
              {viewLabels[name]}
            </button>
          ))}
        </div>
        <button className="secondary full" onClick={props.onCameraReset}>
          Restaurar câmera
        </button>
        <p className="hint">Arraste para orbitar · role para aproximar</p>
      </section>
      <section>
        <div className="sectionhead">
          <span>03 / DIAGNÓSTICO</span>
          <h2>Camadas de inspeção</h2>
        </div>
        {toggles.map(({ label, checked, change }) => (
          <label className="toggle" key={label}>
            <span>{label}</span>
            <input
              type="checkbox"
              checked={checked}
              onChange={(event) => change(event.target.checked)}
            />
          </label>
        ))}
      </section>
      <section>
        <div className="sectionhead">
          <span>04 / RIG MANUAL</span>
          <h2>Controle de rodas</h2>
        </div>
        <p className="hint">
          Disponível no estado Pronto. Avanço em +X usa rotação negativa no Z
          local.
        </p>
        {wheelNames.map((name) => (
          <div
            className={`wheel ${props.selected === name ? "selected" : ""}`}
            key={name}
          >
            <div className="wheelhead">
              <button
                aria-pressed={props.selected === name}
                onClick={() => props.onSelect(name)}
              >
                {name}
              </button>
              <strong>{props.manualAngles[name]}°</strong>
            </div>
            <input
              aria-label={`Ângulo ${name}`}
              type="range"
              min="0"
              max="360"
              value={props.manualAngles[name]}
              disabled={!editable}
              onChange={(event) =>
                props.onWheel(name, Number(event.target.value))
              }
            />
            <button
              className="textbutton"
              disabled={!editable}
              onClick={() => props.onWheel(name, 0)}
            >
              Restaurar
            </button>
          </div>
        ))}
        <div className="shared">
          <label htmlFor="shared">
            Quatro rodas{" "}
            <strong>
              {commonAngle === null ? "Misto" : `${commonAngle}°`}
            </strong>
          </label>
          <input
            id="shared"
            aria-label="Ângulo das quatro rodas"
            type="range"
            min="0"
            max="360"
            value={commonAngle ?? 0}
            disabled={!editable}
            onChange={(event) => props.onAllWheels(Number(event.target.value))}
          />
          <button
            className="secondary full"
            disabled={!editable}
            onClick={() => props.onAllWheels(0)}
          >
            Restaurar todas
          </button>
        </div>
      </section>
      <section>
        <div className="sectionhead">
          <span>05 / ASSET</span>
          <h2>Carregamento</h2>
        </div>
        <input
          aria-label="URL do GLB"
          className="url"
          value={props.draftUrl}
          onChange={(event) => props.onDraftUrl(event.target.value)}
        />
        <button className="secondary full" onClick={props.onLoad}>
          Carregar URL
        </button>
      </section>
    </aside>
  );
}
