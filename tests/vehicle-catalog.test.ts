import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import poloContract from "../assets/vehicles/polo-highline-2025/asset-contract.json" with { type: "json" };
import corollaContract from "../assets/vehicles/corolla-xei-2025/asset-contract.json" with { type: "json" };
import { countGltfInventory, inspectAsset, matchesVehicleContract } from "../lib/asset.ts";
import { COMMERCIAL_PROFILES } from "../lib/scientific-market-data.ts";
import {
  COROLLA_XEI_2025,
  DEFAULT_VEHICLE,
  HOMOLOGATED_VEHICLES,
  POLO_HIGHLINE_2025,
  VEHICLES,
  getHomologatedVehicleById,
  getVehicleById,
  hasHomologated3DAsset,
} from "../lib/vehicle-catalog.ts";

async function loadMetrics(glbRelativePath: string) {
  const bytes = fs.readFileSync(path.join(process.cwd(), glbRelativePath));
  const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const loader = new GLTFLoader();
  return new Promise<ReturnType<typeof inspectAsset>>((resolve, reject) => {
    loader.parse(
      arrayBuffer,
      "",
      (gltf) => resolve(inspectAsset(gltf.scene, countGltfInventory(gltf.parser.json))),
      reject,
    );
  });
}

test("catálogo unificado inicia no Polo Highline 2025 e exclui hatchback experimental", () => {
  assert.equal(DEFAULT_VEHICLE.id, "polo-highline-2025");
  assert.equal(DEFAULT_VEHICLE.asset.url, "/vehicles/polo-highline-2025.glb");
  assert.equal(HOMOLOGATED_VEHICLES.map((v) => v.id).join(","), "polo-highline-2025,corolla-xei-2025");
  assert.equal(VEHICLES.some((v) => v.id.includes("hatchback") || v.title.toLowerCase().includes("experimental")), false);
  assert.equal(VEHICLES.some((v) => v.asset?.url.includes("smarttrip-vehicle.glb")), false);

  for (const profile of COMMERCIAL_PROFILES) {
    const vehicle = getVehicleById(profile.id);
    assert.ok(vehicle, `Perfil ausente do catálogo de veículos: ${profile.id}`);
    assert.strictEqual(vehicle.scientificProfile, profile);
  }

  assert.equal(hasHomologated3DAsset("polo-highline-2025"), true);
  assert.equal(hasHomologated3DAsset("corolla-xei-2025"), true);
  assert.equal(hasHomologated3DAsset("byd-dolphin-gs-2025"), false);
  assert.equal(hasHomologated3DAsset("hilux-srx-2025"), false);
  assert.equal(getHomologatedVehicleById("byd-dolphin-gs-2025"), null);
  assert.equal(getHomologatedVehicleById("hilux-srx-2025"), null);
});

test("validação independente de contratos para Polo e Corolla e rejeição cruzada", async () => {
  const poloMetrics = await loadMetrics("public/vehicles/polo-highline-2025.glb");
  const corollaMetrics = await loadMetrics("public/vehicles/corolla-xei-2025.glb");

  assert.equal(POLO_HIGHLINE_2025.asset.validate(poloMetrics), true);
  assert.equal(COROLLA_XEI_2025.asset.validate(corollaMetrics), true);
  assert.equal(matchesVehicleContract(poloMetrics, poloContract), true);
  assert.equal(matchesVehicleContract(corollaMetrics, corollaContract), true);

  // Rejeição cruzada entre contratos
  assert.equal(matchesVehicleContract(poloMetrics, corollaContract), false);
  assert.equal(matchesVehicleContract(corollaMetrics, poloContract), false);

  // Rejeição de métrica adulterada
  const tampered = { ...poloMetrics, radii: { ...poloMetrics.radii, Wheel_FL: 0.32 } };
  assert.equal(matchesVehicleContract(tampered, poloContract), false);

  const wrongWheelbase = { ...corollaMetrics, wheelbase: 2.5 };
  assert.equal(matchesVehicleContract(wrongWheelbase, corollaContract), false);
});
