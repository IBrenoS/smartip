import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const bytes = readFileSync(new URL("../public/smarttrip-vehicle.glb", import.meta.url));
const contract = JSON.parse(readFileSync(new URL("../assets/asset-contract.json", import.meta.url), "utf8"));
const hash = createHash("sha256").update(bytes).digest("hex").toUpperCase();
if (bytes.toString("utf8", 0, 4) !== "glTF") throw new Error("Cabeçalho GLB inválido");
const version = bytes.readUInt32LE(4);
const declaredLength = bytes.readUInt32LE(8);
const jsonLength = bytes.readUInt32LE(12);
const jsonType = bytes.toString("ascii", 16, 20);
if (jsonType !== "JSON") throw new Error("Chunk JSON ausente");
const document = JSON.parse(bytes.toString("utf8", 20, 20 + jsonLength));
const binOffset = 20 + jsonLength;
const binType = bytes.toString("ascii", binOffset + 4, binOffset + 8);
const triangleCount = (document.meshes ?? []).flatMap((mesh) => mesh.primitives ?? []).reduce((sum, primitive) => {
  const accessor = document.accessors[primitive.indices ?? primitive.attributes.POSITION];
  return sum + accessor.count / 3;
}, 0);
const vertices = (document.meshes ?? []).flatMap((mesh) => mesh.primitives ?? []).reduce((sum, primitive) => sum + document.accessors[primitive.attributes.POSITION].count, 0);
const result = { hash, byteLength: bytes.length, declaredLength, version, jsonType, binType, nodes: document.nodes?.length ?? 0, meshes: document.meshes?.length ?? 0, primitives: (document.meshes ?? []).reduce((sum, mesh) => sum + mesh.primitives.length, 0), materials: document.materials?.map((material) => material.name) ?? [], triangles: triangleCount, vertices, externalBuffers: (document.buffers ?? []).filter((buffer) => buffer.uri).length, extensionsRequired: document.extensionsRequired ?? [], comparison: {} };
for (const [key, actual, expected] of [ ["sha256", hash, contract.glb_sha256], ["byteLength", bytes.length, contract.glb_size_bytes], ["nodes", result.nodes, contract.geometry_inventory.nodes_count], ["meshes", result.meshes, contract.geometry_inventory.meshes_count], ["triangles", triangleCount, contract.geometry_inventory.glb_total_triangles], ["vertices", vertices, contract.geometry_inventory.glb_total_vertices], ["materials", result.materials.length, contract.materials.length], ["externalBuffers", result.externalBuffers, 0] ]) result.comparison[key] = { actual, expected, status: actual === expected ? "PASS" : "FAIL" };
if (declaredLength !== bytes.length || version !== 2 || binType !== "BIN\0") throw new Error("Estrutura GLB divergente");
mkdirSync(new URL("../test-results/", import.meta.url), { recursive: true });
writeFileSync(new URL("../test-results/glb-inspection.json", import.meta.url), JSON.stringify(result, null, 2));
if (Object.values(result.comparison).some((entry) => entry.status === "FAIL")) process.exitCode = 1;
console.log(JSON.stringify(result.comparison, null, 2));
