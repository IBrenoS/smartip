import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const validator = require("gltf-validator");

const VEHICLES = [
  {
    id: "polo-highline-2025",
    glbUrl: new URL("../public/vehicles/polo-highline-2025.glb", import.meta.url),
    contractUrl: new URL("../assets/vehicles/polo-highline-2025/asset-contract.json", import.meta.url),
  },
  {
    id: "corolla-xei-2025",
    glbUrl: new URL("../public/vehicles/corolla-xei-2025.glb", import.meta.url),
    contractUrl: new URL("../assets/vehicles/corolla-xei-2025/asset-contract.json", import.meta.url),
  },
];

const results = [];
let hasFailure = false;

for (const entry of VEHICLES) {
  const bytes = readFileSync(entry.glbUrl);
  const contract = JSON.parse(readFileSync(entry.contractUrl, "utf8"));
  const hash = createHash("sha256").update(bytes).digest("hex").toUpperCase();
  if (bytes.toString("utf8", 0, 4) !== "glTF") throw new Error(`${entry.id}: cabeçalho GLB inválido`);
  const version = bytes.readUInt32LE(4);
  const declaredLength = bytes.readUInt32LE(8);
  const jsonLength = bytes.readUInt32LE(12);
  const jsonType = bytes.toString("ascii", 16, 20);
  if (jsonType !== "JSON") throw new Error(`${entry.id}: chunk JSON ausente`);
  const document = JSON.parse(bytes.toString("utf8", 20, 20 + jsonLength));
  const binOffset = 20 + jsonLength;
  const binType = bytes.toString("ascii", binOffset + 4, binOffset + 8);
  if (declaredLength !== bytes.length || version !== 2 || binType !== "BIN\0") {
    throw new Error(`${entry.id}: estrutura GLB divergente`);
  }

  const meshes = document.meshes ?? [];
  const nodes = document.nodes ?? [];
  const accessors = document.accessors ?? [];
  const meshStats = meshes.map((mesh) => {
    let tris = 0;
    let verts = 0;
    for (const primitive of mesh.primitives ?? []) {
      verts += accessors[primitive.attributes.POSITION].count;
      const accessor = accessors[primitive.indices ?? primitive.attributes.POSITION];
      tris += accessor.count / 3;
    }
    return { tris, verts };
  });
  let triangleCount = 0;
  let vertices = 0;
  for (const node of nodes) {
    if (node.mesh !== undefined) {
      triangleCount += meshStats[node.mesh].tris;
      vertices += meshStats[node.mesh].verts;
    }
  }

  const khronosReport = await validator.validateBytes(new Uint8Array(bytes));
  const result = {
    id: entry.id,
    hash,
    byteLength: bytes.length,
    declaredLength,
    version,
    nodes: nodes.length,
    meshes: meshes.length,
    primitives: meshes.reduce((sum, mesh) => sum + mesh.primitives.length, 0),
    materials: document.materials?.map((material) => material.name) ?? [],
    triangles: triangleCount,
    vertices,
    externalBuffers: (document.buffers ?? []).filter((buffer) => buffer.uri).length,
    externalImages: (document.images ?? []).filter((img) => img.uri).length,
    cameras: document.cameras?.length ?? 0,
    animations: document.animations?.length ?? 0,
    extensionsUsed: document.extensionsUsed ?? [],
    extensionsRequired: document.extensionsRequired ?? [],
    khronosIssues: khronosReport.issues,
    comparison: {},
  };

  const checks = [
    ["sha256", hash, contract.glb_sha256],
    ["byteLength", bytes.length, contract.glb_size_bytes],
    ["nodes", result.nodes, contract.geometry_inventory.nodes_count],
    ["meshes", result.meshes, contract.geometry_inventory.meshes_count],
    ["primitives", result.primitives, contract.geometry_inventory.primitives_count],
    ["triangles", triangleCount, contract.geometry_inventory.glb_total_triangles],
    ["vertices", vertices, contract.geometry_inventory.glb_total_vertices],
    ["materials", result.materials.length, contract.materials.length],
    ["externalBuffers", result.externalBuffers, 0],
    ["externalImages", result.externalImages, 0],
    ["cameras", result.cameras, 0],
    ["animations", result.animations, 0],
    ["khronosErrors", khronosReport.issues.numErrors, 0],
    ["khronosWarnings", khronosReport.issues.numWarnings, 0],
  ];
  for (const [key, actual, expected] of checks) {
    const status = actual === expected ? "PASS" : "FAIL";
    result.comparison[key] = { actual, expected, status };
    if (status === "FAIL") hasFailure = true;
  }
  results.push(result);
}

mkdirSync(new URL("../test-results/", import.meta.url), { recursive: true });
writeFileSync(new URL("../test-results/glb-inspection.json", import.meta.url), JSON.stringify(results, null, 2));
if (hasFailure) process.exitCode = 1;
console.log(JSON.stringify(results.map((r) => ({ id: r.id, comparison: r.comparison })), null, 2));
