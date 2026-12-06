import { calculatePhysics } from "./physics.ts";
import type { PhysicalScenario } from "./physics.ts";
import { FUEL_ENERGY_KWH_L } from "./scientific-market-data.ts";
import type { CommercialProfile, EnergySource } from "./scientific-market-data.ts";

export type EnergyInput = { profile: CommercialProfile; source: EnergySource; scenario: PhysicalScenario; price: number; efficiency?: number; basalRate?: number; chargeEfficiency?: number; fuelKwhL?: number };
export type EnergyResult = {
  kind: "combustion" | "electric"; unit: "L" | "kWh";
  durationH: number; wheelKwh: number; tractionQuantity: number; basalQuantity: number;
  consumedQuantity: number; gridKwh: number | null; specificQuantity: number;
  costPerKm: number; totalCost: number;
  coefficients: { a: number; b: number; c: number };
};

function positive(value: number, name: string) {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError(`${name} deve ser finito e positivo`);
}
function nonnegative(value: number, name: string) {
  if (!Number.isFinite(value) || value < 0) throw new RangeError(`${name} deve ser finito e não negativo`);
}
function finiteResult(values: number[]) {
  if (!values.every(Number.isFinite)) throw new RangeError("Resultados energéticos excedem a faixa numérica finita");
}

export function calculateEnergy({ profile, source, scenario, price, efficiency, basalRate: basalOverride, chargeEfficiency, fuelKwhL }: EnergyInput): EnergyResult | null {
  if (!profile.sources.includes(source)) throw new RangeError("Fonte energética incompatível com o veículo");
  nonnegative(price, "Preço");
  const { speedKmh, totalDistanceM } = scenario;
  nonnegative(totalDistanceM, "Distância");
  const { energy } = profile;
  let kind: EnergyResult["kind"];
  let unit: EnergyResult["unit"];
  let divisor: number;
  let basalRate: number;
  let gridEfficiency: number | null = null;
  if (energy.kind === "combustion") {
    if (source === "electricity") throw new RangeError("Combustível inválido");
    const eta = efficiency ?? energy.efficiency.value;
    const fuelEnergy = fuelKwhL ?? FUEL_ENERGY_KWH_L[source].value;
    positive(eta, "Eficiência combustível");
    if (eta > 1) throw new RangeError("Eficiência combustível deve ser ≤ 1");
    positive(fuelEnergy, "Energia do combustível");
    basalRate = basalOverride ?? energy.basalLh.value;
    nonnegative(basalRate, "Consumo basal");
    divisor = eta * fuelEnergy;
    kind = "combustion"; unit = "L";
  } else {
    if (source !== "electricity") throw new RangeError("Fonte elétrica inválida");
    const eta = efficiency ?? energy.efficiency.value;
    gridEfficiency = chargeEfficiency ?? energy.chargeEfficiency.value;
    positive(eta, "Eficiência da bateria");
    positive(gridEfficiency, "Eficiência de recarga");
    if (eta > 1 || gridEfficiency > 1) throw new RangeError("Eficiência deve ser ≤ 1");
    basalRate = basalOverride ?? energy.auxiliaryKw.value;
    nonnegative(basalRate, "Potência auxiliar");
    divisor = eta;
    kind = "electric"; unit = "kWh";
  }
  const physical = calculatePhysics(scenario);
  if (physical.domain !== "moving") return null;
  positive(speedKmh, "Velocidade");
  const distanceKm = totalDistanceM / 1000;
  const durationH = distanceKm / speedKmh;
  const wheelKwh = physical.totalN * distanceKm / 3600;
  const tractionQuantity = wheelKwh / divisor;
  const basalQuantity = basalRate * durationH;
  const consumedQuantity = tractionQuantity + basalQuantity;
  const gridKwh = gridEfficiency === null ? null : consumedQuantity / gridEfficiency;
  const a = scenario.rollingCoefficient * scenario.massKg * scenario.gravityMs2 / (3600 * divisor);
  const b = scenario.airDensityKgM3 * scenario.dragCoefficient * scenario.frontalAreaM2 / (2 * 3.6 ** 2 * 3600 * divisor);
  const c = basalRate;
  const specificQuantity = a + b * speedKmh ** 2 + c / speedKmh;
  const costPerKm = price * specificQuantity / (gridEfficiency ?? 1);
  const totalCost = price * (gridKwh ?? consumedQuantity);
  finiteResult([durationH, wheelKwh, tractionQuantity, basalQuantity, consumedQuantity, specificQuantity, a, b, c, costPerKm, totalCost, ...(gridKwh === null ? [] : [gridKwh])]);
  return { kind, unit, durationH, wheelKwh, tractionQuantity, basalQuantity, consumedQuantity, gridKwh, specificQuantity, costPerKm, totalCost, coefficients: { a, b, c } };
}
