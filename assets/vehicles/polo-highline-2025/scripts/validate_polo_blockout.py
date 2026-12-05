"""Validate Polo Highline 2025 Blockout dimensions, topology, pivots, and render VE-04A evidence."""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree


WHEEL_NAMES = ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"]
EXPECTED_PIVOTS = {
    "Wheel_FL": Vector((1.283, +0.762, 0.31045)),
    "Wheel_FR": Vector((1.283, -0.762, 0.31045)),
    "Wheel_RL": Vector((-1.283, +0.753, 0.31045)),
    "Wheel_RR": Vector((-1.283, -0.753, 0.31045)),
}

VEHICLE_COLLECTIONS = {"BODY", "GLASS", "LIGHTS", "TRIM", "WHEELS"}
IGNORED_COLLECTIONS = {"REFERENCES", "STUDIO"}

TARGETS = {
    "length_m": (4.074, 0.010),
    "width_no_mirrors_m": (1.751, 0.010),
    "width_with_mirrors_m": (1.964, 0.010),
    "height_roof_m": (1.471, 0.010),
    "wheelbase_left_m": (2.566, 0.002),
    "wheelbase_right_m": (2.566, 0.002),
    "track_front_m": (1.524, 0.002),
    "track_rear_m": (1.506, 0.002),
    "ground_clearance_m": (0.153, 0.010),
    "wheel_radius_m": (0.31045, 0.001),
    "tire_width_m": (0.195, 0.003),
    "ground_contact_z_m": (0.000, 0.001),
}


def _vehicle_mesh_objects() -> list[bpy.types.Object]:
    objs = []
    for o in bpy.context.scene.objects:
        if o.type != "MESH":
            continue
        col_names = {c.name for c in o.users_collection}
        if col_names & VEHICLE_COLLECTIONS and not (col_names & IGNORED_COLLECTIONS):
            objs.append(o)
    return sorted(objs, key=lambda x: x.name)


def _eval_bmesh_world(obj: bpy.types.Object, depsgraph: bpy.types.Depsgraph) -> bmesh.types.BMesh:
    bm = bmesh.new()
    eo = obj.evaluated_get(depsgraph)
    m = eo.to_mesh()
    bm.from_mesh(m)
    eo.to_mesh_clear()
    bmesh.ops.transform(bm, matrix=obj.matrix_world, verts=bm.verts)
    bm.verts.ensure_lookup_table()
    bm.edges.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    return bm


def _bounds_world(objs: list[bpy.types.Object], depsgraph: bpy.types.Depsgraph) -> tuple[Vector, Vector]:
    xs, ys, zs = [], [], []
    for o in objs:
        bm = _eval_bmesh_world(o, depsgraph)
        try:
            for v in bm.verts:
                xs.append(v.co.x)
                ys.append(v.co.y)
                zs.append(v.co.z)
        finally:
            bm.free()
    return Vector((min(xs), min(ys), min(zs))), Vector((max(xs), max(ys), max(zs)))


def _mesh_health(obj: bpy.types.Object, depsgraph: bpy.types.Depsgraph) -> dict[str, Any]:
    bm_base = bmesh.new()
    bm_base.from_mesh(obj.data)
    base_verts = len(bm_base.verts)
    base_polys = len(bm_base.faces)
    base_tris = sum(max(1, len(f.verts) - 2) for f in bm_base.faces)
    base_ngons = sum(1 for f in bm_base.faces if len(f.verts) > 4)
    base_loose = sum(1 for v in bm_base.verts if not v.link_faces)
    base_nm = sum(1 for e in bm_base.edges if len(e.link_faces) > 2)
    bm_base.free()

    bm_ev = _eval_bmesh_world(obj, depsgraph)
    ev_verts = len(bm_ev.verts)
    ev_polys = len(bm_ev.faces)
    ev_tris = sum(max(1, len(f.verts) - 2) for f in bm_ev.faces)
    ev_ngons = sum(1 for f in bm_ev.faces if len(f.verts) > 4)
    ev_degen = sum(1 for f in bm_ev.faces if f.calc_area() < 1e-10)
    ev_zero_e = sum(1 for e in bm_ev.edges if e.calc_length() < 1e-8)
    ev_loose = sum(1 for v in bm_ev.verts if not v.link_faces)
    ev_nm = sum(1 for e in bm_ev.edges if len(e.link_faces) > 2)
    ev_boundary = sum(1 for e in bm_ev.edges if len(e.link_faces) == 1)
    bm_ev.free()

    return {
        "collection": next((c.name for c in obj.users_collection if c.name in VEHICLE_COLLECTIONS), "OTHER"),
        "modifiers": [m.type for m in obj.modifiers],
        "base": {"verts": base_verts, "polys": base_polys, "tris": base_tris, "ngons": base_ngons, "loose": base_loose, "non_manifold": base_nm},
        "eval": {
            "verts": ev_verts, "polys": ev_polys, "tris": ev_tris, "ngons": ev_ngons,
            "degenerate_faces": ev_degen, "zero_edges": ev_zero_e, "loose_verts": ev_loose,
            "non_manifold_edges": ev_nm, "boundary_edges": ev_boundary,
        },
    }


