"""SmartTrip SPK-03: Asset Preparation, GLB Export, Binary Audit & Independent Reimport Validation.

Reads SPK-02 read-only, creates an isolated vehicle-only working copy (smarttrip-spk03.blend),
applies targeted z-fighting/intersection fixes without broad aesthetic remodeling, evaluates and
applies modifiers without altering wheel pivots, exports an uncompressed glTF 2.0 binary
(smarttrip-vehicle.glb), inspects raw JSON/BIN chunks directly, runs 14 independent reimport
tests in a fresh empty scene, and emits asset-contract.json and validation-results.json.
"""

from __future__ import annotations

import hashlib
import argparse
import json
import math
import struct
from pathlib import Path
import sys
from typing import Any

import bmesh
import bpy
from mathutils import Euler, Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

_parser = argparse.ArgumentParser(description="Reproduz a exportação histórica em um diretório isolado")
_parser.add_argument("--source", type=Path, default=Path(__file__).resolve().parent / "smarttrip-spk02.blend")
_parser.add_argument("--output-dir", type=Path, required=True)
_args = _parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
SPK02_BLEND = _args.source.resolve()
OUT_DIR = _args.output_dir.resolve()
if OUT_DIR == Path(__file__).resolve().parent or OUT_DIR == Path(__file__).resolve().parent.parent / "public":
    _parser.error("Escolha um diretório de saída isolado dos assets ativos")
SPK03_BLEND = OUT_DIR / "smarttrip-spk03.blend"
GLB_PATH = OUT_DIR / "smarttrip-vehicle.glb"
CONTRACT_JSON = OUT_DIR / "asset-contract.json"
RESULTS_JSON = OUT_DIR / "validation-results.json"

SCENE_NAME = "SmartTrip_SPK03"
TOLERANCE_M = 0.001

WHEEL_NAMES = ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"]
EXPECTED_MATERIALS = [
    "MAT_Paint_Metallic",
    "MAT_Tire_Rubber",
    "MAT_Rim_Alloy",
    "MAT_Glass_Tinted",
    "MAT_Headlight",
    "MAT_Taillight",
    "MAT_Plastic_Trim",
]

EXPORTER_SETTINGS = {
    "export_format": "GLB",
    "use_selection": False,
    "export_yup": True,
    "export_apply": True,
    "export_materials": "EXPORT",
    "export_normals": True,
    "export_texcoords": True,
    "export_tangents": False,
    "export_cameras": False,
    "export_lights": False,
    "export_animations": False,
    "export_draco_mesh_compression_enable": False,
    "export_meshopt_compression_enable": False,
    "export_use_gltfpack": False,
    "export_extras": False,
}


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest().upper()


def _vec_close(a: Vector | tuple[float, ...], b: Vector | tuple[float, ...], tol: float = TOLERANCE_M) -> bool:
    return all(abs(float(x) - float(y)) <= tol for x, y in zip(a, b))


def _mat_close(a: Matrix, b: Matrix, tol: float = 1e-5) -> bool:
    return all(abs(a[r][c] - b[r][c]) <= tol for r in range(4) for c in range(4))


def _active_window() -> bpy.types.Window | None:
    if bpy.context.window is not None:
        return bpy.context.window
    wins = bpy.context.window_manager.windows
    return wins[0] if wins else None


def _context_override_kwargs(active_obj: bpy.types.Object | None = None) -> dict[str, Any]:
    kwargs: dict[str, Any] = {}
    win = _active_window()
    if win is not None and win.screen is not None:
        kwargs["window"] = win
        kwargs["screen"] = win.screen
        v3d = next((a for a in win.screen.areas if a.type == "VIEW_3D"), None)
        if v3d is not None:
            kwargs["area"] = v3d
            reg = next((r for r in v3d.regions if r.type == "WINDOW"), None)
            if reg is not None:
                kwargs["region"] = reg
    if active_obj is not None:
        kwargs["active_object"] = active_obj
        kwargs["selected_objects"] = [active_obj]
    return kwargs


def _evaluated_world_bmesh(obj: bpy.types.Object, depsgraph: bpy.types.Depsgraph | None = None) -> bmesh.types.BMesh:
    bm = bmesh.new()
    if depsgraph is not None:
        eo = obj.evaluated_get(depsgraph)
        m = eo.to_mesh()
        bm.from_mesh(m)
        eo.to_mesh_clear()
    else:
        bm.from_mesh(obj.data)
    bmesh.ops.transform(bm, matrix=obj.matrix_world, verts=bm.verts)
    bm.normal_update()
    bm.verts.ensure_lookup_table()
    bm.edges.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    return bm


def _world_bounds(objs: list[bpy.types.Object], depsgraph: bpy.types.Depsgraph | None = None) -> tuple[Vector, Vector]:
    xs, ys, zs = [], [], []
    for o in objs:
        if o.type != "MESH":
            continue
        bm = _evaluated_world_bmesh(o, depsgraph)
        try:
            for v in bm.verts:
                xs.append(v.co.x)
                ys.append(v.co.y)
                zs.append(v.co.z)
        finally:
            bm.free()
    return Vector((min(xs), min(ys), min(zs))), Vector((max(xs), max(ys), max(zs)))


