"""SmartTrip VE-06/VE-07: Exportacao GLB 2.0 reproduzivel, contrato e reimportacao (corolla-xei-2025).

Le assets/vehicles/corolla-xei-2025/vehicle.blend em modo somente leitura,
isola Vehicle_Root e descendentes (excluindo REFERENCES e STUDIO),
avalia e aplica modificadores preservando pivos das rodas,
exporta public/vehicles/corolla-xei-2025.glb (GLB 2.0 autocontido),
audita chunks binarios, reimporta em cena limpa no Blender para testes de rig/geometria,
e gera assets/vehicles/corolla-xei-2025/asset-contract.json e evidencias de validacao.
"""

from __future__ import annotations

import hashlib
import json
import math
import struct
from pathlib import Path
from typing import Any

import bmesh
import bpy
from mathutils import Matrix, Quaternion, Vector

SCRIPT_DIR = Path(__file__).resolve().parent
ASSET_DIR = SCRIPT_DIR.parent
REPO_ROOT = ASSET_DIR.parent.parent.parent
SOURCE_BLEND = ASSET_DIR / "vehicle.blend"
CONTRACT_JSON = ASSET_DIR / "asset-contract.json"
GLB_PATH = REPO_ROOT / "public" / "vehicles" / "corolla-xei-2025.glb"
EVIDENCE_DIR = REPO_ROOT / "docs" / "vehicle-engineering" / "evidence" / "corolla-xei-2025" / "export"
RESULTS_JSON = EVIDENCE_DIR / "export-validation.json"

ASSET_ID = "corolla-xei-2025"
VERSION = "1.0.0"
CHECKPOINT = "VE-06-COR-B-R2"
TOLERANCE_M = 0.001
WHEEL_NAMES = ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"]

EXPORTER_SETTINGS = {
    "export_format": "GLB",
    "use_selection": False,
    "export_yup": True,
    "export_apply": True,
    "export_materials": "EXPORT",
    "export_normals": True,
    "export_texcoords": False,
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


def _mat_close(a: Matrix, b: Matrix, tol: float = 1e-5) -> bool:
    return all(abs(a[r][c] - b[r][c]) <= tol for r in range(4) for c in range(4))


def _vec_close(a: Vector | tuple[float, ...], b: Vector | tuple[float, ...], tol: float = TOLERANCE_M) -> bool:
    return all(abs(float(x) - float(y)) <= tol for x, y in zip(a, b))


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


def _set_axis_rot(obj: bpy.types.Object, axis: tuple[float, float, float], angle_rad: float) -> None:
    if obj.rotation_mode == "QUATERNION":
        obj.rotation_quaternion = Quaternion(axis, angle_rad)
    else:
        obj.rotation_mode = "XYZ"
        obj.rotation_euler = (axis[0] * angle_rad, axis[1] * angle_rad, axis[2] * angle_rad)


def prepare_and_export() -> dict[str, Any]:
    GLB_PATH.parent.mkdir(parents=True, exist_ok=True)
    EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)

    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND))
    scene = bpy.context.scene
    dg = bpy.context.evaluated_depsgraph_get()

    keep_names = {"Vehicle_Root"}

    def _collect_children(obj: bpy.types.Object) -> None:
        for ch in obj.children:
            keep_names.add(ch.name)
            _collect_children(ch)

    _collect_children(bpy.data.objects["Vehicle_Root"])

    ref_meshes = [o for o in bpy.data.objects if o.name in keep_names and o.type == "MESH"]
    ref_no_mirrors = [o for o in ref_meshes if o.name != "Side_Mirrors"]
    b_min, b_max = _world_bounds([bpy.data.objects["Vehicle_Body"]], dg)
    v_min, v_max = _world_bounds(ref_no_mirrors, dg)
    f_min, f_max = _world_bounds(ref_meshes, dg)
    ref_metrics = {
        "body_dimensions_m": [round(v, 6) for v in (b_max - b_min)],
        "vehicle_no_mirrors_dimensions_m": [round(v, 6) for v in (v_max - v_min)],
        "vehicle_with_mirrors_dimensions_m": [round(v, 6) for v in (f_max - f_min)],
    }

    for obj in list(bpy.data.objects):
        if obj.name not in keep_names:
            bpy.data.objects.remove(obj, do_unlink=True)
    for sc in list(bpy.data.scenes):
        if sc != scene:
            bpy.data.scenes.remove(sc)
    for col in list(bpy.data.collections):
        if not any(o.name in keep_names for o in col.all_objects):
            bpy.data.collections.remove(col)
    bpy.ops.outliner.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)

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

    bpy.ops.outliner.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)
    bpy.context.view_layer.update()

    root = bpy.data.objects["Vehicle_Root"]
    bpy.context.view_layer.objects.active = root
    kwargs = _context_override_kwargs(root)
    with bpy.context.temp_override(**kwargs):
        bpy.ops.export_scene.gltf(filepath=str(GLB_PATH), **EXPORTER_SETTINGS)

    return ref_metrics