def _check_metric(metric_id: str, label: str, actual: float, target: float, tol: float) -> dict[str, Any]:
    dev = abs(actual - target)
    return {
        "id": metric_id,
        "label": label,
        "target_m": target,
        "actual_m": round(actual, 6),
        "abs_deviation_m": round(dev, 6),
        "tolerance_m": tol,
        "status": "PASS" if dev <= tol else "FAIL",
    }


def _test_wheel_pivots_and_independence(depsgraph: bpy.types.Depsgraph) -> dict[str, Any]:
    root = bpy.data.objects["Vehicle_Root"]
    all_veh = [o for o in bpy.context.scene.objects if any(c.name in VEHICLE_COLLECTIONS for c in o.users_collection)]
    orig_mats = {o.name: o.matrix_world.copy() for o in all_veh}

    pivot_checks = {}
    rotation_checks = {}
    for w in WHEEL_NAMES:
        piv = bpy.data.objects[w]
        loc = piv.matrix_world.translation.copy()
        exp = EXPECTED_PIVOTS[w]
        pos_err = (loc - exp).length
        scale_ok = all(abs(s - 1.0) <= 1e-6 for s in piv.scale)
        rot_ok = all(abs(a) <= 1e-6 for a in piv.rotation_euler)
        children = sorted(c.name for c in piv.children)

        pivot_checks[w] = {
            "actual_xyz_m": [round(float(v), 6) for v in loc],
            "target_xyz_m": [round(float(v), 6) for v in exp],
            "pos_error_m": round(float(pos_err), 6),
            "unit_scale": scale_ok,
            "identity_rest_rot": rot_ok,
            "parent": piv.parent.name if piv.parent else None,
            "children": children,
            "status": "PASS" if (pos_err <= 0.001 and scale_ok and rot_ok and piv.parent == root and children == [f"{w}_Rim", f"{w}_Tire"]) else "FAIL",
        }

        # Rotate 90 deg around +Y local and verify independence
        orig_eu = piv.rotation_euler.copy()
        piv.rotation_euler = (0.0, math.radians(90.0), 0.0)
        bpy.context.view_layer.update()
        moved_expected = {w, f"{w}_Tire", f"{w}_Rim"}
        others_unchanged = all(
            all(abs(o.matrix_world[r][c] - orig_mats[o.name][r][c]) <= 1e-6 for r in range(4) for c in range(4))
            for o in all_veh if o.name not in moved_expected
        )
        drift = (piv.matrix_world.translation - loc).length
        piv.rotation_euler = orig_eu
        bpy.context.view_layer.update()
        rotation_checks[w] = {
            "others_unchanged": others_unchanged,
            "pivot_drift_m": round(float(drift), 7),
            "status": "PASS" if (others_unchanged and drift <= 1e-6) else "FAIL",
        }

    return {"pivots": pivot_checks, "independence_90deg_y": rotation_checks}


