import { COMMERCIAL_PROFILES, MARKET_PRICES } from "./scientific-market-data.ts";
import type { EnergySource } from "./scientific-market-data.ts";
import { optimizeEnergy } from "./optimization.ts";
import type { OptimizationResult } from "./optimization.ts";

export type StudyInput = {
  profileId: string; source: EnergySource; distanceKm: number; referenceKmh: number;
  minKmh: number; maxKmh: number; price: number;
};
export type MathStudy = { id: string; input: StudyInput; result: OptimizationResult };

export function evaluateStudy(input: StudyInput): OptimizationResult {
  const profile = COMMERCIAL_PROFILES.find((item) => item.id === input.profileId);
  if (!profile || !profile.sources.includes(input.source)) throw new RangeError("Modelo e fonte incompatíveis.");
  if (!Number.isFinite(input.distanceKm) || input.distanceKm < 0) throw new RangeError("Distância deve ser finita e não negativa.");
  if (!Number.isFinite(input.price) || input.price < 0) throw new RangeError("Preço deve ser finito e não negativo.");
  return optimizeEnergy({ profile, source: input.source, scenario: {
    ...profile.physics, speedKmh: input.referenceKmh, totalDistanceM: input.distanceKm * 1000,
  }, price: input.price, interval: { minKmh: input.minKmh, maxKmh: input.maxKmh } });
}

export const INITIAL_STUDY_INPUT: StudyInput = {
  profileId: COMMERCIAL_PROFILES[0].id, source: COMMERCIAL_PROFILES[0].sources[0],
  distanceKm: 100, referenceKmh: 80, minKmh: 20, maxKmh: 140,
  price: MARKET_PRICES[COMMERCIAL_PROFILES[0].sources[0]].value,
};