def inspect_glb_binary(glb_path: Path) -> dict[str, Any]:
    raw = glb_path.read_bytes()
    if len(raw) < 20:
        raise ValueError("Arquivo GLB menor que 20 bytes")

    magic, version, declared_length = struct.unpack("<4sII", raw[:12])
    json_len, json_type = struct.unpack("<II", raw[12:20])
    json_bytes = raw[20 : 20 + json_len]
    bin_off = 20 + json_len
    bin_len, bin_type = struct.unpack("<II", raw[bin_off : bin_off + 8])
    bin_bytes = raw[bin_off + 8 : bin_off + 8 + bin_len]

    gltf = json.loads(json_bytes.decode("utf-8"))
    accessors = gltf.get("accessors", [])
    nodes = gltf.get("nodes", [])
    meshes = gltf.get("meshes", [])

    mesh_inventory = []
    unique_tris = 0
    unique_verts = 0
    primitives_count = 0
    for mesh_idx, mesh in enumerate(meshes):
        m_tris = 0
        m_verts = 0
        prims = mesh.get("primitives", [])
        primitives_count += len(prims)
        for prim in prims:
            attrs = prim.get("attributes", {})
            if "POSITION" in attrs:
                m_verts += accessors[attrs["POSITION"]]["count"]
            if "indices" in prim:
                m_tris += accessors[prim["indices"]]["count"] // 3
            elif "POSITION" in attrs:
                m_tris += accessors[attrs["POSITION"]]["count"] // 3
        unique_tris += m_tris
        unique_verts += m_verts
        mesh_inventory.append({"mesh_index": mesh_idx, "name": mesh.get("name"), "primitives": len(prims), "vertices": m_verts, "triangles": m_tris})

    inst_tris = 0
    inst_verts = 0
    mesh_nodes_count = 0
    for node in nodes:
        if "mesh" in node:
            mesh_nodes_count += 1
            m = mesh_inventory[node["mesh"]]
            inst_tris += m["triangles"]
            inst_verts += m["vertices"]

    external_uris = [b.get("uri") for b in gltf.get("buffers", []) if "uri" in b] + [img.get("uri") for img in gltf.get("images", []) if "uri" in img]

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
        "animations_count": len(gltf.get("animations", [])),
        "scenes": gltf.get("scenes", []),
        "nodes_count": len(nodes),
        "mesh_nodes_count": mesh_nodes_count,
        "nodes": nodes,
        "meshes_count": len(meshes),
        "primitives_count": primitives_count,
        "materials_count": len(gltf.get("materials", [])),
        "materials": gltf.get("materials", []),
        "unique_vertices": unique_verts,
        "unique_triangles": unique_tris,
        "total_vertices": inst_verts,
        "total_triangles": inst_tris,
        "mesh_inventory": mesh_inventory,
    }


def _clear_memory_for_isolated_reimport() -> None:
    reimport_scene = bpy.data.scenes.new("Corolla_Reimport")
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
    for mat in list(bpy.data.materials):
        mat.use_fake_user = False
        bpy.data.materials.remove(mat)
    bpy.ops.outliner.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)


