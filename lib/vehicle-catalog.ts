import poloContract from "../assets/vehicles/polo-highline-2025/asset-contract.json" with { type: "json" };
import corollaContract from "../assets/vehicles/corolla-xei-2025/asset-contract.json" with { type: "json" };
import dolphinContract from "../assets/vehicles/byd-dolphin-gs-2025/asset-contract.json" with { type: "json" };
import hiluxContract from "../assets/vehicles/hilux-srx-2025/asset-contract.json" with { type: "json" };
import { matchesVehicleContract } from "./asset.ts";
import type { AssetMetrics, VehicleContract } from "./asset.ts";
import type { SimulationConfig } from "./kinematics.ts";
import { COMMERCIAL_PROFILES } from "./scientific-market-data.ts";
import type { CommercialProfile } from "./scientific-market-data.ts";

export type VehicleCategory = "hatchback" | "sedan" | "pickup";
export type VisualFidelity = "inspired" | "approximate";

export type VehicleAsset = {
  url: string;
  contractId: string;
  version: string;
  checkpoint: string;
  radiusM: number;
  license: string;
  contract: VehicleContract;
  validate: (metrics: AssetMetrics) => boolean;
};

/** Identity, energy and geometry meet here; numerical coefficients remain in scientific-market-data. */
export type VehicleRecord = {
  id: string;
  manufacturer: string;
  model: string;
  trim: string;
  modelYear: 2025;
  title: string;
  category: VehicleCategory;
  visualFidelity: VisualFidelity;
  visualReference: string;
  scientificSummary: string;
  asset: VehicleAsset;
  scientificProfile: CommercialProfile;
  defaultSimulationConfig: SimulationConfig;
};

function requireProfile(id: string): CommercialProfile {
  const profile = COMMERCIAL_PROFILES.find((entry) => entry.id === id);
  if (!profile) throw new Error(`Perfil científico ausente no catálogo: ${id}`);
  return profile;
}

function createAsset(contract: VehicleContract, url: string, license: string): VehicleAsset {
  if (contract.glb_public_url !== url || contract.asset_id !== url.split("/").at(-1)?.replace(".glb", ""))
    throw new Error(`Contrato de asset divergente: ${url}`);
  return {
    url,
    contractId: contract.asset_id,
    version: contract.version,
    checkpoint: contract.checkpoint ?? "sem checkpoint",
    radiusM: contract.dimensions_m.wheel_radius_m,
    license,
    contract,
    validate: (metrics: AssetMetrics) => matchesVehicleContract(metrics, contract),
  };
}

function vehicle(id: string, manufacturer: string, model: string, trim: string,
  category: VehicleCategory, visualFidelity: VisualFidelity, visualReference: string,
  contract: VehicleContract, license: string): VehicleRecord {
  const scientificProfile = requireProfile(id);
  return {
    id, manufacturer, model, trim, modelYear: scientificProfile.modelYear,
    title: `${manufacturer} ${model} ${trim} ${scientificProfile.modelYear}`,
    category, visualFidelity, visualReference,
    scientificSummary: "Parâmetros físicos e energéticos estimados para demonstração, sem calibração experimental.",
    scientificProfile,
    asset: createAsset(contract, `/vehicles/${id}.glb`, license),
    defaultSimulationConfig: { speedKmh: 36, totalDistanceM: 100, timeScale: 1, radiusM: contract.dimensions_m.wheel_radius_m },
  };
}

export const POLO_HIGHLINE_2025 = vehicle("polo-highline-2025", "Volkswagen", "Polo", "Highline", "hatchback", "inspired",
  "Modelo próprio VE-04B-R2 inspirado no Polo Highline 170 TSI brasileiro MY2025; não é réplica oficial.", poloContract, "Geometria própria do projeto (ISC); referências visuais consultadas, não redistribuídas.");
export const COROLLA_XEI_2025 = vehicle("corolla-xei-2025", "Toyota", "Corolla", "XEi", "sedan", "inspired",
  "Modelo próprio VE-06-COR-B-R2 inspirado no Corolla XEi 2.0 brasileiro MY2025; não é réplica oficial.", corollaContract, "Geometria própria do projeto (ISC); referências visuais consultadas, não redistribuídas.");
export const DOLPHIN_GS_2025 = vehicle("byd-dolphin-gs-2025", "BYD", "Dolphin", "GS", "hatchback", "approximate",
  "Representação própria aproximada de hatch elétrico; proporções de categoria, sem fidelidade à carroceria GS.", dolphinContract, dolphinContract.license);
export const HILUX_SRX_2025 = vehicle("hilux-srx-2025", "Toyota", "Hilux", "SRX", "pickup", "approximate",
  "Representação própria aproximada de picape cabine dupla; não reproduz fielmente a Hilux SRX.", hiluxContract, hiluxContract.license);

export const VEHICLES: readonly VehicleRecord[] = [POLO_HIGHLINE_2025, COROLLA_XEI_2025, DOLPHIN_GS_2025, HILUX_SRX_2025];
export const DEFAULT_VEHICLE: VehicleRecord = POLO_HIGHLINE_2025;

export function getVehicleById(id: string): VehicleRecord | undefined {
  return VEHICLES.find((entry) => entry.id === id);
}
