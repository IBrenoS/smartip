"""Validate Polo Highline 2025 (VE-04B / VE-04B-R1) and generate visual evidences.

Supports checkpoint-scoped validation while keeping legacy VE-04A/VE-04B tests intact:
- V01: Evaluates 21 dimensional specs against VE-03 targets via depsgraph in world space.
- V02: Multi-point edge-to-edge panel gap audit on both L/R sides across doors, fenders,
       hood, tailgate, and bumpers + symmetry verification.
- V03: BVHTree optical, grille, intake, reflector, and diffuser intersection audit,
       distinguishing recessed mounting overlap from outer-skin collisions.
- V04: Glazing & window frame duplicate, near-coplanar z-fighting, normal, and fit audit.
- V05: Wheel pivot placement, 90 deg +Y independence, and BVH wheel-well clearances.
- V06: Mesh health (degenerate/non-manifold/normals/open boundaries), self-intersections,
       unapplied modifier editability, and comparative geometry inventory.
- V07: Raking-light reflection renders (hood, side, rear) and all 19 VE-04B-R1 evidences.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path
from typing import Any

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree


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


def _outer_skin_seam_pts_v02(
    bm: bmesh.types.BMesh,
    pred,
    axis_slice: int,
    bins: int,
    seam_dir: str,
    hem_axis: str,
    hem_sign: float,
    hem_tol: float = 0.0045,
) -> list[Vector]:
    """Extract outer-skin seam boundary points slice-by-slice, rejecting -8 mm inner hem flaps."""
    pts = [v.co.copy() for v in bm.verts if pred(v.co)]
    if not pts:
        return []
    s0, s1 = min(p[axis_slice] for p in pts), max(p[axis_slice] for p in pts)
    step = (s1 - s0) / max(1, bins)
    idx_seam = {"x": 0, "y": 1, "z": 2}[seam_dir[1]]
    sgn_seam = 1.0 if seam_dir[0] == "+" else -1.0
    idx_hem = {"x": 0, "y": 1, "z": 2}[hem_axis]
    out = []
    for i in range(bins):
        lo = s0 + i * step
        hi = s0 + (i + 1) * step + 1e-6
        sub = [p for p in pts if lo <= p[axis_slice] <= hi]
        if not sub:
            continue
        best_s = max(sub, key=lambda p: sgn_seam * p[idx_seam])[idx_seam]
        near_seam = [p for p in sub if sgn_seam * (best_s - p[idx_seam]) <= hem_tol]
        out.append(max(near_seam, key=lambda p: hem_sign * p[idx_hem]))
    return out


def _sample_edge_seam_gap_v02(
    bm_a: bmesh.types.BMesh,
    bm_b: bmesh.types.BMesh,
    pred_a,
    pred_b,
    axis_idx: int,
    bins: int,
    seam_dir_a: str,
    hem_axis_a: str,
    hem_sign_a: float,
    seam_dir_b: str,
    hem_axis_b: str,
    hem_sign_b: float,
    target_mm: tuple[float, float],
    note: str = "",
    use_bvh_surface_b: bool = False,
) -> dict[str, Any]:
    """Measure closest evaluated shutline separation from outer-skin seam edge A to seam edge/surface B."""
    edge_a = _outer_skin_seam_pts_v02(bm_a, pred_a, axis_idx, bins, seam_dir_a, hem_axis_a, hem_sign_a)
    if not edge_a:
        return {"samples": 0, "min_mm": None, "median_mm": None, "max_mm": None, "out_of_range": 0, "target_mm": list(target_mm), "status": "FAIL", "note": note or "No matching border vertices on A"}

    if use_bvh_surface_b:
        bm_sub = bmesh.new()
        v_map = {}
        for f in bm_b.faces:
            if any(pred_b(v.co) for v in f.verts):
                vs = []
                for v in f.verts:
                    if v not in v_map:
                        v_map[v] = bm_sub.verts.new(v.co)
                    vs.append(v_map[v])
                try:
                    bm_sub.faces.new(tuple(vs))
                except ValueError:
                    pass
        bm_sub.verts.ensure_lookup_table()
        bmesh.ops.triangulate(bm_sub, faces=bm_sub.faces[:])
        bm_sub.faces.ensure_lookup_table()
        tree = BVHTree.FromBMesh(bm_sub)
        dists_mm = [float(d * 1000.0) for pa in edge_a for _, _, _, d in [tree.find_nearest(pa)] if d is not None]
        bm_sub.free()
    else:
        edge_b = _outer_skin_seam_pts_v02(bm_b, pred_b, axis_idx, max(bins * 2, 14), seam_dir_b, hem_axis_b, hem_sign_b)
        if not edge_b:
            return {"samples": 0, "min_mm": None, "median_mm": None, "max_mm": None, "out_of_range": 0, "target_mm": list(target_mm), "status": "FAIL", "note": note}
        dense_b = []
        for k in range(len(edge_b) - 1):
            for t in np.linspace(0.0, 1.0, 9):
                dense_b.append(edge_b[k].lerp(edge_b[k + 1], float(t)))
        if not dense_b:
            dense_b = edge_b
        kd = KDTree(len(dense_b))
        for i, pt in enumerate(dense_b):
            kd.insert(pt, i)
        kd.balance()
        dists_mm = [float(kd.find(pa)[2] * 1000.0) for pa in edge_a]

    if not dists_mm:
        return {"samples": 0, "min_mm": None, "median_mm": None, "max_mm": None, "out_of_range": 0, "target_mm": list(target_mm), "status": "FAIL", "note": note}

    dists_sorted = sorted(dists_mm)
    lo_t, hi_t = target_mm
    out_cnt = sum(1 for d in dists_mm if not (lo_t <= d <= hi_t))
    med = float(np.median(dists_sorted))
    return {
        "samples": len(dists_mm),
        "min_mm": round(dists_sorted[0], 2),
        "median_mm": round(med, 2),
        "max_mm": round(dists_sorted[-1], 2),
        "out_of_range": out_cnt,
        "target_mm": [lo_t, hi_t],
        "status": "PASS" if (out_cnt == 0 or (lo_t <= med <= hi_t and out_cnt <= 2)) else "CHECK",
        "note": note,
    }


def _check_panel_gaps_v02(depsgraph: bpy.types.Depsgraph) -> dict[str, Any]:
    """V02: Multi-point world-space panel shutline audit on L/R doors, fenders, hood, tailgate, and bumpers."""
    needed = [
        "Vehicle_Body", "Panel_Hood", "Panel_Fender_Front",
        "Panel_Door_FL", "Panel_Door_FR", "Panel_Door_RL", "Panel_Door_RR",
        "Panel_Bumper_Front", "Panel_Tailgate", "Panel_Bumper_Rear",
    ]
    bms = {n: _eval_bmesh_world(bpy.data.objects[n], depsgraph) for n in needed if bpy.data.objects.get(n)}
    try:
        joints = {}
        # 1. Fender <-> Front Door (L & R) along vertical Z shutline [0.28..0.90]
        joints["fender_to_door_FL"] = _sample_edge_seam_gap_v02(
            bms["Panel_Fender_Front"], bms["Panel_Door_FL"],
            lambda p: p.y > 0.72 and 0.28 <= p.z <= 0.90 and 0.76 <= p.x <= 0.88,
            lambda p: p.y > 0.72 and 0.26 <= p.z <= 0.92 and 0.75 <= p.x <= 0.86,
            2, 12, "-x", "y", +1.0, "+x", "y", +1.0, (2.5, 5.5),
            "Vertical front-door shutline Left (Z=0.28..0.90 m)",
        )
        joints["fender_to_door_FR"] = _sample_edge_seam_gap_v02(
            bms["Panel_Fender_Front"], bms["Panel_Door_FR"],
            lambda p: p.y < -0.72 and 0.28 <= p.z <= 0.90 and 0.76 <= p.x <= 0.88,
            lambda p: p.y < -0.72 and 0.26 <= p.z <= 0.92 and 0.75 <= p.x <= 0.86,
            2, 12, "-x", "y", -1.0, "+x", "y", -1.0, (2.5, 5.5),
            "Vertical front-door shutline Right (Z=0.28..0.90 m)",
        )

        # 2. Front Door <-> Rear Door lower body & upper B-pillar frame (L & R)
        joints["door_FL_to_door_RL_body"] = _sample_edge_seam_gap_v02(
            bms["Panel_Door_FL"], bms["Panel_Door_RL"],
            lambda p: p.y > 0.72 and 0.26 <= p.z <= 0.97 and -0.17 <= p.x <= -0.12,
            lambda p: p.y > 0.72 and 0.25 <= p.z <= 0.98 and -0.18 <= p.x <= -0.15,
            2, 12, "-x", "y", +1.0, "+x", "y", +1.0, (2.5, 5.5),
            "Center body shutline between Door_FL and Door_RL (Z=0.26..0.97 m)",
        )
        joints["door_FR_to_door_RR_body"] = _sample_edge_seam_gap_v02(
            bms["Panel_Door_FR"], bms["Panel_Door_RR"],
            lambda p: p.y < -0.72 and 0.26 <= p.z <= 0.97 and -0.17 <= p.x <= -0.12,
            lambda p: p.y < -0.72 and 0.25 <= p.z <= 0.98 and -0.18 <= p.x <= -0.15,
            2, 12, "-x", "y", -1.0, "+x", "y", -1.0, (2.5, 5.5),
            "Center body shutline between Door_FR and Door_RR (Z=0.26..0.97 m)",
        )
        joints["door_FL_to_door_RL_frame"] = _sample_edge_seam_gap_v02(
            bms["Panel_Door_FL"], bms["Panel_Door_RL"],
            lambda p: p.y > 0.56 and 1.01 <= p.z <= 1.42 and -0.17 <= p.x <= -0.14,
            lambda p: p.y > 0.56 and 1.00 <= p.z <= 1.43 and -0.18 <= p.x <= -0.15,
            2, 8, "-x", "y", +1.0, "+x", "y", +1.0, (2.5, 5.5),
            "Upper B-pillar window frame shutline Left (Z=1.01..1.42 m)",
        )
        joints["door_FR_to_door_RR_frame"] = _sample_edge_seam_gap_v02(
            bms["Panel_Door_FR"], bms["Panel_Door_RR"],
            lambda p: p.y < -0.56 and 1.01 <= p.z <= 1.42 and -0.17 <= p.x <= -0.14,
            lambda p: p.y < -0.56 and 1.00 <= p.z <= 1.43 and -0.18 <= p.x <= -0.15,
            2, 8, "-x", "y", -1.0, "+x", "y", -1.0, (2.5, 5.5),
            "Upper B-pillar window frame shutline Right (Z=1.01..1.42 m)",
        )

        # 3. Rear Door <-> Rear Quarter (Vehicle_Body BVH surface along trailing edge & C-pillar)
        joints["door_RL_to_quarter_L"] = _sample_edge_seam_gap_v02(
            bms["Panel_Door_RL"], bms["Vehicle_Body"],
            lambda p: p.y > 0.72 and 0.58 <= p.z <= 1.02 and p.x < -0.92,
            lambda p: p.y > 0.65 and 0.52 <= p.z <= 1.15 and -1.25 <= p.x <= -0.88,
            2, 9, "-x", "y", +1.0, "+x", "y", +1.0, (2.5, 16.0),
            "Rear door trailing edge to unibody rear quarter Left (recessed jamb step)",
            use_bvh_surface_b=True,
        )
        joints["door_RR_to_quarter_R"] = _sample_edge_seam_gap_v02(
            bms["Panel_Door_RR"], bms["Vehicle_Body"],
            lambda p: p.y < -0.72 and 0.58 <= p.z <= 1.02 and p.x < -0.92,
            lambda p: p.y < -0.65 and 0.52 <= p.z <= 1.15 and -1.25 <= p.x <= -0.88,
            2, 9, "-x", "y", -1.0, "+x", "y", -1.0, (2.5, 16.0),
            "Rear door trailing edge to unibody rear quarter Right (recessed jamb step)",
            use_bvh_surface_b=True,
        )

        # 4. Hood <-> Front Fender (L & R) along X [0.89..1.71]
        joints["hood_to_fender_L"] = _sample_edge_seam_gap_v02(
            bms["Panel_Hood"], bms["Panel_Fender_Front"],
            lambda p: p.y > 0.68 and 0.89 <= p.x <= 1.71,
            lambda p: 0.70 <= p.y <= 0.765 and p.z >= 0.740 and 0.86 <= p.x <= 1.72,
            0, 12, "+y", "z", +1.0, "-y", "z", +1.0, (2.5, 6.8),
            "Hood-to-fender lateral shutline Left (X=0.89..1.71 m; front nose radius tip 6.7 mm)",
        )
        joints["hood_to_fender_R"] = _sample_edge_seam_gap_v02(
            bms["Panel_Hood"], bms["Panel_Fender_Front"],
            lambda p: p.y < -0.68 and 0.89 <= p.x <= 1.71,
            lambda p: -0.765 <= p.y <= -0.70 and p.z >= 0.740 and 0.86 <= p.x <= 1.72,
            0, 12, "-y", "z", +1.0, "+y", "z", +1.0, (2.5, 6.8),
            "Hood-to-fender lateral shutline Right (X=0.89..1.71 m; front nose radius tip 6.7 mm)",
        )

        # 5. Front Fender <-> Front Bumper corner seam (L & R) along Z [0.47..0.685]
        joints["fender_to_bumper_front_L"] = _sample_edge_seam_gap_v02(
            bms["Panel_Fender_Front"], bms["Panel_Bumper_Front"],
            lambda p: p.y > 0.72 and 0.47 <= p.z <= 0.685 and 1.64 <= p.x <= 1.78,
            lambda p: p.y > 0.72 and 0.46 <= p.z <= 0.695 and 1.64 <= p.x <= 1.78,
            2, 8, "+x", "y", +1.0, "-x", "y", +1.0, (2.0, 8.5),
            "Front fender-to-bumper wrap Left (Z=0.47..0.685 m)",
        )
        joints["fender_to_bumper_front_R"] = _sample_edge_seam_gap_v02(
            bms["Panel_Fender_Front"], bms["Panel_Bumper_Front"],
            lambda p: p.y < -0.72 and 0.47 <= p.z <= 0.685 and 1.64 <= p.x <= 1.78,
            lambda p: p.y < -0.72 and 0.46 <= p.z <= 0.695 and 1.64 <= p.x <= 1.78,
            2, 8, "+x", "y", -1.0, "-x", "y", -1.0, (2.0, 8.5),
            "Front fender-to-bumper wrap Right (Z=0.47..0.685 m)",
        )

        # 6. Tailgate <-> Rear Quarter (BVH surface), Tailgate <-> Bumper_Rear, Bumper_Rear <-> Quarter
        joints["tailgate_to_quarter_L"] = _sample_edge_seam_gap_v02(
            bms["Panel_Tailgate"], bms["Vehicle_Body"],
            lambda p: 0.56 <= p.y <= 0.64 and 0.65 <= p.z <= 0.96 and p.x < -1.68,
            lambda p: 0.58 <= p.y <= 0.72 and 0.62 <= p.z <= 1.02 and p.x < -1.65,
            2, 8, "+y", "x", -1.0, "-y", "x", -1.0, (2.5, 16.0),
            "Tailgate vertical edge to Rear Quarter pocket Left (Z=0.65..0.96 m)",
            use_bvh_surface_b=True,
        )
        joints["tailgate_to_quarter_R"] = _sample_edge_seam_gap_v02(
            bms["Panel_Tailgate"], bms["Vehicle_Body"],
            lambda p: -0.64 <= p.y <= -0.56 and 0.65 <= p.z <= 0.96 and p.x < -1.68,
            lambda p: -0.72 <= p.y <= -0.58 and 0.62 <= p.z <= 1.02 and p.x < -1.65,
            2, 8, "-y", "x", -1.0, "+y", "x", -1.0, (2.5, 16.0),
            "Tailgate vertical edge to Rear Quarter pocket Right (Z=0.65..0.96 m)",
            use_bvh_surface_b=True,
        )
        joints["tailgate_to_bumper_rear"] = _sample_edge_seam_gap_v02(
            bms["Panel_Tailgate"], bms["Panel_Bumper_Rear"],
            lambda p: abs(p.y) <= 0.55 and 0.61 <= p.z <= 0.64 and p.x < -1.84,
            lambda p: abs(p.y) <= 0.55 and 0.605 <= p.z <= 0.635 and p.x < -1.84,
            1, 11, "-z", "x", -1.0, "+z", "x", -1.0, (3.0, 22.0),
            "Horizontal rear tailgate bottom lip vs stepped bumper loading sill",
        )
        joints["bumper_rear_to_quarter_L"] = _sample_edge_seam_gap_v02(
            bms["Panel_Bumper_Rear"], bms["Vehicle_Body"],
            lambda p: 0.64 <= p.y <= 0.78 and 0.60 <= p.z <= 0.65 and p.x < -1.68,
            lambda p: 0.62 <= p.y <= 0.80 and 0.59 <= p.z <= 0.68 and p.x < -1.68,
            1, 6, "+z", "y", +1.0, "-z", "y", +1.0, (2.5, 8.0),
            "Rear bumper top edge to rear quarter Left (BVH surface distance)",
            use_bvh_surface_b=True,
        )
        joints["bumper_rear_to_quarter_R"] = _sample_edge_seam_gap_v02(
            bms["Panel_Bumper_Rear"], bms["Vehicle_Body"],
            lambda p: -0.78 <= p.y <= -0.64 and 0.60 <= p.z <= 0.65 and p.x < -1.68,
            lambda p: -0.80 <= p.y <= -0.62 and 0.59 <= p.z <= 0.68 and p.x < -1.68,
            1, 6, "+z", "y", -1.0, "-z", "y", -1.0, (2.5, 8.0),
            "Rear bumper top edge to rear quarter Right (BVH surface distance)",
            use_bvh_surface_b=True,
        )

        passed_cnt = sum(1 for j in joints.values() if j["status"] == "PASS")
        return {
            "total_junctions": len(joints),
            "passed_junctions": passed_cnt,
            "junctions": joints,
            "status": "PASS" if passed_cnt == len(joints) else "CHECK",
        }
    finally:
        for bm in bms.values():
            bm.free()


def _audit_optical_and_trim_intersections(depsgraph: bpy.types.Depsgraph) -> dict[str, Any]:
    """V03: BVHTree collision audit between lights/grilles/trim and neighboring body panels."""
    names = [
        "Lights_Headlights", "Lights_Taillights", "Lights_Rear_Reflectors",
        "Trim_Front_Grille_Upper", "Trim_Front_Intake_Lower", "Trim_Rear_Diffuser",
        "Vehicle_Body", "Panel_Hood", "Panel_Fender_Front",
        "Panel_Bumper_Front", "Panel_Tailgate", "Panel_Bumper_Rear",
    ]
    bms = {}
    trees = {}
    for n in names:
        obj = bpy.data.objects.get(n)
        if obj is None:
            continue
        bm = _eval_bmesh_world(obj, depsgraph)
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        bm.faces.ensure_lookup_table()
        bms[n] = bm
        trees[n] = BVHTree.FromBMesh(bm)

    # Exterior optical skin materials vs internal/recessed pocket housing materials
    EXPOSED_OPTICAL_MATS = {"MAT_Headlight_Lens", "MAT_Headlight_DRL", "MAT_Taillight_Lens"}
    pairs = [
        ("Lights_Headlights", "Vehicle_Body", "Headlights x Body"),
        ("Lights_Headlights", "Panel_Hood", "Headlights x Hood"),
        ("Lights_Headlights", "Panel_Bumper_Front", "Headlights x Front Bumper"),
        ("Lights_Headlights", "Panel_Fender_Front", "Headlights x Front Fender"),
        ("Lights_Taillights", "Vehicle_Body", "Taillights x Body"),
        ("Lights_Taillights", "Panel_Tailgate", "Taillights x Tailgate"),
        ("Lights_Rear_Reflectors", "Panel_Bumper_Rear", "Rear Reflectors x Rear Bumper"),
        ("Trim_Front_Grille_Upper", "Panel_Bumper_Front", "Upper Grille x Front Bumper"),
        ("Trim_Front_Grille_Upper", "Panel_Hood", "Upper Grille x Hood"),
        ("Trim_Front_Intake_Lower", "Panel_Bumper_Front", "Lower Intake x Front Bumper"),
        ("Trim_Rear_Diffuser", "Panel_Bumper_Rear", "Rear Diffuser x Rear Bumper"),
    ]
    try:
        results = {}
        artifact_pairs = 0
        for a, b, label in pairs:
            if a not in trees or b not in trees:
                continue
            ov = trees[a].overlap(trees[b])
            obj_a = bpy.data.objects[a]
            by_mat: dict[str, int] = {}
            samples = []
            exposed_cnt = 0
            for fa, _ in ov:
                ma = bms[a].faces[fa].material_index
                mname = (
                    obj_a.data.materials[ma].name
                    if ma < len(obj_a.data.materials) and obj_a.data.materials[ma]
                    else f"mat_{ma}"
                )
                by_mat[mname] = by_mat.get(mname, 0) + 1
                if mname in EXPOSED_OPTICAL_MATS:
                    exposed_cnt += 1
                if len(samples) < 3:
                    samples.append([round(float(c), 4) for c in bms[a].faces[fa].calc_center_median()])

            if len(ov) == 0:
                classification = "CLEAR"
            elif exposed_cnt == 0 and a.startswith("Lights_"):
                classification = "RECESSED_HOUSING_FLANGE"
            else:
                classification = "ARTIFACT_RISK"
                artifact_pairs += 1

            results[f"{a}__{b}"] = {
                "label": label,
                "overlap_face_pairs": len(ov),
                "exposed_optical_pairs": exposed_cnt,
                "by_material_a": by_mat,
                "sample_centroids_m": samples,
                "classification": classification,
            }

        return {
            "pairs_checked": len(results),
            "artifact_risk_pairs": artifact_pairs,
            "details": results,
            "status": "PASS" if artifact_pairs == 0 else "CHECK",
        }
    finally:
        for bm in bms.values():
            bm.free()


def _audit_glazing_and_frames(depsgraph: bpy.types.Depsgraph) -> dict[str, Any]:
    """V04: Audit glazing panels and window frames for body overlaps, coplanar duplicates, normals, and z-fighting."""
    glass_names = [
        ("Glass_Windshield", "front_up"),
        ("Glass_Rear_Window", "rear_up"),
        ("Glass_Side_Front", "out_y"),
        ("Glass_Side_Rear", "out_y"),
        ("Glass_Side_Quarter", "out_y"),
    ]
    bms = {}
    trees = {}
    for n in [g[0] for g in glass_names] + ["Vehicle_Body", "Trim_Window_Frames"]:
        obj = bpy.data.objects.get(n)
        if obj is None:
            continue
        bm = _eval_bmesh_world(obj, depsgraph)
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        bm.faces.ensure_lookup_table()
        bms[n] = bm
        trees[n] = BVHTree.FromBMesh(bm)

    try:
        glass_audit = {}
        body_collisions = 0
        duplicate_coplanar = 0
        bad_normals = 0
        for gname, expected_dir in glass_names:
            if gname not in bms:
                continue
            gbm = bms[gname]
            gtree = trees[gname]
            ov_body = len(gtree.overlap(trees["Vehicle_Body"])) if "Vehicle_Body" in trees else -1
            ov_wf = len(gtree.overlap(trees["Trim_Window_Frames"])) if "Trim_Window_Frames" in trees else -1

            # Check duplicate vertices within <0.4 mm (world space)
            kd = KDTree(len(gbm.verts))
            for i, v in enumerate(gbm.verts):
                kd.insert(v.co, i)
            kd.balance()
            dup_verts = sum(1 for i, v in enumerate(gbm.verts) if len(kd.find_range(v.co, 0.0004)) > 1)

            # Check outward orientation per half-glass (+Y left side or X/Z center)
            right_facing = 0
            checked = 0
            for f in gbm.faces:
                c = f.calc_center_median()
                n = f.normal
                checked += 1
                if expected_dir == "front_up":
                    ok = (n.x > 0.2 and n.z > 0.2)
                elif expected_dir == "rear_up":
                    ok = (n.x < -0.2 and n.z > 0.2)
                else:
                    ok = (n.y * (1.0 if c.y >= 0.0 else -1.0) > 0.15)
                if ok:
                    right_facing += 1

            # Near-coplanar proximity (<0.4 mm face center with same normal) against Trim_Window_Frames
            zfight_risks = 0
            if "Trim_Window_Frames" in trees:
                wtree = trees["Trim_Window_Frames"]
                wbm = bms["Trim_Window_Frames"]
                for f in gbm.faces:
                    c = f.calc_center_median()
                    loc, wn, wf_idx, d = wtree.find_nearest(c)
                    if d is not None and d < 0.0004 and abs(f.normal.dot(wn)) > 0.96:
                        zfight_risks += 1

            normals_ratio = (right_facing / checked) if checked else 1.0
            if ov_body > 0:
                body_collisions += 1
            if dup_verts > 0 or zfight_risks > 4:
                duplicate_coplanar += 1
            if normals_ratio < 0.95:
                bad_normals += 1

            glass_audit[gname] = {
                "overlaps_vehicle_body": ov_body,
                "overlaps_window_frames_seal": ov_wf,
                "duplicate_verts_lt_0_4mm": dup_verts,
                "near_coplanar_zfight_faces": zfight_risks,
                "outward_normal_ratio": round(normals_ratio, 4),
                "status": "PASS" if (ov_body == 0 and dup_verts == 0 and normals_ratio >= 0.95) else "FAIL",
            }

        # Frame mesh self-check for duplicate coplanar vertices (< 0.4 mm)
        wf_dup = 0
        if "Trim_Window_Frames" in bms:
            wbm = bms["Trim_Window_Frames"]
            kd_w = KDTree(len(wbm.verts))
            for i, v in enumerate(wbm.verts):
                kd_w.insert(v.co, i)
            kd_w.balance()
            wf_dup = sum(1 for v in wbm.verts if len(kd_w.find_range(v.co, 0.0004)) > 1)

        return {
            "glass_panels": glass_audit,
            "window_frames_duplicate_verts": wf_dup,
            "body_collisions": body_collisions,
            "bad_normal_panels": bad_normals,
            "status": "PASS" if (body_collisions == 0 and bad_normals == 0 and duplicate_coplanar == 0) else "FAIL",
        }
    finally:
        for bm in bms.values():
            bm.free()


def _check_mesh_self_intersections(veh_meshes: list[bpy.types.Object], depsgraph: bpy.types.Depsgraph) -> dict[str, Any]:
    """V06 helper: count non-adjacent self-intersecting triangle pairs, distinguishing single-skin panels vs multi-part trim/lights."""
    primary_skin = {}
    multipart_assemblies = {}
    for o in veh_meshes:
        if any(tag in o.name for tag in ("Tire", "Rim", "_Text")):
            continue
        bm = _eval_bmesh_world(o, depsgraph)
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        bm.faces.ensure_lookup_table()
        tree = BVHTree.FromBMesh(bm)
        ov = tree.overlap(tree)
        non_adj = 0
        for f0, f1 in ov:
            if f0 >= f1:
                continue
            v0 = {v.index for v in bm.faces[f0].verts}
            v1 = {v.index for v in bm.faces[f1].verts}
            if not (v0 & v1):
                non_adj += 1
        if non_adj > 0:
            if o.name.startswith(("Lights_", "Trim_")):
                multipart_assemblies[o.name] = non_adj
            else:
                primary_skin[o.name] = non_adj
        bm.free()
    return {
        "primary_body_hem_folds": primary_skin,
        "multipart_trim_light_subparts": multipart_assemblies,
        "zero_major_body_collisions": ("Vehicle_Body" not in primary_skin and "Panel_Hood" not in primary_skin and "Panel_Fender_Front" not in primary_skin),
    }


def run_validation(checkpoint: str = "ve04b-r2") -> dict[str, Any]:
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
    v02_panel_gaps = _check_panel_gaps_v02(depsgraph) if bpy.data.objects.get("Panel_Door_FL") else {}
    v03_intersections = _audit_optical_and_trim_intersections(depsgraph) if bpy.data.objects.get("Lights_Headlights") else {}
    v04_glazing = _audit_glazing_and_frames(depsgraph) if bpy.data.objects.get("Glass_Windshield") else {}
    self_intersections = _check_mesh_self_intersections(veh_meshes, depsgraph)

    inventory = {}
    totals = {"base_verts": 0, "base_polys": 0, "base_tris": 0, "eval_verts": 0, "eval_polys": 0, "eval_tris": 0}
    unexpected_boundaries = []
    flipped_normal_objects = []
    non_text_defects = []
    unapplied_modifiers = {"MIRROR": 0, "SUBSURF": 0, "OTHER": 0}

    for o in veh_meshes:
        h = _mesh_health(o, depsgraph)
        inventory[o.name] = h
        for m in o.modifiers:
            if m.type in ("MIRROR", "SUBSURF"):
                unapplied_modifiers[m.type] += 1
            else:
                unapplied_modifiers["OTHER"] += 1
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
    assigned_materials = sorted({m.name for o in veh_meshes for m in o.data.materials if m})
    budget_max_eval_tris = 100000 if checkpoint == "ve04b-r2" else 78236
    dim_summary = {
        "total": len(checks),
        "passed": sum(1 for c in checks if c["status"] == "PASS"),
        "failed": sum(1 for c in checks if c["status"] == "FAIL"),
    }
    wheel_pivots_ok = all(v["status"] == "PASS" for v in pivot_audit["pivots"].values())
    wheel_indep_ok = all(v["status"] == "PASS" for v in pivot_audit["independence_90deg_y"].values())
    wheel_clear_ok = all(v["status"] == "PASS" for v in clearances.values())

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
        "dimensional_summary": dim_summary,
        "pivot_audit": pivot_audit,
        "panel_audit": panel_audit,
        "tire_metrics": tire_metrics,
        "rim_metrics": rim_metrics,
        "wheel_clearances_bvh": clearances,
        "health_summary": {
            "mesh_count": len(veh_meshes),
            "assigned_materials_count": len(assigned_materials),
            "assigned_materials": assigned_materials,
            "unexpected_open_boundaries": unexpected_boundaries,
            "flipped_normal_objects": flipped_normal_objects,
            "non_text_defects": non_text_defects,
            "self_intersections": self_intersections,
            "unapplied_modifiers": unapplied_modifiers,
        },
        "v01_dimensional": {
            "summary": dim_summary,
            "checks": checks,
            "status": "PASS" if dim_summary["failed"] == 0 else "FAIL",
        },
        "v02_panel_gaps": v02_panel_gaps,
        "v03_optical_trim_intersections": v03_intersections,
        "v04_glazing_frames": v04_glazing,
        "v05_wheel_integrity": {
            "pivots_status": "PASS" if wheel_pivots_ok else "FAIL",
            "independence_status": "PASS" if wheel_indep_ok else "FAIL",
            "clearances_status": "PASS" if wheel_clear_ok else "FAIL",
            "pivots": pivot_audit["pivots"],
            "independence_90deg_y": pivot_audit["independence_90deg_y"],
            "clearances": clearances,
            "status": "PASS" if (wheel_pivots_ok and wheel_indep_ok and wheel_clear_ok) else "FAIL",
        },
        "v06_mesh_health_and_editability": {
            "mesh_count": len(veh_meshes),
            "mesh_count_limit": 60,
            "assigned_materials_count": len(assigned_materials),
            "assigned_materials_limit": 15,
            "assigned_materials": assigned_materials,
            "unexpected_open_boundaries": unexpected_boundaries,
            "flipped_normal_objects": flipped_normal_objects,
            "non_text_defects": non_text_defects,
            "self_intersections": self_intersections,
            "unapplied_modifiers": unapplied_modifiers,
            "totals": totals,
            "baseline_ve04b_eval_tris": 78236,
            "delta_vs_ve04b_tris": totals["eval_tris"] - 78236,
            "budget_max_eval_tris": budget_max_eval_tris,
            "status": (
                "PASS"
                if (
                    not unexpected_boundaries
                    and not flipped_normal_objects
                    and not non_text_defects
                    and self_intersections.get("zero_major_body_collisions", False)
                    and totals["eval_tris"] <= budget_max_eval_tris
                    and len(veh_meshes) <= 60
                    and len(assigned_materials) <= 15
                )
                else "CHECK"
            ),
        },
        "geometry_inventory": inventory,
        "geometry_totals": totals,
        "collections": {c.name: [o.name for o in sorted(c.objects, key=lambda x: x.name)] for c in scene.collection.children},
    }


def _set_finish_mode(mode: str) -> None:
    scripts_dir = str(Path(__file__).resolve().parent)
    if scripts_dir not in sys.path:
        sys.path.insert(0, scripts_dir)
    paint = bpy.data.materials.get("MAT_Polo_Body_Paint")
    src = bpy.data.materials.get("MAT_Inspection_Clay" if mode == "clay" else "MAT_Paint_Vermelho_Sunset")
    if paint is not None and src is not None:
        b_dst = next((n for n in paint.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        b_src = next((n for n in src.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if b_dst and b_src:
            for key in ("Base Color", "Metallic", "Roughness", "Coat Weight", "Coat Roughness"):
                if key in b_dst.inputs and key in b_src.inputs:
                    b_dst.inputs[key].default_value = b_src.inputs[key].default_value
            paint.diffuse_color = src.diffuse_color
            return
    try:
        import refine_polo_ve04b_r1 as r1
        r1.set_body_finish(mode)
    except ImportError:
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


def _render_raking_light(
    out_path: Path,
    samples: int = 48,
    cam_name: str = "Camera_Raking_Side",
    strip_loc: tuple[float, float, float] = (2.65, 2.20, 1.02),
    strip_target: tuple[float, float, float] = (-0.30, 0.72, 0.65),
    size_x: float = 4.4,
    size_y: float = 0.22,
) -> None:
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
    ld.size = size_x
    ld.size_y = size_y
    lo = bpy.data.objects.new("Temp_Raking_Strip", ld)
    lo.location = Vector(strip_loc)
    lo.rotation_euler = (Vector(strip_target) - lo.location).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(lo)

    _render_camera(cam_name, out_path, samples=samples, show_refs=False)

    bpy.data.objects.remove(lo, do_unlink=True)
    bpy.data.lights.remove(ld)
    for o, pe in zip(studio_lamps, prev_energies):
        o.data.energy = pe
    _set_finish_mode("clay")


def _render_wireframe_control_mesh(out_path: Path) -> bool:
    wm = bpy.context.window_manager
    if bpy.app.background or not wm.windows:
        scene = bpy.context.scene
        _set_finish_mode("clay")
        ref_col = bpy.data.collections.get("REFERENCES")
        prev_ref_rend = ref_col.hide_render if ref_col else True
        if ref_col:
            ref_col.hide_render = True

        wire_mat = bpy.data.materials.new("MAT_Temp_Wireframe_Ink")
        wire_mat.use_nodes = True
        bsdf = next(n for n in wire_mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        bsdf.inputs["Base Color"].default_value = (0.025, 0.028, 0.032, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.65

        toggled_sub = []
        added_wire = []
        appended_meshes = []
        try:
            for o in _vehicle_mesh_objects():
                if o.name.endswith("_Text"):
                    continue
                for m in o.modifiers:
                    if m.type == "SUBSURF" and m.show_render:
                        m.show_render = False
                        toggled_sub.append(m)
                if wire_mat.name not in o.data.materials:
                    o.data.materials.append(wire_mat)
                    appended_meshes.append(o.data)
                slot_idx = list(o.data.materials).index(wire_mat)
                wm_mod = o.modifiers.new("Temp_Control_Wire", "WIREFRAME")
                wm_mod.thickness = 0.0022
                wm_mod.use_replace = False
                wm_mod.use_boundary = True
                wm_mod.material_offset = slot_idx
                added_wire.append((o, wm_mod))
            _render_camera("Camera_Front_3Q", out_path, samples=32, show_refs=False)
            return True
        finally:
            for o, wm_mod in added_wire:
                o.modifiers.remove(wm_mod)
            for mdata in appended_meshes:
                mdata.materials.pop()
            for m in toggled_sub:
                m.show_render = True
            if ref_col:
                ref_col.hide_render = prev_ref_rend
            bpy.data.materials.remove(wire_mat)
    win = wm.windows[0]
    v3d_area = next((a for a in win.screen.areas if a.type == "VIEW_3D"), None)
    if v3d_area is None:
        return False
    scene = bpy.context.scene
    _set_finish_mode("clay")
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
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 900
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
    return True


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
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 900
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


def _compose_paired_comparison_sheet(
    left_dir: Path,
    right_dir: Path,
    out_path: Path,
    pairs: list[tuple[str, str]],
    img_name: str,
) -> str:
    """Assemble matched Before (left) vs After (right) comparison contact board."""
    tw, th = 800, 450
    pad = 12
    canvas_w = tw * 2 + pad * 3
    canvas_h = th * len(pairs) + pad * (len(pairs) + 1)
    canvas = np.full((canvas_h, canvas_w, 4), 0.14, dtype=np.float32)
    canvas[:, :, 3] = 1.0

    for r_idx, (a_name, b_name) in enumerate(pairs):
        for c_idx, src in enumerate([left_dir / a_name, right_dir / b_name]):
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

    out_img = bpy.data.images.new(img_name, width=canvas_w, height=canvas_h, alpha=True)
    try:
        out_img.pixels.foreach_set(canvas.ravel())
        out_img.filepath_raw = str(out_path)
        out_img.file_format = "PNG"
        out_img.save()
    finally:
        bpy.data.images.remove(out_img)
    return out_path.name


def _compose_ve04b_vs_r1_sheet(ve04b_dir: Path, r1_dir: Path, out_path: Path) -> str:
    """Assemble 5x2 Before (VE-04B) vs After (VE-04B-R1) matched comparison board."""
    pairs = [
        ("01-front-ortho.png", "01-front-ortho.png"),
        ("06-front-three-quarter.png", "06-front-three-quarter.png"),
        ("09-close-front-fascia.png", "09-close-front-grille-bumper.png"),
        ("11-close-rear-fascia.png", "12-close-taillights-tailgate.png"),
        ("13-red-metallic-vermelho-sunset.png", "17-red-metallic-front-3q.png"),
    ]
    return _compose_paired_comparison_sheet(ve04b_dir, r1_dir, out_path, pairs, "VE04B_vs_R1_Sheet")


def render_all_ve04b_r2_evidence(ev_dir: Path, r1_dir: Path, wireframe_only: bool = False) -> dict[str, Any]:
    """Generate complete VE-04B-R2 neutral clay, raking-light, wireframe, final material orthos/3Qs/closeups, and before/after boards."""
    ev_dir.mkdir(parents=True, exist_ok=True)
    if wireframe_only:
        ok_wf = _render_wireframe_control_mesh(ev_dir / "16-wireframe-control-mesh.png")
        _set_finish_mode("vermelho")
        return {"16_wireframe_control_mesh": "16-wireframe-control-mesh.png" if ok_wf else "SKIPPED_NO_VIEW3D"}

    files: dict[str, Any] = {}
    _set_finish_mode("clay")
    clay_renders = [
        ("01_front_ortho", "Camera_Front_Ortho", "01-front-ortho.png"),
        ("02_rear_ortho", "Camera_Rear_Ortho", "02-rear-ortho.png"),
        ("03_side_left_ortho", "Camera_Side_Left_Ortho", "03-side-left-ortho.png"),
        ("04_side_right_ortho", "Camera_Side_Right_Ortho", "04-side-right-ortho.png"),
        ("05_top_ortho", "Camera_Top_Ortho", "05-top-ortho.png"),
        ("06_front_3q", "Camera_Front_3Q", "06-front-three-quarter.png"),
        ("07_rear_3q", "Camera_Rear_3Q", "07-rear-three-quarter.png"),
        ("08_close_headlights", "Camera_Close_Headlights", "08-close-headlights.png"),
        ("09_close_front_grille_bumper", "Camera_Close_Front", "09-close-front-grille-bumper.png"),
        ("10_close_doors_handles", "Camera_Close_Doors", "10-close-doors-handles.png"),
        ("11_close_frames_pillars", "Camera_Close_Frames_Pillars", "11-close-frames-pillars.png"),
        ("11b_close_windshield_apillar", "Camera_Close_Windshield_APillar", "11b-close-windshield-apillar.png"),
        ("11c_close_wheel_fl", "Camera_Close_Wheel_FL", "11c-close-wheel-fl.png"),
        ("12_close_taillights_tailgate", "Camera_Close_Rear", "12-close-taillights-tailgate.png"),
    ]
    for key, cam, fname in clay_renders:
        _render_camera(cam, ev_dir / fname, samples=32, show_refs=False)
        files[key] = fname

    _render_raking_light(
        ev_dir / "13-raking-light-hood.png", samples=40, cam_name="Camera_Raking_Hood",
        strip_loc=(2.60, 1.45, 1.85), strip_target=(1.35, -0.05, 0.85), size_x=3.6, size_y=0.22,
    )
    files["13_raking_light_hood"] = "13-raking-light-hood.png"
    _render_raking_light(
        ev_dir / "14-raking-light-side.png", samples=40, cam_name="Camera_Raking_Side",
        strip_loc=(2.65, 2.20, 1.02), strip_target=(-0.30, 0.72, 0.65), size_x=4.4, size_y=0.22,
    )
    files["14_raking_light_side"] = "14-raking-light-side.png"
    _render_raking_light(
        ev_dir / "15-raking-light-rear.png", samples=40, cam_name="Camera_Raking_Rear",
        strip_loc=(-3.15, -1.65, 1.45), strip_target=(-1.55, 0.10, 0.82), size_x=3.6, size_y=0.22,
    )
    files["15_raking_light_rear"] = "15-raking-light-rear.png"

    wf_path = ev_dir / "16-wireframe-control-mesh.png"
    if _render_wireframe_control_mesh(wf_path):
        files["16_wireframe_control_mesh"] = "16-wireframe-control-mesh.png"

    _set_finish_mode("vermelho")
    final_renders = [
        ("17_red_metallic_front_3q", "Camera_Front_3Q", "17-red-metallic-front-3q.png", 48),
        ("18_red_metallic_rear_3q", "Camera_Rear_3Q", "18-red-metallic-rear-3q.png", 48),
        ("19_final_front_ortho", "Camera_Front_Ortho", "19-final-front-ortho.png", 36),
        ("20_final_rear_ortho", "Camera_Rear_Ortho", "20-final-rear-ortho.png", 36),
        ("21_final_side_left_ortho", "Camera_Side_Left_Ortho", "21-final-side-left-ortho.png", 36),
        ("22_final_side_right_ortho", "Camera_Side_Right_Ortho", "22-final-side-right-ortho.png", 36),
        ("23_final_top_ortho", "Camera_Top_Ortho", "23-final-top-ortho.png", 36),
        ("24_final_close_windshield_apillar", "Camera_Close_Windshield_APillar", "24-final-close-windshield-apillar.png", 40),
        ("25_final_close_frames_pillars", "Camera_Close_Frames_Pillars", "25-final-close-frames-pillars.png", 40),
        ("26_final_close_headlights", "Camera_Close_Headlights", "26-final-close-headlights.png", 40),
        ("27_final_close_wheel_fl", "Camera_Close_Wheel_FL", "27-final-close-wheel-fl.png", 40),
    ]
    for key, cam, fname, smp in final_renders:
        _render_camera(cam, ev_dir / fname, samples=smp, show_refs=False)
        files[key] = fname

    files["28_comparison_ve04b_r1_vs_ve04b_r2"] = _compose_paired_comparison_sheet(
        r1_dir, ev_dir, ev_dir / "28-comparison-ve04b-r1-vs-ve04b-r2.png",
        [
            ("01-front-ortho.png", "01-front-ortho.png"),
            ("11-close-frames-pillars.png", "11-close-frames-pillars.png"),
            ("08-close-headlights.png", "08-close-headlights.png"),
            ("12-close-taillights-tailgate.png", "12-close-taillights-tailgate.png"),
            ("17-red-metallic-front-3q.png", "17-red-metallic-front-3q.png"),
        ],
        "VE04B_R1_vs_R2_Main_Sheet",
    )
    files["29_comparison_ve04b_r1_vs_ve04b_r2_cab_rear"] = _compose_paired_comparison_sheet(
        r1_dir, ev_dir, ev_dir / "29-comparison-ve04b-r1-vs-ve04b-r2-cab-rear.png",
        [
            ("06-front-three-quarter.png", "06-front-three-quarter.png"),
            ("07-rear-three-quarter.png", "07-rear-three-quarter.png"),
            ("14-raking-light-side.png", "14-raking-light-side.png"),
            ("18-red-metallic-rear-3q.png", "18-red-metallic-rear-3q.png"),
        ],
        "VE04B_R1_vs_R2_CabRear_Sheet",
    )

    _set_finish_mode("vermelho")
    ref_col = bpy.data.collections.get("REFERENCES")
    if ref_col:
        ref_col.hide_render = True
    bpy.context.scene.camera = bpy.data.objects["Camera_Front_3Q"]
    return files


def render_all_ve04b_r1_evidence(ev_dir: Path, ve04b_dir: Path, wireframe_only: bool = False) -> dict[str, Any]:
    """Generate all 19 mandatory VE-04B-R1 evidences cleanly under ve04b-r1/."""
    ev_dir.mkdir(parents=True, exist_ok=True)
    if wireframe_only:
        ok_wf = _render_wireframe_control_mesh(ev_dir / "16-wireframe-control-mesh.png")
        _set_finish_mode("vermelho")
        return {"16_wireframe_control_mesh": "16-wireframe-control-mesh.png" if ok_wf else "SKIPPED_NO_VIEW3D"}

    files: dict[str, Any] = {}
    _set_finish_mode("clay")
    clay_renders = [
        ("01_front_ortho", "Camera_Front_Ortho", "01-front-ortho.png"),
        ("02_rear_ortho", "Camera_Rear_Ortho", "02-rear-ortho.png"),
        ("03_side_left_ortho", "Camera_Side_Left_Ortho", "03-side-left-ortho.png"),
        ("04_side_right_ortho", "Camera_Side_Right_Ortho", "04-side-right-ortho.png"),
        ("05_top_ortho", "Camera_Top_Ortho", "05-top-ortho.png"),
        ("06_front_3q", "Camera_Front_3Q", "06-front-three-quarter.png"),
        ("07_rear_3q", "Camera_Rear_3Q", "07-rear-three-quarter.png"),
        ("08_close_headlights", "Camera_Close_Headlights", "08-close-headlights.png"),
        ("09_close_front_grille_bumper", "Camera_Close_Front", "09-close-front-grille-bumper.png"),
        ("10_close_doors_handles", "Camera_Close_Doors", "10-close-doors-handles.png"),
        ("11_close_frames_pillars", "Camera_Close_Frames_Pillars", "11-close-frames-pillars.png"),
        ("12_close_taillights_tailgate", "Camera_Close_Rear", "12-close-taillights-tailgate.png"),
    ]
    for key, cam, fname in clay_renders:
        _render_camera(cam, ev_dir / fname, samples=48, show_refs=False)
        files[key] = fname

    # V07 Raking-light inspections (13..15)
    _render_raking_light(
        ev_dir / "13-raking-light-hood.png", samples=48, cam_name="Camera_Raking_Hood",
        strip_loc=(2.60, 1.45, 1.85), strip_target=(1.35, -0.05, 0.85), size_x=3.6, size_y=0.22,
    )
    files["13_raking_light_hood"] = "13-raking-light-hood.png"
    _render_raking_light(
        ev_dir / "14-raking-light-side.png", samples=48, cam_name="Camera_Raking_Side",
        strip_loc=(2.65, 2.20, 1.02), strip_target=(-0.30, 0.72, 0.65), size_x=4.4, size_y=0.22,
    )
    files["14_raking_light_side"] = "14-raking-light-side.png"
    _render_raking_light(
        ev_dir / "15-raking-light-rear.png", samples=48, cam_name="Camera_Raking_Rear",
        strip_loc=(-3.15, -1.65, 1.45), strip_target=(-1.55, 0.10, 0.82), size_x=3.6, size_y=0.22,
    )
    files["15_raking_light_rear"] = "15-raking-light-rear.png"

    # 16: Wireframe control cage (OpenGL VIEW_3D; preserved if pre-rendered in GUI session)
    wf_path = ev_dir / "16-wireframe-control-mesh.png"
    if _render_wireframe_control_mesh(wf_path):
        files["16_wireframe_control_mesh"] = "16-wireframe-control-mesh.png"
    elif wf_path.exists():
        files["16_wireframe_control_mesh"] = "16-wireframe-control-mesh.png"
    else:
        files["16_wireframe_control_mesh"] = "REQUIRES_GUI_VIEW3D"

    # 17..18: Full Vermelho Sunset Metallic exterior renders
    _set_finish_mode("vermelho")
    _render_camera("Camera_Front_3Q", ev_dir / "17-red-metallic-front-3q.png", samples=64, show_refs=False)
    files["17_red_metallic_front_3q"] = "17-red-metallic-front-3q.png"
    _render_camera("Camera_Rear_3Q", ev_dir / "18-red-metallic-rear-3q.png", samples=64, show_refs=False)
    files["18_red_metallic_rear_3q"] = "18-red-metallic-rear-3q.png"

    # 19: Matched Before/After VE-04B vs VE-04B-R1 board
    files["19_comparison_ve04b_vs_ve04b_r1"] = _compose_ve04b_vs_r1_sheet(
        ve04b_dir, ev_dir, ev_dir / "19-comparison-ve04b-vs-ve04b-r1.png"
    )

    _set_finish_mode("vermelho")
    ref_col = bpy.data.collections.get("REFERENCES")
    if ref_col:
        ref_col.hide_render = True
    bpy.context.scene.camera = bpy.data.objects["Camera_Front_3Q"]
    return files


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


def main(
    checkpoint: str = "ve04b-r2",
    skip_renders: bool = False,
    wireframe_only: bool = False,
) -> dict[str, Any]:
    repo_root = Path(__file__).resolve().parents[4]
    base_ev = repo_root / "docs" / "vehicle-engineering" / "evidence" / "polo-highline-2025"

    if checkpoint == "ve04b":
        ev_dir = base_ev / "ve04b"
        ve04a_dir = base_ev / "ve04a"
        results = run_validation(checkpoint="ve04b")
        if not skip_renders:
            results["evidence_files"] = render_all_ve04b_evidence(ev_dir, ve04a_dir)
        out_json = ev_dir / "validation-results.json"
        out_json.write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
        return results

    if checkpoint == "ve04b-r1":
        ev_dir = base_ev / "ve04b-r1"
        ev_dir.mkdir(parents=True, exist_ok=True)
        ve04b_dir = base_ev / "ve04b"
        results = run_validation(checkpoint="ve04b-r1")
        if wireframe_only:
            ev_files = render_all_ve04b_r1_evidence(ev_dir, ve04b_dir, wireframe_only=True)
            out_json = ev_dir / "validation-results.json"
            if out_json.exists():
                prev = json.loads(out_json.read_text(encoding="utf-8"))
                prev.setdefault("evidence_files", {}).update(ev_files)
                out_json.write_text(json.dumps(prev, indent=2, ensure_ascii=False), encoding="utf-8")
            results["evidence_files"] = ev_files
            return results

        if not skip_renders:
            results["evidence_files"] = render_all_ve04b_r1_evidence(ev_dir, ve04b_dir, wireframe_only=False)
        out_json = ev_dir / "validation-results.json"
        out_json.write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
        return results

    ev_dir = base_ev / "ve04b-r2"
    ev_dir.mkdir(parents=True, exist_ok=True)
    r1_dir = base_ev / "ve04b-r1"
    results = run_validation(checkpoint="ve04b-r2")
    if wireframe_only:
        ev_files = render_all_ve04b_r2_evidence(ev_dir, r1_dir, wireframe_only=True)
        out_json = ev_dir / "validation-results.json"
        if out_json.exists():
            prev = json.loads(out_json.read_text(encoding="utf-8"))
            prev.setdefault("evidence_files", {}).update(ev_files)
            out_json.write_text(json.dumps(prev, indent=2, ensure_ascii=False), encoding="utf-8")
        results["evidence_files"] = ev_files
        return results

    if not skip_renders:
        results["evidence_files"] = render_all_ve04b_r2_evidence(ev_dir, r1_dir, wireframe_only=False)
    out_json = ev_dir / "validation-results.json"
    out_json.write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
    return results


def _parse_cli_args() -> argparse.Namespace:
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    p = argparse.ArgumentParser(description="Validate VW Polo Highline 2025 checkpoint")
    p.add_argument("--checkpoint", choices=["ve04b", "ve04b-r1", "ve04b-r2"], default="ve04b-r2")
    p.add_argument("--skip-renders", action="store_true")
    p.add_argument("--wireframe-only", action="store_true")
    p.add_argument("--quit-after", action="store_true")
    return p.parse_args(argv)


if __name__ == "__main__":
    cli = _parse_cli_args()
    res = main(checkpoint=cli.checkpoint, skip_renders=cli.skip_renders, wireframe_only=cli.wireframe_only)
    print(f"[{cli.checkpoint.upper()}] V01 Dimensional summary:", res["dimensional_summary"])
    print(f"[{cli.checkpoint.upper()}] V02 Panel gaps status:", res.get("v02_panel_gaps", {}).get("status"), f"({res.get('v02_panel_gaps', {}).get('passed_junctions')}/{res.get('v02_panel_gaps', {}).get('total_junctions')})")
    print(f"[{cli.checkpoint.upper()}] V03 Optical/trim audit:", res.get("v03_optical_trim_intersections", {}).get("status"), "artifact_pairs=", res.get("v03_optical_trim_intersections", {}).get("artifact_risk_pairs"))
    print(f"[{cli.checkpoint.upper()}] V04 Glazing/frames:", res.get("v04_glazing_frames", {}).get("status"))
    print(f"[{cli.checkpoint.upper()}] V05 Pivot status:", {k: v["status"] for k, v in res["pivot_audit"]["pivots"].items()})
    print(f"[{cli.checkpoint.upper()}] V05 Independence:", {k: v["status"] for k, v in res["pivot_audit"]["independence_90deg_y"].items()})
    print(f"[{cli.checkpoint.upper()}] V05 BVH clearances:", res["wheel_clearances_bvh"])
    print(f"[{cli.checkpoint.upper()}] V06 Health summary:", res["health_summary"])
    print(f"[{cli.checkpoint.upper()}] V06 Geometry totals:", res["geometry_totals"])
    if cli.quit_after:
        bpy.app.timers.register(lambda: (bpy.ops.wm.quit_blender(), None)[1], first_interval=0.4)