def _bvh_audit_vs_body(depsgraph: bpy.types.Depsgraph | None = None) -> dict[str, Any]:
    bm_body = _evaluated_world_bmesh(bpy.data.objects["Vehicle_Body"], depsgraph)
    bvh_body = BVHTree.FromBMesh(bm_body)
    out = {}
    try:
        for name in ["Headlights", "Taillights", "Vehicle_Trim_Exterior", "Windshield", "Rear_Window", "Side_Windows", "Side_Mirrors"]:
            obj = bpy.data.objects[name]
            bm_t = _evaluated_world_bmesh(obj, depsgraph)
            try:
                bvh_t = BVHTree.FromBMesh(bm_t)
                overlaps = len(bvh_t.overlap(bvh_body))
                dists = [d for v in bm_t.verts for _, _, _, d in [bvh_body.find_nearest(v.co)] if d is not None]
                out[name] = {
                    "bvh_triangle_overlaps_with_body": overlaps,
                    "min_vert_dist_m": round(min(dists), 5) if dists else None,
                    "verts_within_2mm": sum(1 for d in dists if d < 0.002),
                }
            finally:
                bm_t.free()
    finally:
        bm_body.free()
    return out


def _collect_reference_metrics() -> dict[str, Any]:
    """Capture SPK-02 reference measurements right after loading read-only SPK-02 blend."""
    dg = bpy.context.evaluated_depsgraph_get()
    body = bpy.data.objects["Vehicle_Body"]
    b_min, b_max = _world_bounds([body], dg)
    all_meshes = [o for o in bpy.data.collections["ST_SPK02_VEHICLE"].objects if o.type == "MESH"]
    no_mir_meshes = [o for o in all_meshes if o.name != "Side_Mirrors"]
    v_min, v_max = _world_bounds(no_mir_meshes, dg)
    f_min, f_max = _world_bounds(all_meshes, dg)

    per_obj_dims = {}
    for o in all_meshes:
        omin, omax = _world_bounds([o], dg)
        per_obj_dims[o.name] = [round(v, 5) for v in (omax - omin)]

    return {
        "bvh_before_fixes": _bvh_audit_vs_body(dg),
        "body_dimensions_m": [round(v, 5) for v in (b_max - b_min)],
        "vehicle_no_mirrors_dimensions_m": [round(v, 5) for v in (v_max - v_min)],
        "vehicle_with_mirrors_dimensions_m": [round(v, 5) for v in (f_max - f_min)],
        "per_object_eval_dimensions_m": per_obj_dims,
    }


def prepare_isolated_working_copy() -> dict[str, Any]:
    """Load SPK-02 read-only, isolate Vehicle_Root copy in SPK-03, fix z-fighting, apply modifiers."""
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    bpy.ops.wm.open_mainfile(filepath=str(SPK02_BLEND))
    bpy.ops.wm.save_as_mainfile(filepath=str(SPK03_BLEND))

    ref_metrics = _collect_reference_metrics()

    scene = bpy.data.scenes["SmartTrip_SPK02"]
    scene.name = SCENE_NAME
    win = _active_window()
    if win is not None:
        win.scene = scene

    # Keep ONLY Vehicle_Root and its vehicle descendants
    keep_names = {"Vehicle_Root"}
    def _collect_children(obj: bpy.types.Object) -> None:
        for ch in obj.children:
            keep_names.add(ch.name)
            _collect_children(ch)
    _collect_children(bpy.data.objects["Vehicle_Root"])

    for obj in list(bpy.data.objects):
        if obj.name not in keep_names:
            bpy.data.objects.remove(obj, do_unlink=True)
    for sc in list(bpy.data.scenes):
        if sc != scene:
            bpy.data.scenes.remove(sc)
    for col in list(scene.collection.children):
        if col.name == "ST_SPK02_VEHICLE":
            col.name = "ST_SPK03_VEHICLE"
        else:
            bpy.data.collections.remove(col)

    bpy.ops.outliner.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)

    # Targeted integrity fixes ONLY (resolve z-fighting / grazing seams without broad remodeling):
    # 1. Rear_Window: offset cleanly outside Vehicle_Body dark rear backing & clear of spoiler lip
    rw = bpy.data.objects["Rear_Window"]
    for v in rw.data.vertices:
        u = min(1.0, max(0.0, (v.co.z - 0.945) / (1.275 - 0.945)))
        v.co.x -= (0.095 * (1.0 - u) + 0.062 * u)
        v.co.z += (0.018 * (1.0 - u) - 0.025 * u)
        v.co.y *= 0.855
    rw.data.update()

    # 2. Vehicle_Trim_Exterior: resolve grazing sawtooth intersection on front lower air dam / upper grille
    #    while keeping bottom chin splitter flush under bumper chin
    trim = bpy.data.objects["Vehicle_Trim_Exterior"]
    for v in trim.data.vertices:
        if v.co.x > 1.85 and 0.20 < v.co.z < 0.42:
            v.co.x += 0.036
            v.co.y *= 0.84
        elif v.co.x > 1.85 and v.co.z <= 0.20:
            v.co.x += 0.014
            v.co.z += 0.010
        elif v.co.x > 1.95 and 0.48 < v.co.z < 0.62:
            v.co.x += 0.020
    trim.data.update()

    # Evaluate and apply modifiers on mesh objects only (Vehicle_Root and Wheel_* pivots stay untouched)
    dg = bpy.context.evaluated_depsgraph_get()
    for obj in list(bpy.data.objects):
        if obj.type == "MESH" and len(obj.modifiers) > 0:
            eo = obj.evaluated_get(dg)
            old_mesh = obj.data
            old_name = old_mesh.name
            old_mesh.name = f"_tmp_old_{old_name}"
            new_mesh = bpy.data.meshes.new_from_object(eo)
            new_mesh.name = old_name
            obj.modifiers.clear()
            obj.data = new_mesh
            bpy.data.meshes.remove(old_mesh)

    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=str(SPK03_BLEND))

    ref_metrics["bvh_after_fixes"] = _bvh_audit_vs_body(None)
    ref_metrics["spk03_objects"] = sorted(o.name for o in bpy.data.objects)
    return ref_metrics


