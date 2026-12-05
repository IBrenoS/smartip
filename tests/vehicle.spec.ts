import { expect, test } from "@playwright/test";
import contract from "../assets/asset-contract.json" with { type: "json" };

const wheels = ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"] as const;
const tolerance = 0.001;
function near(actual: number, expected: number) { expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance); }

test.beforeEach(async ({ page }) => {
  await page.goto("/simulation?diagnostics=1");
  await expect(page.locator(".topstatus")).toContainText("PRONTO", { timeout: 30_000 });
});

test("GLB real, hierarquia, dimensões, materiais e contato com solo", async ({ page }) => {
  const data = await page.evaluate(() => {
    const api = window.__smarttrip!;
    const scene = api.scene;
    const nodes = ["Vehicle_Root", "Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"].map((name) => {
      const object = scene.getObjectByName(name);
      return { name, exists: !!object, parent: object?.parent?.name, position: object?.position.toArray(), children: object?.children.map((child) => child.name) };
    });
    const materials: Record<string, { metalness: number; roughness: number }> = {};
    scene.traverse((node) => { if ("material" in node) for (const material of Array.isArray(node.material) ? node.material : [node.material]) { if (material && typeof material === "object" && "name" in material && "metalness" in material && "roughness" in material) materials[String(material.name)] = { metalness: Number(material.metalness), roughness: Number(material.roughness) }; } });
    return { metrics: api.metrics, nodes, materials, renderer: { calls: api.renderer.info.render.calls, triangles: api.renderer.info.render.triangles }, glVersion: api.renderer.capabilities.isWebGL2 };
  });
  expect(data.nodes.every((node) => node.exists)).toBe(true);
  for (const wheel of wheels) {
    const node = data.nodes.find((entry) => entry.name === wheel)!;
    expect(node.parent).toBe("Vehicle_Root");
    expect(node.children).toEqual(expect.arrayContaining([`${wheel}_Tire`, `${wheel}_Rim`]));
    const expected = contract.wheel_pivots[wheel].glb_node_translation_m;
    node.position!.forEach((value, index) => near(value, expected[index]));
    near(data.metrics.radii[wheel], contract.dimensions_m.wheel_radius_m);
  }
  near(data.metrics.wheelbase, 2.6);
  const expectedDimensions = [contract.dimensions_m.vehicle_with_mirrors_xyz_blender[0], contract.dimensions_m.vehicle_with_mirrors_xyz_blender[2], contract.dimensions_m.vehicle_with_mirrors_xyz_blender[1]];
  data.metrics.dimensions.forEach((value, index) => near(value, expectedDimensions[index]));
  near(data.metrics.minY, 0);
  expect(data.metrics.gltfMeshes).toBe(contract.geometry_inventory.meshes_count);
  expect(data.metrics.gltfPrimitives).toBe(24);
  expect(data.metrics.triangles).toBe(contract.geometry_inventory.glb_total_triangles);
  expect(data.metrics.materials).toEqual(contract.materials.map((m) => m.name).sort());
  for (const material of contract.materials) {
    expect(data.materials[material.name]).toBeDefined();
    near(data.materials[material.name].metalness, material.pbrMetallicRoughness.metallicFactor);
    near(data.materials[material.name].roughness, material.pbrMetallicRoughness.roughnessFactor);
  }
  expect(data.renderer.triangles).toBeGreaterThan(0);
});

