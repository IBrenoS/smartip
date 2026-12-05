"""Validate Polo Highline 2025 (VE-04B Body & Surface Modeling) and generate all VE-04B visual evidences.

Adapted from VE-04A validator cleanly to support multi-panel body architecture:
- Evaluates 21 dimensional specs against VE-03 targets via depsgraph in world space.
- Audits all 4 wheel pivots & 90 deg +Y rotation independence across all vehicle objects.
- Computes BVHTree tire-to-body/fender/bumper/door clearances (zero intersections required).
- Measures Fender-to-Door and Door-to-Door shutline gaps and L/R door symmetry.
- Audits normals, degenerate faces, zero edges, loose verts, ngons, and distinguishes intentional
  open boundaries in stamped panels / glazing sheets / cavity trims from manifold defects.
- Captures all 14+ mandatory VE-04B visual evidences (neutral clay, wireframe, closeups, raking-light
  reflections, Vermelho Sunset metallic, pivots/guides, and before/after VE-04A vs VE-04B comparison).
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import bmesh
import bpy
import numpy as np
from mathutils import Vector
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

# Objects intentionally built with open stamped back edges or glazing sheets (not closed watertight solids)
INTENTIONAL_OPEN_PANELS = {
    "Panel_Hood",
    "Panel_Fender_Front",
    "Panel_Door_FL",
    "Panel_Door_FR",
    "Panel_Door_RL",
    "Panel_Door_RR",
    "Panel_Fuel_Flap_R",
    "Panel_Bumper_Front",
    "Panel_Tailgate",
    "Panel_Bumper_Rear",
    "Glass_Windshield",
    "Glass_Rear_Window",
    "Glass_Side_Front",
    "Glass_Side_Rear",
    "Glass_Side_Quarter",
    "Trim_Front_Grille_Upper",
    "Trim_Front_Intake_Lower",
    "Trim_Rear_Diffuser",
    "Lights_High_Mount_Stop",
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

    # Check outward normal consistency across connected face neighborhood
    flipped_neighbor_pairs = 0
    for e in bm_ev.edges:
        if len(e.link_faces) == 2:
            f0, f1 = e.link_faces[0], e.link_faces[1]
            # Adjacent faces sharing an edge should have consistent winding (edge loops opposite directions)
            l0 = next((l for l in f0.loops if l.edge == e), None)
            l1 = next((l for l in f1.loops if l.edge == e), None)
            if l0 is not None and l1 is not None and l0.vert == l1.vert:
                flipped_neighbor_pairs += 1
    bm_ev.free()

    boundary_class = (
        "intentional_open_sheet"
        if (obj.name in INTENTIONAL_OPEN_PANELS and ev_boundary > 0)
        else ("closed_manifold" if ev_boundary == 0 else "unexpected_open_boundary")
    )

    is_plate_text = obj.name.endswith("_Text")
    return {
        "collection": next((c.name for c in obj.users_collection if c.name in VEHICLE_COLLECTIONS), "OTHER"),
        "modifiers": [m.type for m in obj.modifiers],
        "boundary_classification": boundary_class,
        "normals_flipped_pairs": flipped_neighbor_pairs,
        "base": {
            "verts": base_verts, "polys": base_polys, "tris": base_tris,
            "ngons": base_ngons, "loose": base_loose, "non_manifold": base_nm,
        },
        "eval": {
            "verts": ev_verts, "polys": ev_polys, "tris": ev_tris, "ngons": ev_ngons,
            "degenerate_faces": ev_degen, "zero_edges": ev_zero_e, "loose_verts": ev_loose,
            "non_manifold_edges": ev_nm, "boundary_edges": ev_boundary,
            "is_text_mesh": is_plate_text,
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


def _check_panel_gaps_and_symmetry(depsgraph: bpy.types.Depsgraph) -> dict[str, Any]:
    """Measure shutline X separation across Door_FL and L/R symmetry of door panels."""
    def ev_pts(name: str) -> np.ndarray:
        bm = _eval_bmesh_world(bpy.data.objects[name], depsgraph)
        arr = np.array([(v.co.x, v.co.y, v.co.z) for v in bm.verts], dtype=np.float64)
        bm.free()
        return arr

    fl = ev_pts("Panel_Door_FL")
    fr = ev_pts("Panel_Door_FR")
    rl = ev_pts("Panel_Door_RL")
    rr = ev_pts("Panel_Door_RR")
    fender = ev_pts("Panel_Fender_Front")

    # Sample fender rear border vs Door_FL front border in constant horizontal band (Z in 0.54..0.59)
    fen_seam = fender[(fender[:, 1] > 0.78) & (fender[:, 2] > 0.54) & (fender[:, 2] < 0.59)]
    fl_front = fl[(fl[:, 0] > 0.78) & (fl[:, 2] > 0.54) & (fl[:, 2] < 0.59)]
    gap_fender_fl_mm = float((fen_seam[:, 0].min() - fl_front[:, 0].max()) * 1000.0) if (len(fen_seam) and len(fl_front)) else -1.0

    # Sample B-pillar gap around Z in [0.54..0.59]
    fl_rear = fl[(fl[:, 0] < -0.10) & (fl[:, 2] > 0.54) & (fl[:, 2] < 0.59)]
    rl_front = rl[(rl[:, 0] > -0.22) & (rl[:, 2] > 0.54) & (rl[:, 2] < 0.59)]
    gap_fl_rl_mm = float((fl_rear[:, 0].min() - rl_front[:, 0].max()) * 1000.0) if (len(fl_rear) and len(rl_front)) else -1.0

    # Check exact L/R door bounding box mirror symmetry
    sym_front_err = float(max(
        abs(fl[:, 0].min() - fr[:, 0].min()),
        abs(fl[:, 0].max() - fr[:, 0].max()),
        abs(abs(fl[:, 1]).max() - abs(fr[:, 1]).max()),
        abs(fl[:, 2].max() - fr[:, 2].max()),
    ))
    sym_rear_err = float(max(
        abs(rl[:, 0].min() - rr[:, 0].min()),
        abs(rl[:, 0].max() - rr[:, 0].max()),
        abs(abs(rl[:, 1]).max() - abs(rr[:, 1]).max()),
        abs(rl[:, 2].max() - rr[:, 2].max()),
    ))

    return {
        "gap_fender_to_front_door_mm": round(gap_fender_fl_mm, 2),
        "gap_front_to_rear_door_mm": round(gap_fl_rl_mm, 2),
        "symmetry_front_doors_m": round(sym_front_err, 6),
        "symmetry_rear_doors_m": round(sym_rear_err, 6),
        "status": "PASS" if (sym_front_err < 1e-4 and sym_rear_err < 1e-4 and 2.0 <= gap_fender_fl_mm <= 6.0 and 2.0 <= gap_fl_rl_mm <= 6.0) else "CHECK",
    }


def run_validation() -> dict[str, Any]:
    scene = bpy.context.scene
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()

    veh_meshes = _vehicle_mesh_objects()
    body = bpy.data.objects["Vehicle_Body"]
    mirrors = bpy.data.objects.get("Trim_Side_Mirrors") or bpy.data.objects.get("Blockout_Side_Mirrors")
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

    # Collect body + surrounding wheel-arch panel BVHTrees for exhaustive wheel collision check!
    clearance_targets = ["Vehicle_Body", "Panel_Fender_Front", "Panel_Bumper_Front", "Panel_Door_FL", "Panel_Door_FR", "Panel_Door_RL", "Panel_Door_RR", "Panel_Bumper_Rear"]
    bm_merged = bmesh.new()
    for tname in clearance_targets:
        tobj = bpy.data.objects.get(tname)
        if tobj is None:
            continue
        bm_tmp = _eval_bmesh_world(tobj, depsgraph)
        v_map = {v: bm_merged.verts.new(v.co) for v in bm_tmp.verts}
        for f in bm_tmp.faces:
            try:
                bm_merged.faces.new(tuple(v_map[v] for v in f.verts))
            except ValueError:
                pass
        bm_tmp.free()
    bm_merged.verts.ensure_lookup_table()
    bvh_surrounding = BVHTree.FromBMesh(bm_merged)

    tire_metrics = {}
    rim_metrics = {}
    clearances = {}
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
                ov = len(bvh_t.overlap(bvh_surrounding))
                min_d = min(d for v in bm_t.verts for _, _, _, d in [bvh_surrounding.find_nearest(v.co)] if d is not None)
                clearances[w] = {
                    "overlaps": ov,
                    "min_clearance_m": round(float(min_d), 5),
                    "status": "PASS" if (ov == 0 and min_d >= 0.035) else "FAIL",
                }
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
        bm_merged.free()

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
    for w in WHEEL_NAMES:
        tm = tire_metrics[w]
        checks.append(_check_metric(f"D10_{w}", f"Raio {w}_Tire", tm["radius_m"], *TARGETS["wheel_radius_m"]))
        checks.append(_check_metric(f"D11_{w}", f"Largura {w}_Tire", tm["width_m"], *TARGETS["tire_width_m"]))
        checks.append(_check_metric(f"D12_{w}", f"Contato solo {w}_Tire (Z_min)", tm["ground_z_min_m"], *TARGETS["ground_contact_z_m"]))

    pivot_audit = _test_wheel_pivots_and_independence(depsgraph)
    panel_audit = _check_panel_gaps_and_symmetry(depsgraph) if bpy.data.objects.get("Panel_Door_FL") else {}

    inventory = {}
    totals = {"base_verts": 0, "base_polys": 0, "base_tris": 0, "eval_verts": 0, "eval_polys": 0, "eval_tris": 0}
    unexpected_boundaries = []
    flipped_normal_objects = []
    non_text_defects = []

    for o in veh_meshes:
        h = _mesh_health(o, depsgraph)
        inventory[o.name] = h
        totals["base_verts"] += h["base"]["verts"]
        totals["base_polys"] += h["base"]["polys"]
        totals["base_tris"] += h["base"]["tris"]
        totals["eval_verts"] += h["eval"]["verts"]
        totals["eval_polys"] += h["eval"]["polys"]
        totals["eval_tris"] += h["eval"]["tris"]
        if h["boundary_classification"] == "unexpected_open_boundary":
            unexpected_boundaries.append(o.name)
        if h["normals_flipped_pairs"] > 0:
            flipped_normal_objects.append((o.name, h["normals_flipped_pairs"]))
        if not h["eval"]["is_text_mesh"]:
            ev = h["eval"]
            if ev["ngons"] or ev["degenerate_faces"] or ev["zero_edges"] or ev["loose_verts"] or ev["non_manifold_edges"]:
                non_text_defects.append((o.name, ev))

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
        "panel_audit": panel_audit,
        "tire_metrics": tire_metrics,
        "rim_metrics": rim_metrics,
        "wheel_clearances_bvh": clearances,
        "health_summary": {
            "mesh_count": len(veh_meshes),
            "unexpected_open_boundaries": unexpected_boundaries,
            "flipped_normal_objects": flipped_normal_objects,
            "non_text_defects": non_text_defects,
        },
        "geometry_inventory": inventory,
        "geometry_totals": totals,
        "collections": {c.name: [o.name for o in sorted(c.objects, key=lambda x: x.name)] for c in scene.collection.children},
    }


def _set_finish_mode(mode: str) -> None:
    import sys
    scripts_dir = str(Path(__file__).resolve().parent)
    if scripts_dir not in sys.path:
        sys.path.insert(0, scripts_dir)
    import build_polo_ve04b as b
    b.set_body_finish(mode)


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


def _render_raking_light(out_path: Path, samples: int = 48) -> None:
    """Render grazing-angle strip highlight over semi-gloss neutral paint to verify Class-A reflection flow."""
    scene = bpy.context.scene
    _set_finish_mode("clay")
    paint = bpy.data.materials["MAT_Polo_Body_Paint"]
    bsdf = next(n for n in paint.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (0.14, 0.145, 0.155, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.08
    bsdf.inputs["Roughness"].default_value = 0.15
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.92
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = 0.04

    studio_lamps = [bpy.data.objects[n] for n in ("Studio_Key_Area", "Studio_Fill_Area", "Studio_Overhead_Soft", "Studio_Rim_Area")]
    prev_energies = [o.data.energy for o in studio_lamps]
    for o, low_e in zip(studio_lamps, (70.0, 90.0, 140.0, 90.0)):
        o.data.energy = low_e

    ld = bpy.data.lights.new("Temp_Raking_Strip_Data", type="AREA")
    ld.energy = 1600.0
    ld.shape = "RECTANGLE"
    ld.size = 4.4
    ld.size_y = 0.22
    lo = bpy.data.objects.new("Temp_Raking_Strip", ld)
    lo.location = Vector((2.65, 2.20, 1.02))
    lo.rotation_euler = (Vector((-0.30, 0.72, 0.65)) - lo.location).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(lo)

    _render_camera("Camera_Raking_Side", out_path, samples=samples, show_refs=False)

    bpy.data.objects.remove(lo, do_unlink=True)
    bpy.data.lights.remove(ld)
    for o, pe in zip(studio_lamps, prev_energies):
        o.data.energy = pe
    _set_finish_mode("clay")


def _render_wireframe_control_mesh(out_path: Path) -> None:
    scene = bpy.context.scene
    _set_finish_mode("clay")
    win = bpy.context.window_manager.windows[0]
    v3d_area = next(a for a in win.screen.areas if a.type == "VIEW_3D")
    space = v3d_area.spaces.active
    reg = next(r for r in v3d_area.regions if r.type == "WINDOW")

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
    scene = bpy.context.scene
    _set_finish_mode("clay")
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


def _compose_ve04a_vs_ve04b_sheet(ve04a_dir: Path, ve04b_dir: Path, out_path: Path) -> str:
    """Assemble 4x2 Before (VE-04A) vs After (VE-04B) comparison board using Blender image pixels + numpy."""
    pairs = [
        ("01-front-ortho.png", "01-front-ortho.png"),
        ("06-front-three-quarter.png", "06-front-three-quarter.png"),
        ("03-side-left-ortho.png", "03-side-left-ortho.png"),
        ("07-rear-three-quarter.png", "07-rear-three-quarter.png"),
    ]
    tw, th = 800, 450
    pad = 12
    canvas_w = tw * 2 + pad * 3
    canvas_h = th * 4 + pad * 5
    canvas = np.full((canvas_h, canvas_w, 4), 0.14, dtype=np.float32)
    canvas[:, :, 3] = 1.0

    for r_idx, (a_name, b_name) in enumerate(pairs):
        for c_idx, src in enumerate([ve04a_dir / a_name, ve04b_dir / b_name]):
            if not src.exists():
                continue
            img = bpy.data.images.load(str(src), check_existing=False)
            try:
                img.scale(tw, th)
                px = np.array(img.pixels[:], dtype=np.float32).reshape((th, tw, 4))
                y0 = canvas_h - pad - (r_idx + 1) * th - r_idx * pad
                x0 = pad + c_idx * (tw + pad)
                canvas[y0:y0 + th, x0:x0 + tw, :] = px
            finally:
                bpy.data.images.remove(img)

    out_img = bpy.data.images.new("VE04A_vs_VE04B_Sheet", width=canvas_w, height=canvas_h, alpha=True)
    try:
        out_img.pixels.foreach_set(canvas.ravel())
        out_img.filepath_raw = str(out_path)
        out_img.file_format = "PNG"
        out_img.save()
    finally:
        bpy.data.images.remove(out_img)
    return out_path.name


def render_all_ve04b_evidence(ev_dir: Path, ve04a_dir: Path) -> dict[str, str]:
    ev_dir.mkdir(parents=True, exist_ok=True)
    files = {}

    # 1..7 + 9..11 in Neutral Clay Inspection finish
    _set_finish_mode("clay")
    clay_renders = [
        ("01_front_ortho", "Camera_Front_Ortho", "01-front-ortho.png"),
        ("02_rear_ortho", "Camera_Rear_Ortho", "02-rear-ortho.png"),
        ("03_side_left_ortho", "Camera_Side_Left_Ortho", "03-side-left-ortho.png"),
        ("04_side_right_ortho", "Camera_Side_Right_Ortho", "04-side-right-ortho.png"),
        ("05_top_ortho", "Camera_Top_Ortho", "05-top-ortho.png"),
        ("06_front_3q", "Camera_Front_3Q", "06-front-three-quarter.png"),
        ("07_rear_3q", "Camera_Rear_3Q", "07-rear-three-quarter.png"),
        ("09_close_front", "Camera_Close_Front", "09-close-front-fascia.png"),
        ("10_close_doors", "Camera_Close_Doors", "10-close-doors-handles.png"),
        ("11_close_rear", "Camera_Close_Rear", "11-close-rear-fascia.png"),
    ]
    for key, cam, fname in clay_renders:
        _render_camera(cam, ev_dir / fname, samples=48, show_refs=False)
        files[key] = fname

    _render_wireframe_control_mesh(ev_dir / "08-wireframe-control-mesh.png")
    files["08_wireframe_control_mesh"] = "08-wireframe-control-mesh.png"

    _render_raking_light(ev_dir / "12-raking-light-reflections.png", samples=48)
    files["12_raking_light_reflections"] = "12-raking-light-reflections.png"

    # 13: Vermelho Sunset Hero + Rear 3/4 + Side
    _set_finish_mode("vermelho")
    _render_camera("Camera_Front_3Q", ev_dir / "13-red-metallic-vermelho-sunset.png", samples=64, show_refs=False)
    files["13_red_metallic_hero"] = "13-red-metallic-vermelho-sunset.png"
    _render_camera("Camera_Rear_3Q", ev_dir / "13b-red-metallic-rear-3q.png", samples=48, show_refs=False)
    files["13b_red_metallic_rear"] = "13b-red-metallic-rear-3q.png"

    # 14: Side-by-side Before/After VE-04A vs VE-04B contact board
    files["14_comparison_ve04a_vs_ve04b"] = _compose_ve04a_vs_ve04b_sheet(
        ve04a_dir, ev_dir, ev_dir / "14-comparison-ve04a-vs-ve04b.png"
    )

    # 15: Pivots and reference envelopes preserved
    _render_pivots_and_guides(ev_dir / "15-pivots-and-guides.png")
    files["15_pivots_and_guides"] = "15-pivots-and-guides.png"

    # Restore primary Vermelho Sunset hero view
    _set_finish_mode("vermelho")
    ref_col = bpy.data.collections.get("REFERENCES")
    if ref_col:
        ref_col.hide_render = True
    bpy.context.scene.camera = bpy.data.objects["Camera_Front_3Q"]
    return files


def main() -> dict[str, Any]:
    repo_root = Path(__file__).resolve().parents[4]
    ev_dir = repo_root / "docs" / "vehicle-engineering" / "evidence" / "polo-highline-2025" / "ve04b"
    ve04a_dir = repo_root / "docs" / "vehicle-engineering" / "evidence" / "polo-highline-2025" / "ve04a"
    results = run_validation()
    ev_files = render_all_ve04b_evidence(ev_dir, ve04a_dir)
    results["evidence_files"] = ev_files

    out_json = ev_dir / "validation-results.json"
    out_json.write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
    return results


if __name__ == "__main__":
    res = main()
    print("VE-04B Dimensional summary:", res["dimensional_summary"])
    print("VE-04B Panel audit:", res["panel_audit"])
    print("VE-04B Pivot status:", {k: v["status"] for k, v in res["pivot_audit"]["pivots"].items()})
    print("VE-04B Independence:", {k: v["status"] for k, v in res["pivot_audit"]["independence_90deg_y"].items()})
    print("VE-04B BVH clearances:", res["wheel_clearances_bvh"])
    print("VE-04B Health summary:", res["health_summary"])
    print("VE-04B Geometry totals:", res["geometry_totals"])
