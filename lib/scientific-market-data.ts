import type { PhysicsParameters } from "./physics.ts";

export type EnergySource = "gasoline-c" | "ethanol" | "diesel-b-s10" | "electricity";
export type EvidenceClass = "official" | "estimated" | "experimental";
export type SourcedValue = { value: number; unit: string; classification: EvidenceClass; source: string; method: string };
export type MarketPrice = { source: EnergySource; label: string; value: number; unit: "R$/L" | "R$/kWh"; location: string; period: string; citation: string; excludes?: string };

const anp = "https://www.gov.br/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/arquivos-precos/arq-sintese-semanal/2026/sintese-precos-49.pdf";
const coelba = "https://www.neoenergia.com/documents/d/bahia/01_neoenergia-coelba_tarifas-de-energia-eletrica_abr2026_reh_n-3-578_grupo-b?download=true";
export const MARKET_PRICES: Readonly<Record<EnergySource, MarketPrice>> = {
  "gasoline-c": { source: "gasoline-c", label: "Gasolina C comum", value: 6.32, unit: "R$/L", location: "Salvador, BA", period: "29/11 a 05/12/2026", citation: anp },
  ethanol: { source: "ethanol", label: "Etanol hidratado", value: 4.60, unit: "R$/L", location: "Salvador, BA", period: "29/11 a 05/12/2026", citation: anp },
  "diesel-b-s10": { source: "diesel-b-s10", label: "Diesel B S10", value: 7.47, unit: "R$/L", location: "Salvador, BA", period: "29/11 a 05/12/2026", citation: anp },
  electricity: { source: "electricity", label: "Eletricidade B1 residencial", value: 0.87773, unit: "R$/kWh", location: "Salvador, BA", period: "22/04/2026 a 21/04/2027", citation: coelba, excludes: "TE + TUSD; sem tributos e bandeiras" },
};

export type CommercialProfile = {
  id: string; name: string; modelYear: 2025; powertrain: string;
  sources: readonly EnergySource[];
  physics: PhysicsParameters;
  evidence: Readonly<Record<keyof PhysicsParameters, SourcedValue>>;
  energy: { kind: "combustion"; efficiency: SourcedValue; basalLh: SourcedValue } |
    { kind: "electric"; efficiency: SourcedValue; auxiliaryKw: SourcedValue; chargeEfficiency: SourcedValue };
  pbev: Partial<Record<EnergySource, { urban: number; highway: number; unit: string; citation: string; provenance: "official" | "secondary report" }>>;
  capacity?: SourcedValue;
  pbevEnergy?: SourcedValue;
  pbevRange?: SourcedValue;
};

const pbevUrl = "https://www.gov.br/inmetro/pt-br/assuntos/regulamentacao/avaliacao-da-conformidade/programa-brasileiro-de-etiquetagem/tabelas-de-eficiencia-energetica/veiculos-automotivos-pbe-veicular/mascara-pbev-2025-mar-11.pdf/@@download/file";
const poloUrl = "https://www.vrum.com.br/avaliacoes/2025/03/7081876-volkswagen-polo-highline-continua-bom-mas-nao-brilha-como-antes.html";
const estimate = (value: number, unit: string, method: string): SourcedValue => ({ value, unit, classification: "estimated", source: "Hipótese de engenharia para demonstração", method });
const official = (value: number, unit: string, method: string): SourcedValue => ({ value, unit, classification: "official", source: pbevUrl, method });
const pbev = (urban: number, highway: number, unit = "km/L", citation = pbevUrl) => ({ urban, highway, unit, citation, provenance: citation === pbevUrl ? "official" as const : "secondary report" as const });
const physics = (massKg: number, dragCoefficient: number, frontalAreaM2: number, rollingCoefficient = 0.010): PhysicsParameters => ({ massKg, dragCoefficient, frontalAreaM2, rollingCoefficient, airDensityKgM3: 1.2, gravityMs2: 9.81 });
const evidence = (p: PhysicsParameters): Record<keyof PhysicsParameters, SourcedValue> => ({
  massKg: estimate(p.massKg, "kg", "Massa de trabalho aproximada; requer ficha da versão exata"),
  dragCoefficient: estimate(p.dragCoefficient, "1", "Coeficiente de demonstração; não medido para esta versão"),
  frontalAreaM2: estimate(p.frontalAreaM2, "m²", "Área projetada aproximada; não inferida do GLB"),
  rollingCoefficient: estimate(p.rollingCoefficient, "1", "Valor genérico para pneu em piso plano"),
  airDensityKgM3: estimate(p.airDensityKgM3, "kg/m³", "Condição atmosférica de referência"),
  gravityMs2: estimate(p.gravityMs2, "m/s²", "Gravidade convencional de cenário"),
});
const polo = physics(1200, 0.30, 2.15);
const dolphin = physics(1560, 0.29, 2.35);
const corolla = physics(1370, 0.29, 2.20);
const hilux = physics(2160, 0.39, 2.90, 0.012);

