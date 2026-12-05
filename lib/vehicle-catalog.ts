import contract from "@/assets/asset-contract.json" with { type: "json" };
import { matchesVehicleContract } from "./asset";
import type { AssetMetrics } from "./asset";
import { WHEEL_RADIUS_M } from "./kinematics";
import type { SimulationConfig } from "./kinematics";
import { EXPERIMENTAL_PHYSICS } from "./physics";
import type { PhysicsParameters } from "./physics";

export type VehicleCategory = "hatchback" | "sedan" | "pickup" | "electric";
export type ScientificOrigin = "hypothetical" | "documented" | "calibrated" | "unavailable";
type ScientificProfile = { source: string; parameters: PhysicsParameters; config: SimulationConfig };
type VehicleAsset = { url: string; contractId: string; version: string; validate: (metrics: AssetMetrics) => boolean };
export type VehicleRecord = {
  id: string;
  title: string;
  category: VehicleCategory;
  visualReference: string;
  scientificOrigin: ScientificOrigin;
  availability: "available" | "experimental" | "planned" | "incompatible" | "unavailable";
  asset?: VehicleAsset;
  scientificProfile?: ScientificProfile;
};

export const EXPERIMENTAL_VEHICLE: VehicleRecord & { asset: VehicleAsset; scientificProfile: ScientificProfile } = {
    id: contract.asset_id,
    title: "Hatchback experimental",
    category: "hatchback",
    visualReference: "Protótipo próprio em Blender; sem associação a fabricante comercial.",
    scientificOrigin: "hypothetical",
    availability: "available",
    asset: { url: "/smarttrip-vehicle.glb", contractId: contract.asset_id, version: contract.version, validate: matchesVehicleContract },
    scientificProfile: { source: "Perfil experimental hipotético; parâmetros não calibrados.", parameters: EXPERIMENTAL_PHYSICS, config: { speedKmh: 72, totalDistanceM: 100, timeScale: 1, radiusM: WHEEL_RADIUS_M } },
};

export const VEHICLES: readonly VehicleRecord[] = [
  EXPERIMENTAL_VEHICLE,
  { id: "planned-sedan", title: "Sedã", category: "sedan", visualReference: "Categoria em planejamento; sem modelo definido.", scientificOrigin: "unavailable", availability: "planned" },
  { id: "planned-pickup", title: "Picape", category: "pickup", visualReference: "Categoria em planejamento; sem modelo definido.", scientificOrigin: "unavailable", availability: "planned" },
  { id: "planned-electric", title: "Elétrico", category: "electric", visualReference: "Categoria em planejamento; sem modelo definido.", scientificOrigin: "unavailable", availability: "planned" },
];