def run_validation() -> dict[str, Any]:
    scene = bpy.context.scene
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()

    veh_meshes = _vehicle_mesh_objects()
    body = bpy.data.objects["Vehicle_Body"]
    mirrors = bpy.data.objects["Blockout_Side_Mirrors"]
    no_mirrors = [o for o in veh_meshes if o != mirrors]

    bmin, bmax = _bounds_world([body], depsgraph)
    vmin, vmax = _bounds_world(no_mirrors, depsgraph)
    fmin, fmax = _bounds_world(veh_meshes, depsgraph)

    fl = bpy.data.objects["Wheel_FL"].matrix_world.translation
    fr = bpy.data.objects["Wheel_FR"].matrix_world.translation
    rl = bpy.data.objects["Wheel_RL"].matrix_world.translation
    rr = bpy.data.objects["Wheel_RR"].matrix_world.translation

    wb_l = fl.x - rl.x
    wb_r = fr.x - rr.x
    track_f = fl.y - fr.y
    track_r = rl.y - rr.y

    # Measure each tire & rim individually
    tire_metrics = {}
    rim_metrics = {}
    clearances = {}
    bm_body = _eval_bmesh_world(body, depsgraph)
    bvh_body = BVHTree.FromBMesh(bm_body)

    try:
        for w in WHEEL_NAMES:
            tire = bpy.data.objects[f"{w}_Tire"]
            rim = bpy.data.objects[f"{w}_Rim"]
            tmin, tmax = _bounds_world([tire], depsgraph)
            rmin, rmax = _bounds_world([rim], depsgraph)

            bm_t = _eval_bmesh_world(tire, depsgraph)
            try:
                center = bpy.data.objects[w].matrix_world.translation
                rad_meas = max(math.hypot(v.co.x - center.x, v.co.z - center.z) for v in bm_t.verts)
                bvh_t = BVHTree.FromBMesh(bm_t)
                ov = len(bvh_t.overlap(bvh_body))
                min_d = min(d for v in bm_t.verts for _, _, _, d in [bvh_body.find_nearest(v.co)] if d is not None)
                clearances[w] = {"overlaps": ov, "min_clearance_m": round(float(min_d), 5), "status": "PASS" if (ov == 0 and min_d >= 0.035) else "FAIL"}
            finally:
                bm_t.free()

            tire_metrics[w] = {
                "radius_m": round(float(rad_meas), 6),
                "diameter_m": round(float(tmax.z - tmin.z), 6),
                "width_m": round(float(tmax.y - tmin.y), 6),
                "ground_z_min_m": round(float(tmin.z), 6),
            }
            rim_metrics[w] = {
                "outer_flange_diameter_m": round(float(rmax.z - rmin.z), 6),
                "width_m": round(float(rmax.y - rmin.y), 6),
            }
    finally:
        bm_body.free()

    # Dimensional matrix
    checks = [
        _check_metric("D01", "Comprimento total", fmax.x - fmin.x, *TARGETS["length_m"]),
        _check_metric("D02", "Largura sem retrovisores", vmax.y - vmin.y, *TARGETS["width_no_mirrors_m"]),
        _check_metric("D03", "Largura com retrovisores", fmax.y - fmin.y, *TARGETS["width_with_mirrors_m"]),
        _check_metric("D04", "Altura até o teto", fmax.z, *TARGETS["height_roof_m"]),
        _check_metric("D05", "Entre-eixos esquerdo (FL-RL)", wb_l, *TARGETS["wheelbase_left_m"]),
        _check_metric("D06", "Entre-eixos direito (FR-RR)", wb_r, *TARGETS["wheelbase_right_m"]),
        _check_metric("D07", "Bitola dianteira", track_f, *TARGETS["track_front_m"]),
        _check_metric("D08", "Bitola traseira", track_r, *TARGETS["track_rear_m"]),
        _check_metric("D09", "Vão livre representativo (Vehicle_Body Z_min)", bmin.z, *TARGETS["ground_clearance_m"]),
    ]
    for idx, w in enumerate(WHEEL_NAMES):
        tm = tire_metrics[w]
        checks.append(_check_metric(f"D10_{w}", f"Raio {w}_Tire", tm["radius_m"], *TARGETS["wheel_radius_m"]))
        checks.append(_check_metric(f"D11_{w}", f"Largura {w}_Tire", tm["width_m"], *TARGETS["tire_width_m"]))
        checks.append(_check_metric(f"D12_{w}", f"Contato solo {w}_Tire (Z_min)", tm["ground_z_min_m"], *TARGETS["ground_contact_z_m"]))

    pivot_audit = _test_wheel_pivots_and_independence(depsgraph)

    # Mesh inventory & health
    inventory = {}
    totals = {"base_verts": 0, "base_polys": 0, "base_tris": 0, "eval_verts": 0, "eval_polys": 0, "eval_tris": 0}
    for o in veh_meshes:
        h = _mesh_health(o, depsgraph)
        inventory[o.name] = h
        totals["base_verts"] += h["base"]["verts"]
        totals["base_polys"] += h["base"]["polys"]
        totals["base_tris"] += h["base"]["tris"]
        totals["eval_verts"] += h["eval"]["verts"]
        totals["eval_polys"] += h["eval"]["polys"]
        totals["eval_tris"] += h["eval"]["tris"]

    overhang_front = float(fmax.x - fl.x)
    overhang_rear = float(rl.x - fmin.x)

    return {
        "blender_version": bpy.app.version_string,
        "scene_name": scene.name,
        "unit_system": scene.unit_settings.system,
        "unit_scale": scene.unit_settings.scale_length,
        "bounds_m": {
            "body_xyz": [round(float(bmax[i] - bmin[i]), 5) for i in range(3)],
            "body_min_max_x": [round(float(bmin.x), 5), round(float(bmax.x), 5)],
            "no_mirrors_xyz": [round(float(vmax[i] - vmin[i]), 5) for i in range(3)],
            "with_mirrors_xyz": [round(float(fmax[i] - fmin[i]), 5) for i in range(3)],
            "front_overhang_approx_m": round(overhang_front, 5),
            "rear_overhang_approx_m": round(overhang_rear, 5),
            "body_bbox_center_x_m": round(float(0.5 * (fmin.x + fmax.x)), 5),
        },
        "dimensional_checks": checks,
        "dimensional_summary": {
            "total": len(checks),
            "passed": sum(1 for c in checks if c["status"] == "PASS"),
            "failed": sum(1 for c in checks if c["status"] == "FAIL"),
        },
        "pivot_audit": pivot_audit,
        "tire_metrics": tire_metrics,
        "rim_metrics": rim_metrics,
        "wheel_clearances_bvh": clearances,
        "geometry_inventory": inventory,
        "geometry_totals": totals,
        "collections": {c.name: [o.name for o in sorted(c.objects, key=lambda x: x.name)] for c in scene.collection.children},
    }


