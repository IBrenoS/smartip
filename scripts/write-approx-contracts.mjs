// Run after the Blender generator. Records measured GLB properties, never physics coefficients.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { countGltfInventory, inspectAsset, wheelNames } from "../lib/asset.ts";

const profiles = [
  { id: "byd-dolphin-gs-2025", radius: 0.320, tireWidth: 0.195 },
  { id: "hilux-srx-2025", radius: 0.38, tireWidth: 0.265 },
];

for (const profile of profiles) {
  const bytes = readFileSync(new URL(`../public/vehicles/${profile.id}.glb`, import.meta.url));
  const array = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const gltf = await new Promise((resolve, reject) => new GLTFLoader().parse(array, "", resolve, reject));
  const json = gltf.parser.json;
  const metrics = inspectAsset(gltf.scene, countGltfInventory(json));
  const meshCounts = (json.meshes ?? []).map((mesh) => mesh.primitives.reduce((sum, primitive) => {
    const positions = json.accessors[primitive.attributes.POSITION].count;
    const indices = primitive.indices === undefined ? positions : json.accessors[primitive.indices].count;
    return { vertices: sum.vertices + positions, triangles: sum.triangles + indices / 3 };
  }, { vertices: 0, triangles: 0 }));
  const counts = (json.nodes ?? []).reduce((sum, node) => {
    const mesh = node.mesh === undefined ? null : meshCounts[node.mesh];
    return { vertices: sum.vertices + (mesh?.vertices ?? 0), triangles: sum.triangles + (mesh?.triangles ?? 0) };
  }, { vertices: 0, triangles: 0 });
  const pivot = Object.fromEntries(wheelNames.map((name) => {
    const [x, y, z] = metrics.pivots[name];
    return [name, {
      node_name: name,
      child_nodes: [`${name}_Tire`, `${name}_Rim`],
      blender_local_location_m: [x, -z, y],
      glb_node_translation_m: [x, y, z],
      glb_node_rotation_quat: [0, 0, 0, 1],
      radius_m: profile.radius,
      tire_width_m: profile.tireWidth,
    }];
  }));
  const contract = {
    asset_id: profile.id,
    version: "0.1.0",
    checkpoint: "M04-APROX",
    source_blend: "vehicle.blend",
    build_script: "../generate-approximations.py",
    license: "ISC (geometria e materiais produzidos no projeto; sem recursos externos)",
    format: "glTF 2.0 Binary (GLB)",
    unit: "meter",
    dimensions_m: {
      body_xyz_blender: [metrics.dimensions[0], metrics.dimensions[2], metrics.dimensions[1]],
      vehicle_no_mirrors_xyz_blender: [metrics.dimensions[0], metrics.dimensions[2], metrics.dimensions[1]],
      vehicle_with_mirrors_xyz_blender: [metrics.dimensions[0], metrics.dimensions[2], metrics.dimensions[1]],
      wheelbase_m: metrics.wheelbase,
      wheel_radius_m: profile.radius,
      tire_width_m: profile.tireWidth,
    },
    coordinate_conventions: { blender: { vertical_up: "+Z", vehicle_forward: "+X" }, glb: { vertical_up: "+Y", vehicle_forward: "+X" } },
    root_node_id: "Vehicle_Root",
    wheel_pivots: pivot,
    materials: (json.materials ?? []).map((material) => ({ name: material.name })),
    geometry_inventory: {
      meshes_count: metrics.gltfMeshes,
      primitives_count: metrics.gltfPrimitives,
      nodes_count: json.nodes.length,
      glb_total_vertices: counts.vertices,
      glb_total_triangles: counts.triangles,
    },
    known_limitations: ["Representação aproximada de categoria, não reprodução fiel da versão comercial.", "Rodas com pivô de rolamento, sem eixo de esterçamento."],
    glb_file: `../../../public/vehicles/${profile.id}.glb`,
    glb_public_url: `/vehicles/${profile.id}.glb`,
    glb_size_bytes: bytes.length,
    glb_sha256: createHash("sha256").update(bytes).digest("hex").toUpperCase(),
  };
  writeFileSync(new URL(`../assets/vehicles/${profile.id}/asset-contract.json`, import.meta.url), `${JSON.stringify(contract, null, 2)}\n`);
  console.log(profile.id, metrics.dimensions, metrics.wheelbase, metrics.triangles, bytes.length);
}