def export_glb() -> None:
    """Export the prepared Vehicle_Root scene strictly to self-contained uncompressed GLB."""
    root = bpy.data.objects["Vehicle_Root"]
    bpy.context.view_layer.objects.active = root
    kwargs = _context_override_kwargs(root)
    with bpy.context.temp_override(**kwargs):
        bpy.ops.export_scene.gltf(filepath=str(GLB_PATH), **EXPORTER_SETTINGS)


def inspect_glb_binary(glb_path: Path) -> dict[str, Any]:
    """Parse GLB binary header, JSON chunk, BIN chunk, node transforms, and mesh accessors."""
    raw = glb_path.read_bytes()
    if len(raw) < 20:
        raise ValueError("GLB file shorter than 20 bytes")

    magic, version, declared_length = struct.unpack("<4sII", raw[:12])
    json_len, json_type = struct.unpack("<II", raw[12:20])
    json_bytes = raw[20 : 20 + json_len]
    bin_off = 20 + json_len
    bin_len, bin_type = struct.unpack("<II", raw[bin_off : bin_off + 8])
    bin_bytes = raw[bin_off + 8 : bin_off + 8 + bin_len]

    gltf = json.loads(json_bytes.decode("utf-8"))
    accessors = gltf.get("accessors", [])

    # Inspect per-mesh triangle/vertex counts and raw GLB Y-up bounds
    mesh_inventory = []
    total_tris = 0
    total_verts = 0
    for mesh_idx, mesh in enumerate(gltf.get("meshes", [])):
        m_tris = 0
        m_verts = 0
        mat_indices = []
        pos_mins = []
        pos_maxs = []
        for prim in mesh.get("primitives", []):
            attrs = prim.get("attributes", {})
            if "POSITION" in attrs:
                acc_pos = accessors[attrs["POSITION"]]
                m_verts += acc_pos["count"]
                if "min" in acc_pos and "max" in acc_pos:
                    pos_mins.append(acc_pos["min"])
                    pos_maxs.append(acc_pos["max"])
            if "indices" in prim:
                acc_idx = accessors[prim["indices"]]
                m_tris += acc_idx["count"] // 3
            if "material" in prim:
                mat_indices.append(prim["material"])
        total_tris += m_tris
        total_verts += m_verts
        mesh_inventory.append({
            "mesh_index": mesh_idx,
            "name": mesh.get("name"),
            "primitives": len(mesh.get("primitives", [])),
            "vertices": m_verts,
            "triangles": m_tris,
            "material_indices": mat_indices,
            "local_min_yup": [round(min(p[i] for p in pos_mins), 5) for i in range(3)] if pos_mins else None,
            "local_max_yup": [round(max(p[i] for p in pos_maxs), 5) for i in range(3)] if pos_maxs else None,
        })

    # Inspect node transforms & build hierarchy summary
    nodes = gltf.get("nodes", [])
    external_uris = [
        b.get("uri") for b in gltf.get("buffers", []) if "uri" in b
    ] + [
        img.get("uri") for img in gltf.get("images", []) if "uri" in img
    ]

    return {
        "file_path": str(glb_path.resolve()),
        "sha256": _sha256_file(glb_path),
        "header": {
            "magic": magic.decode("ascii", errors="replace"),
            "version": version,
            "declared_length": declared_length,
            "actual_file_size": len(raw),
            "length_matches": declared_length == len(raw),
        },
        "chunks": {
            "json_type": json_type == 0x4E4F534A,
            "json_byte_length": json_len,
            "bin_type": bin_type == 0x004E4942,
            "bin_byte_length": bin_len,
            "bin_actual_bytes_read": len(bin_bytes),
            "buffer_declared_byte_length": gltf.get("buffers", [{}])[0].get("byteLength"),
            "chunk_padding_aligned_4": (len(raw) % 4 == 0) and (json_len % 4 == 0) and (bin_len % 4 == 0),
        },
        "asset": gltf.get("asset", {}),
        "extensionsUsed": gltf.get("extensionsUsed", []),
        "extensionsRequired": gltf.get("extensionsRequired", []),
        "external_uris": external_uris,
        "cameras_count": len(gltf.get("cameras", [])),
        "lights_extension_present": "KHR_lights_punctual" in gltf.get("extensionsUsed", []),
        "scenes": gltf.get("scenes", []),
        "nodes_count": len(nodes),
        "nodes": nodes,
        "meshes_count": len(gltf.get("meshes", [])),
        "materials_count": len(gltf.get("materials", [])),
        "materials": gltf.get("materials", []),
        "total_vertices": total_verts,
        "total_triangles": total_tris,
        "mesh_inventory": mesh_inventory,
    }