def _render_camera(cam_name: str, out_path: Path, samples: int = 64, show_refs: bool = False) -> None:
    scene = bpy.context.scene
    ref_col = bpy.data.collections.get("REFERENCES")
    if ref_col is not None:
        ref_col.hide_render = not show_refs
    scene.camera = bpy.data.objects[cam_name]
    scene.render.engine = "BLENDER_EEVEE"
    if hasattr(scene.eevee, "taa_render_samples"):
        scene.eevee.taa_render_samples = samples
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 900
    scene.render.filepath = str(out_path)
    bpy.ops.render.render(write_still=True)


def _render_wireframe_control_mesh(out_path: Path) -> None:
    """Render control-mesh wireframe over neutral solid clay shading via VIEW_3D OpenGL."""
    scene = bpy.context.scene
    win = bpy.context.window_manager.windows[0]
    v3d_area = next(a for a in win.screen.areas if a.type == "VIEW_3D")
    space = v3d_area.spaces.active
    reg = next(r for r in v3d_area.regions if r.type == "WINDOW")

    # Save previous states
    prev_cam = scene.camera
    prev_persp = space.region_3d.view_perspective
    prev_shading = space.shading.type
    prev_wire = space.overlay.show_wireframes
    prev_wire_thresh = space.overlay.wireframe_threshold
    prev_extras = space.overlay.show_extras
    prev_floor = space.overlay.show_floor
    prev_axes = (space.overlay.show_axis_x, space.overlay.show_axis_y)

    ref_col = bpy.data.collections.get("REFERENCES")
    prev_ref_vp = ref_col.hide_viewport if ref_col else False
    if ref_col:
        ref_col.hide_viewport = True

    # Temporarily disable Subsurf in viewport so we display the TRUE editable control cage!
    toggled_mods = []
    for o in _vehicle_mesh_objects():
        for m in o.modifiers:
            if m.type == "SUBSURF" and m.show_viewport:
                m.show_viewport = False
                toggled_mods.append(m)

    scene.camera = bpy.data.objects["Camera_Front_3Q"]
    space.region_3d.view_perspective = "CAMERA"
    space.shading.type = "SOLID"
    space.shading.light = "STUDIO"
    space.shading.color_type = "MATERIAL"
    space.overlay.show_overlays = True
    space.overlay.show_wireframes = True
    space.overlay.wireframe_threshold = 1.0
    space.overlay.show_extras = False
    space.overlay.show_floor = False
    space.overlay.show_axis_x = False
    space.overlay.show_axis_y = False

    bpy.context.view_layer.update()
    scene.render.filepath = str(out_path)
    with bpy.context.temp_override(window=win, screen=win.screen, area=v3d_area, region=reg):
        bpy.ops.render.opengl(write_still=True)

    # Restore everything
    for m in toggled_mods:
        m.show_viewport = True
    if ref_col:
        ref_col.hide_viewport = prev_ref_vp
    space.overlay.show_wireframes = prev_wire
    space.overlay.wireframe_threshold = prev_wire_thresh
    space.overlay.show_extras = prev_extras
    space.overlay.show_floor = prev_floor
    space.overlay.show_axis_x, space.overlay.show_axis_y = prev_axes
    space.shading.type = prev_shading
    space.region_3d.view_perspective = prev_persp
    scene.camera = prev_cam
    bpy.context.view_layer.update()


