import { Box3, BufferGeometry, Mesh, Object3D, Vector3 } from "three";
import contract from "../assets/asset-contract.json" with { type: "json" };

export const wheelNames = ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"] as const;
export type WheelName = (typeof wheelNames)[number];
export type AssetMetrics = {
  dimensions: [number, number, number]; minY: number; maxY: number;
  geometryCount: number; meshInstances: number; triangles: number; gltfMeshes: number; gltfPrimitives: number;
  materials: string[]; hierarchy: { name: string; depth: number; type: string }[];
  pivots: Record<WheelName, [number, number, number]>; wheelbase: number;
  radii: Record<WheelName, number>; roots: string[];
};

export function matchesVehicleContract(metrics: AssetMetrics): boolean {
  const close = (actual: number, expected: number) => Math.abs(actual - expected) <= 0.001;
  const dimensions = contract.dimensions_m.vehicle_with_mirrors_xyz_blender;
  const expectedSize = [dimensions[0], dimensions[2], dimensions[1]];
  return metrics.roots.includes(contract.root_node_id)
    && metrics.gltfMeshes === contract.geometry_inventory.meshes_count
    && metrics.triangles === contract.geometry_inventory.glb_total_triangles
    && close(metrics.wheelbase, contract.dimensions_m.wheelbase_m)
    && metrics.dimensions.every((value, index) => close(value, expectedSize[index]))
    && wheelNames.every((name) => {
      const expected = contract.wheel_pivots[name];
      return close(metrics.radii[name], expected.radius_m)
        && metrics.pivots[name].every((value, index) => close(value, expected.glb_node_translation_m[index]));
    });
}

export function countGltfInventory(document: unknown): { meshes: number; primitives: number } {
  if (typeof document !== "object" || document === null || !("meshes" in document) || !Array.isArray(document.meshes)) return { meshes: 0, primitives: 0 };
  const meshes: unknown[] = document.meshes;
  const primitives = meshes.reduce<number>((sum, mesh) => {
    if (typeof mesh !== "object" || mesh === null || !("primitives" in mesh) || !Array.isArray(mesh.primitives)) return sum;
    return sum + mesh.primitives.length;
  }, 0);
  return { meshes: meshes.length, primitives };
}

export function inspectAsset(scene: Object3D, gltfInventory: { meshes: number; primitives: number } = { meshes: 0, primitives: 0 }): AssetMetrics {
  scene.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(scene);
  const size = bounds.getSize(new Vector3());
  const geometryIds = new Set<string>();
  const materials = new Set<string>();
  const hierarchy: AssetMetrics["hierarchy"] = [];
  let meshInstances = 0;
  let triangles = 0;
  scene.traverse((node) => {
    let depth = 0;
    for (let parent = node.parent; parent && parent !== scene.parent; parent = parent.parent) depth++;
    hierarchy.push({ name: node.name || "(sem nome)", depth, type: node.type });
    if (!(node instanceof Mesh)) return;
    meshInstances++;
    const geometry = node.geometry as BufferGeometry;
    geometryIds.add(geometry.uuid);
    const count = geometry.index?.count ?? geometry.attributes.position?.count ?? 0;
    triangles += count / 3;
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) materials.add(material.name || "(sem nome)");
  });
  const pivots = {} as AssetMetrics["pivots"];
  const radii = {} as AssetMetrics["radii"];
  for (const name of wheelNames) {
    const pivot = scene.getObjectByName(name);
    if (!pivot) throw new Error(`Pivô ausente: ${name}`);
    const position = pivot.getWorldPosition(new Vector3());
    pivots[name] = position.toArray() as [number, number, number];
    const tire = pivot.getObjectByName(`${name}_Tire`);
    if (!tire) throw new Error(`Pneu ausente: ${name}_Tire`);
    const box = new Box3().setFromObject(tire);
    radii[name] = box.getSize(new Vector3()).y / 2;
  }
  return { dimensions: size.toArray() as [number, number, number], minY: bounds.min.y, maxY: bounds.max.y, geometryCount: geometryIds.size, meshInstances, triangles, gltfMeshes: gltfInventory.meshes, gltfPrimitives: gltfInventory.primitives, materials: [...materials].sort(), hierarchy, pivots, wheelbase: pivots.Wheel_FL[0] - pivots.Wheel_RL[0], radii, roots: scene.children.map((c) => c.name) };
}