test("rotação independente, 45° a 360°, origem e restauração", async ({ page }) => {
  const baseline = await page.evaluate(() => {
    const root = window.__smarttrip!.scene;
    const wheels = ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"];
    const pivots = Object.fromEntries(wheels.map((name) => { const object = root.getObjectByName(name)!; return [name, { position: object.position.toArray(), quaternion: object.quaternion.toArray() }]; }));
    const unrelated: Record<string, number[]> = {};
    root.traverse((object) => { let ancestor = object.parent; while (ancestor && ancestor !== root) { if (wheels.includes(ancestor.name)) return; ancestor = ancestor.parent; } if (!wheels.includes(object.name)) unrelated[object.uuid] = object.matrix.toArray(); });
    return { pivots, unrelated };
  });
  for (const name of wheels) {
    for (let angle = 45; angle <= 360; angle += 45) {
      await page.getByRole("slider", { name: `Ângulo ${name}` }).fill(String(angle));
      const radians = -angle * Math.PI / 180;
      await expect.poll(async () => page.evaluate((wheel) => window.__smarttrip!.scene.getObjectByName(wheel)!.quaternion.z, name)).toBeCloseTo(Math.sin(radians / 2), 3);
      const state = await page.evaluate((wheel) => {
        const object = window.__smarttrip!.scene.getObjectByName(wheel)!;
        const root = window.__smarttrip!.scene;
        const wheels = ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"];
        const unrelated: Record<string, number[]> = {};
        root.traverse((node) => { let ancestor = node.parent; while (ancestor && ancestor !== root) { if (wheels.includes(ancestor.name)) return; ancestor = ancestor.parent; } if (!wheels.includes(node.name)) unrelated[node.uuid] = node.matrix.toArray(); });
        return { position: object.position.toArray(), quaternion: object.quaternion.toArray(), unrelated };
      }, name);
      const base = baseline.pivots[name];
      state.position.forEach((value, index) => near(value, base.position[index]));
      near(state.quaternion[2], Math.sin(radians / 2));
      near(state.quaternion[3], Math.cos(radians / 2));
      expect(state.unrelated).toEqual(baseline.unrelated);
    }
    await page.locator(".wheel").filter({ hasText: name }).getByRole("button", { name: "Restaurar" }).click();
    await expect.poll(async () => page.evaluate((wheel) => window.__smarttrip!.scene.getObjectByName(wheel)!.quaternion.w, name)).toBeCloseTo(1, 3);
    const restored = await page.evaluate((wheel) => window.__smarttrip!.scene.getObjectByName(wheel)!.quaternion.toArray(), name);
    restored.forEach((value, index) => near(value, baseline.pivots[name].quaternion[index]));
  }
  await page.getByRole("slider", { name: "Ângulo das quatro rodas" }).fill("135");
  for (const name of wheels) await expect(page.getByRole("slider", { name: `Ângulo ${name}` })).toHaveValue("135");
  await page.getByRole("button", { name: "Restaurar todas" }).click();
  for (const name of wheels) await expect(page.getByRole("slider", { name: `Ângulo ${name}` })).toHaveValue("0");
});

test("órbita, zoom, vistas, restauração, camadas e falha", async ({ page }) => {
  const canvas = page.locator("canvas");
  const original = await page.evaluate(() => window.__smarttrip!.camera.position.toArray());
  const rect = await canvas.boundingBox();
  expect(rect).not.toBeNull();
  await page.mouse.move(rect!.x + rect!.width / 2, rect!.y + rect!.height / 2);
  await page.mouse.down(); await page.mouse.move(rect!.x + rect!.width / 2 + 150, rect!.y + rect!.height / 2 + 70, { steps: 8 }); await page.mouse.up();
  const orbit = await page.evaluate(() => window.__smarttrip!.camera.position.toArray());
  expect(orbit).not.toEqual(original);
  const distanceBeforeZoom = await page.evaluate(() => window.__smarttrip!.camera.position.distanceTo(window.__smarttrip!.controls!.target));
  await page.mouse.wheel(0, -400);
  await expect.poll(async () => page.evaluate(() => window.__smarttrip!.camera.position.distanceTo(window.__smarttrip!.controls!.target))).toBeLessThan(distanceBeforeZoom);
  await page.getByRole("button", { name: "Restaurar câmera" }).click();
  await expect.poll(async () => page.evaluate(() => window.__smarttrip!.camera.position.toArray())).toEqual(original);
  for (const [label, projection] of [["Traseira ¾", "PerspectiveCamera"], ["Lateral", "OrthographicCamera"], ["Frontal", "OrthographicCamera"], ["Superior", "OrthographicCamera"], ["Frontal ¾", "PerspectiveCamera"]] as const) {
    await page.getByRole("button", { name: label, exact: true }).click();
    await expect.poll(async () => page.evaluate(() => window.__smarttrip!.camera.type)).toBe(projection);
  }
  for (const label of ["Wireframe", "Grade de referência", "Eixos XYZ", "Bounding box"]) await page.getByRole("checkbox", { name: label }).check();
  await expect(page.getByRole("checkbox", { name: "Wireframe" })).toBeChecked();
  const wire = await page.evaluate(() => {
    const mesh = window.__smarttrip!.scene.getObjectByName("Vehicle_Body")!;
    let enabled = false;
    mesh.traverse((node) => { if ("material" in node) { const value = node.material as { wireframe?: boolean }; enabled ||= !!value.wireframe; } });
    return enabled;
  });
  expect(wire).toBe(true);
  await page.getByRole("textbox", { name: "URL do GLB" }).fill("/missing.glb");
  await page.getByRole("button", { name: "Carregar URL" }).click();
  await expect(page.locator(".topstatus")).toContainText("ERRO", { timeout: 20_000 });
  await expect(page.getByRole("status")).toContainText("Falha ao carregar");
});