def _render_pivots_and_guides(out_path: Path) -> None:
    """Render all 4 wheel pivots (with axis gizmos) and dimensional reference guides."""
    scene = bpy.context.scene
    win = bpy.context.window_manager.windows[0]
    v3d_area = next(a for a in win.screen.areas if a.type == "VIEW_3D")
    space = v3d_area.spaces.active
    reg = next(r for r in v3d_area.regions if r.type == "WINDOW")

    prev_cam = scene.camera
    prev_persp = space.region_3d.view_perspective
    prev_shading = space.shading.type
    prev_xray = space.shading.show_xray
    prev_xray_alpha = space.shading.xray_alpha
    prev_extras = space.overlay.show_extras
    prev_rel = space.overlay.show_relationship_lines

    ref_col = bpy.data.collections.get("REFERENCES")
    if ref_col:
        ref_col.hide_viewport = False

    # Hide STUDIO cameras & lights temporarily so only vehicle, pivots, and REFERENCES show cleanly
    hidden_studio = []
    studio_col = bpy.data.collections.get("STUDIO")
    if studio_col:
        for o in studio_col.objects:
            if o.type in ("CAMERA", "LIGHT") and not o.hide_viewport:
                o.hide_viewport = True
                hidden_studio.append(o)

    scene.camera = bpy.data.objects["Camera_Pivots_Guides"]
    space.region_3d.view_perspective = "CAMERA"
    space.shading.type = "SOLID"
    space.shading.color_type = "MATERIAL"
    space.shading.show_xray = True
    space.shading.xray_alpha = 0.45
    space.overlay.show_overlays = True
    space.overlay.show_extras = True
    space.overlay.show_relationship_lines = True

    bpy.context.view_layer.update()
    scene.render.filepath = str(out_path)
    with bpy.context.temp_override(window=win, screen=win.screen, area=v3d_area, region=reg):
        bpy.ops.render.opengl(write_still=True)

    for o in hidden_studio:
        o.hide_viewport = False
    space.shading.show_xray = prev_xray
    space.shading.xray_alpha = prev_xray_alpha
    space.shading.type = prev_shading
    space.overlay.show_extras = prev_extras
    space.overlay.show_relationship_lines = prev_rel
    space.region_3d.view_perspective = prev_persp
    scene.camera = prev_cam
    bpy.context.view_layer.update()


