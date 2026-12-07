import type { OptimizationResult } from "./optimization.ts";

export function optimalSpeedSummary(result: OptimizationResult, format: (value: number, digits: number) => string): string {
  if (result.minimumSpeeds === "entire-interval") return "Toda a faixa admissível";
  const speed = `${format(result.minimum.speedKmh, 2)} km/h`;
  return result.interval.minKmh === result.interval.maxKmh ? `${speed} (única admissível)` : speed;
}

export function percentageSummary(value: number | null, format: (value: number, digits: number) => string): string {
  return value === null ? "Indisponível" : `${format(value, 1)}%`;
}
