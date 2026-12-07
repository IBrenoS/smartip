"""SmartTrip VE-06-COR-B: Toyota Corolla XEi 2.0 Flex MY2025 — Surface & Rig Validator.

Audits vehicle.blend in evaluated world coordinates (depsgraph), strictly excluding
REFERENCES and STUDIO collections from vehicle dimensional measurements.
Outputs a machine-readable JSON summary to:
  docs/vehicle-engineering/evidence/corolla-xei-2025/surface/validation-results.json
(preserving blockout/validation-results.json untouched).
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path
from typing import Any

import bmesh
import bpy
from mathutils import Quaternion, Vector
from mathutils.bvhtree import BVHTree

SCRIPT_DIR = Path(__file__).resolve().parent
ASSET_DIR = SCRIPT_DIR.parent
REPO_ROOT = ASSET_DIR.parent.parent.parent
BLEND_PATH = ASSET_DIR / "vehicle.blend"

STAGE = "surface"
if "--stage" in sys.argv:
    idx = sys.argv.index("--stage")
    if idx + 1 < len(sys.argv):
        STAGE = sys.argv[idx + 1]

OUT_JSON = REPO_ROOT / "docs" / "vehicle-engineering" / "evidence" / "corolla-xei-2025" / STAGE / "validation-results.json"

VEHICLE_COLLECTIONS = {"BODY", "GLASS", "LIGHTS", "TRIM", "INTERIOR", "WHEELS"}
WHEEL_NAMES = ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"]

EXPECTED_PIVOTS = {
    "Wheel_FL": Vector((+1.350, +0.7655, 0.3234)),
    "Wheel_FR": Vector((+1.350, -0.7655, 0.3234)),
    "Wheel_RL": Vector((-1.350, +0.7720, 0.3234)),
    "Wheel_RR": Vector((-1.350, -0.7720, 0.3234)),
}


def get_collection_objects(col_names: set[str]) -> list[bpy.types.Object]:
    objs = []
    seen = set()
    for name in col_names:
        col = bpy.data.collections.get(name)
        if col is None:
            continue
        for o in col.all_objects:
            if o.name not in seen:
                seen.add(o.name)
                objs.append(o)
    return objs


def eval_world_bmesh(obj: bpy.types.Object, depsgraph: bpy.types.Depsgraph) -> bmesh.types.BMesh:
    bm = bmesh.new()
    eo = obj.evaluated_get(depsgraph)
    mesh = eo.to_mesh()
    bm.from_mesh(mesh)
    eo.to_mesh_clear()
    bmesh.ops.transform(bm, matrix=obj.matrix_world, verts=bm.verts)
    bm.normal_update()
    bm.verts.ensure_lookup_table()
    bm.edges.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    return bm


def world_bounds(objs: list[bpy.types.Object], depsgraph: bpy.types.Depsgraph) -> tuple[Vector, Vector]:
    xs, ys, zs = [], [], []
    for o in objs:
        if o.type != "MESH":
            continue
        bm = eval_world_bmesh(o, depsgraph)
        try:
            for v in bm.verts:
                xs.append(v.co.x)
                ys.append(v.co.y)
                zs.append(v.co.z)
        finally:
            bm.free()
    return Vector((min(xs), min(ys), min(zs))), Vector((max(xs), max(ys), max(zs)))


def mesh_stats_raw_and_eval(obj: bpy.types.Object, depsgraph: bpy.types.Depsgraph) -> dict[str, Any]:
    bm_raw = bmesh.new()
    bm_raw.from_mesh(obj.data)
    raw_v = len(bm_raw.verts)
    raw_f = len(bm_raw.faces)
    raw_t = sum(max(1, len(f.verts) - 2) for f in bm_raw.faces)
    raw_quads = sum(1 for f in bm_raw.faces if len(f.verts) == 4)
    raw_tris = sum(1 for f in bm_raw.faces if len(f.verts) == 3)
    raw_ngons = sum(1 for f in bm_raw.faces if len(f.verts) > 4)
    bm_raw.free()

    bm_ev = eval_world_bmesh(obj, depsgraph)
    ev_v = len(bm_ev.verts)
    ev_f = len(bm_ev.faces)
    ev_t = sum(max(1, len(f.verts) - 2) for f in bm_ev.faces)
    degen = sum(1 for f in bm_ev.faces if f.calc_area() < 1e-10)
    z_edges = sum(1 for e in bm_ev.edges if e.calc_length() < 1e-8)
    loose = sum(1 for v in bm_ev.verts if not v.link_faces)
    nm_edges = sum(1 for e in bm_ev.edges if len(e.link_faces) > 2)
    b_edges = sum(1 for e in bm_ev.edges if len(e.link_faces) == 1)
    signed_vol = bm_ev.calc_volume(signed=True) if b_edges == 0 else None
    bm_ev.free()

    return {
        "name": obj.name,
        "collection": next((c.name for c in obj.users_collection), None),
        "modifiers": [m.type for m in obj.modifiers],
        "base": {
            "verts": raw_v,
            "faces": raw_f,
            "tris": raw_t,
            "quads": raw_quads,
            "raw_tris": raw_tris,
            "ngons": raw_ngons,
        },
        "evaluated": {
            "verts": ev_v,
            "faces": ev_f,
            "tris": ev_t,
            "degenerate_faces": degen,
            "zero_edges": z_edges,
            "loose_verts": loose,
            "non_manifold_edges": nm_edges,
            "boundary_edges": b_edges,
            "signed_volume_m3": round(signed_vol, 5) if signed_vol is not None else None,
        },
    }


def make_check(
    metric: str,
    target: float | str,
    measured: float | str,
    tol: float | str,
    origin: str,
    passed: bool | str,
) -> dict[str, Any]:
    delta = round(measured - target, 6) if isinstance(target, (int, float)) and isinstance(measured, (int, float)) else None
    status = passed if isinstance(passed, str) else ("PASS" if passed else "FAIL")
    return {
        "metric": metric,
        "target": target,
        "measured": round(measured, 6) if isinstance(measured, float) else measured,
        "delta": delta,
        "tolerance": tol,
        "origin": origin,
        "status": status,
    }


def run_validation(open_blend: bool = True, stage: str = STAGE) -> dict[str, Any]:
    if open_blend:
        bpy.ops.wm.open_mainfile(filepath=str(BLEND_PATH))
    scene = bpy.context.scene
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()

    veh_objs = get_collection_objects(VEHICLE_COLLECTIONS)
    mesh_objs = [o for o in veh_objs if o.type == "MESH"]
    no_mirrors_objs = [o for o in mesh_objs if o.name != "Side_Mirrors"]

    # Distinct vehicle materials
    veh_mats = set()
    for o in mesh_objs:
        for ms in o.material_slots:
            if ms.material:
                veh_mats.add(ms.material.name)

    body_obj = bpy.data.objects["Vehicle_Body"]
    body_min, body_max = world_bounds([body_obj], depsgraph)
    body_dims = body_max - body_min

    nomir_min, nomir_max = world_bounds(no_mirrors_objs, depsgraph)
    nomir_dims = nomir_max - nomir_min

    full_min, full_max = world_bounds(mesh_objs, depsgraph)
    full_dims = full_max - full_min

    bm_body = eval_world_bmesh(body_obj, depsgraph)
    underbody_zs = [
        v.co.z
        for v in bm_body.verts
        if -0.90 <= v.co.x <= 0.90 and -0.70 <= v.co.y <= 0.70 and v.co.z < 0.35
    ]
    clearance_z = min(underbody_zs) if underbody_zs else None

    pivots = {w: bpy.data.objects[w] for w in WHEEL_NAMES}
    wheel_details = {}
    for w, piv in pivots.items():
        tire = bpy.data.objects[f"{w}_Tire"]
        rim = bpy.data.objects[f"{w}_Rim"]
        tmin, tmax = world_bounds([tire], depsgraph)
        rmin, rmax = world_bounds([rim], depsgraph)
        wheel_details[w] = {
            "pivot_world": [round(float(c), 6) for c in piv.matrix_world.translation],
            "pivot_scale": [round(float(c), 6) for c in piv.scale],
            "pivot_quat_wxyz": [round(float(c), 6) for c in piv.rotation_quaternion],
            "tire_radius_x_m": round((tmax.x - tmin.x) * 0.5, 6),
            "tire_radius_z_m": round((tmax.z - tmin.z) * 0.5, 6),
            "tire_width_m": round(tmax.y - tmin.y, 6),
            "tire_z_min_m": round(tmin.z, 6),
            "rim_outer_radius_m": round((rmax.x - rmin.x) * 0.5, 6),
        }

    wb_l = pivots["Wheel_FL"].matrix_world.translation.x - pivots["Wheel_RL"].matrix_world.translation.x
    wb_r = pivots["Wheel_FR"].matrix_world.translation.x - pivots["Wheel_RR"].matrix_world.translation.x
    trk_f = pivots["Wheel_FL"].matrix_world.translation.y - pivots["Wheel_FR"].matrix_world.translation.y
    trk_r = pivots["Wheel_RL"].matrix_world.translation.y - pivots["Wheel_RR"].matrix_world.translation.y

    # Wheel independence & Fixed Brake Caliper invariance test (+45 deg around local +Y!)
    calipers = bpy.data.objects.get("Brake_Calipers_Fixed")
    cal_parent_ok = (calipers is not None) and (calipers.parent is not None) and (calipers.parent.name == "Vehicle_Root")
    cal_before_verts = None
    if calipers is not None:
        bm_cb = eval_world_bmesh(calipers, depsgraph)
        cal_before_verts = [v.co.copy() for v in bm_cb.verts]
        bm_cb.free()

    wheel_indep_ok = True
    calipers_static_ok = cal_parent_ok
    wheel_indep_report = {}
    for w, piv in pivots.items():
        rim = bpy.data.objects[f"{w}_Rim"]
        other_tires = [bpy.data.objects[f"{ow}_Tire"] for ow in WHEEL_NAMES if ow != w]
        other_before = {ot.name: ot.matrix_world.copy() for ot in other_tires}

        orig_q = piv.rotation_quaternion.copy()
        piv.rotation_quaternion = Quaternion((0.0, 1.0, 0.0), math.radians(45.0)) @ orig_q
        bpy.context.view_layer.update()
        deps_rot = bpy.context.evaluated_depsgraph_get()

        bm_after = eval_world_bmesh(rim, deps_rot)
        piv_drift = (piv.matrix_world.translation - EXPECTED_PIVOTS[w]).length
        others_unchanged = all((ot.matrix_world.translation - other_before[ot.name].translation).length < 1e-6 for ot in other_tires)
        top_idx = max(range(len(rim.data.vertices)), key=lambda idx: rim.data.vertices[idx].co.z)
        v_top_before_world = EXPECTED_PIVOTS[w] + rim.data.vertices[top_idx].co
        v_top_after_world = bm_after.verts[top_idx].co
        moved_forward = (v_top_after_world.x - v_top_before_world.x) > 0.08
        bm_after.free()

        cal_drift = 0.0
        if calipers is not None and cal_before_verts is not None:
            bm_ca = eval_world_bmesh(calipers, deps_rot)
            cal_drift = max((va.co - vb).length for va, vb in zip(bm_ca.verts, cal_before_verts))
            bm_ca.free()
            if cal_drift > 1e-6:
                calipers_static_ok = False

        piv.rotation_quaternion = orig_q
        bpy.context.view_layer.update()
        ok = (piv_drift < 1e-6) and others_unchanged and moved_forward
        if not ok:
            wheel_indep_ok = False
        wheel_indep_report[w] = {
            "pivot_drift_m": round(piv_drift, 7),
            "other_wheels_static": others_unchanged,
            "top_vertex_moved_plus_x_on_plus_y_rot": moved_forward,
            "top_dx_m": round(v_top_after_world.x - v_top_before_world.x, 5),
            "caliper_max_drift_m": round(cal_drift, 7),
        }

    depsgraph = bpy.context.evaluated_depsgraph_get()

    # BVH tire clearance vs BOTH Vehicle_Body AND outer arch panels!
    arch_panel_names = ["Vehicle_Body", "Panel_Fenders_Front", "Panel_Bumper_Front", "Panel_Bumper_Rear", "Panel_Doors_Rear"]
    arch_bvhs = {}
    for pname in arch_panel_names:
        po = bpy.data.objects.get(pname)
        if po:
            bm_p = eval_world_bmesh(po, depsgraph)
            arch_bvhs[pname] = (BVHTree.FromBMesh(bm_p), bm_p)

    tire_clearances = {}
    tires_clear_ok = True
    for w in WHEEL_NAMES:
        tire = bpy.data.objects[f"{w}_Tire"]
        bm_t = eval_world_bmesh(tire, depsgraph)
        try:
            bvh_t = BVHTree.FromBMesh(bm_t)
            total_ov = 0
            min_d_all = 999.0
            per_panel = {}
            for pname, (bvh_p, _) in arch_bvhs.items():
                ov = len(bvh_t.overlap(bvh_p))
                min_d = min(d for v in bm_t.verts for _, _, _, d in [bvh_p.find_nearest(v.co)] if d is not None)
                per_panel[pname] = {"overlaps": ov, "min_clearance_m": round(min_d, 5)}
                total_ov += ov
                min_d_all = min(min_d_all, min_d)
            if total_ov > 0 or min_d_all < 0.015:
                tires_clear_ok = False
            tire_clearances[w] = {
                "overlaps": total_ov,
                "min_clearance_m": round(min_d_all, 5),
                "by_panel": per_panel,
            }
        finally:
            bm_t.free()

    for _, bm_p in arch_bvhs.values():
        bm_p.free()

    # Inventory & mesh health
    inventory = [mesh_stats_raw_and_eval(o, depsgraph) for o in sorted(mesh_objs, key=lambda x: x.name)]
    tot_base_v = sum(x["base"]["verts"] for x in inventory)
    tot_base_f = sum(x["base"]["faces"] for x in inventory)
    tot_base_t = sum(x["base"]["tris"] for x in inventory)
    tot_eval_v = sum(x["evaluated"]["verts"] for x in inventory)
    tot_eval_f = sum(x["evaluated"]["faces"] for x in inventory)
    tot_eval_t = sum(x["evaluated"]["tris"] for x in inventory)
    tot_degen = sum(x["evaluated"]["degenerate_faces"] for x in inventory)
    tot_z_edges = sum(x["evaluated"]["zero_edges"] for x in inventory)
    tot_loose = sum(x["evaluated"]["loose_verts"] for x in inventory)
    tot_nm = sum(x["evaluated"]["non_manifold_edges"] for x in inventory)

    body_inv = next(x for x in inventory if x["name"] == "Vehicle_Body")
    normals_ok = (body_inv["evaluated"]["signed_volume_m3"] or 0.0) > 1.0 and tot_nm == 0
    bm_body.free()

    checks = [
        make_check("Comprimento (sem espelhos)", 4.630, float(nomir_dims.x), 0.010, "Catálogo oficial Toyota MY2025 (primária)", abs(float(nomir_dims.x) - 4.630) <= 0.010),
        make_check("Largura da carroceria (Vehicle_Body)", 1.780, float(body_dims.y), 0.010, "Catálogo oficial Toyota MY2025 (primária)", abs(float(body_dims.y) - 1.780) <= 0.010),
        make_check("Largura total carroceria/painéis/maçanetas (sem espelhos)", 1.780, float(nomir_dims.y), 0.010, "Catálogo oficial Toyota MY2025 (primária)", abs(float(nomir_dims.y) - 1.780) <= 0.010),
        make_check("Largura com retrovisores (estimativa visual)", "Estimativa ~2,05–2,08 m", round(float(full_dims.y), 4), "Não especificada oficialmente", "Estimativa geométrica visual (R3/R4); sem fonte primária", "PASS" if 2.00 <= float(full_dims.y) <= 2.12 else "FAIL"),
        make_check("Altura total", 1.455, float(nomir_dims.z), 0.010, "Catálogo oficial Toyota MY2025 (primária)", abs(float(nomir_dims.z) - 1.455) <= 0.010),
        make_check("Entre-eixos (esquerdo)", 2.700, float(wb_l), 0.002, "Catálogo oficial Toyota MY2025 (primária)", abs(float(wb_l) - 2.700) <= 0.002),
        make_check("Entre-eixos (direito)", 2.700, float(wb_r), 0.002, "Catálogo oficial Toyota MY2025 (primária)", abs(float(wb_r) - 2.700) <= 0.002),
        make_check("Bitola dianteira", 1.531, float(trk_f), 0.002, "Alvo provisório secundário (sem confirmação primária)", abs(float(trk_f) - 1.531) <= 0.002),
        make_check("Bitola traseira", 1.544, float(trk_r), 0.002, "Alvo provisório secundário (sem confirmação primária)", abs(float(trk_r) - 1.544) <= 0.002),
        make_check("Vão livre representativo (assoalho entre eixos)", 0.148, float(clearance_z), 0.010, "Catálogo oficial Toyota MY2025 (primária)", abs(float(clearance_z) - 0.148) <= 0.010),
    ]

    for w in WHEEL_NAMES:
        wd = wheel_details[w]
        checks.append(make_check(f"Raio do pneu {w}", 0.32340, wd["tire_radius_z_m"], 0.001, "Cálculo nominal 215/50 R17 (primária)", abs(wd["tire_radius_z_m"] - 0.32340) <= 0.001))
        checks.append(make_check(f"Largura do pneu {w}", 0.215, wd["tire_width_m"], 0.003, "Catálogo oficial Toyota 215/50 R17 (primária)", abs(wd["tire_width_m"] - 0.215) <= 0.003))
        checks.append(make_check(f"Contato com solo Z_min {w}", 0.000, wd["tire_z_min_m"], 0.001, "Convenção geométrica solo Z=0", abs(wd["tire_z_min_m"] - 0.000) <= 0.001))

    checks.extend([
        make_check("Pivôs das 4 rodas (posição, escala unitária, repouso identidade)", "Exatos + (1,1,1) + (1,0,0,0)", "Verificado", "±0,0001 m", "Especificação VE-03", all(
            (pivots[w].matrix_world.translation - EXPECTED_PIVOTS[w]).length < 1e-4
            and all(abs(s - 1.0) < 1e-5 for s in pivots[w].scale)
            and (Vector(pivots[w].rotation_quaternion) - Vector((1.0, 0.0, 0.0, 0.0))).length < 1e-5
            for w in WHEEL_NAMES
        )),
        make_check("Independência das rodas e rolamento +Y local -> +X", "4 rodas independentes", "4/4 OK" if wheel_indep_ok else "FAIL", "0 drift", "Convenção SmartTrip", wheel_indep_ok),
        make_check("Pinças de freio fixas (fora dos pivôs rotativos das rodas)", "Fixas em Vehicle_Root (0 drift)", "Estáticas (0,0 m)" if calipers_static_ok else "FAIL", "0 drift", "Vehicle Modeling Standard v1.0", calipers_static_ok),
        make_check("Folga pneus vs carroceria/painéis (BVHTree)", ">= 0,015 m, 0 overlaps", str(min(v["min_clearance_m"] for v in tire_clearances.values())), "0 overlaps", "Inspeção geométrica 3D", tires_clear_ok),
        make_check("Integridade de malha (faces degeneradas / zero edges / loose / non-manifold)", "0 / 0 / 0 / 0", f"{tot_degen} / {tot_z_edges} / {tot_loose} / {tot_nm}", "0", "Auditoria topológica Blender", tot_degen == 0 and tot_z_edges == 0 and tot_loose == 0 and tot_nm == 0),
        make_check("Normais e volume fechado de Vehicle_Body", "Volume positivo (> 1 m³)", str(body_inv["evaluated"]["signed_volume_m3"]), "N/A", "Auditoria Blender BMesh", normals_ok),
        make_check("Orçamento de triângulos avaliados (VE-03 <= 100.000)", "<= 100.000", tot_eval_t, "VE-03 limite", "Vehicle Modeling Standard v1.0", tot_eval_t <= 100000),
        make_check("Orçamento de materiais distintos do veículo (<= 15)", "<= 15", len(veh_mats), "VE-03 limite", "Vehicle Modeling Standard v1.0", len(veh_mats) <= 15),
        make_check("Orçamento de objetos/primitivas de malha (<= 60)", "<= 60", len(inventory), "VE-03 limite", "Vehicle Modeling Standard v1.0", len(inventory) <= 60),
    ])

    summary = {
        "stage": stage,
        "blender_version": bpy.app.version_string,
        "scene_name": scene.name,
        "unit_system": scene.unit_settings.system,
        "unit_scale": scene.unit_settings.scale_length,
        "bounds_world_m": {
            "body_min": [round(float(v), 5) for v in body_min],
            "body_max": [round(float(v), 5) for v in body_max],
            "body_dims": [round(float(v), 5) for v in body_dims],
            "vehicle_no_mirrors_min": [round(float(v), 5) for v in nomir_min],
            "vehicle_no_mirrors_max": [round(float(v), 5) for v in nomir_max],
            "vehicle_no_mirrors_dims": [round(float(v), 5) for v in nomir_dims],
            "vehicle_with_mirrors_dims": [round(float(v), 5) for v in full_dims],
            "underbody_clearance_z_m": round(float(clearance_z), 5),
        },
        "overhangs_measured_m": {
            "front_overhang": round(float(nomir_max.x) - 1.350, 5),
            "rear_overhang": round(-1.350 - float(nomir_min.x), 5),
            "wheelbase_left": round(float(wb_l), 5),
            "wheelbase_right": round(float(wb_r), 5),
            "front_track": round(float(trk_f), 5),
            "rear_track": round(float(trk_r), 5),
        },
        "vehicle_materials": sorted(veh_mats),
        "wheels": wheel_details,
        "wheel_independence": wheel_indep_report,
        "tire_clearances_bvh": tire_clearances,
        "inventory_totals": {
            "mesh_objects": len(inventory),
            "unique_vehicle_materials": len(veh_mats),
            "base_verts": tot_base_v,
            "base_faces": tot_base_f,
            "base_tris": tot_base_t,
            "evaluated_verts": tot_eval_v,
            "evaluated_faces": tot_eval_f,
            "evaluated_tris": tot_eval_t,
        },
        "inventory_per_object": inventory,
        "checks": checks,
        "checks_summary": {
            "total": len(checks),
            "pass": sum(1 for c in checks if c["status"] == "PASS"),
            "fail": sum(1 for c in checks if c["status"] == "FAIL"),
            "blocked": sum(1 for c in checks if c["status"] == "BLOCKED"),
        },
    }

    out_path = REPO_ROOT / "docs" / "vehicle-engineering" / "evidence" / "corolla-xei-2025" / stage / "validation-results.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")
    return summary


if __name__ == "__main__":
    res = run_validation(open_blend=True, stage=STAGE)
    print(json.dumps(res["bounds_world_m"], indent=2))
    print(json.dumps(res["inventory_totals"], indent=2))
    print(json.dumps(res["checks_summary"], indent=2))
    for c in res["checks"]:
        print(f"  [{c['status']}] {c['metric']}: target={c['target']} measured={c['measured']} delta={c['delta']}")
