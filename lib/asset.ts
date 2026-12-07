import { Box3, BufferGeometry, Mesh, Object3D, Vector3 } from "three";

export const wheelNames = ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"] as const;
export type WheelName = (typeof wheelNames)[number];

export type WheelPivotContract = {
  readonly node_name: string;
  readonly child_nodes: readonly string[];
  readonly blender_local_location_m: readonly number[];
  readonly glb_node_translation_m: readonly number[];
  readonly glb_node_rotation_quat: readonly number[];
  readonly radius_m: number;
  readonly tire_width_m: number;
};

export type VehicleContract = {
  readonly asset_id: string;
  readonly version: string;
  readonly checkpoint?: string;
  readonly format: string;
  readonly unit: string;
  readonly dimensions_m: {
    readonly body_xyz_blender: readonly number[];
    readonly vehicle_no_mirrors_xyz_blender: readonly number[];
    readonly vehicle_with_mirrors_xyz_blender: readonly number[];
    readonly wheelbase_m: number;
    readonly wheel_radius_m: number;
    readonly tire_width_m: number;
  };
  readonly root_node_id: string;
  readonly wheel_pivots: Readonly<Record<WheelName, WheelPivotContract>>;
  readonly materials: readonly { readonly name: string | null }[];
  readonly geometry_inventory: {
    readonly meshes_count: number;
    readonly primitives_count?: number;
    readonly nodes_count: number;
    readonly glb_total_vertices: number;
    readonly glb_total_triangles: number;
  };
  readonly glb_file: string;
  readonly glb_public_url?: string;
  readonly glb_size_bytes: number;
  readonly glb_sha256: string;
};

export type AssetMetrics = {
  dimensions: [number, number, number]; minY: number; maxY: number;
  geometryCount: number; meshInstances: number; triangles: number; gltfMeshes: number; gltfPrimitives: number;
  materials: string[]; hierarchy: { name: string; depth: number; type: string }[];
  pivots: Record<WheelName, [number, number, number]>; wheelbase: number;
  radii: Record<WheelName, number>; roots: string[];
};

export function matchesVehicleContract(metrics: AssetMetrics, contract: VehicleContract): boolean {
  const close = (actual: number, expected: number) => Math.abs(actual - expected) <= 0.001;
  const dimensions = contract.dimensions_m.vehicle_with_mirrors_xyz_blender;
  const expectedSize = [dimensions[0], dimensions[2], dimensions[1]];
  const expectedMaterials = contract.materials
    .map((material) => material.name)
    .filter((name): name is string => Boolean(name))
    .sort();
  return metrics.roots.length === 1
    && metrics.roots.includes(contract.root_node_id)
    && metrics.gltfMeshes === contract.geometry_inventory.meshes_count
    && (contract.geometry_inventory.primitives_count === undefined || metrics.gltfPrimitives === contract.geometry_inventory.primitives_count)
    && metrics.triangles === contract.geometry_inventory.glb_total_triangles
    && close(metrics.minY, 0)
    && close(metrics.wheelbase, contract.dimensions_m.wheelbase_m)
    && metrics.dimensions.every((value, index) => close(value, expectedSize[index]))
    && metrics.materials.length === expectedMaterials.length
    && expectedMaterials.every((name, index) => metrics.materials[index] === name)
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
