import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { countGltfInventory, inspectAsset, matchesVehicleContract, wheelNames } from "../lib/asset.ts";
import { COMMERCIAL_PROFILES, MARKET_PRICES } from "../lib/scientific-market-data.ts";
import { DEFAULT_VEHICLE, VEHICLES, getVehicleById } from "../lib/vehicle-catalog.ts";

async function loadMetrics(glbRelativePath: string) {
  const bytes = fs.readFileSync(path.join(process.cwd(), glbRelativePath));
  const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const loader = new GLTFLoader();
  return new Promise<ReturnType<typeof inspectAsset>>((resolve, reject) => {
    loader.parse(arrayBuffer, "", (gltf) => resolve(inspectAsset(gltf.scene, countGltfInventory(gltf.parser.json))), reject);
  });
}

test("catálogo canônico relaciona quatro identidades únicas aos perfis e seis fontes comerciais", () => {
  assert.equal(DEFAULT_VEHICLE.id, "polo-highline-2025");
  assert.equal(VEHICLES.length, 4);
  assert.equal(new Set(VEHICLES.map((v) => v.id)).size, 4);
  assert.deepEqual(new Set(VEHICLES.map((v) => v.id)), new Set(COMMERCIAL_PROFILES.map((p) => p.id)));
});

test("perfil, identidade, fonte, asset e preços têm correspondência íntegra", () => {
  const expectedSources = new Map([
    ["polo-highline-2025", ["gasoline-c", "ethanol"]],
    ["corolla-xei-2025", ["gasoline-c", "ethanol"]],
    ["byd-dolphin-gs-2025", ["electricity"]],
    ["hilux-srx-2025", ["diesel-b-s10"]],
  ]);
  let combinations = 0;
  for (const vehicle of VEHICLES) {
    const profile = COMMERCIAL_PROFILES.find((entry) => entry.id === vehicle.id);
    assert.ok(profile);
    assert.strictEqual(vehicle.scientificProfile, profile);
    assert.strictEqual(getVehicleById(vehicle.id), vehicle);
    assert.equal(vehicle.modelYear, profile.modelYear);
    assert.equal(vehicle.asset.contractId, vehicle.id);
    assert.equal(vehicle.asset.contract.asset_id, vehicle.id);
    assert.equal(vehicle.asset.url, `/vehicles/${vehicle.id}.glb`);
    assert.equal(vehicle.defaultSimulationConfig.radiusM, vehicle.asset.radiusM);
    assert.deepEqual(vehicle.scientificProfile.sources, expectedSources.get(vehicle.id));
    for (const source of vehicle.scientificProfile.sources) assert.ok(MARKET_PRICES[source]);
    combinations += vehicle.scientificProfile.sources.length;
  }
  assert.equal(combinations, 6);
  assert.equal(getVehicleById("unknown"), undefined);
});

test("quatro GLBs carregam no Three.js, correspondem somente ao seu contrato e têm pivôs independentes", async () => {
  const metrics = await Promise.all(VEHICLES.map((vehicle) => loadMetrics(`public${vehicle.asset.url}`)));
  for (const [index, vehicle] of VEHICLES.entries()) {
    const current = metrics[index];
    assert.equal(vehicle.asset.validate(current), true, vehicle.id);
    assert.equal(current.roots.length, 1);
    assert.equal(current.roots[0], "Vehicle_Root");
    assert.ok(Math.abs(current.minY) < 0.001, `${vehicle.id}: contato com o solo`);
    assert.ok(current.pivots.Wheel_FL[0] > current.pivots.Wheel_RL[0], `${vehicle.id}: frente +X`);
    assert.ok(current.pivots.Wheel_FL[2] < current.pivots.Wheel_FR[2], `${vehicle.id}: esquerda -Z`);
    assert.ok(current.pivots.Wheel_RL[2] < current.pivots.Wheel_RR[2], `${vehicle.id}: direita +Z`);
    assert.ok(current.triangles < 110_000, vehicle.id);
    assert.ok(fs.statSync(path.join(process.cwd(), `public${vehicle.asset.url}`)).size < 2_500_000, vehicle.id);
    for (const name of wheelNames) {
      assert.ok(current.hierarchy.some((node) => node.name === name));
      assert.ok(current.hierarchy.some((node) => node.name === `${name}_Tire`));
      assert.ok(Math.abs(current.radii[name] - vehicle.asset.radiusM) < 0.001);
    }
    for (const [otherIndex, other] of VEHICLES.entries()) {
      if (otherIndex !== index) assert.equal(matchesVehicleContract(current, other.asset.contract), false, `${vehicle.id} x ${other.id}`);
    }
  }
});