def _capture_outliner(out_path: Path) -> bool:
    """Maximize Outliner area temporarily, show compact collection/object hierarchy, capture screenshot, and restore."""
    win = bpy.context.window_manager.windows[0]
    out_area = next((a for a in win.screen.areas if a.type == "OUTLINER"), None)
    if out_area is None:
        return False

    reg = next(r for r in out_area.regions if r.type == "WINDOW")
    with bpy.context.temp_override(window=win, screen=win.screen, area=out_area, region=reg):
        bpy.ops.screen.screen_full_area()
    win = bpy.context.window_manager.windows[0]
    full_out = next(a for a in win.screen.areas if a.type == "OUTLINER")
    full_space = full_out.spaces.active
    prev_obj_content = getattr(full_space, "use_filter_object_content", True)
    if hasattr(full_space, "use_filter_object_content"):
        full_space.use_filter_object_content = False
    full_reg = next(r for r in full_out.regions if r.type == "WINDOW")
    with bpy.context.temp_override(window=win, screen=win.screen, area=full_out, region=full_reg):
        for _ in range(4):
            bpy.ops.outliner.show_one_level(open=True)
        bpy.ops.screen.screenshot_area(filepath=str(out_path))
        if hasattr(full_space, "use_filter_object_content"):
            full_space.use_filter_object_content = prev_obj_content
        bpy.ops.screen.back_to_previous()
    return out_path.exists()


def render_all_evidence(out_dir: Path) -> dict[str, str]:
    out_dir.mkdir(parents=True, exist_ok=True)
    files = {}

    renders = [
        ("01_front_ortho", "Camera_Front_Ortho", out_dir / "01-front-ortho.png", False),
        ("02_rear_ortho", "Camera_Rear_Ortho", out_dir / "02-rear-ortho.png", False),
        ("03_side_left_ortho", "Camera_Side_Left_Ortho", out_dir / "03-side-left-ortho.png", False),
        ("04_side_right_ortho", "Camera_Side_Right_Ortho", out_dir / "04-side-right-ortho.png", False),
        ("05_top_ortho", "Camera_Top_Ortho", out_dir / "05-top-ortho.png", False),
        ("06_front_3q", "Camera_Front_3Q", out_dir / "06-front-three-quarter.png", False),
        ("07_rear_3q", "Camera_Rear_3Q", out_dir / "07-rear-three-quarter.png", False),
        ("11_side_ref_comparison", "Camera_Side_Left_Ortho", out_dir / "11-side-reference-comparison.png", True),
    ]
    for key, cam, path, show_refs in renders:
        _render_camera(cam, path, samples=64, show_refs=show_refs)
        files[key] = path.name

    wf_path = out_dir / "08-wireframe-control-mesh.png"
    _render_wireframe_control_mesh(wf_path)
    files["08_wireframe_control_mesh"] = wf_path.name

    piv_path = out_dir / "10-pivots-and-guides.png"
    _render_pivots_and_guides(piv_path)
    files["10_pivots_and_guides"] = piv_path.name

    outl_path = out_dir / "09-outliner-hierarchy.png"
    ok_outl = _capture_outliner(outl_path)
    files["09_outliner_hierarchy"] = outl_path.name if ok_outl else "BLOCKED"

    # Restore clean studio default camera & hide REFERENCES render
    ref_col = bpy.data.collections.get("REFERENCES")
    if ref_col:
        ref_col.hide_render = True
    bpy.context.scene.camera = bpy.data.objects["Camera_Front_3Q"]
    return files


def main() -> dict[str, Any]:
    repo_root = Path(__file__).resolve().parents[4]
    ev_dir = repo_root / "docs" / "vehicle-engineering" / "evidence" / "polo-highline-2025" / "ve04a"
    results = run_validation()
    ev_files = render_all_evidence(ev_dir)
    results["evidence_files"] = ev_files

    out_json = ev_dir / "validation-results.json"
    out_json.write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
    return results


if __name__ == "__main__":
    res = main()
    print("Validation summary:", res["dimensional_summary"])
    for c in res["dimensional_checks"]:
        print(f"  {c['id']} [{c['status']}] {c['label']}: actual={c['actual_m']} target={c['target_m']} dev={c['abs_deviation_m']} tol={c['tolerance_m']}")
    print("Pivot status:", {k: v["status"] for k, v in res["pivot_audit"]["pivots"].items()})
    print("Independence status:", {k: v["status"] for k, v in res["pivot_audit"]["independence_90deg_y"].items()})
    print("BVH clearances:", res["wheel_clearances_bvh"])
    print("Geometry totals:", res["geometry_totals"])
    print("Evidence files:", res["evidence_files"])