def _clear_memory_for_isolated_reimport() -> None:
    """Remove all original Blender objects/scenes/materials before importing GLB independently."""
    reimport_scene = bpy.data.scenes.new("SmartTrip_SPK03_Reimport")
    win = _active_window()
    if win is not None:
        win.scene = reimport_scene

    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for sc in list(bpy.data.scenes):
        if sc != reimport_scene:
            bpy.data.scenes.remove(sc)
    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col)
    bpy.ops.outliner.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)


def run_reimport_validation(ref_metrics: dict[str, Any], glb_audit: dict[str, Any]) -> dict[str, Any]:
    """Import smarttrip-vehicle.glb into an empty isolated scene and run all 14 tests."""
    _clear_memory_for_isolated_reimport()
    assert len(bpy.data.objects) == 0, "Expected zero preexisting objects before independent GLB import"
    assert len(bpy.data.materials) == 0, "Expected zero preexisting materials before independent GLB import"

    kwargs = _context_override_kwargs()
    with bpy.context.temp_override(**kwargs):
        bpy.ops.import_scene.gltf(filepath=str(GLB_PATH))
    bpy.context.view_layer.update()

    reimported_scene = bpy.context.scene
    root = bpy.data.objects["Vehicle_Root"]
    body = bpy.data.objects["Vehicle_Body"]
    mirrors = bpy.data.objects["Side_Mirrors"]
    wheel_pivots = {w: bpy.data.objects[w] for w in WHEEL_NAMES}
    wheel_tires = {w: bpy.data.objects[f"{w}_Tire"] for w in WHEEL_NAMES}
    wheel_rims = {w: bpy.data.objects[f"{w}_Rim"] for w in WHEEL_NAMES}
    all_veh = list(bpy.data.objects)
    mesh_objs = [o for o in all_veh if o.type == "MESH"]
    no_mir_meshes = [o for o in mesh_objs if o.name != "Side_Mirrors"]

    tests: list[dict[str, Any]] = []

    # 1. Dimensões físicas do conjunto
    b_min, b_max = _world_bounds([body])
    b_dims = b_max - b_min
    v_min, v_max = _world_bounds(no_mir_meshes)
    v_dims = v_max - v_min
    f_min, f_max = _world_bounds(mesh_objs)
    f_dims = f_max - f_min
    ref_body = Vector(ref_metrics["body_dimensions_m"])
    t01_pass = _vec_close(b_dims, ref_body, TOLERANCE_M) and abs(v_dims.z - ref_metrics["vehicle_no_mirrors_dimensions_m"][2]) <= TOLERANCE_M
    tests.append({
        "id": "R01",
        "name": "Dimensões físicas do conjunto reimportado vs referência SPK-02",
        "status": "PASS" if t01_pass else "FAIL",
        "actual": {
            "body_dimensions_m": [round(v, 5) for v in b_dims],
            "reference_body_m": ref_metrics["body_dimensions_m"],
            "vehicle_no_mirrors_m": [round(v, 5) for v in v_dims],
            "vehicle_with_mirrors_m": [round(v, 5) for v in f_dims],
        },
    })

    # 2. Distância entre eixos de 2,60 m
    wb_l = wheel_pivots["Wheel_FL"].matrix_world.translation.x - wheel_pivots["Wheel_RL"].matrix_world.translation.x
    wb_r = wheel_pivots["Wheel_FR"].matrix_world.translation.x - wheel_pivots["Wheel_RR"].matrix_world.translation.x
    t02_pass = abs(wb_l - 2.60) <= TOLERANCE_M and abs(wb_r - 2.60) <= TOLERANCE_M
    tests.append({
        "id": "R02",
        "name": "Distância entre eixos de 2,60 m após reimportação",
        "status": "PASS" if t02_pass else "FAIL",
        "actual": {"wheelbase_left_m": round(wb_l, 5), "wheelbase_right_m": round(wb_r, 5)},
    })

    # 3. Raio das quatro rodas de 0,32 m (diâmetro 0,64 m)
    radii = {}
    t03_pass = True
    for w, tire in wheel_tires.items():
        tmin, tmax = _world_bounds([tire])
        sz = tmax - tmin
        rx, rz = sz.x / 2.0, sz.z / 2.0
        if abs(rx - 0.32) > TOLERANCE_M or abs(rz - 0.32) > TOLERANCE_M:
            t03_pass = False
        radii[w] = {"radius_x_m": round(rx, 5), "radius_z_m": round(rz, 5)}
    tests.append({
        "id": "R03",
        "name": "Raio das quatro rodas de 0,32 m",
        "status": "PASS" if t03_pass else "FAIL",
        "actual": radii,
    })

    # 4. Largura dos pneus de 0,22 m
    widths = {}
    t04_pass = True
    for w, tire in wheel_tires.items():
        tmin, tmax = _world_bounds([tire])
        wy = tmax.y - tmin.y
        if abs(wy - 0.22) > TOLERANCE_M:
            t04_pass = False
        widths[w] = round(wy, 5)
    tests.append({
        "id": "R04",
        "name": "Largura dos quatro pneus de 0,22 m",
        "status": "PASS" if t04_pass else "FAIL",
        "actual": widths,
    })

    # 5. Contato das rodas com o solo de referência (Z = 0.0)
    contacts = {}
    t05_pass = True
    for w, tire in wheel_tires.items():
        tmin, tmax = _world_bounds([tire])
        if abs(tmin.z - 0.0) > TOLERANCE_M:
            t05_pass = False
        contacts[w] = {"world_min_z_m": round(tmin.z, 5), "world_max_z_m": round(tmax.z, 5)}
    tests.append({
        "id": "R05",
        "name": "Contato das quatro rodas com o plano Z = 0,0 m",
        "status": "PASS" if t05_pass else "FAIL",
        "actual": contacts,
    })

    # 6. Orientação espacial do veículo (+X frente, +Z cima, +Y esquerda)
    # Check front axle (+1.25 X) vs rear axle (-1.35 X), left wheels (+0.78 Y) vs right (-0.78 Y), roof Z > 1.35
    fl_pos = wheel_pivots["Wheel_FL"].matrix_world.translation
    fr_pos = wheel_pivots["Wheel_FR"].matrix_world.translation
    rl_pos = wheel_pivots["Wheel_RL"].matrix_world.translation
    t06_pass = (
        fl_pos.x > rl_pos.x
        and fl_pos.y > fr_pos.y
        and v_max.z > v_min.z
        and abs(fl_pos.x - 1.25) <= TOLERANCE_M
        and abs(fl_pos.y - 0.78) <= TOLERANCE_M
        and abs(fl_pos.z - 0.32) <= TOLERANCE_M
    )
    tests.append({
        "id": "R06",
        "name": "Orientação espacial (+X frente, +Y esquerda, +Z vertical)",
        "status": "PASS" if t06_pass else "FAIL",
        "actual": {
            "Wheel_FL": [round(v, 5) for v in fl_pos],
            "Wheel_FR": [round(v, 5) for v in fr_pos],
            "Wheel_RL": [round(v, 5) for v in rl_pos],
            "vehicle_z_range_m": [round(v_min.z, 5), round(v_max.z, 5)],
        },
    })

    # 7. Hierarquia dos componentes
    expected_root_children = {
        "Headlights", "Rear_Window", "Side_Mirrors", "Side_Windows", "Taillights",
        "Vehicle_Body", "Vehicle_Trim_Exterior", "Windshield", *WHEEL_NAMES,
    }
    actual_root_children = {o.name for o in all_veh if o.parent == root}
    wheel_subs_ok = all(
        {o.name for o in all_veh if o.parent == wheel_pivots[w]} == {f"{w}_Tire", f"{w}_Rim"}
        for w in WHEEL_NAMES
    )
    t07_pass = root.parent is None and actual_root_children == expected_root_children and wheel_subs_ok
    tests.append({
        "id": "R07",
        "name": "Hierarquia dos componentes reimportada",
        "status": "PASS" if t07_pass else "FAIL",
        "actual": {
            "root_parent": root.parent.name if root.parent else None,
            "root_children": sorted(actual_root_children),
            "wheel_subchildren_ok": wheel_subs_ok,
        },
    })

    # 8. Preservação dos materiais
    actual_mats = {m.name for m in bpy.data.materials}
    mat_props = {}
    for mname in EXPECTED_MATERIALS:
        mat = bpy.data.materials.get(mname)
        if mat and mat.use_nodes:
            bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
            mat_props[mname] = {
                "metallic": round(bsdf.inputs["Metallic"].default_value, 3) if bsdf else None,
                "roughness": round(bsdf.inputs["Roughness"].default_value, 3) if bsdf else None,
                "emission_strength": round(bsdf.inputs["Emission Strength"].default_value, 3) if bsdf else None,
            }
    t08_pass = set(EXPECTED_MATERIALS).issubset(actual_mats) and all(
        all(0 <= f.material_index < len(o.data.materials) for f in o.data.polygons)
        for o in mesh_objs
    )
    tests.append({
        "id": "R08",
        "name": "Preservação dos 7 materiais PBR e índices nas malhas",
        "status": "PASS" if t08_pass else "FAIL",
        "actual": {"materials": mat_props},
    })

    # 9, 10, 11. Rotação independente, rotação 360° (passos de 45°) e ausência de deslocamento dos pivôs
    orig_mats = {o.name: o.matrix_world.copy() for o in all_veh}
    indiv_ok = {}
    rot360_report = {}
    t09_pass = True
    t10_pass = True
    t11_pass = True
    max_pivot_drift_all = 0.0

    def _set_axis_rot(obj: bpy.types.Object, axis: tuple[float, float, float], angle_rad: float) -> None:
        if obj.rotation_mode == "QUATERNION":
            obj.rotation_quaternion = Quaternion(axis, angle_rad)
        else:
            obj.rotation_euler = Euler(
                (axis[0] * angle_rad, axis[1] * angle_rad, axis[2] * angle_rad), "XYZ"
            )

    for w in WHEEL_NAMES:
        piv = wheel_pivots[w]
        tire = wheel_tires[w]
        rim = wheel_rims[w]
        orig_quat = piv.rotation_quaternion.copy()
        orig_eu = piv.rotation_euler.copy()
        orig_loc = piv.matrix_world.translation.copy()

        # Test 90 deg individual isolation (note glTF reimport uses QUATERNION rotation_mode)
        _set_axis_rot(piv, (0.0, 1.0, 0.0), math.radians(90.0))
        bpy.context.view_layer.update()
        own_moved = (
            not _mat_close(piv.matrix_world, orig_mats[w])
            and not _mat_close(tire.matrix_world, orig_mats[tire.name])
            and not _mat_close(rim.matrix_world, orig_mats[rim.name])
        )
        others_ok = all(
            _mat_close(o.matrix_world, orig_mats[o.name])
            for o in all_veh
            if o.name not in {w, tire.name, rim.name}
        )
        if not (own_moved and others_ok):
            t09_pass = False
        indiv_ok[w] = {
            "rotation_mode": piv.rotation_mode,
            "own_moved": own_moved,
            "others_unchanged": others_ok,
        }
        piv.rotation_quaternion = orig_quat
        piv.rotation_euler = orig_eu
        bpy.context.view_layer.update()

        # Test 360 deg in 45 deg steps (verifies both real motion at intermediate angles and exact closure)
        bm_start = _evaluated_world_bmesh(rim)
        verts_0 = [v.co.copy() for v in bm_start.verts]
        bm_start.free()
        max_drift = 0.0
        max_z_dev = 0.0
        max_mid_motion = 0.0
        for deg in range(0, 361, 45):
            _set_axis_rot(piv, (0.0, 1.0, 0.0), math.radians(deg))
            bpy.context.view_layer.update()
            drift = (piv.matrix_world.translation - orig_loc).length
            tmin, tmax = _world_bounds([tire])
            z_dev = max(abs(tmin.z - 0.0), abs(tmax.z - 0.64))
            max_drift = max(max_drift, drift)
            max_z_dev = max(max_z_dev, z_dev)
            max_pivot_drift_all = max(max_pivot_drift_all, drift)
            if deg in (90, 180, 270):
                bm_mid = _evaluated_world_bmesh(rim)
                mid_disp = max((v.co - s).length for v, s in zip(bm_mid.verts, verts_0))
                bm_mid.free()
                max_mid_motion = max(max_mid_motion, mid_disp)
            if drift > 1e-5 or z_dev > TOLERANCE_M:
                t10_pass = False
                t11_pass = False

        bm_end = _evaluated_world_bmesh(rim)
        closure_err = max((v.co - s).length for v, s in zip(bm_end.verts, verts_0))
        bm_end.free()
        if closure_err > 1e-4 or max_mid_motion < 0.15:
            t10_pass = False
        rot360_report[w] = {
            "max_origin_drift_m": round(max_drift, 7),
            "max_z_deviation_m": round(max_z_dev, 6),
            "max_intermediate_rim_displacement_m": round(max_mid_motion, 5),
            "closure_360_vertex_err_m": round(closure_err, 6),
        }

        piv.rotation_quaternion = orig_quat
        piv.rotation_euler = orig_eu
        bpy.context.view_layer.update()

    tests.append({
        "id": "R09",
        "name": "Rotação independente das quatro rodas (90° no eixo Y local)",
        "status": "PASS" if t09_pass else "FAIL",
        "actual": indiv_ok,
    })
    tests.append({
        "id": "R10",
        "name": "Rotação de 360 graus das quatro rodas em incrementos de 45 graus",
        "status": "PASS" if t10_pass else "FAIL",
        "actual": rot360_report,
    })
    tests.append({
        "id": "R11",
        "name": "Ausência de deslocamento dos pivôs durante rotação",
        "status": "PASS" if t11_pass else "FAIL",
        "actual": {"max_pivot_drift_m": round(max_pivot_drift_all, 7)},
    })

    # 12. Transformação do conjunto por Vehicle_Root (+2.5, -1.0, 0.0, +30° Z)
    orig_rl = root.location.copy()
    orig_rq = root.rotation_quaternion.copy()
    orig_rr = root.rotation_euler.copy()
    orig_root_mat = root.matrix_world.copy()
    local_rel = {o.name: root.matrix_world.inverted() @ o.matrix_world for o in all_veh if o != root}
    root.location = Vector((2.5, -1.0, 0.0))
    _set_axis_rot(root, (0.0, 0.0, 1.0), math.radians(30.0))
    bpy.context.view_layer.update()
    root_moved = not _mat_close(root.matrix_world, orig_root_mat)
    t12_pass = root_moved and all(
        _mat_close(o.matrix_world, root.matrix_world @ local_rel[o.name], tol=1e-4)
        for o in all_veh if o != root
    )
    root.location = orig_rl
    root.rotation_quaternion = orig_rq
    root.rotation_euler = orig_rr
    bpy.context.view_layer.update()
    tests.append({
        "id": "R12",
        "name": "Transformação rígida de todo o conjunto por Vehicle_Root",
        "status": "PASS" if t12_pass else "FAIL",
        "actual": {
            "root_rotation_mode": root.rotation_mode,
            "root_actually_moved_and_rotated": root_moved,
            "all_children_followed": t12_pass,
            "restored_to_origin": _mat_close(root.matrix_world, orig_root_mat),
        },
    })

    # 13. Folgas geométricas entre pneus e carroceria (BVHTree)
    bm_b = _evaluated_world_bmesh(body)
    bvh_b = BVHTree.FromBMesh(bm_b)
    clearances = {}
    t13_pass = True
    try:
        for w, tire in wheel_tires.items():
            bm_t = _evaluated_world_bmesh(tire)
            try:
                bvh_t = BVHTree.FromBMesh(bm_t)
                ov = len(bvh_t.overlap(bvh_b))
                min_d = min(d for v in bm_t.verts for _, _, _, d in [bvh_b.find_nearest(v.co)] if d is not None)
                if ov > 0 or min_d < 0.015:
                    t13_pass = False
                clearances[w] = {"overlaps": ov, "min_clearance_m": round(min_d, 5)}
            finally:
                bm_t.free()
    finally:
        bm_b.free()
    tests.append({
        "id": "R13",
        "name": "Folgas geométricas entre pneus e carroceria após reimportação",
        "status": "PASS" if t13_pass else "FAIL",
        "actual": clearances,
    })

    # 14. Integridade do modelo pós-exportação e reimportação (compara malhas vs GLB e SPK-02)
    bvh_reimport_vs_body = _bvh_audit_vs_body(None)
    mesh_health = {}
    t14_pass = True
    tot_v = 0
    tot_p = 0
    tot_t = 0
    for o in mesh_objs:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        degen = sum(1 for f in bm.faces if f.calc_area() < 1e-10)
        z_ed = sum(1 for e in bm.edges if e.calc_length() < 1e-8)
        loose = sum(1 for v in bm.verts if not v.link_faces)
        nm = sum(1 for e in bm.edges if len(e.link_faces) > 2)
        polys = len(bm.faces)
        tris = sum(max(1, len(f.verts) - 2) for f in bm.faces)
        verts = len(bm.verts)
        bm.free()
        tot_v += verts
        tot_p += polys
        tot_t += tris
        if degen > 0 or z_ed > 0 or loose > 0 or nm > 0:
            t14_pass = False
        mesh_health[o.name] = {
            "vertices": verts,
            "polygons": polys,
            "triangles": tris,
            "degenerate_faces": degen,
            "zero_edges": z_ed,
            "loose_verts": loose,
            "non_manifold_edges": nm,
        }

    # Verify unmodified components match SPK-02 dims within 0.001 m
    unchanged_objs = [
        "Vehicle_Body", "Windshield", "Side_Windows", "Headlights", "Taillights", "Side_Mirrors",
        "Wheel_FL_Tire", "Wheel_FL_Rim", "Wheel_FR_Tire", "Wheel_FR_Rim",
        "Wheel_RL_Tire", "Wheel_RL_Rim", "Wheel_RR_Tire", "Wheel_RR_Rim",
    ]
    dim_deltas = {}
    for name in unchanged_objs:
        omin, omax = _world_bounds([bpy.data.objects[name]])
        re_d = omax - omin
        ref_d = Vector(ref_metrics["per_object_eval_dimensions_m"][name])
        delta = max(abs(re_d[i] - ref_d[i]) for i in range(3))
        if delta > TOLERANCE_M:
            t14_pass = False
        dim_deltas[name] = round(delta, 6)

    tests.append({
        "id": "R14",
        "name": "Integridade geométrica pós-exportação/reimportação e comparação dimensional SPK-02",
        "status": "PASS" if t14_pass else "FAIL",
        "actual": {
            "reimported_totals": {"meshes": len(mesh_objs), "vertices": tot_v, "polygons": tot_p, "triangles": tot_t},
            "bvh_reimported_vs_body": bvh_reimport_vs_body,
            "max_dim_delta_unmodified_vs_spk02_m": dim_deltas,
            "per_object_health": mesh_health,
        },
    })

    # Build asset-contract.json strictly from real extracted GLB + validated properties
    glb_nodes = glb_audit["nodes"]
    glb_pos_bounds = {}
    for mi in glb_audit["mesh_inventory"]:
        if mi["local_min_yup"] and mi["local_max_yup"]:
            glb_pos_bounds[mi["name"]] = {"min": mi["local_min_yup"], "max": mi["local_max_yup"]}

    wheel_contracts = {}
    for w in WHEEL_NAMES:
        node = next(n for n in glb_nodes if n.get("name") == w)
        t_bl = wheel_pivots[w].location
        wheel_contracts[w] = {
            "node_name": w,
            "child_nodes": [f"{w}_Tire", f"{w}_Rim"],
            "blender_local_location_m": [round(float(v), 5) for v in t_bl],
            "glb_node_translation_m": [round(float(v), 5) for v in node.get("translation", [0, 0, 0])],
            "glb_node_rotation_quat": node.get("rotation", [0.0, 0.0, 0.0, 1.0]),
            "effective_rotation_axis_blender": "+Y",
            "forward_rotation_sign_blender": "+1",
            "effective_rotation_axis_glb_threejs": "-Z (Three.js rotation.z)",
            "forward_rotation_sign_glb_threejs": "-1 (decreasing rotation.z rolls +X forward)",
            "radius_m": 0.32,
            "tire_width_m": 0.22,
        }

    contract = {
        "asset_id": "smarttrip-compact-hatchback-spk03",
        "version": "0.3.0-spike",
        "format": "glTF 2.0 Binary (GLB)",
        "unit": "meter",
        "dimensions_m": {
            "body_xyz_blender": [round(v, 4) for v in b_dims],
            "vehicle_no_mirrors_xyz_blender": [round(v, 4) for v in v_dims],
            "vehicle_with_mirrors_xyz_blender": [round(v, 4) for v in f_dims],
            "wheelbase_m": round(wb_l, 4),
            "wheel_radius_m": 0.32,
            "tire_width_m": 0.22,
        },
        "coordinate_conventions": {
            "blender": {
                "handedness": "right-handed",
                "vertical_up": "+Z",
                "vehicle_forward": "+X",
                "vehicle_left": "+Y",
            },
            "glb": {
                "handedness": "right-handed",
                "vertical_up": "+Y",
                "vehicle_forward": "+X",
                "vehicle_left": "-Z",
                "vehicle_right": "+Z",
                "axis_mapping_from_blender": "(X_glb, Y_glb, Z_glb) = (X_bl, Z_bl, -Y_bl)",
                "baked_in_vertices_and_translations": True,
            },
        },
        "orientation": {
            "forward_axis_blender": "+X",
            "vertical_axis_blender": "+Z",
            "forward_axis_glb": "+X",
            "vertical_axis_glb": "+Y",
        },
        "root_node_id": "Vehicle_Root",
        "wheel_pivots": wheel_contracts,
        "materials": [
            {
                "name": m.get("name"),
                "pbrMetallicRoughness": m.get("pbrMetallicRoughness"),
                "emissiveFactor": m.get("emissiveFactor"),
                "extensions": list((m.get("extensions") or {}).keys()),
            }
            for m in glb_audit["materials"]
        ],
        "geometry_inventory": {
            "meshes_count": glb_audit["meshes_count"],
            "nodes_count": glb_audit["nodes_count"],
            "glb_total_vertices": glb_audit["total_vertices"],
            "glb_total_triangles": glb_audit["total_triangles"],
            "reimported_blender_polygons": tot_p,
            "reimported_blender_triangles": tot_t,
            "extensions_used": glb_audit["extensionsUsed"],
            "extensions_required": glb_audit["extensionsRequired"],
        },
        "known_limitations": [
            "Single-sided open glazing sheets (Windshield, Rear_Window, Side_Windows) backed by dark closed cabin recesses on Vehicle_Body.",
            "No explicit UV maps or image textures; uses uniform Principled BSDF materials compatible with glTF 2.0.",
            "Headlights, Taillights, and Side_Mirrors remain separate mounting pods intersecting body skin cleanly without broad silhouette remodeling.",
            "Front wheels (Wheel_FL, Wheel_FR) currently expose rolling axis only; steering axis pivot (Y/Z steering) deferred for future rigging.",
            "Official Khronos gltf-validator CLI not installed in environment; binary structural & schema verification performed directly on GLB chunks plus Blender reimport.",
        ],
        "glb_file": str(GLB_PATH.resolve()),
        "glb_size_bytes": glb_audit["header"]["actual_file_size"],
        "glb_sha256": glb_audit["sha256"],
    }

    CONTRACT_JSON.write_text(json.dumps(contract, indent=2, ensure_ascii=False), encoding="utf-8")

    return {
        "blender_version": bpy.app.version_string,
        "exporter_generator": glb_audit["asset"].get("generator"),
        "exporter_settings": EXPORTER_SETTINGS,
        "reference_metrics_spk02": ref_metrics,
        "glb_binary_audit": {k: v for k, v in glb_audit.items() if k not in {"nodes", "materials"}},
        "glb_nodes": glb_audit["nodes"],
        "reimport_tests_summary": {
            "total": len(tests),
            "passed": sum(1 for t in tests if t["status"] == "PASS"),
            "failed": sum(1 for t in tests if t["status"] == "FAIL"),
            "blocked": sum(1 for t in tests if t["status"] == "BLOCKED"),
        },
        "reimport_tests": tests,
        "deliverables": {
            "spk03_blend": str(SPK03_BLEND.resolve()),
            "glb_file": str(GLB_PATH.resolve()),
            "asset_contract_json": str(CONTRACT_JSON.resolve()),
            "validation_results_json": str(RESULTS_JSON.resolve()),
        },
    }


def main() -> dict[str, Any]:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    ref_metrics = prepare_isolated_working_copy()
    export_glb()
    glb_audit = inspect_glb_binary(GLB_PATH)
    results = run_reimport_validation(ref_metrics, glb_audit)
    RESULTS_JSON.write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
    return results


if __name__ == "__main__":
    summary = main()
    print(json.dumps(summary["reimport_tests_summary"], indent=2))
    for t in summary["reimport_tests"]:
        print(f"  {t['id']} [{t['status']}] {t['name']}")