def run_reimport_validation(ref_metrics: dict[str, Any], glb_audit: dict[str, Any]) -> dict[str, Any]:
    _clear_memory_for_isolated_reimport()
    assert len(bpy.data.objects) == 0
    assert len(bpy.data.materials) == 0

    kwargs = _context_override_kwargs()
    with bpy.context.temp_override(**kwargs):
        bpy.ops.import_scene.gltf(filepath=str(GLB_PATH))
    bpy.context.view_layer.update()

    root = bpy.data.objects["Vehicle_Root"]
    body = bpy.data.objects["Vehicle_Body"]
    calipers = bpy.data.objects["Brake_Calipers_Fixed"]
    wheel_pivots = {w: bpy.data.objects[w] for w in WHEEL_NAMES}
    wheel_tires = {w: bpy.data.objects[f"{w}_Tire"] for w in WHEEL_NAMES}
    wheel_rims = {w: bpy.data.objects[f"{w}_Rim"] for w in WHEEL_NAMES}
    all_veh = list(bpy.data.objects)
    mesh_objs = [o for o in all_veh if o.type == "MESH"]
    no_mir_meshes = [o for o in mesh_objs if o.name != "Side_Mirrors"]
    roots = [o.name for o in bpy.context.scene.objects if o.parent is None]

    tests: list[dict[str, Any]] = []

    b_min, b_max = _world_bounds([body])
    b_dims = b_max - b_min
    v_min, v_max = _world_bounds(no_mir_meshes)
    v_dims = v_max - v_min
    f_min, f_max = _world_bounds(mesh_objs)
    f_dims = f_max - f_min

    t01_pass = (
        _vec_close(b_dims, Vector(ref_metrics["body_dimensions_m"]), TOLERANCE_M)
        and _vec_close(v_dims, Vector(ref_metrics["vehicle_no_mirrors_dimensions_m"]), TOLERANCE_M)
        and _vec_close(f_dims, Vector(ref_metrics["vehicle_with_mirrors_dimensions_m"]), TOLERANCE_M)
    )
    tests.append({"id": "R01", "name": "Dimensoes reimportadas vs vehicle.blend", "status": "PASS" if t01_pass else "FAIL", "actual": {"body_m": [round(v, 6) for v in b_dims], "no_mirrors_m": [round(v, 6) for v in v_dims], "with_mirrors_m": [round(v, 6) for v in f_dims]}})

    wb_l = wheel_pivots["Wheel_FL"].matrix_world.translation.x - wheel_pivots["Wheel_RL"].matrix_world.translation.x
    wb_r = wheel_pivots["Wheel_FR"].matrix_world.translation.x - wheel_pivots["Wheel_RR"].matrix_world.translation.x
    t02_pass = abs(wb_l - 2.700) <= 0.002 and abs(wb_r - 2.700) <= 0.002
    tests.append({"id": "R02", "name": "Entre-eixos 2,700 m", "status": "PASS" if t02_pass else "FAIL", "actual": {"left_m": round(wb_l, 6), "right_m": round(wb_r, 6)}})

    tire_measures = {}
    t03_pass = True
    for w, tire in wheel_tires.items():
        tmin, tmax = _world_bounds([tire])
        tdims = tmax - tmin
        r_x = tdims.x / 2.0
        r_z = tdims.z / 2.0
        tire_measures[w] = {"radius_x_m": round(r_x, 6), "radius_z_m": round(r_z, 6), "width_m": round(tdims.y, 6), "z_min_m": round(tmin.z, 6)}
        if abs(r_x - 0.3234) > TOLERANCE_M or abs(r_z - 0.3234) > TOLERANCE_M or abs(tdims.y - 0.215) > 0.003 or abs(tmin.z) > TOLERANCE_M:
            t03_pass = False
    tests.append({"id": "R03", "name": "Raios, larguras e contato Z=0 dos pneus", "status": "PASS" if t03_pass else "FAIL", "actual": tire_measures})

    t04_pass = (
        roots == ["Vehicle_Root"]
        and calipers.parent == root
        and glb_audit["cameras_count"] == 0
        and not glb_audit["lights_extension_present"]
        and glb_audit["animations_count"] == 0
        and len(glb_audit["external_uris"]) == 0
        and glb_audit["header"]["length_matches"]
        and glb_audit["header"]["actual_file_size"] <= 5_000_000
    )
    tests.append({"id": "R04", "name": "Hierarquia Vehicle_Root, pincas fixas e orcamento GLB", "status": "PASS" if t04_pass else "FAIL", "actual": {"roots": roots, "size_bytes": glb_audit["header"]["actual_file_size"], "cameras": glb_audit["cameras_count"]}})

    orig_mats = {o.name: o.matrix_world.copy() for o in all_veh}
    rot_ok = True
    rot_report = {}
    for w in WHEEL_NAMES:
        piv = wheel_pivots[w]
        tire = wheel_tires[w]
        rim = wheel_rims[w]
        orig_loc = piv.matrix_world.translation.copy()
        orig_quat = piv.rotation_quaternion.copy()
        orig_eu = piv.rotation_euler.copy()
        _set_axis_rot(piv, (0.0, 1.0, 0.0), math.radians(90.0))
        bpy.context.view_layer.update()
        own_moved = not _mat_close(piv.matrix_world, orig_mats[w]) and not _mat_close(tire.matrix_world, orig_mats[tire.name]) and not _mat_close(rim.matrix_world, orig_mats[rim.name])
        others_ok = all(_mat_close(o.matrix_world, orig_mats[o.name]) for o in all_veh if o.name not in {w, tire.name, rim.name})
        max_drift = 0.0
        for deg in range(0, 361, 45):
            _set_axis_rot(piv, (0.0, 1.0, 0.0), math.radians(deg))
            bpy.context.view_layer.update()
            max_drift = max(max_drift, (piv.matrix_world.translation - orig_loc).length)
        piv.rotation_quaternion = orig_quat
        piv.rotation_euler = orig_eu
        bpy.context.view_layer.update()
        if not (own_moved and others_ok and max_drift <= 1e-5):
            rot_ok = False
        rot_report[w] = {"own_moved": own_moved, "others_unchanged": others_ok, "max_drift_m": round(max_drift, 7)}
    tests.append({"id": "R05", "name": "Rotacao independente 90/360 graus das 4 rodas e pincas estacionarias", "status": "PASS" if rot_ok else "FAIL", "actual": rot_report})

    tot_p = 0
    tot_t = 0
    degen_total = 0
    z_ed_total = 0
    for o in mesh_objs:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        degen_total += sum(1 for f in bm.faces if f.calc_area() < 1e-10)
        z_ed_total += sum(1 for e in bm.edges if e.calc_length() < 1e-8)
        tot_p += len(bm.faces)
        tot_t += sum(max(1, len(f.verts) - 2) for f in bm.faces)
        bm.free()
    t06_pass = degen_total == 0 and z_ed_total == 0 and glb_audit["total_triangles"] <= 100_000 and glb_audit["materials_count"] <= 15
    tests.append({"id": "R06", "name": "Integridade de malha e orcamento geometrico reimportado", "status": "PASS" if t06_pass else "FAIL", "actual": {"reimported_polygons": tot_p, "reimported_triangles": tot_t, "glb_triangles": glb_audit["total_triangles"], "materials": glb_audit["materials_count"], "degenerate_faces": degen_total, "zero_edges": z_ed_total}})

    glb_nodes = glb_audit["nodes"]
    wheel_contracts = {}
    for w in WHEEL_NAMES:
        node = next(n for n in glb_nodes if n.get("name") == w)
        t_bl = wheel_pivots[w].location
        t_glb = node.get("translation", [0.0, 0.0, 0.0])
        r_glb = node.get("rotation", [0.0, 0.0, 0.0, 1.0])
        wheel_contracts[w] = {
            "node_name": w,
            "child_nodes": [f"{w}_Tire", f"{w}_Rim"],
            "blender_local_location_m": [round(float(v), 5) for v in t_bl],
            "glb_node_translation_m": [round(float(v), 5) for v in t_glb],
            "glb_node_rotation_quat": [round(float(v), 6) for v in r_glb],
            "effective_rotation_axis_blender": "+Y",
            "forward_rotation_sign_blender": "+1",
            "effective_rotation_axis_glb_threejs": "-Z (Three.js rotation.z)",
            "forward_rotation_sign_glb_threejs": "-1 (decreasing rotation.z rolls +X forward)",
            "radius_m": round(tire_measures[w]["radius_z_m"], 5),
            "tire_width_m": round(tire_measures[w]["width_m"], 5),
        }

    avg_radius = round(sum(tire_measures[w]["radius_z_m"] for w in WHEEL_NAMES) / 4.0, 5)
    avg_width = round(sum(tire_measures[w]["width_m"] for w in WHEEL_NAMES) / 4.0, 5)

    contract = {
        "asset_id": ASSET_ID,
        "version": VERSION,
        "checkpoint": CHECKPOINT,
        "source_blend": "vehicle.blend",
        "blender_version": bpy.app.version_string,
        "exporter_generator": glb_audit["asset"].get("generator"),
        "format": "glTF 2.0 Binary (GLB)",
        "unit": "meter",
        "dimensions_m": {
            "body_xyz_blender": [round(float(v), 5) for v in b_dims],
            "vehicle_no_mirrors_xyz_blender": [round(float(v), 5) for v in v_dims],
            "vehicle_with_mirrors_xyz_blender": [round(float(v), 5) for v in f_dims],
            "wheelbase_m": round(float(wb_l), 5),
            "wheel_radius_m": avg_radius,
            "tire_width_m": avg_width,
        },
        "coordinate_conventions": {
            "blender": {"handedness": "right-handed", "vertical_up": "+Z", "vehicle_forward": "+X", "vehicle_left": "+Y"},
            "glb": {"handedness": "right-handed", "vertical_up": "+Y", "vehicle_forward": "+X", "vehicle_left": "-Z", "vehicle_right": "+Z", "axis_mapping_from_blender": "(X_glb, Y_glb, Z_glb) = (X_bl, Z_bl, -Y_bl)", "baked_in_vertices_and_translations": True},
        },
        "orientation": {"forward_axis_blender": "+X", "vertical_axis_blender": "+Z", "forward_axis_glb": "+X", "vertical_axis_glb": "+Y"},
        "root_node_id": "Vehicle_Root",
        "wheel_pivots": wheel_contracts,
        "materials": [
            {
                "name": m.get("name"),
                "pbrMetallicRoughness": m.get("pbrMetallicRoughness"),
                "alphaMode": m.get("alphaMode"),
                "emissiveFactor": m.get("emissiveFactor"),
                "extensions": list((m.get("extensions") or {}).keys()),
            }
            for m in glb_audit["materials"]
        ],
        "geometry_inventory": {
            "meshes_count": glb_audit["meshes_count"],
            "primitives_count": glb_audit["primitives_count"],
            "nodes_count": glb_audit["nodes_count"],
            "mesh_nodes_count": glb_audit["mesh_nodes_count"],
            "glb_unique_vertices": glb_audit["unique_vertices"],
            "glb_unique_triangles": glb_audit["unique_triangles"],
            "glb_total_vertices": glb_audit["total_vertices"],
            "glb_total_triangles": glb_audit["total_triangles"],
            "reimported_blender_polygons": tot_p,
            "reimported_blender_triangles": tot_t,
            "extensions_used": glb_audit["extensionsUsed"],
            "extensions_required": glb_audit["extensionsRequired"],
        },
        "known_limitations": [
            "Front wheels (Wheel_FL, Wheel_FR) expose rolling axis only; steering axis pivot deferred for future rigging.",
            "Visual exterior & simplified cabin interior (Cabin_Interior_Blockout) modeled for translucent glazing without interior mechanical bay or dynamic suspension.",
            "Dielectric glazing and lenses exported with KHR_materials_clearcoat/specular and BLEND alphaMode for real-time Three.js rendering.",
            "Provisional engineering track widths (1.531 m front / 1.544 m rear) and mirror width (2.059 m) documented in reference-manifest.md.",
            "Commercial appearance inspired by Toyota Corolla XEi 2.0 MY2025; does not constitute calibrated manufacturer physical parameters.",
        ],
        "glb_file": "../../../public/vehicles/corolla-xei-2025.glb",
        "glb_public_url": "/vehicles/corolla-xei-2025.glb",
        "glb_size_bytes": glb_audit["header"]["actual_file_size"],
        "glb_sha256": glb_audit["sha256"],
    }

    CONTRACT_JSON.write_text(json.dumps(contract, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    return {
        "asset_id": ASSET_ID,
        "checkpoint": CHECKPOINT,
        "blender_version": bpy.app.version_string,
        "exporter_generator": glb_audit["asset"].get("generator"),
        "exporter_settings": EXPORTER_SETTINGS,
        "glb_sha256": glb_audit["sha256"],
        "glb_size_bytes": glb_audit["header"]["actual_file_size"],
        "reimport_tests": tests,
        "passed": sum(1 for t in tests if t["status"] == "PASS"),
        "failed": sum(1 for t in tests if t["status"] == "FAIL"),
    }


def main() -> None:
    ref_metrics = prepare_and_export()
    hash_first = _sha256_file(GLB_PATH)
    prepare_and_export()
    hash_second = _sha256_file(GLB_PATH)
    glb_audit = inspect_glb_binary(GLB_PATH)
    results = run_reimport_validation(ref_metrics, glb_audit)
    results["reproducible_sha256_match"] = hash_first == hash_second
    results["reimport_tests"].append({
        "id": "R07",
        "name": "Reprodutibilidade deterministica de SHA-256 em duas exportacoes consecutivas",
        "status": "PASS" if hash_first == hash_second else "FAIL",
        "actual": {"hash_1": hash_first, "hash_2": hash_second},
    })
    results["passed"] = sum(1 for t in results["reimport_tests"] if t["status"] == "PASS")
    results["failed"] = sum(1 for t in results["reimport_tests"] if t["status"] == "FAIL")
    RESULTS_JSON.write_text(json.dumps(results, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(json.dumps({"asset_id": ASSET_ID, "sha256": results["glb_sha256"], "size_bytes": results["glb_size_bytes"], "passed": results["passed"], "failed": results["failed"]}, indent=2))
    if results["failed"] > 0:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
