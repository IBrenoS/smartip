import type { HTMLAttributes } from "react";

export type AxisChartSeriesTone = "drag" | "rolling" | "traction" | "airflow" | "accent";

export interface AxisChartPoint {
  x: number;
  y: number;
}

export interface AxisChartSeries {
  id: string;
  label: string;
  tone: AxisChartSeriesTone;
  points: readonly AxisChartPoint[];
  highlightValue?: string;
}

export interface AxisScientificChartProps extends HTMLAttributes<HTMLDivElement> {
  title: string;
  xAxisLabel?: string;
  xDomain: readonly [number, number];
  yDomain: readonly [number, number];
  xTicks?: readonly number[];
  yTicks?: readonly number[];
  series: readonly AxisChartSeries[];
  referenceX?: number;
  referenceLabel?: string;
  showLegend?: boolean;
  bordered?: boolean;
}

const TONE_COLOR_VARS: Record<AxisChartSeriesTone, string> = {
  drag: "var(--axis-scientific-drag)",
  rolling: "var(--axis-scientific-roll)",
  traction: "var(--axis-scientific-traction)",
  airflow: "var(--axis-scientific-airflow)",
  accent: "var(--axis-accent)",
};

function findNearestPoint(
  points: readonly AxisChartPoint[],
  targetX: number,
): AxisChartPoint | null {
  if (points.length === 0) return null;
  let best = points[0];
  let bestDist = Math.abs(points[0].x - targetX);
  for (let i = 1; i < points.length; i += 1) {
    const dist = Math.abs(points[i].x - targetX);
    if (dist < bestDist) {
      best = points[i];
      bestDist = dist;
    }
  }
  return best;
}

export function AxisScientificChart({
  title,
  xAxisLabel,
  xDomain,
  yDomain,
  xTicks = [],
  yTicks = [],
  series,
  referenceX,
  referenceLabel,
  showLegend = true,
  bordered = false,
  className = "",
  ...rest
}: AxisScientificChartProps) {
  const width = 480;
  const height = 220;
  const padLeft = 42;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 30;
  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;

  const [xMin, xMax] = xDomain;
  const [yMin, yMax] = yDomain;
  const xSpan = xMax - xMin || 1;
  const ySpan = yMax - yMin || 1;

  const mapX = (x: number) => padLeft + ((x - xMin) / xSpan) * plotWidth;
  const mapY = (y: number) => padTop + plotHeight - ((y - yMin) / ySpan) * plotHeight;

  const refLineX =
    referenceX !== undefined && Number.isFinite(referenceX)
      ? Math.min(padLeft + plotWidth, Math.max(padLeft, mapX(referenceX)))
      : null;

  return (
    <div
      className={`axis-scientific-chart ${bordered ? "axis-surface--bordered" : ""} ${className}`.trim()}
      {...rest}
    >
      <div className="axis-text-heading-2">{title}</div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="axis-scientific-chart__svg"
        role="img"
        aria-label={title}
      >
        <title>{title}</title>

        {/* Linhas de grade horizontais (Y) */}
        {yTicks.map((tick) => {
          const yPos = mapY(tick);
          return (
            <g key={`y-${tick}`}>
              <line
                x1={padLeft}
                y1={yPos}
                x2={padLeft + plotWidth}
                y2={yPos}
                stroke="var(--axis-divider)"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={yPos + 4}
                textAnchor="end"
                fill="var(--axis-text-secondary)"
                fontSize="11"
                fontFamily="var(--axis-font-sans)"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* Linhas de grade verticais (X) */}
        {xTicks.map((tick) => {
          const xPos = mapX(tick);
          return (
            <g key={`x-${tick}`}>
              <line
                x1={xPos}
                y1={padTop}
                x2={xPos}
                y2={padTop + plotHeight}
                stroke="var(--axis-divider)"
                strokeWidth="1"
              />
              <text
                x={xPos}
                y={padTop + plotHeight + 18}
                textAnchor="middle"
                fill="var(--axis-text-secondary)"
                fontSize="11"
                fontFamily="var(--axis-font-sans)"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* Eixo base X/Y */}
        <rect
          x={padLeft}
          y={padTop}
          width={plotWidth}
          height={plotHeight}
          fill="none"
          stroke="var(--axis-divider)"
          strokeWidth="1"
        />

        {/* Marcador vertical de referência */}
        {refLineX !== null && (
          <line
            x1={refLineX}
            y1={padTop}
            x2={refLineX}
            y2={padTop + plotHeight}
            stroke="var(--axis-control-border)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
        )}

        {/* Curvas das séries */}
        {series.map((item) => {
          if (item.points.length === 0) return null;
          const color = TONE_COLOR_VARS[item.tone];
          const polyPoints = item.points.map((pt) => `${mapX(pt.x).toFixed(2)},${mapY(pt.y).toFixed(2)}`).join(" ");
          const activePt = referenceX !== undefined ? findNearestPoint(item.points, referenceX) : null;

          return (
            <g key={item.id}>
              <polyline
                fill="none"
                stroke={color}
                strokeWidth="2.5"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={polyPoints}
              />
              {activePt && (
                <circle
                  cx={mapX(activePt.x)}
                  cy={mapY(activePt.y)}
                  r="4"
                  fill={color}
                  stroke="var(--axis-surface)"
                  strokeWidth="1.5"
                />
              )}
            </g>
          );
        })}
      </svg>

      {(xAxisLabel || referenceLabel) && (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            gap: "var(--axis-space-8)",
          }}
        >
          {xAxisLabel && (
            <span className="axis-text-caption" style={{ color: "var(--axis-text-secondary)" }}>
              {xAxisLabel}
            </span>
          )}
          {referenceLabel && (
            <span className="axis-text-caption axis-tabular" style={{ color: "var(--axis-accent)" }}>
              {referenceLabel}
            </span>
          )}
        </div>
      )}

      {showLegend && series.length > 0 && (
        <div className="axis-scientific-chart__legend">
          {series.map((item) => (
            <div key={item.id} className="axis-scientific-chart__legend-row">
              <span className="axis-scientific-chart__legend-key axis-text-label">
                <span
                  aria-hidden="true"
                  className="axis-force-legend__swatch"
                  style={{ backgroundColor: TONE_COLOR_VARS[item.tone] }}
                />
                <span>{item.label}</span>
              </span>
              {item.highlightValue && (
                <span className="axis-text-label axis-tabular">{item.highlightValue}</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