export const COMMERCIAL_PROFILES: readonly CommercialProfile[] = [
  { id: "polo-highline-2025", name: "Volkswagen Polo Highline 170 TSI", modelYear: 2025, powertrain: "1.0 Turbo Flex AT", sources: ["gasoline-c", "ethanol"], physics: polo, evidence: evidence(polo), energy: { kind: "combustion", efficiency: estimate(0.15, "1", "Eficiência efetiva às rodas assumida em carga parcial; não ajustada a ciclos PBEV"), basalLh: estimate(0.45, "L/h", "Carga basal equivalente assumida") }, pbev: { "gasoline-c": pbev(12.3, 14.6, "km/L", poloUrl), ethanol: pbev(8.5, 10.4, "km/L", poloUrl) } },
  { id: "byd-dolphin-gs-2025", name: "BYD Dolphin GS 180EV", modelYear: 2025, powertrain: "Elétrico", sources: ["electricity"], physics: dolphin, evidence: evidence(dolphin), energy: { kind: "electric", efficiency: estimate(0.86, "1", "Eficiência bateria às rodas assumida"), auxiliaryKw: estimate(0.6, "kW", "Carga auxiliar assumida"), chargeEfficiency: estimate(0.90, "1", "Perdas de recarga assumidas") }, pbev: { electricity: pbev(51.9, 43.5, "km/Le") }, capacity: estimate(44.9, "kWh", "Capacidade de referência a confirmar para a versão brasileira"), pbevEnergy: official(0.42, "MJ/km", "Indicador de ciclo PBEV; não é dado de velocidade constante"), pbevRange: official(291, "km", "Autonomia de ciclo PBEV") },
  { id: "corolla-xei-2025", name: "Toyota Corolla XEi", modelYear: 2025, powertrain: "2.0 Flex CVT", sources: ["gasoline-c", "ethanol"], physics: corolla, evidence: evidence(corolla), energy: { kind: "combustion", efficiency: estimate(0.15, "1", "Eficiência efetiva às rodas assumida em carga parcial; não ajustada a ciclos PBEV"), basalLh: estimate(0.50, "L/h", "Carga basal equivalente assumida") }, pbev: { "gasoline-c": pbev(11.9, 14.5), ethanol: pbev(8.0, 10.0) } },
  { id: "hilux-srx-2025", name: "Toyota Hilux SRX", modelYear: 2025, powertrain: "2.8 Turbo Diesel 4x4 AT", sources: ["diesel-b-s10"], physics: hilux, evidence: evidence(hilux), energy: { kind: "combustion", efficiency: estimate(0.18, "1", "Eficiência efetiva às rodas assumida em carga parcial; não ajustada a ciclos PBEV"), basalLh: estimate(0.65, "L/h", "Carga basal equivalente assumida") }, pbev: { "diesel-b-s10": pbev(9.3, 10.0) } },
];

export const FUEL_BLEND = {
  "gasoline-c": { label: "E32", renewableVolumeFraction: 0.32, citation: "https://www.gov.br/anp/pt-br/canais_atendimento/imprensa/noticias-comunicados/e32-gasolina-com-32-de-etanol-passa-a-valer-temporariamente-a-partir-de-amanha-1-8" },
  "diesel-b-s10": { label: "B15", renewableVolumeFraction: 0.15, citation: "https://www.gov.br/anp/pt-br/assuntos/qualidade-de-produtos/regras-para-usos-voluntarios-de-biodiesel" },
} as const;

// Poderes energéticos dos componentes são hipóteses; composição volumétrica é rastreada separadamente.
export const FUEL_ENERGY_KWH_L: Readonly<Record<Exclude<EnergySource, "electricity">, SourcedValue>> = {
  "gasoline-c": estimate(0.68 * 9.5 + 0.32 * 6.3, "kWh/L", "E32: média volumétrica 68% gasolina A (9,5 kWh/L) + 32% etanol anidro (6,3 kWh/L); componentes estimados"),
  ethanol: estimate(5.88, "kWh/L", "Etanol hidratado; conteúdo volumétrico aproximado"),
  "diesel-b-s10": estimate(0.85 * 10.0 + 0.15 * 9.3, "kWh/L", "B15: média volumétrica 85% diesel A S10 (10,0 kWh/L) + 15% biodiesel (9,3 kWh/L); componentes estimados"),
};
