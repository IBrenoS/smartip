"use client";

import { useMemo, useRef, useState } from "react";
import { AxisButton } from "@/components/axis";
import { evaluateOptimization } from "@/lib/optimization";
import type { OptimizationPoint, OptimizationResult } from "@/lib/optimization";

export type Curve = "total" | "specific" | "first" | "second" | "duration" | "cost";
export const curveGroups: readonly { label: string; options: readonly { id: Curve; label: string }[] }[] = [
  { label: "Consumo", options: [{ id: "total", label: "Consumo total Q(v)" }, { id: "specific", label: "Consumo por quilômetro q(v)" }] },
  { label: "Derivadas", options: [{ id: "first", label: "Primeira derivada Q′(v)" }, { id: "second", label: "Segunda derivada Q″(v)" }] },
  { label: "Tempo e custo", options: [{ id: "duration", label: "Tempo T(v)" }, { id: "cost", label: "Custo K(v)" }] },
];

const SUPER: Readonly<Record<string, string>> = { "-": "⁻", "+": "⁺", "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };
const superscript = (value: string) => [...value].map((digit) => SUPER[digit] ?? digit).join("");
export const formatValue = (value: number, digits = 4) => {
  if (value !== 0 && (Math.abs(value) < 0.001 || Math.abs(value) >= 1e6)) {
    const [mantissa, exponent] = value.toExponential(3).split("e");
    return `${new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(Number(mantissa))} × 10${superscript(exponent)}`;
  }
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(value);
};
export const money = (value: number) =>
  value !== 0 && (Math.abs(value) >= 1e15 || Math.abs(value) < 0.005)
    ? formatValue(value)
    : new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
export const time = (hours: number) => {
  const minutes = Math.round(hours * 60);
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min`;
};
export function valueAt(point: OptimizationPoint, curve: Curve): number {
  switch (curve) {
    case "specific": return point.specificQuantity;
    case "total": return point.totalQuantity;
    case "duration": return point.durationH;
    case "cost": return point.cost;
    case "first": return point.first.total;
    case "second": return point.second.total;
  }
}
export function curveUnit(result: OptimizationResult, curve: Curve): string {
  if (curve === "duration") return "h";
  if (curve === "cost") return "R$";
  if (curve === "total") return result.unit;
  if (curve === "first") return `${result.unit}/(km/h)`;
  if (curve === "second") return `${result.unit}/(km/h)²`;
  return `${result.unit}/km`;
}
export function interpretation(result: OptimizationResult, curve: Curve): string {
  const qVaries = result.coefficients.b !== 0 || result.coefficients.c !== 0;
  switch (curve) {
    case "total":
      return result.distanceKm === 0
        ? "Com distância zero, Q(v) = 0 em toda a faixa; q(v) ainda pode variar. Toda velocidade admissível minimiza o consumo total."
        : result.minimumSpeeds === "entire-interval"
          ? "Q(v) é constante em toda a faixa admissível; todas essas velocidades minimizam o consumo total."
        : result.interval.minKmh === result.interval.maxKmh
          ? "Há uma única velocidade admissível: ela é mínimo e máximo restritos ao conjunto. Q não é constante em todo o domínio."
          : `Q representa o consumo da viagem. ${result.monotonic
              .map(
                ({ interval, behavior }) =>
                  `${behavior === "decreasing" ? "Decresce" : behavior === "increasing" ? "Cresce" : "Permanece constante"} de ${formatValue(interval.minKmh, 2)} até ${formatValue(interval.maxKmh, 2)} km/h (${behavior === "decreasing" ? "Q′ < 0" : behavior === "increasing" ? "Q′ > 0" : "Q′ = 0"})`,
              )
              .join("; ")}. O mínimo energético é ${formatValue(result.minimum.speedKmh, 2)} km/h.`;
    case "specific":
      return qVaries
        ? `q mede consumo por quilômetro e ${result.concavity === "strictly-convex" ? "é estritamente convexa" : "exige análise de curvatura"}. ${result.critical.admissibleSpeedKmh === null ? "Seu ponto crítico está fora da faixa admissível." : `Seu mínimo próprio na faixa ocorre em ${formatValue(result.critical.admissibleSpeedKmh, 2)} km/h.`} Mesmo com d = 0, q pode variar com a velocidade.`
        : "q é constante porque seus termos variáveis são nulos.";
    case "first":
      return result.distanceKm === 0
        ? "Q′(v) = 0 em toda a faixa; a derivada de q pode ser diferente de zero."
        : `Q′ negativo indica queda de Q e Q′ positivo indica crescimento. ${result.critical.admissibleSpeedKmh === null ? "Não há ponto estacionário interior admissível." : `Q′ zera em ${formatValue(result.critical.admissibleSpeedKmh, 2)} km/h.`}`;
    case "second":
      return result.distanceKm === 0
        ? "Q″(v) = 0 porque a distância é zero; isso não torna q constante."
        : "Q″ positivo indica convexidade de Q e classifica um ponto estacionário interior como mínimo local; os extremos absolutos exigem comparar os limites do intervalo analisado.";
    case "duration":
      return result.distanceKm === 0
        ? "T(v) = 0 para qualquer velocidade admissível quando a distância é zero."
        : "T(v) = d/v diminui quando a velocidade aumenta. O mínimo de consumo marcado não representa o menor tempo da viagem.";
    case "cost":
      return result.price === 0
        ? "Com preço zero, K(v) = 0 em toda a faixa; Q e sua velocidade de mínimo consumo não mudam."
        : result.chargeEfficiency === null
          ? "K(v) = pQ(v); com preço positivo, o custo acompanha o consumo total."
          : "K(v) = pQ(v)/ηrecarga: Q é energia retirada da bateria e o custo considera a energia necessária da rede.";
  }
}

type Marker = { speed: number; labels: string[] };

const VB_W = 680;
const VB_H = 340;
const X_LEFT = 96;
const X_RIGHT = 612;
const Y_TOP = 36;
const Y_BOTTOM = 282;

export function MathGraph({
  result,
  curve,
  enlarged = false,
}: {
  result: OptimizationResult;
  curve: Curve;
  enlarged?: boolean;
}) {
  const [probe, setProbe] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);

  const { minKmh, maxKmh } = result.interval;
  const inspectedSpeed = probe === null ? result.reference.speedKmh : Math.min(maxKmh, Math.max(minKmh, probe));
  const inspected = evaluateOptimization(result, inspectedSpeed);
  const samples = useMemo(() => {
    const speeds = Array.from(
      { length: 101 },
      (_, index) => Math.min(maxKmh, Math.max(minKmh, minKmh + ((maxKmh - minKmh) * index) / 100)),
    );
    speeds.push(minKmh, maxKmh, result.reference.speedKmh, result.minimum.speedKmh, result.maximum.speedKmh);
    if (result.critical.admissibleSpeedKmh !== null) speeds.push(result.critical.admissibleSpeedKmh);
    return [...new Set(speeds)]
      .sort((a, b) => a - b)
      .map((speed) => evaluateOptimization(result, speed));
  }, [result, minKmh, maxKmh]);

  const values = samples.map((point) => valueAt(point, curve));
  const low = Math.min(...values);
  const high = Math.max(...values);
  const scale = Math.max(Math.abs(low), Math.abs(high)) || 1;
  const scaledLow = low / scale;
  const scaledHigh = high / scale;
  const span = scaledHigh - scaledLow;
  const margin = span > 0 ? span * 0.12 : Math.max(Math.abs(scaledHigh) * 0.02, 0.02);
  const yMin = scaledLow - margin;
  const yMax = scaledHigh + margin;
  const x = (speed: number) =>
    minKmh === maxKmh ? (X_LEFT + X_RIGHT) / 2 : X_LEFT + ((speed - minKmh) / (maxKmh - minKmh)) * (X_RIGHT - X_LEFT);
  const y = (value: number) => Y_BOTTOM - ((value / scale - yMin) / (yMax - yMin)) * (Y_BOTTOM - Y_TOP);
  const yTicks = span === 0 ? [high] : [high, scale * (scaledLow + span / 2), low];
  const graphReady =
    [scale, yMin, yMax, yMax - yMin, ...yTicks, ...samples.flatMap((point) => [x(point.speedKmh), y(valueAt(point, curve))])]
      .every(Number.isFinite) && yMax > yMin;

  const markerMap = new Map<number, string[]>();
  function addMarker(speed: number, label: string) {
    markerMap.set(speed, [...(markerMap.get(speed) ?? []), label]);
  }
  addMarker(minKmh, "Velocidade mínima");
  if (maxKmh !== minKmh) addMarker(maxKmh, "Velocidade máxima");
  addMarker(result.reference.speedKmh, "Velocidade de referência");
  const constantQ = result.distanceKm === 0 || (result.coefficients.b === 0 && result.coefficients.c === 0);
  if (!constantQ && result.minimumSpeeds !== "entire-interval") addMarker(result.minimum.speedKmh, "Mínimo de consumo");
  if (!constantQ && result.maximumSpeeds !== "entire-interval") {
    result.maximumSpeeds.forEach((speed) => addMarker(speed, "Máximo de consumo"));
  }
  if (curve === "specific" && result.critical.admissibleSpeedKmh !== null && result.coefficients.b > 0 && result.coefficients.c > 0) {
    addMarker(result.critical.admissibleSpeedKmh, "Mínimo de q");
  }
  const markers: Marker[] = [...markerMap].map(([speed, labels]) => ({ speed, labels }));
  const tangent =
    (curve === "specific" || (curve === "total" && result.distanceKm > 0)) &&
    result.critical.admissibleSpeedKmh !== null &&
    result.critical.admissibleSpeedKmh > minKmh &&
    result.critical.admissibleSpeedKmh < maxKmh;
  const tangentSpeed = result.critical.admissibleSpeedKmh ?? minKmh;
  const ticks = minKmh === maxKmh ? [minKmh] : [minKmh, (minKmh + maxKmh) / 2, maxKmh];

  function updateProbeFromPointer(clientX: number) {
    if (minKmh === maxKmh || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((clientX - rect.left) / rect.width) * VB_W;
    const ratio = Math.max(0, Math.min(1, (svgX - X_LEFT) / (X_RIGHT - X_LEFT)));
    setProbe(minKmh + ratio * (maxKmh - minKmh));
  }

  return (
    <div className={`math-graph ${enlarged ? "math-graph--enlarged" : ""}`}>
      <div className="math-graph__plot">
        {graphReady ? (
          <svg
            ref={svgRef}
            viewBox={`0 0 ${VB_W} ${VB_H}`}
            role="img"
            aria-label={`Gráfico de ${curveGroups.flatMap((group) => group.options).find((item) => item.id === curve)?.label} por velocidade`}
            onPointerDown={(event) => {
              if (minKmh === maxKmh) return;
              draggingRef.current = true;
              updateProbeFromPointer(event.clientX);
            }}
            onPointerMove={(event) => {
              if (!draggingRef.current) return;
              updateProbeFromPointer(event.clientX);
            }}
            onPointerUp={() => {
              draggingRef.current = false;
            }}
            onPointerLeave={() => {
              draggingRef.current = false;
            }}
          >
            {yTicks.map((value, index) => (
              <g key={index}>
                <line x1={X_LEFT} x2={X_RIGHT} y1={y(value)} y2={y(value)} stroke="var(--axis-divider)" />
                <text x={X_LEFT - 14} y={y(value) + 4} textAnchor="end" fill="var(--axis-text-secondary)" fontSize="13">
                  {formatValue(value, 3)}
                </text>
              </g>
            ))}
            {ticks.map((speed, index) => (
              <g key={index}>
                <line x1={x(speed)} x2={x(speed)} y1={Y_BOTTOM} y2={Y_BOTTOM + 6} stroke="var(--axis-text-secondary)" />
                <text
                  x={x(speed)}
                  y={Y_BOTTOM + 22}
                  textAnchor={index === 0 ? "start" : index === ticks.length - 1 ? "end" : "middle"}
                  fill="var(--axis-text-secondary)"
                  fontSize="13"
                >
                  {formatValue(speed, 2)}
                </text>
              </g>
            ))}
            {(curve === "first" || curve === "second") && yMin <= 0 && yMax >= 0 && (
              <g>
                <line
                  x1={X_LEFT}
                  x2={X_RIGHT}
                  y1={y(0)}
                  y2={y(0)}
                  stroke="var(--axis-warning)"
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                />
                <text x={X_RIGHT + 6} y={y(0) + 4} fill="var(--axis-warning)" fontSize="12">
                  zero
                </text>
              </g>
            )}
            <polyline
              points={samples.map((point) => `${x(point.speedKmh).toFixed(2)},${y(valueAt(point, curve)).toFixed(2)}`).join(" ")}
              fill="none"
              stroke="var(--axis-accent)"
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            {tangent && (
              <line
                x1={x(tangentSpeed) - 34}
                x2={x(tangentSpeed) + 34}
                y1={y(valueAt(evaluateOptimization(result, tangentSpeed), curve))}
                y2={y(valueAt(evaluateOptimization(result, tangentSpeed), curve))}
                stroke="var(--axis-warning)"
                strokeWidth="2"
                strokeDasharray="4 2"
              />
            )}
            {markers.map(({ speed, labels }) => {
              const point = evaluateOptimization(result, speed);
              const px = x(speed);
              const py = y(valueAt(point, curve));
              return (
                <g key={speed} aria-label={`${labels.join(", ")}: ${formatValue(speed, 2)} km/h`}>
                  {labels.some((label) => label === "Velocidade mínima" || label === "Velocidade máxima") && (
                    <rect
                      x={px - 11}
                      y={py - 11}
                      width="22"
                      height="22"
                      transform={`rotate(45 ${px} ${py})`}
                      fill="none"
                      stroke="var(--axis-information)"
                      strokeWidth="1.8"
                    />
                  )}
                  {labels.includes("Máximo de consumo") && (
                    <circle cx={px} cy={py} r="11" fill="none" stroke="var(--axis-error)" strokeWidth="2" />
                  )}
                  {labels.includes("Mínimo de consumo") && (
                    <circle cx={px} cy={py} r="7" fill="var(--axis-accent)" stroke="var(--axis-surface)" strokeWidth="1.5" />
                  )}
                  {labels.includes("Mínimo de q") && (
                    <circle
                      cx={px}
                      cy={py}
                      r="14"
                      fill="none"
                      stroke="var(--axis-accent)"
                      strokeWidth="1.5"
                      strokeDasharray="3 2"
                    />
                  )}
                  {labels.includes("Velocidade de referência") && (
                    <rect x={px - 3.5} y={py - 3.5} width="7" height="7" fill="var(--axis-warning)" />
                  )}
                </g>
              );
            })}
            <line
              x1={x(inspectedSpeed)}
              x2={x(inspectedSpeed)}
              y1={Y_TOP}
              y2={Y_BOTTOM}
              stroke="var(--axis-text-secondary)"
              strokeDasharray="3 4"
            />
            <circle
              cx={x(inspectedSpeed)}
              cy={y(valueAt(inspected, curve))}
              r="5"
              fill="var(--axis-surface)"
              stroke="var(--axis-text-primary)"
              strokeWidth="2"
            />
            <text x={(X_LEFT + X_RIGHT) / 2} y={VB_H - 8} textAnchor="middle" fill="var(--axis-text-secondary)" fontSize="13">
              Velocidade (km/h) — clique ou arraste sobre a curva para consultar pontos
            </text>
          </svg>
        ) : (
          <p role="status">
            O motor calculou valores finitos, mas esta faixa não pode ser representada no gráfico com precisão numérica. Ajuste os parâmetros para visualizar a curva.
          </p>
        )}
      </div>
      <div className="math-graph__readout">
        <label htmlFor="math-probe">
          Velocidade consultada: <strong>{formatValue(inspectedSpeed, 2)} km/h</strong>
        </label>
        <input
          id="math-probe"
          type="range"
          min={minKmh}
          max={maxKmh}
          step="any"
          value={inspectedSpeed}
          disabled={minKmh === maxKmh}
          onChange={(event) => setProbe(Number(event.target.value))}
        />
        <strong>
          {formatValue(valueAt(inspected, curve), 6)} {curveUnit(result, curve)}
        </strong>
        <AxisButton variant="ghost" onClick={() => setProbe(null)} disabled={probe === null}>
          Voltar à velocidade de referência
        </AxisButton>
      </div>
      <p className="math-graph__legend">
        <span>
          <i className="math-marker-key math-marker-key--curve" aria-hidden="true" />
          {curveGroups.flatMap((group) => group.options).find((item) => item.id === curve)?.label}
        </span>
        <span>
          <i className="math-marker-key math-marker-key--probe" aria-hidden="true" />
          Consulta
        </span>
        {tangent && <span>Tangente horizontal de {curve === "specific" ? "q" : "Q"}</span>}
      </p>
      {curve !== "total" && (
        <p className="math-graph__context">
          Os marcadores de mínimo e máximo de consumo referem-se a Q; podem coincidir ou não com os extremos da função exibida.
          {curve === "specific" && result.distanceKm === 0
            ? " O anel tracejado identifica o mínimo próprio de q quando há crítico admissível."
            : ""}
        </p>
      )}
      <ul className="math-graph__markers">
        {markers.map(({ speed, labels }) => (
          <li key={speed}>
            <strong>{formatValue(speed, 2)} km/h</strong>
            {labels.map((label) => (
              <span className="math-marker-tag" key={label}>
                <i
                  className={`math-marker-key math-marker-key--${
                    label === "Velocidade de referência"
                      ? "reference"
                      : label === "Mínimo de consumo"
                        ? "optimum"
                        : label === "Máximo de consumo"
                          ? "maximum"
                          : label === "Mínimo de q"
                            ? "specific"
                            : "boundary"
                  }`}
                  aria-hidden="true"
                />
                {label}
              </span>
            ))}
            {labels.includes("Mínimo de consumo") && (
              <>
                {" "}
                · {formatValue(result.minimum.totalQuantity, 4)} {result.unit} em Q
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
