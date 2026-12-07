import poloContract from "../assets/vehicles/polo-highline-2025/asset-contract.json" with { type: "json" };
import corollaContract from "../assets/vehicles/corolla-xei-2025/asset-contract.json" with { type: "json" };
import { matchesVehicleContract } from "./asset.ts";
import type { AssetMetrics, VehicleContract } from "./asset.ts";
import type { SimulationConfig } from "./kinematics.ts";
import { COMMERCIAL_PROFILES } from "./scientific-market-data.ts";
import type { CommercialProfile } from "./scientific-market-data.ts";

export type VehicleCategory = "hatchback" | "sedan" | "pickup" | "electric";
export type ScientificOrigin = "estimated" | "documented" | "calibrated" | "unavailable";

export type VehicleAsset = {
  url: string;
  contractId: string;
  version: string;
  checkpoint: string;
  radiusM: number;
  contract: VehicleContract;
  validate: (metrics: AssetMetrics) => boolean;
};

export type VehicleRecord = {
  id: string;
  title: string;
  category: VehicleCategory;
  visualReference: string;
  scientificOrigin: ScientificOrigin;
  scientificSummary: string;
  availability: "available" | "unavailable";
  asset?: VehicleAsset;
  scientificProfile: CommercialProfile;
  defaultSimulationConfig?: SimulationConfig;
};

export type HomologatedVehicleRecord = VehicleRecord & {
  availability: "available";
  asset: VehicleAsset;
  defaultSimulationConfig: SimulationConfig;
};

function requireProfile(id: string): CommercialProfile {
  const profile = COMMERCIAL_PROFILES.find((entry) => entry.id === id);
  if (!profile) throw new Error(`Perfil científico ausente no catálogo: ${id}`);
  return profile;
}

function createAsset(contract: VehicleContract, url: string): VehicleAsset {
  if (contract.glb_public_url && contract.glb_public_url !== url) {
    throw new Error(`URL divergente no contrato ${contract.asset_id}: esperado ${url}, obtido ${contract.glb_public_url}`);
  }
  return {
    url,
    contractId: contract.asset_id,
    version: contract.version,
    checkpoint: contract.checkpoint ?? "homologado",
    radiusM: contract.dimensions_m.wheel_radius_m,
    contract,
    validate: (metrics: AssetMetrics) => matchesVehicleContract(metrics, contract),
  };
}

export const POLO_HIGHLINE_2025: HomologatedVehicleRecord = {
  id: "polo-highline-2025",
  title: "Volkswagen Polo Highline 2025",
  category: "hatchback",
  visualReference: "Modelo 3D próprio (VE-04B-R2) inspirado no VW Polo Highline 170 TSI MY2025 brasileiro.",
  scientificOrigin: "estimated",
  scientificSummary: "Perfil comercial estimado para demonstração; aparência 3D não constitui calibração científica.",
  availability: "available",
  asset: createAsset(poloContract, "/vehicles/polo-highline-2025.glb"),
  scientificProfile: requireProfile("polo-highline-2025"),
  defaultSimulationConfig: {
    speedKmh: 36,
    totalDistanceM: 100,
    timeScale: 1,
    radiusM: poloContract.dimensions_m.wheel_radius_m,
  },
};

export const COROLLA_XEI_2025: HomologatedVehicleRecord = {
  id: "corolla-xei-2025",
  title: "Toyota Corolla XEi 2025",
  category: "sedan",
  visualReference: "Modelo 3D próprio (VE-06-COR-B-R2) inspirado no Toyota Corolla XEi 2.0 MY2025 brasileiro.",
  scientificOrigin: "estimated",
  scientificSummary: "Perfil comercial estimado para demonstração; aparência 3D não constitui calibração científica.",
  availability: "available",
  asset: createAsset(corollaContract, "/vehicles/corolla-xei-2025.glb"),
  scientificProfile: requireProfile("corolla-xei-2025"),
  defaultSimulationConfig: {
    speedKmh: 36,
    totalDistanceM: 100,
    timeScale: 1,
    radiusM: corollaContract.dimensions_m.wheel_radius_m,
  },
};

export const VEHICLES: readonly VehicleRecord[] = [
  POLO_HIGHLINE_2025,
  COROLLA_XEI_2025,
  {
    id: "byd-dolphin-gs-2025",
    title: "BYD Dolphin GS 2025",
    category: "electric",
    visualReference: "Modelo 3D ainda não homologado; perfil científico disponível apenas no laboratório matemático.",
    scientificOrigin: "estimated",
    scientificSummary: "Perfil elétrico estimado; indisponível para simulação 3D até homologação do GLB.",
    availability: "unavailable",
    scientificProfile: requireProfile("byd-dolphin-gs-2025"),
  },
  {
    id: "hilux-srx-2025",
    title: "Toyota Hilux SRX 2025",
    category: "pickup",
    visualReference: "Modelo 3D ainda não homologado; perfil científico disponível apenas no laboratório matemático.",
    scientificOrigin: "estimated",
    scientificSummary: "Perfil diesel estimado; indisponível para simulação 3D até homologação do GLB.",
    availability: "unavailable",
    scientificProfile: requireProfile("hilux-srx-2025"),
  },
];

export const DEFAULT_VEHICLE: HomologatedVehicleRecord = POLO_HIGHLINE_2025;

export const HOMOLOGATED_VEHICLES: readonly HomologatedVehicleRecord[] = VEHICLES.filter(
  (vehicle): vehicle is HomologatedVehicleRecord => vehicle.availability === "available" && vehicle.asset !== undefined,
);

export function getVehicleById(id: string): VehicleRecord | undefined {
  return VEHICLES.find((vehicle) => vehicle.id === id);
}

export function getHomologatedVehicleById(id: string): HomologatedVehicleRecord | null {
  const vehicle = getVehicleById(id);
  if (!vehicle || vehicle.availability !== "available" || !vehicle.asset || !vehicle.defaultSimulationConfig) return null;
  return vehicle as HomologatedVehicleRecord;
}

export function hasHomologated3DAsset(id: string): boolean {
  return getHomologatedVehicleById(id) !== null;
}
