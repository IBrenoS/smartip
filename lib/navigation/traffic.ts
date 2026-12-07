export type TrafficCondition = "free" | "moderate" | "intense";

export type TrafficProfile = {
  id: TrafficCondition;
  label: string;
  shortLabel: string;
  description: string;
  mapColor: string;
  signalWaitS: number;
  congestionStopSpacingM: number | null;
  congestionStopWaitS: number;
};

export const TRAFFIC_PROFILES: Readonly<Record<TrafficCondition, TrafficProfile>> = {
  free: {
    id: "free",
    label: "Trânsito livre (simulado)",
    shortLabel: "Livre",
    description:
      "Escoamento fluido simulado para classes viárias ORS; paradas restritas aos semáforos com espera reduzida (não representa limite legal nem tráfego ao vivo).",
    mapColor: "#08766b",
    signalWaitS: 12,
    congestionStopSpacingM: null,
    congestionStopWaitS: 0,
  },
  moderate: {
    id: "moderate",
    label: "Trânsito moderado (simulado)",
    shortLabel: "Moderado",
    description:
      "Faixas simuladas reduzidas por classe viária ORS, espera média semafórica e retenções pontuais (não representa limite legal nem tráfego ao vivo).",
    mapColor: "#d97706",
    signalWaitS: 28,
    congestionStopSpacingM: 3200,
    congestionStopWaitS: 25,
  },
  intense: {
    id: "intense",
    label: "Trânsito intenso · pico (simulado)",
    shortLabel: "Intenso (pico)",
    description:
      "Cenário simulado de pico com velocidades reduzidas por classe viária ORS, maior espera semafórica e paradas adicionais por retenção.",
    mapColor: "#dc2626",
    signalWaitS: 50,
    congestionStopSpacingM: 1600,
    congestionStopWaitS: 45,
  },
};

export type SegmentSpeedBand = {
  minKmh: number;
  maxKmh: number;
  comparisonKmh: number;
};

export type TrafficCustomConfig = {
  speedOffsetKmh: number;
  extraStopCount: number;
  extraStopWaitS: number;
};

export const DEFAULT_TRAFFIC_CUSTOM: TrafficCustomConfig = {
  speedOffsetKmh: 0,
  extraStopCount: 0,
  extraStopWaitS: 30,
};

const BASE_BANDS: Readonly<Record<TrafficCondition, Readonly<Record<"arterial" | "collector" | "local", SegmentSpeedBand>>>> = {
  free: {
    arterial: { minKmh: 40, maxKmh: 90, comparisonKmh: 65 },
    collector: { minKmh: 30, maxKmh: 70, comparisonKmh: 50 },
    local: { minKmh: 20, maxKmh: 50, comparisonKmh: 35 },
  },
  moderate: {
    arterial: { minKmh: 28, maxKmh: 68, comparisonKmh: 48 },
    collector: { minKmh: 22, maxKmh: 52, comparisonKmh: 38 },
    local: { minKmh: 15, maxKmh: 40, comparisonKmh: 28 },
  },
  intense: {
    arterial: { minKmh: 15, maxKmh: 42, comparisonKmh: 26 },
    collector: { minKmh: 12, maxKmh: 34, comparisonKmh: 20 },
    local: { minKmh: 10, maxKmh: 25, comparisonKmh: 16 },
  },
};

function waytypeTier(waytypeCode: number): "arterial" | "collector" | "local" {
  if (waytypeCode === 1) return "arterial";
  if (waytypeCode === 2) return "collector";
  return "local";
}

/**
 * Deriva faixa admissível e velocidade de comparação determinísticas para um trecho,
 * com base na classe viária do ORS e na condição simulada escolhida (não representa limite legal nem tráfego ao vivo).
 */
export function resolveSegmentSpeedBand(
  waytypeCode: number,
  condition: TrafficCondition,
  custom: TrafficCustomConfig = DEFAULT_TRAFFIC_CUSTOM,
): SegmentSpeedBand {
  const base = BASE_BANDS[condition][waytypeTier(waytypeCode)];
  const offset = Number.isFinite(custom.speedOffsetKmh) ? Math.max(-15, Math.min(20, custom.speedOffsetKmh)) : 0;
  const minKmh = Math.max(5, base.minKmh + offset);
  const maxKmh = Math.max(minKmh + 5, base.maxKmh + offset);
  const comparisonKmh = Math.max(minKmh, Math.min(maxKmh, base.comparisonKmh + offset));
  return { minKmh, maxKmh, comparisonKmh };
}
