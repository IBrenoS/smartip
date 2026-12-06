"""Refine Volkswagen Polo Highline 170 TSI (MY2025 Brazil) Surfaces & Panels (VE-04B-R1).

Incremental refinement built directly over the VE-04B vehicle.blend source:
- Preserves Vehicle_Root, independent Wheel_FL/FR/RL/RR pivots/tires/rims, REFERENCES,
  and existing STUDIO lights/ground/cameras while adding R1 inspection cameras.
- Preserves MAT_Paint_Vermelho_Sunset (#B01F2B sRGB -> linear) and MAT_Inspection_Clay.
- Implements all R1-01..R1-06 engineering fixes:
  * R1-01: Flush integrated headlights seated in recessed body pockets, slim upper grille
           chrome bar + integrated emblem housing, fully recessed lower air intake with
           3 slim louvers and flush contoured C-pods/side strakes (zero protruding bars).
  * R1-02: Continuous Class-A surface transitions across hood, front fender, front/rear
           wheel arches, body sides, roof cantrail, C-pillar, tailgate, and bumpers.
  * R1-03: Uniform ~3.5-3.8 mm shutlines across all 4 doors, fenders, hood, tailgate,
           and bumpers; 9-row door/fender parity; sleek flush handles and fender badges.
  * R1-04: Flush door upper window frames seated cleanly inside roof cantrail with straight
           B-pillar shutline (zero roof gaps), slim window moldings, double-curved dark
           tinted glazing, and flush rear window aero side trim.
  * R1-05: Flush two-piece split angular taillights seated in recessed body/tailgate
           pockets, continuous rear quarter-to-bumper corner (eliminating rear ear bulge),
           flush rear reflectors, sculpted rear diffuser, preserved spoiler/wiper/plates.
  * R1-06: Controlled geometry complexity (<= 78,236 eval tris baseline) via clean text
           tessellation and balanced control-mesh density without destructive decimation.
"""

from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path
from typing import Any

import bmesh
import bpy
from mathutils import Euler, Vector


SCENE_NAME = "Polo_Highline_2025"

# Official / VE-03 dimension targets (meters)
TARGET_LENGTH = 4.074
TARGET_WIDTH_BODY = 1.751
TARGET_WIDTH_MIRRORS = 1.964
TARGET_HEIGHT_ROOF = 1.471
TARGET_WHEELBASE = 2.566
TARGET_TRACK_FRONT = 1.524
TARGET_TRACK_REAR = 1.506
TARGET_CLEARANCE = 0.153
TARGET_TIRE_RADIUS = 0.31045

AXLE_FRONT_X = TARGET_WHEELBASE * 0.5   # +1.283
AXLE_REAR_X = -TARGET_WHEELBASE * 0.5   # -1.283
X_FRONT_MAX = +2.100
X_REAR_MIN = -1.974

ARCH_RADIUS = 0.370
FLARE_RADIUS = 0.404

# Shared longitudinal split coordinates
X_FENDER_DOOR_SEAM_BOT = 0.822
X_FENDER_DOOR_SEAM_BELT = 0.840
X_B_PILLAR_SEAM_BOT = -0.148
X_B_PILLAR_SEAM_BELT = -0.158
HALF_GAP = 0.0018  # ~3.6 mm shutline

PRESERVED_NAMES = {
    "Vehicle_Root",
    "Wheel_FL", "Wheel_FL_Tire", "Wheel_FL_Rim",
    "Wheel_FR", "Wheel_FR_Tire", "Wheel_FR_Rim",
    "Wheel_RL", "Wheel_RL_Tire", "Wheel_RL_Rim",
    "Wheel_RR", "Wheel_RR_Tire", "Wheel_RR_Rim",
    "Ground_Platform",
    "Studio_Key_Area", "Studio_Fill_Area", "Studio_Overhead_Soft", "Studio_Rim_Area",
    "Camera_Front_Ortho", "Camera_Rear_Ortho", "Camera_Side_Left_Ortho",
    "Camera_Side_Right_Ortho", "Camera_Top_Ortho", "Camera_Front_3Q",
    "Camera_Rear_3Q", "Camera_Pivots_Guides",
    "Camera_Close_Front", "Camera_Close_Doors", "Camera_Close_Rear", "Camera_Raking_Side",
    "Ref_Envelope_Body", "Ref_Envelope_Mirrors", "Ref_Clearance_Z0153",
    "Ref_Axles_And_Tracks", "Ref_Target_Wheel_FL", "Ref_Target_Wheel_FR",
    "Ref_Target_Wheel_RL", "Ref_Target_Wheel_RR", "Ref_Silhouette_Side_Calibrated",
}


def srgb_hex_to_linear(hex_code: str) -> tuple[float, float, float, float]:
    """Convert #RRGGBB sRGB hex color accurately to scene-linear RGBA."""
    s = hex_code.lstrip("#")
    vals = []
    for i in (0, 2, 4):
        c = int(s[i:i + 2], 16) / 255.0
        lin = c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
        vals.append(lin)
    return (vals[0], vals[1], vals[2], 1.0)


def _get_or_create_collection(scene: bpy.types.Scene, name: str) -> bpy.types.Collection:
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
    if col.name not in scene.collection.children:
        scene.collection.children.link(col)
    return col


def _link_only(obj: bpy.types.Object, col: bpy.types.Collection, parent: bpy.types.Object | None = None) -> bpy.types.Object:
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def _prepare_r1_scene_from_ve04b() -> tuple[bpy.types.Scene, dict[str, bpy.types.Collection], bpy.types.Object]:
    """Preserve VE-04B root, wheels, references, and studio while clearing only refined meshes."""
    scene = bpy.data.scenes.get(SCENE_NAME)
    if scene is None:
        raise RuntimeError(f"Scene '{SCENE_NAME}' not found. Open VE-04B vehicle.blend first.")

    win = bpy.context.window
    if win is not None:
        win.scene = scene

    cols = {
        cname: _get_or_create_collection(scene, cname)
        for cname in ["BODY", "GLASS", "LIGHTS", "TRIM", "WHEELS", "REFERENCES", "STUDIO"]
    }

    for obj in list(bpy.data.objects):
        if obj.name not in PRESERVED_NAMES:
            bpy.data.objects.remove(obj, do_unlink=True)

    for col_data in (bpy.data.meshes, bpy.data.curves):
        for item in list(col_data):
            if item.users == 0:
                col_data.remove(item)

    root = bpy.data.objects["Vehicle_Root"]
    root.location = Vector((0.0, 0.0, 0.0))
    root.rotation_euler = (0.0, 0.0, 0.0)
    root.scale = (1.0, 1.0, 1.0)

    us = scene.unit_settings
    us.system = "METRIC"
    us.scale_length = 1.0
    us.length_unit = "METERS"
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 900
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"

    cols["REFERENCES"].hide_render = True
    cols["REFERENCES"].hide_viewport = False
    return scene, cols, root


def _make_or_update_mat(
    name: str,
    base_color: tuple[float, float, float, float],
    metallic: float = 0.0,
    roughness: float = 0.5,
    coat_weight: float = 0.0,
    coat_roughness: float = 0.1,
    ior: float = 1.48,
    alpha: float | None = None,
) -> bpy.types.Material:
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = base_color
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat_weight
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = coat_roughness
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = ior
    if alpha is not None and "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
    mat.diffuse_color = base_color
    return mat


def _ensure_r1_materials() -> dict[str, bpy.types.Material]:
    vermelho_lin = srgb_hex_to_linear("#B01F2B")
    blue_plate_lin = srgb_hex_to_linear("#003399")
    white_plate_lin = srgb_hex_to_linear("#ECEEEF")
    mats = {
        "paint_red": _make_or_update_mat(
            "MAT_Paint_Vermelho_Sunset", vermelho_lin,
            metallic=0.65, roughness=0.25, coat_weight=0.80, coat_roughness=0.12,
        ),
        "paint_clay": _make_or_update_mat(
            "MAT_Inspection_Clay", (0.24, 0.25, 0.27, 1.0),
            metallic=0.10, roughness=0.33, coat_weight=0.18, coat_roughness=0.18,
        ),
        "body_paint": _make_or_update_mat(
            "MAT_Polo_Body_Paint", vermelho_lin,
            metallic=0.65, roughness=0.25, coat_weight=0.80, coat_roughness=0.12,
        ),
        "dark": _make_or_update_mat(
            "MAT_Trim_Dark_Matte", (0.020, 0.022, 0.025, 1.0),
            metallic=0.02, roughness=0.62,
        ),
        "jamb": _make_or_update_mat(
            "MAT_Unibody_Seam_Shadow", (0.009, 0.010, 0.011, 1.0),
            metallic=0.0, roughness=0.84,
        ),
        # R1-04: Smooth satin-matte dark B-pillar/trim finish (eliminates harsh flat-mirror reflection split)
        "gloss_black": _make_or_update_mat(
            "MAT_Trim_Gloss_Black", (0.010, 0.011, 0.014, 1.0),
            metallic=0.02, roughness=0.26, coat_weight=0.25, coat_roughness=0.10,
        ),
        "chrome": _make_or_update_mat(
            "MAT_Trim_Chrome", (0.78, 0.80, 0.84, 1.0),
            metallic=0.94, roughness=0.14, coat_weight=0.25, coat_roughness=0.08,
        ),
        # R1-04: Pure dielectric dark tinted automotive glass (reduces flat metallic glare while preserving tint)
        "glass": _make_or_update_mat(
            "MAT_Glass_Automotive", (0.010, 0.017, 0.024, 1.0),
            metallic=0.00, roughness=0.05, coat_weight=0.72, coat_roughness=0.04, ior=1.52,
        ),
        "headlight_housing": _make_or_update_mat(
            "MAT_Headlight_Housing", (0.008, 0.010, 0.013, 1.0),
            metallic=0.12, roughness=0.36,
        ),
        "headlight_drl": _make_or_update_mat(
            "MAT_Headlight_DRL", (0.86, 0.90, 0.96, 1.0),
            metallic=0.90, roughness=0.12, coat_weight=0.45, coat_roughness=0.05,
        ),
        "headlight_lens": _make_or_update_mat(
            "MAT_Headlight_Lens", (0.08, 0.11, 0.14, 1.0),
            metallic=0.00, roughness=0.02, coat_weight=0.95, coat_roughness=0.02, ior=1.50, alpha=0.14,
        ),
        "taillight_housing": _make_or_update_mat(
            "MAT_Taillight_Housing", (0.020, 0.010, 0.012, 1.0),
            metallic=0.10, roughness=0.26,
        ),
        "taillight_lens": _make_or_update_mat(
            "MAT_Taillight_Lens", (0.36, 0.010, 0.014, 1.0),
            metallic=0.06, roughness=0.08, coat_weight=0.92, coat_roughness=0.03, ior=1.50,
        ),
        "reflector_red": _make_or_update_mat(
            "MAT_Reflector_Red", (0.56, 0.016, 0.016, 1.0),
            metallic=0.12, roughness=0.14, coat_weight=0.75, coat_roughness=0.05,
        ),
        "plate_white": _make_or_update_mat(
            "MAT_Plate_White", white_plate_lin, metallic=0.10, roughness=0.35,
        ),
        "plate_blue": _make_or_update_mat(
            "MAT_Plate_Blue", blue_plate_lin, metallic=0.05, roughness=0.32,
        ),
        "plate_ink": _make_or_update_mat(
            "MAT_Plate_Ink_Black", (0.015, 0.015, 0.017, 1.0), metallic=0.05, roughness=0.30,
        ),
    }
    mats["paint_red"].use_fake_user = True
    mats["paint_clay"].use_fake_user = True
    return mats


def set_body_finish(mode: str = "vermelho") -> None:
    """Switch MAT_Polo_Body_Paint cleanly between Vermelho Sunset (#B01F2B) and Neutral Clay."""
    paint = bpy.data.materials["MAT_Polo_Body_Paint"]
    src_name = "MAT_Paint_Vermelho_Sunset" if mode == "vermelho" else "MAT_Inspection_Clay"
    src = bpy.data.materials[src_name]
    bsdf_dst = next(n for n in paint.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf_src = next(n for n in src.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    for key in ("Base Color", "Metallic", "Roughness", "Coat Weight", "Coat Roughness"):
        if key in bsdf_dst.inputs and key in bsdf_src.inputs:
            bsdf_dst.inputs[key].default_value = bsdf_src.inputs[key].default_value
    paint.diffuse_color = src.diffuse_color


# ==============================================================================
# SHARED CLASS-A PARAMETRIC CURVES & SEAM CONTRACTS
# ==============================================================================

def _pchip_eval(pts: list[tuple[float, float]], x: float) -> float:
    if x <= pts[0][0]:
        return pts[0][1]
    if x >= pts[-1][0]:
        return pts[-1][1]
    for i in range(len(pts) - 1):
        x0, y0 = pts[i]
        x1, y1 = pts[i + 1]
        if x0 <= x <= x1:
            t = (x - x0) / max(1e-9, x1 - x0)
            ts = t * t * (3.0 - 2.0 * t)
            return y0 + (y1 - y0) * ts
    return pts[-1][1]


PTS_Z_SILL = [(-1.80, 0.218), (-1.55, 0.198), (-0.85, 0.195), (0.0, 0.195), (0.85, 0.195), (1.62, 0.198), (1.85, 0.205)]
PTS_Y_SILL = [(-1.80, 0.735), (-1.45, 0.782), (-0.85, 0.786), (0.0, 0.786), (0.85, 0.786), (1.45, 0.782), (1.85, 0.720)]

PTS_Z_DOOR_BOT = [(-1.75, 0.242), (-0.90, 0.245), (-0.15, 0.243), (0.82, 0.242), (1.65, 0.248)]
PTS_Y_DOOR_BOT = [(-1.75, 0.785), (-0.90, 0.852), (-0.15, 0.856), (0.82, 0.852), (1.65, 0.838)]

PTS_Z_LOW_CREASE = [(-1.75, 0.315), (-0.90, 0.304), (-0.15, 0.296), (0.82, 0.290), (1.65, 0.298)]
PTS_Y_LOW_VALLEY = [(-1.75, 0.780), (-0.90, 0.850), (-0.15, 0.854), (0.82, 0.850), (1.65, 0.838)]
PTS_Y_LOW_PEAK = [(-1.75, 0.794), (-0.90, 0.864), (-0.15, 0.866), (0.82, 0.862), (1.65, 0.848)]

PTS_Y_MID = [
    (-1.84, 0.768), (-1.70, 0.820), (-1.45, 0.858), (-0.95, 0.873),
    (-0.15, 0.8755), (0.82, 0.873), (1.35, 0.862), (1.62, 0.844), (1.76, 0.790), (1.92, 0.735),
]

PTS_Z_UNDERCUT = [
    (-1.82, 0.892), (-1.55, 0.888), (-1.20, 0.872), (-0.85, 0.858),
    (-0.15, 0.835), (0.82, 0.806), (1.28, 0.784), (1.60, 0.752), (1.74, 0.728),
]
PTS_Y_UNDERCUT = [
    (-1.82, 0.745), (-1.55, 0.804), (-1.20, 0.828), (-0.85, 0.838),
    (-0.15, 0.842), (0.82, 0.838), (1.28, 0.828), (1.60, 0.795), (1.74, 0.742),
]

PTS_Z_TORNADO = [
    (-1.82, 0.916), (-1.55, 0.912), (-1.20, 0.898), (-0.85, 0.884),
    (-0.15, 0.862), (0.82, 0.832), (1.28, 0.810), (1.60, 0.774), (1.74, 0.746),
]
PTS_Y_TORNADO = [
    (-1.82, 0.748), (-1.55, 0.812), (-1.20, 0.840), (-0.85, 0.850),
    (-0.15, 0.852), (0.82, 0.846), (1.28, 0.835), (1.60, 0.795), (1.74, 0.740),
]

PTS_Z_BELT = [
    (-1.82, 0.985), (-1.45, 1.012), (-1.00, 1.022), (-0.15, 0.985),
    (0.84, 0.946), (1.283, 0.882), (1.62, 0.790), (1.74, 0.750),
]
PTS_Y_BELT = [
    (-1.82, 0.708), (-1.45, 0.752), (-1.00, 0.768), (-0.15, 0.785),
    (0.84, 0.778), (1.283, 0.750), (1.62, 0.734), (1.74, 0.722),
]

# Continuous roof cantrail / A-pillar / C-pillar DLO curve (Y>=0)
PTS_Y_RAIL = [
    (-1.42, 0.518), (-1.28, 0.556), (-1.08, 0.580), (-0.84, 0.586),
    (-0.48, 0.588), (-0.158, 0.586), (0.26, 0.586), (0.46, 0.624), (0.64, 0.668), (0.865, 0.728),
]
PTS_Z_RAIL = [
    (-1.42, 1.388), (-1.28, 1.404), (-1.08, 1.424), (-0.84, 1.436),
    (-0.48, 1.446), (-0.158, 1.442), (0.26, 1.422), (0.46, 1.294), (0.64, 1.152), (0.865, 0.950),
]

# Shared Hood-to-Fender Seam (runs straight along top fender brow from cowl to outer-upper headlight tip)
HOOD_FENDER_SEAM_ANCHORS = [
    (0.865, 0.728, 0.950),
    (1.045, 0.737, 0.910),
    (1.240, 0.739, 0.866),
    (1.435, 0.736, 0.822),
    (1.595, 0.730, 0.782),
    (1.724, 0.722, 0.748),
]

# Shared Bumper-to-Fender Seam (from headlight outer-lower corner smoothly down to wheel arch flare at 22 deg)
# Ordered bottom-up (arch flare -> headlight outer corner)
FENDER_BUMPER_SEAM_ANCHORS = [
    (1.6576, 0.846, 0.4618),   # 0: 22 deg on FLARE_RADIUS=0.404
    (1.6880, 0.822, 0.5420),   # 1: lower-mid
    (1.7240, 0.786, 0.6180),   # 2: upper-mid
    (1.7580, 0.746, 0.6880),   # 3: outer-lower headlight corner
]


def _interp_curve_3d(pts: list[tuple[float, float, float]], u: float) -> Vector:
    if u <= 0.0:
        return Vector(pts[0])
    if u >= 1.0:
        return Vector(pts[-1])
    scaled = u * (len(pts) - 1)
    i = min(len(pts) - 2, int(scaled))
    t = scaled - i
    return Vector(pts[i]).lerp(Vector(pts[i + 1]), t)


def eval_side_pt(x: float, row_t: float) -> Vector:
    """Evaluate continuous Class-A body side surface point (Y>=0) along x and normalized vertical band [0..1]."""
    anchors = [
        (0.00, _pchip_eval(PTS_Y_DOOR_BOT, x), _pchip_eval(PTS_Z_DOOR_BOT, x)),
        (0.14, _pchip_eval(PTS_Y_LOW_VALLEY, x), _pchip_eval(PTS_Z_DOOR_BOT, x) + 0.025),
        (0.24, _pchip_eval(PTS_Y_LOW_PEAK, x), _pchip_eval(PTS_Z_LOW_CREASE, x)),
        (0.44, _pchip_eval(PTS_Y_MID, x) - 0.002, 0.50 * (_pchip_eval(PTS_Z_LOW_CREASE, x) + 0.58)),
        (0.64, _pchip_eval(PTS_Y_MID, x), 0.70),
        (0.75, _pchip_eval(PTS_Y_UNDERCUT, x), _pchip_eval(PTS_Z_UNDERCUT, x)),
        (0.81, _pchip_eval(PTS_Y_TORNADO, x), _pchip_eval(PTS_Z_TORNADO, x)),
        (0.91, 0.5 * (_pchip_eval(PTS_Y_TORNADO, x) + _pchip_eval(PTS_Y_BELT, x)) + 0.002,
               0.5 * (_pchip_eval(PTS_Z_TORNADO, x) + _pchip_eval(PTS_Z_BELT, x)) + 0.002),
        (1.00, _pchip_eval(PTS_Y_BELT, x), _pchip_eval(PTS_Z_BELT, x)),
    ]
    if row_t <= 0.0:
        return Vector((x, anchors[0][1], anchors[0][2]))
    if row_t >= 1.0:
        return Vector((x, anchors[-1][1], anchors[-1][2]))
    for i in range(len(anchors) - 1):
        t0, y0, z0 = anchors[i]
        t1, y1, z1 = anchors[i + 1]
        if t0 <= row_t <= t1:
            u = (row_t - t0) / max(1e-9, t1 - t0)
            us = u if t0 in (0.14, 0.75, 0.81) else (u * u * (3.0 - 2.0 * u))
            return Vector((x, y0 + (y1 - y0) * us, z0 + (z1 - z0) * us))
    return Vector((x, anchors[-1][1], anchors[-1][2]))


def eval_hood_nose_edge(v_lat: float) -> Vector:
    """Shared smooth leading edge of Polo hood across Y=0..0.722 above grille & headlights."""
    # Y=0..(0.382 grille) -> sweeps smoothly along headlight top brow out to (1.724, 0.722, 0.748)
    if v_lat <= 0.52:
        u = v_lat / 0.52
        y = 0.378 * u
        x = 2.072 - 0.026 * (u ** 1.65)
        z = 0.703 + 0.002 * (u ** 1.2)
    else:
        u = (v_lat - 0.52) / 0.48
        y = 0.378 + (0.722 - 0.378) * u
        x = 2.046 + (1.724 - 2.046) * (u ** 1.32)
        z = 0.705 + (0.748 - 0.705) * (u ** 1.15)
    return Vector((x, y, z))


def eval_headlight_brow_pt(u_y: float) -> Vector:
    """Upper headlight boundary matching hood nose edge minus uniform ~3.5 mm shutline."""
    v_lat = 0.52 + 0.48 * u_y
    p = eval_hood_nose_edge(v_lat)
    return Vector((p.x - 0.003, p.y, p.z - 0.0038))


def eval_headlight_lower_pt(u_y: float) -> Vector:
    """Lower headlight boundary: straight chrome align -> subtle VW Polo lens wave -> smooth outer sweep."""
    # Inner bottom corner (2.048, 0.395, 0.614) -> mid dip -> outer corner (1.758, 0.744, 0.688) -> tip (1.726, 0.720, 0.744)
    if u_y <= 0.86:
        s = u_y / 0.86
        y = 0.395 + (0.744 - 0.395) * s
        x = 2.048 + (1.758 - 2.048) * (s ** 1.38)
        # Subtle Polo headlight lower dip near s=0.45..0.65, then smooth rise to corner
        dip = -0.006 * math.sin(math.pi * min(1.0, max(0.0, (s - 0.10) / 0.65))) if 0.10 <= s <= 0.75 else 0.0
        rise = 0.074 * (max(0.0, (s - 0.50) / 0.50) ** 1.65)
        z = 0.614 + dip + rise
    else:
        s = (u_y - 0.86) / 0.14
        p0 = Vector((1.758, 0.744, 0.688))
        p1 = Vector((1.726, 0.720, 0.744))
        return p0.lerp(p1, s)
    return Vector((x, y, z))


def eval_front_bumper_surf_x(y: float, z: float) -> float:
    """Continuous outer X envelope of front bumper across Y=0..0.758, Z=0.20..0.69."""
    t_y = min(1.0, max(0.0, y / 0.758))
    # Smooth wrap-back profile matching nose at Y=0 (x=2.094 at z=0.52) and FENDER_BUMPER_SEAM at y=0.758
    x_center_z = 2.096 - 0.022 * ((max(0.0, 0.54 - z) / 0.34) ** 1.7) - 0.044 * ((max(0.0, z - 0.54) / 0.16) ** 1.3)
    x_wrap = x_center_z - 0.155 * (t_y ** 2.05) - 0.175 * (max(0.0, t_y - 0.74) / 0.26) ** 1.55
    return x_wrap


def _arch_xy(x_axle: float, deg: float, r: float) -> tuple[float, float]:
    rad = math.radians(deg)
    return x_axle + r * math.cos(rad), TARGET_TIRE_RADIUS + r * math.sin(rad)


def _rear_door_seam_x(z: float) -> float:
    """C1-continuous monotonic rear door trailing shutline around rear wheel arch up to C-pillar."""
    if z <= 0.560:
        dz = max(-0.07, z - TARGET_TIRE_RADIUS)
        r_seam = 0.416
        dx = math.sqrt(max(0.01, r_seam * r_seam - dz * dz))
        return AXLE_REAR_X + dx
    elif z <= 1.030:
        t = (z - 0.560) / (1.030 - 0.560)
        ts = t * t * (3.0 - 2.0 * t)
        return -0.950 - 0.080 * ts
    else:
        t = min(1.0, (z - 1.030) / (1.160 - 1.030))
        ts = t * t * (3.0 - 2.0 * t)
        return -1.030 - 0.145 * ts


def eval_rear_corner_surface(x: float, z: float) -> float:
    """Continuous outer Y width for rear quarter & rear bumper corner (eliminates 94 mm ear step!)."""
    t_x = min(1.0, max(0.0, (-1.45 - x) / 0.45))  # 0 at x=-1.45, 1 at x=-1.90
    y_mid = 0.858 - 0.046 * (t_x ** 1.35) - 0.068 * (max(0.0, t_x - 0.56) / 0.44) ** 1.65
    if z > 0.65:
        t_up = min(1.0, (z - 0.65) / 0.35)
        y_mid -= 0.056 * (t_up ** 1.35)
    elif z < 0.32:
        t_dn = min(1.0, (0.32 - z) / 0.12)
        y_mid -= 0.040 * (t_dn ** 1.4)
    return y_mid


def eval_tailgate_shutline_y(z: float) -> float:
    """Shared tailgate side shutline Y(z) between Vehicle_Body C-pillar and Panel_Tailgate."""
    if z <= 0.94:
        return 0.628
    elif z <= 1.03:
        t = (z - 0.94) / 0.09
        return 0.628 - 0.024 * (t * t * (3.0 - 2.0 * t))
    else:
        t = min(1.0, (z - 1.03) / 0.36)
        return 0.604 - 0.108 * t


def eval_tailgate_x(y: float, z: float) -> float:
    """Smooth tailgate outer X surface with crown & horizontal crease (no jagged step!)."""
    # Vertical profile at Y=0: lower edge z=0.618 -> crease z=0.785 -> belt z=0.936 -> glass base z=1.028
    pts_x = [
        (0.618, -1.908),
        (0.646, -1.922),
        (0.785, -1.894),
        (0.862, -1.882),
        (0.936, -1.852),
        (1.028, -1.792),
        (1.200, -1.640),
        (1.384, -1.474),
    ]
    x0 = _pchip_eval(pts_x, z)
    u = min(1.0, abs(y) / max(0.45, eval_tailgate_shutline_y(z)))
    # Smooth horizontal wrap-forward around outer corners
    return x0 + 0.068 * (u ** 2.05)


# ==============================================================================
# MESH BUILDER HELPERS
# ==============================================================================

def _create_panel_object(
    name: str,
    bm: bmesh.types.BMesh,
    col: bpy.types.Collection,
    mats: list[bpy.types.Material],
    root: bpy.types.Object,
    mirror_y: bool = True,
    subsurf_levels: int = 2,
    crease_edges: set[bmesh.types.BMEdge] | None = None,
    crease_val: float = 0.85,
) -> bpy.types.Object:
    if crease_edges:
        cl = bm.edges.layers.float.get("crease_edge") or bm.edges.layers.float.new("crease_edge")
        for e in crease_edges:
            if e.is_valid:
                e[cl] = max(e[cl], crease_val)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    for m in mats:
        obj.data.materials.append(m)
    _link_only(obj, col, parent=root)

    if mirror_y:
        mir = obj.modifiers.new(name="Mirror_Y", type="MIRROR")
        mir.use_axis = (False, True, False)
        mir.use_clip = True
        mir.merge_threshold = 1e-4

    if subsurf_levels > 0:
        sub = obj.modifiers.new(name="Subsurf", type="SUBSURF")
        sub.levels = subsurf_levels
        sub.render_levels = subsurf_levels
        sub.boundary_smooth = "PRESERVE_CORNERS"

    return obj


def _add_perimeter_hem_flange(
    bm: bmesh.types.BMesh,
    depth: float = 0.008,
    inset_y_zero_tol: float = 1e-3,
    keep_centerline_mirrored: bool = True,
    mat_index: int = 0,
    crease_lip: float = 0.88,
) -> None:
    bm.verts.ensure_lookup_table()
    bm.edges.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    boundary_edges = []
    for e in bm.edges:
        if len(e.link_faces) == 1:
            if keep_centerline_mirrored and abs(e.verts[0].co.y) < inset_y_zero_tol and abs(e.verts[1].co.y) < inset_y_zero_tol:
                continue
            boundary_edges.append(e)
    if not boundary_edges:
        return

    boundary_verts = list({v for e in boundary_edges for v in e.verts})
    v_normals = {}
    for v in boundary_verts:
        n = Vector((0.0, 0.0, 0.0))
        for f in v.link_faces:
            n += f.normal
        n = n.normalized() if n.length > 1e-6 else Vector((0.0, 1.0, 0.0))
        if keep_centerline_mirrored and abs(v.co.y) < inset_y_zero_tol:
            n.y = 0.0
            if n.length > 1e-6:
                n.normalize()
        v_normals[v] = n

    ext = bmesh.ops.extrude_edge_only(bm, edges=boundary_edges)
    new_verts = [ele for ele in ext["geom"] if isinstance(ele, bmesh.types.BMVert)]
    new_faces = [ele for ele in ext["geom"] if isinstance(ele, bmesh.types.BMFace)]

    for nv in new_verts:
        orig_v = next((e.other_vert(nv) for e in nv.link_edges if e.other_vert(nv) in v_normals), None)
        if orig_v is not None:
            nv.co = orig_v.co - v_normals[orig_v] * depth

    for f in new_faces:
        f.smooth = True
        f.material_index = mat_index

    cl = bm.edges.layers.float.get("crease_edge") or bm.edges.layers.float.new("crease_edge")
    for e in boundary_edges:
        if e.is_valid:
            e[cl] = max(e[cl], crease_lip)


def _mirror_bmesh_to_right_side(bm_left: bmesh.types.BMesh) -> bmesh.types.BMesh:
    bm_r = bm_left.copy()
    for v in bm_r.verts:
        v.co.y = -v.co.y
    bmesh.ops.reverse_faces(bm_r, faces=bm_r.faces)
    bmesh.ops.recalc_face_normals(bm_r, faces=bm_r.faces)
    return bm_r


def _add_box_strip(
    bm: bmesh.types.BMesh,
    profiles: list[list[tuple[float, float, float]]],
    mat_idx: int = 0,
    cap_start: bool = True,
    cap_end: bool = True,
    smooth: bool = True,
) -> None:
    rings = [[bm.verts.new(Vector(p)) for p in prof] for prof in profiles]
    n_p = len(profiles[0])
    for i in range(len(rings) - 1):
        for j in range(n_p):
            jn = (j + 1) % n_p
            f = bm.faces.new((rings[i][j], rings[i + 1][j], rings[i + 1][jn], rings[i][jn]))
            f.smooth = smooth
            f.material_index = mat_idx
    if cap_start:
        f = bm.faces.new(tuple(reversed(rings[0])))
        f.smooth = smooth
        f.material_index = mat_idx
    if cap_end:
        f = bm.faces.new(tuple(rings[-1]))
        f.smooth = smooth
        f.material_index = mat_idx


# ==============================================================================
# 1. REFINED UNIBODY CHASSIS (VEHICLE_BODY)
#    - Body-painted A-pillar + continuous roof cantrail + rear quarter flush to bumper!
#    - Recessed headlight & taillight pockets (no floating blocks, no black gaps!)
# ==============================================================================

def _build_unibody_chassis_r1(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> bpy.types.Object:
    bm = bmesh.new()
    grid: list[list[bmesh.types.BMVert | None]] = []

    def col10(pts: list[tuple[float, float, float]], skip_r0: bool = False) -> list[bmesh.types.BMVert | None]:
        # 10 rows: r0=center floor, r1=well inner, r2=arch/sill lip, r3=lower flare, r4=mid quarter,
        #          r5=tornado/jamb-lower, r6=belt/a-pillar lower, r7=rail/window edge, r8=roof outer crown, r9=roof center
        return [None if (skip_r0 and i == 0) else bm.verts.new(Vector(p)) for i, p in enumerate(pts)]

    # c0..c2: Front recessed core cleanly inside bumper (-45 mm) & hood (-32 mm)
    grid.append(col10([
        (1.940, 0.000, 0.192), (1.940, 0.250, 0.196), (1.970, 0.340, 0.215),
        (1.985, 0.370, 0.340), (1.995, 0.370, 0.480), (1.995, 0.370, 0.595),
        (1.985, 0.345, 0.672), (1.940, 0.210, 0.686), (1.900, 0.100, 0.698), (1.880, 0.000, 0.706),
    ]))
    grid.append(col10([
        (1.850, 0.000, 0.186), (1.850, 0.400, 0.190), (1.870, 0.540, 0.210),
        (1.885, 0.600, 0.330), (1.900, 0.625, 0.480), (1.900, 0.625, 0.590),
        (1.865, 0.605, 0.676), (1.835, 0.390, 0.712), (1.810, 0.200, 0.728), (1.790, 0.000, 0.738),
    ]))
    grid.append(col10([
        (1.740, 0.000, 0.176), (1.740, 0.460, 0.180), (1.740, 0.675, 0.200),
        (1.750, 0.710, 0.340), (1.755, 0.725, 0.490), (1.745, 0.710, 0.600),
        (1.718, 0.685, 0.692), (1.705, 0.440, 0.746), (1.702, 0.220, 0.760), (1.700, 0.000, 0.768),
    ]))

    # c3..c10: Front Wheel Well + Recessed Hood/Fender jamb ledges (-22 mm under hood & fender!)
    front_bay_meta = [
        (-16.0, 0.830, 0.835, 1.655, 0.755, 0.725, 0.708, 0.745, 0.770),
        ( 12.0, 0.832, 0.836, 1.555, 0.768, 0.735, 0.714, 0.768, 0.790),
        ( 43.0, 0.835, 0.838, 1.435, 0.778, 0.750, 0.720, 0.795, 0.818),
        ( 74.0, 0.838, 0.840, 1.315, 0.785, 0.765, 0.724, 0.822, 0.845),
        (106.0, 0.838, 0.840, 1.185, 0.788, 0.778, 0.726, 0.848, 0.870),
        (137.0, 0.835, 0.838, 1.065, 0.786, 0.786, 0.724, 0.874, 0.895),
        (168.0, 0.832, 0.836, 0.955, 0.782, 0.792, 0.720, 0.896, 0.916),
        (196.0, 0.828, 0.832, 0.865, 0.776, 0.796, 0.715, 0.892, 0.902),
    ]
    for idx, (deg, y_lip, y_fl, x_top, y_sh, z_sh, y_hd, z_hd, z_ct) in enumerate(front_bay_meta):
        ax, az = _arch_xy(AXLE_FRONT_X, deg, ARCH_RADIUS)
        wx_in, wz_in = _arch_xy(AXLE_FRONT_X, deg, 0.405)
        fx, fz = _arch_xy(AXLE_FRONT_X, deg, FLARE_RADIUS)
        fz = min(fz, z_sh - 0.05)
        if idx == 0:
            fx, fz = AXLE_FRONT_X + 0.428, 0.280
        elif idx == 7:
            fx, fz = AXLE_FRONT_X - 0.428, 0.280
        z_flr = 0.172 if idx == 0 else 0.153
        y_r7 = 0.420 if idx < 7 else 0.650
        y_r8 = 0.210 if idx < 7 else 0.325
        z_r7 = z_hd + (0.010 if idx < 7 else 0.022)
        grid.append(col10([
            (ax, 0.000, z_flr),
            (wx_in if idx not in (0, 7) else ax, 0.538, az if idx in (0, 7) else wz_in),
            (ax, y_lip, az),
            (fx, y_fl - 0.015, fz),
            (0.5 * (fx + x_top), y_sh - 0.018, max(fz + 0.04, z_sh - 0.04)),
            (x_top, y_sh - 0.018, z_sh),
            (x_top, y_hd - 0.018, z_hd),
            (x_top, y_r7, z_r7),
            (x_top, y_r8, 0.5 * (z_r7 + z_ct)),
            (x_top, 0.000, z_ct),
        ], skip_r0=(0 < idx < 7)))

    # c11..c16: Cabin Sill, Door Jamb Backing (-14 mm), Painted A-Pillar (multiple stations!), Roof Cantrail + Crown
    cabin_x = [
        # (name, x, y_rail, z_rail, z_roof, is_a_pillar)
        ("c11_apillar_low", 0.680, 0.678, 1.116, 1.072, True),
        ("c12_apillar_mid", 0.480, 0.628, 1.278, 1.244, True),
        ("c13_ws_top",      0.260, 0.586, 1.422, 1.440, False),
        ("c14_b_pillar",   -0.158, 0.586, 1.442, 1.466, False),
        ("c15_roof_peak",  -0.480, 0.588, 1.446, 1.471, False),
        ("c16_rdoor_tr",   -0.840, 0.586, 1.436, 1.464, False),
    ]
    for _, cx, y_rail, z_rail, z_roof, is_ap in cabin_x:
        p_low = eval_side_pt(cx, 0.24)
        p_mid = eval_side_pt(cx, 0.62)
        p_trn = eval_side_pt(cx, 0.81)
        p_blt = eval_side_pt(cx, 1.00)
        if is_ap:
            # A-pillar outer painted corner (r7) wraps cleanly from windshield edge (r6) to roof/cowl;
            # r6, r8, r9 stay strictly recessed (-45 mm in Z, -35 mm in X) BELOW Glass_Windshield!
            ws_y = 0.540 if cx > 0.60 else 0.488
            ws_z = z_rail - 0.062
            z_ws_center = z_roof - 0.062
            x_ws = cx - 0.038
            grid.append(col10([
                (cx, 0.000, 0.153),
                (cx, 0.555, 0.153),
                (cx, _pchip_eval(PTS_Y_SILL, cx), _pchip_eval(PTS_Z_SILL, cx)),
                (cx, p_low.y - 0.015, p_low.z - 0.048),
                (cx, p_mid.y - 0.016, p_mid.z - 0.080),
                (cx, p_trn.y - 0.032, p_trn.z),
                (x_ws, ws_y, ws_z),              # r6: deeply recessed windshield glass flange seat (jamb)
                (cx, y_rail, z_rail),            # r7: exposed painted A-pillar outer corner!
                (x_ws, ws_y * 0.5, z_ws_center), # r8: recessed under windshield
                (x_ws, 0.000, z_ws_center),      # r9: recessed under windshield center
            ]))
        else:
            # Roof cantrail & door jamb channel: r6 tucked -16 mm under door frame; r7 outer painted roof rail!
            y_crown = y_rail * 0.66
            z_crown = z_roof * 0.70 + z_rail * 0.30 + 0.006
            row = col10([
                (cx, 0.000, 0.153),
                (cx, 0.555, 0.153),
                (cx, _pchip_eval(PTS_Y_SILL, cx), _pchip_eval(PTS_Z_SILL, cx)),
                (cx, p_low.y - 0.015, p_low.z - 0.048),
                (cx, p_mid.y - 0.016, p_mid.z - 0.080),
                (cx, p_trn.y - 0.058, p_trn.z),
                (cx, y_rail - 0.046, z_rail - 0.014),  # r6: recessed door upper frame channel clear of side glass!
                (cx, y_rail, z_rail),                   # r7: exposed painted roof rail edge
                (cx, y_crown, z_crown),                 # r8: smooth intermediate roof crown loop
                (cx, 0.000, z_roof),                    # r9: roof center ridge
            ])
            grid.append(row)

    # c17..c24: Rear Wheel Well + Exposed C-pillar + Continuous Flush Rear Quarter!
    # Notice: c17 starts AFTER rear door trailing shutline (_rear_door_seam_x(z) - HALF_GAP)
    # so there is ZERO recessed -18 mm step on the visible skin!
    rear_bay_meta = [
        # (deg, y_lip, x_top, x_rl, y_rl, z_rl, x_ct, z_ct, is_rear_glass)
        (-15.0, 0.858, -1.035, -1.045, 0.580, 1.426, -1.045, 1.454, False),
        ( 12.0, 0.862, -1.095, -1.105, 0.576, 1.422, -1.105, 1.448, False),
        ( 43.0, 0.866, -1.160, -1.175, 0.568, 1.414, -1.175, 1.440, False),
        ( 74.0, 0.868, -1.250, -1.255, 0.558, 1.406, -1.255, 1.434, False),
        (106.0, 0.866, -1.365, -1.355, 0.542, 1.394, -1.355, 1.424, False),
        (137.0, 0.858, -1.495, -1.445, 0.520, 1.384, -1.405, 1.375, True),
        (168.0, 0.844, -1.615, -1.575, 0.566, 1.225, -1.505, 1.195, True),
        (196.0, 0.822, -1.715, -1.710, 0.610, 1.042, -1.665, 1.010, True),
    ]
    for idx, (deg, y_lip, x_top, x_rl, y_rl, z_rl, x_ct, z_ct, is_rg) in enumerate(rear_bay_meta):
        ax, az = _arch_xy(AXLE_REAR_X, deg, ARCH_RADIUS)
        wx_in, wz_in = _arch_xy(AXLE_REAR_X, deg, 0.405)
        fx, fz = _arch_xy(AXLE_REAR_X, deg, FLARE_RADIUS)
        p_trn = eval_side_pt(x_top, 0.81)
        p_blt = eval_side_pt(x_top, 1.00)
        fz = min(fz, p_trn.z - 0.05)
        if idx == 0:
            fx, fz = AXLE_REAR_X + 0.415, 0.295
        elif idx == 7:
            fx, fz = AXLE_REAR_X - 0.422, 0.305
        # Smooth continuous outer Y matching eval_rear_corner_surface seamlessly!
        y_fl = eval_rear_corner_surface(fx, fz) if idx >= 5 else (0.866 if idx <= 3 else 0.862)
        y_sh = eval_rear_corner_surface(0.5 * (fx + x_top), p_trn.z - 0.04) if idx >= 5 else (p_trn.y - 0.005)
        y_tr = eval_rear_corner_surface(x_top, p_trn.z) if idx >= 5 else p_trn.y
        y_bl = eval_rear_corner_surface(x_top, p_blt.z) if idx >= 5 else p_blt.y
        if idx == 0:
            # Tuck leading arch-front edge gently behind rear door seam & jamb inboard behind rear window!
            x_sh_pt = min(0.5 * (fx + x_top), _rear_door_seam_x(p_trn.z - 0.03) - HALF_GAP)
            x_tr_pt = min(x_top, _rear_door_seam_x(p_trn.z) - HALF_GAP)
            x_bl_pt = min(x_top, _rear_door_seam_x(p_blt.z) - HALF_GAP)
            y_tr -= 0.022
            y_bl -= 0.056
            y_rl -= 0.038
        elif idx == 1:
            x_sh_pt = 0.5 * (fx + x_top)
            x_tr_pt = x_top
            x_bl_pt = x_top
            y_bl -= 0.028
            y_rl -= 0.024
        elif idx == 2:
            x_sh_pt = 0.5 * (fx + x_top)
            x_tr_pt = x_top
            x_bl_pt = x_top
            y_bl -= 0.024
            y_rl -= 0.018
        else:
            x_sh_pt = 0.5 * (fx + x_top)
            x_tr_pt = x_top
            x_bl_pt = x_top - (0.012 if idx >= 6 else 0.0)
        y_crown = y_rl * 0.66
        z_crown = z_ct * 0.70 + z_rl * 0.30 + (0.006 if not is_rg else 0.0)
        z_flr = 0.153 if idx == 0 else 0.186
        grid.append(col10([
            (ax, 0.000, z_flr),
            (wx_in if idx not in (0, 7) else ax, 0.530, az if idx in (0, 7) else wz_in),
            (ax, y_lip, az),
            (fx, y_fl, fz),
            (x_sh_pt, y_sh, p_trn.z - 0.035),
            (x_tr_pt, y_tr, p_trn.z),
            (x_bl_pt, y_bl, p_blt.z),
            (x_rl, y_rl, z_rl),
            (x_rl * 0.35 + x_ct * 0.65, y_crown, z_crown),
            (x_ct, 0.000, z_ct),
        ], skip_r0=(0 < idx < 7)))

    # c25: Rear Quarter outer cheek ABOVE bumper (z >= 0.630) & recessed core BELOW bumper (r=2..3)!
    grid.append(col10([
        (-1.710, 0.000, 0.212),
        (-1.720, 0.450, 0.218),
        (-1.730, 0.670, 0.236),
        (-1.750, eval_rear_corner_surface(-1.750, 0.420) - 0.032, 0.420),
        (-1.790, eval_rear_corner_surface(-1.790, 0.590) - 0.015, 0.590),
        (-1.820, eval_rear_corner_surface(-1.820, 0.630), 0.630),  # matches bumper outer top corner flush!
        (-1.805, 0.752, 0.785),                                    # painted corner right under outer taillight!
        (-1.762, 0.738, 0.892),                                    # pocket black seam kept <=0.902 under taillight!
        (-1.740, 0.618 + HALF_GAP, 0.968),
        (-1.720, 0.000, 0.980),
    ]))
    # c26: Taillight outer pocket & tailgate shutline edge
    grid.append(col10([
        (-1.740, 0.000, 0.220),
        (-1.750, 0.400, 0.226),
        (-1.760, 0.560, 0.246),
        (-1.765, 0.610, 0.370),
        (-1.815, 0.628, 0.590),
        (-1.855, 0.630 + HALF_GAP, 0.628),  # flush tailgate/bumper corner seam!
        (-1.822, 0.630 + HALF_GAP, 0.785),  # painted cheek directly beneath inner edge of outer taillight!
        (-1.750, 0.618 + HALF_GAP, 0.892),  # recessed taillight pocket top tucked below outer lens!
        (-1.740, 0.612 + HALF_GAP, 0.965),  # painted C-pillar shoulder beside tailgate above taillight!
        (-1.735, 0.000, 0.915),
    ]))
    # c27: Deeply recessed inner rear crash bulkhead (`Y = 0`)
    grid.append(col10([
        (-1.760, 0.000, 0.225), (-1.770, 0.000, 0.248), (-1.780, 0.000, 0.340),
        (-1.790, 0.000, 0.435), (-1.795, 0.000, 0.500), (-1.790, 0.000, 0.590),
        (-1.780, 0.000, 0.650), (-1.755, 0.000, 0.785), (-1.750, 0.000, 0.840), (-1.750, 0.000, 0.880),
    ]))

    n_c = len(grid)
    n_r = 10
    f_start, f_end = 3, 10
    r_start, r_end = 17, 24

    def in_arch(c: int) -> bool:
        return (f_start <= c < f_end) or (r_start <= c < r_end)

    def add_q(v0, v1, v2, v3, mat_idx: int) -> bmesh.types.BMFace:
        f = bm.faces.new((v0, v1, v2, v3))
        f.smooth = True
        f.material_index = mat_idx
        return f

    for c in range(n_c - 1):
        for r in range(2, n_r - 1):
            is_exposed_paint = (
                (r == 7 and 13 <= c <= 24)                        # Roof outer rail + C-pillar outer face (incl c24->c25!)
                or (r == 6 and 10 <= c <= 12)                     # A-pillar outer painted face ONLY!
                or (r in (8, 9) and 13 <= c <= 21)                # Roof top panel (crown + center)
                or (17 <= c <= 24 and 2 <= r <= 6)                # Exposed Rear Quarter + arch flare (c24->c25 painted!)
                or (c == 25 and r in (4, 5, 7))                   # Exposed painted rear corner & above/below taillight!
                or (c == 24 and r == 4)                            # Keep lower corner transition painted inside shutline!
                or (10 <= c <= 16 and r == 2)                     # Rocker sill exterior bottom flange
            )
            add_q(grid[c][r], grid[c + 1][r], grid[c + 1][r + 1], grid[c][r + 1], 0 if is_exposed_paint else 1)

    for c in range(n_c - 1):
        if not in_arch(c):
            add_q(grid[c][0], grid[c + 1][0], grid[c + 1][1], grid[c][1], 1)
            add_q(grid[c][1], grid[c + 1][1], grid[c + 1][2], grid[c][2], 1)

    # Cap front structural bulkhead (c=0) cleanly -> closed watertight manifold
    v_cap_front = bm.verts.new(Vector((1.980, 0.000, 0.460)))
    for r in range(n_r - 1):
        f_cap = bm.faces.new((v_cap_front, grid[0][r + 1], grid[0][r]))
        f_cap.smooth = False
        f_cap.material_index = 1

    for ws, we in [(f_start, f_end), (r_start, r_end)]:
        add_q(grid[ws][0], grid[we][0], grid[we][1], grid[ws][1], 1)
        for c in range(ws, we):
            add_q(grid[c][1], grid[c + 1][1], grid[c + 1][2], grid[c][2], 1)
        add_q(grid[ws][1], grid[ws + 1][1], grid[we - 1][1], grid[we][1], 1)
        add_q(grid[ws + 1][1], grid[ws + 2][1], grid[we - 2][1], grid[we - 1][1], 1)
        add_q(grid[ws + 2][1], grid[ws + 3][1], grid[we - 3][1], grid[we - 2][1], 1)

    bm.verts.ensure_lookup_table()
    bm.edges.ensure_lookup_table()
    cl = bm.edges.layers.float.new("crease_edge")
    for c in range(n_c - 1):
        if 17 <= c <= 23:
            for rr, cw in [(2, 0.88), (3, 0.34), (5, 0.82)]:
                e = bm.edges.get((grid[c][rr], grid[c + 1][rr]))
                if e:
                    e[cl] = cw
        if in_arch(c):
            for rr in (1, 2):
                e = bm.edges.get((grid[c][rr], grid[c + 1][rr]))
                if e:
                    e[cl] = 0.90
        if 10 <= c <= 16:
            e = bm.edges.get((grid[c][2], grid[c + 1][2]))
            if e:
                e[cl] = 0.82
        if 13 <= c <= 21:
            e = bm.edges.get((grid[c][7], grid[c + 1][7]))
            if e:
                e[cl] = 0.70

    return _create_panel_object(
        "Vehicle_Body", bm, cols["BODY"], [mats["body_paint"], mats["jamb"]],
        root, mirror_y=True, subsurf_levels=2,
    )


# ==============================================================================
# 2. INDEPENDENT STAMPED PANELS (HOOD, FENDERS, 4 DOORS, FUEL FLAP, BUMPERS, TAILGATE)
# ==============================================================================

def _build_panel_hood_r1(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> bpy.types.Object:
    """Build smooth Class-A MY2025 Polo hood matching headlight brow & fender seam without ripples."""
    bm = bmesh.new()
    n_x = 9
    v_fracs = [0.00, 0.14, 0.26, 0.39, 0.52, 0.65, 0.77, 0.89, 1.00]

    vgrid: list[list[bmesh.types.BMVert]] = []
    for ix in range(n_x):
        t_lon = ix / (n_x - 1)
        row_v = []
        for iu, v in enumerate(v_fracs):
            p_seam = _interp_curve_3d(HOOD_FENDER_SEAM_ANCHORS, t_lon)
            p_seam.y -= HALF_GAP

            p_nose = eval_hood_nose_edge(v)
            p_cowl = Vector((0.865, 0.728 * v, 0.968 - 0.018 * (v ** 1.8)))

            base_pt = p_cowl.lerp(p_nose, t_lon ** 0.94)
            w_seam = v ** 2.4
            x = base_pt.x * (1.0 - w_seam) + p_seam.x * w_seam
            y = base_pt.y * (1.0 - w_seam) + p_seam.y * w_seam
            z_arch = base_pt.z * (1.0 - w_seam) + p_seam.z * w_seam

            # Smooth twin powerdome character ridges tapering gracefully at cowl & front edge
            t_mid = math.sin(math.pi * min(1.0, max(0.0, t_lon)))
            t_fade = 0.25 + 0.75 * t_mid
            z_crown = 0.009 * (1.0 - v * v) * (0.35 + 0.65 * t_mid)
            if iu == 2:
                z_crown -= 0.0012 * t_fade
            elif iu == 3:
                z_crown += 0.0042 * t_fade
            elif iu == 4:
                z_crown -= 0.0015 * t_fade

            # Smooth gentle VW medallion recess at front tip center without jagged center cusp
            if ix >= n_x - 2 and y < 0.068:
                u_n = 1.0 - min(1.0, y / 0.068)
                smooth_n = u_n * u_n * (3.0 - 2.0 * u_n)
                w_n = 1.0 if ix == n_x - 1 else 0.35
                x -= 0.008 * smooth_n * w_n
            if ix == n_x - 1:
                z_arch -= 0.0032 * (1.0 - v ** 3)
                x -= 0.0012 * (1.0 - v ** 3)

            row_v.append(bm.verts.new(Vector((x, y, z_arch + z_crown))))
        vgrid.append(row_v)

    for i in range(n_x - 1):
        for j in range(len(v_fracs) - 1):
            f = bm.faces.new((vgrid[i][j], vgrid[i][j + 1], vgrid[i + 1][j + 1], vgrid[i + 1][j]))
            f.smooth = True

    cl = bm.edges.layers.float.new("crease_edge")
    for i in range(1, n_x - 2):
        e = bm.edges.get((vgrid[i][3], vgrid[i + 1][3]))
        if e:
            e[cl] = 0.62

    _add_perimeter_hem_flange(bm, depth=0.008, mat_index=0, crease_lip=0.86)
    return _create_panel_object("Panel_Hood", bm, cols["BODY"], [mats["body_paint"]], root, mirror_y=True, subsurf_levels=2)


def _build_panel_fender_front_r1(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> bpy.types.Object:
    """Build smooth front fender with 9-row parity matching Panel_Door_FL and flush bumper/hood seams."""
    bm = bmesh.new()
    t_rows = [0.00, 0.14, 0.24, 0.44, 0.64, 0.75, 0.81, 0.91, 1.00]

    # Columns 0..6 around wheel arch (22 deg bumper seam -> 196 deg aft arch)
    # Every column has 9 vertices matching Door_FL topology cleanly without collapsed diagonal strips!
    arch_specs = [
        ( 22.0, 1.00),  # col 0: bumper/fender seam!
        ( 48.0, 0.84),
        ( 76.0, 0.68),
        (106.0, 0.52),
        (136.0, 0.36),
        (166.0, 0.20),
        (194.0, 0.08),
    ]
    vgrid: list[list[bmesh.types.BMVert]] = []
    for idx, (deg, u_hs) in enumerate(arch_specs):
        ax, az = _arch_xy(AXLE_FRONT_X, deg, ARCH_RADIUS)
        fx, fz = _arch_xy(AXLE_FRONT_X, deg, FLARE_RADIUS)
        if idx == 0:
            # Shared FENDER_BUMPER_SEAM_ANCHORS compensated for Subsurf hem pullback (~3.5-4.8 mm evaluated gap!)
            seam_off = Vector((0.0, 0.0, 0.0004))
            p_a = Vector((ax, 0.838, az)) + seam_off
            p_f = Vector(FENDER_BUMPER_SEAM_ANCHORS[0]) + seam_off
            p_1 = Vector(FENDER_BUMPER_SEAM_ANCHORS[1]) + seam_off
            p_2 = p_1.lerp(Vector(FENDER_BUMPER_SEAM_ANCHORS[2]), 0.48) + seam_off
            p_3 = Vector(FENDER_BUMPER_SEAM_ANCHORS[2]) + seam_off
            p_4 = p_3.lerp(Vector(FENDER_BUMPER_SEAM_ANCHORS[3]), 0.45) + seam_off
            p_5 = Vector(FENDER_BUMPER_SEAM_ANCHORS[3]) + seam_off
            p_6 = p_5.lerp(Vector((1.722, 0.722 + HALF_GAP, 0.748)), 0.48) + Vector((0.004, -0.002, -0.002))
            p_7 = Vector((1.720, 0.722 + HALF_GAP, 0.748))
            col_pts = [p_a, p_f, p_1, p_2, p_3, p_4, p_5, p_6, p_7]
        else:
            if idx == len(arch_specs) - 1:
                fx, fz = AXLE_FRONT_X - 0.422, 0.275
            p_hs = _interp_curve_3d(HOOD_FENDER_SEAM_ANCHORS, u_hs)
            p_hs.y += HALF_GAP
            # Smooth continuous fender skin between arch flare and upper hood seam
            x_trn = 0.48 * fx + 0.52 * p_hs.x
            p_trn = eval_side_pt(x_trn, 0.81)
            p_und = eval_side_pt(x_trn, 0.75)
            y_mid = _pchip_eval(PTS_Y_MID, fx)
            y_lip = y_mid - 0.009
            p_sh = p_trn.lerp(p_hs, 0.50) + Vector((0.0, 0.002, 0.002))
            p_mid_up = Vector((0.5 * (fx + x_trn), max(y_mid, p_und.y) + 0.004, 0.5 * (fz + p_und.z)))
            p_mid_lo = Vector((0.68 * fx + 0.32 * x_trn, y_mid + 0.002, 0.72 * fz + 0.28 * p_und.z))
            col_pts = [
                Vector((ax, y_lip, az)),
                Vector((fx, y_mid, fz)),
                p_mid_lo,
                p_mid_up,
                p_und,
                p_und.lerp(p_trn, 0.5),
                p_trn,
                p_sh,
                p_hs,
            ]
        vgrid.append([bm.verts.new(p) for p in col_pts])

    # Column 7 (transition behind arch) & Column 8 (exact 9-row door shutline matching Door_FL & mirror sail!)
    col7_pts = []
    col8_pts = []
    for it, tv in enumerate(t_rows):
        x_tr = 0.882 + tv * 0.004
        pt7 = eval_side_pt(x_tr, tv)
        if it == 8:
            pt7 = _interp_curve_3d(HOOD_FENDER_SEAM_ANCHORS, 0.015)
            pt7.y += HALF_GAP
        col7_pts.append(pt7)

        x_s = X_FENDER_DOOR_SEAM_BOT + tv * (X_FENDER_DOOR_SEAM_BELT - X_FENDER_DOOR_SEAM_BOT)
        pt8 = eval_side_pt(x_s + 0.0005, tv)
        if it == 8:
            pt8 = Vector((X_FENDER_DOOR_SEAM_BELT + 0.0005, 0.778, 0.946))
        col8_pts.append(pt8)
    vgrid.append([bm.verts.new(p) for p in col7_pts])
    vgrid.append([bm.verts.new(p) for p in col8_pts])

    for i in range(len(vgrid) - 1):
        for j in range(len(t_rows) - 1):
            f = bm.faces.new((vgrid[i][j], vgrid[i + 1][j], vgrid[i + 1][j + 1], vgrid[i][j + 1]))
            f.smooth = True

    cl = bm.edges.layers.float.new("crease_edge")
    for i in range(len(vgrid) - 1):
        for jr, cw in [(0, 0.88), (1, 0.78), (6, 0.84)]:
            e = bm.edges.get((vgrid[i][jr], vgrid[i + 1][jr]))
            if e:
                e[cl] = cw

    _add_perimeter_hem_flange(bm, depth=0.0085, keep_centerline_mirrored=False, mat_index=0, crease_lip=0.88)
    return _create_panel_object("Panel_Fender_Front", bm, cols["BODY"], [mats["body_paint"]], root, mirror_y=True, subsurf_levels=2)


def _build_side_door_left_r1(is_front: bool) -> bmesh.types.BMesh:
    """Build left-side (+Y) door panel with flush roof cantrail upper frame and straight B-pillar shutline."""
    bm = bmesh.new()
    t_rows = [0.00, 0.14, 0.24, 0.44, 0.64, 0.75, 0.81, 0.91, 1.00]
    if is_front:
        fx_vals = [0.00, 0.08, 0.22, 0.40, 0.58, 0.76, 0.90, 0.975, 1.00]
    else:
        fx_vals = [0.00, 0.025, 0.12, 0.28, 0.48, 0.68, 0.84, 0.95, 1.00]
    n_x = len(fx_vals)
    n_r = len(t_rows)

    vgrid: list[list[bmesh.types.BMVert]] = []
    for ix, fx in enumerate(fx_vals):
        col_v = []
        for it, tval in enumerate(t_rows):
            if is_front:
                x0 = X_FENDER_DOOR_SEAM_BOT + tval * (X_FENDER_DOOR_SEAM_BELT - X_FENDER_DOOR_SEAM_BOT) - HALF_GAP
                x1 = X_B_PILLAR_SEAM_BOT + tval * (X_B_PILLAR_SEAM_BELT - X_B_PILLAR_SEAM_BOT) + HALF_GAP
                x = x0 + fx * (x1 - x0)
                pt = eval_side_pt(x, tval)
                if it == n_r - 1 and ix == 0:
                    pt = Vector((X_FENDER_DOOR_SEAM_BELT - HALF_GAP, 0.778, 0.946))
            else:
                x0 = X_B_PILLAR_SEAM_BOT + tval * (X_B_PILLAR_SEAM_BELT - X_B_PILLAR_SEAM_BOT) - HALF_GAP
                z_approx = _pchip_eval(PTS_Z_DOOR_BOT, -0.88) + tval * (_pchip_eval(PTS_Z_BELT, -0.92) - _pchip_eval(PTS_Z_DOOR_BOT, -0.88))
                x1 = _rear_door_seam_x(z_approx) + HALF_GAP
                x = x0 + fx * (x1 - x0)
                pt = eval_side_pt(x, tval)
                if ix == n_x - 1:
                    pt = eval_side_pt(_rear_door_seam_x(pt.z) + HALF_GAP, tval)
            col_v.append(bm.verts.new(pt))
        vgrid.append(col_v)

    for i in range(n_x - 1):
        for j in range(n_r - 1):
            f = bm.faces.new((vgrid[i][j], vgrid[i + 1][j], vgrid[i + 1][j + 1], vgrid[i][j + 1]))
            f.smooth = True

    # R1-03 / R1-04: Flush Door Upper Window Frame seated cleanly inside roof cantrail + straight B-pillar!
    if is_front:
        outer_pts = [
            tuple(vgrid[0][-1].co),
            (0.652, 0.692, 1.142),
            (0.452, 0.634, 1.300),
            (0.258, 0.586, 1.421),
            (0.055, 0.586, 1.440),
            (-0.085, 0.586, 1.441),
            (-0.1562, 0.586, 1.441),
            (-0.1562, 0.592, 1.402),
            (-0.1562, 0.706, 1.208),
            (-0.1562, 0.782, 1.005),
            tuple(vgrid[-1][-1].co),
        ]
        inner_pts = [
            tuple(vgrid[1][-1].co),
            (0.625, 0.700, 1.116),
            (0.435, 0.645, 1.272),
            (0.252, 0.598, 1.396),
            (0.055, 0.598, 1.414),
            (-0.085, 0.598, 1.416),
            (-0.118, 0.598, 1.416),
            (-0.118, 0.610, 1.385),
            (-0.118, 0.708, 1.208),
            (-0.118, 0.780, 1.005),
            tuple(vgrid[-2][-1].co),
        ]
    else:
        outer_pts = [
            tuple(vgrid[0][-1].co),
            (-0.1598, 0.782, 1.005),
            (-0.1598, 0.706, 1.208),
            (-0.1598, 0.592, 1.402),
            (-0.1598, 0.586, 1.441),
            (-0.235, 0.586, 1.442),
            (-0.500, 0.587, 1.445),
            (-0.880, 0.585, 1.435),
            (-1.080, 0.592, 1.419),
            (-1.170, 0.668, 1.250),
            (-1.148, 0.732, 1.148),
            (-1.090, 0.752, 1.088),
            tuple(vgrid[-1][-1].co),
        ]
        inner_pts = [
            tuple(vgrid[1][-1].co),
            (-0.198, 0.780, 1.005),
            (-0.198, 0.708, 1.208),
            (-0.198, 0.610, 1.385),
            (-0.198, 0.598, 1.418),
            (-0.245, 0.598, 1.420),
            (-0.500, 0.598, 1.422),
            (-0.875, 0.596, 1.412),
            (-1.055, 0.606, 1.394),
            (-1.135, 0.678, 1.236),
            (-1.116, 0.736, 1.145),
            (-1.064, 0.756, 1.086),
            tuple(vgrid[-2][-1].co),
        ]

    v_o = [vgrid[0][-1]] + [bm.verts.new(Vector(p)) for p in outer_pts[1:-1]] + [vgrid[-1][-1]]
    v_i = [vgrid[1][-1]] + [bm.verts.new(Vector(p)) for p in inner_pts[1:-1]] + [vgrid[-2][-1]]
    for k in range(len(v_o) - 1):
        f = bm.faces.new((v_o[k], v_o[k + 1], v_i[k + 1], v_i[k]))
        f.smooth = True

    cl = bm.edges.layers.float.new("crease_edge")
    for i in range(n_x - 1):
        for jr, cw in [(2, 0.76), (5, 0.62), (6, 0.86), (8, 0.72)]:
            e = bm.edges.get((vgrid[i][jr], vgrid[i + 1][jr]))
            if e:
                e[cl] = cw

    _add_perimeter_hem_flange(bm, depth=0.0075, keep_centerline_mirrored=False, mat_index=0, crease_lip=0.86)
    return bm


def _build_four_doors_r1(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> dict[str, bpy.types.Object]:
    doors = {}
    bm_fl = _build_side_door_left_r1(is_front=True)
    bm_fr = _mirror_bmesh_to_right_side(bm_fl)
    bm_rl = _build_side_door_left_r1(is_front=False)
    bm_rr = _mirror_bmesh_to_right_side(bm_rl)

    for dname, dbm in [
        ("Panel_Door_FL", bm_fl), ("Panel_Door_FR", bm_fr),
        ("Panel_Door_RL", bm_rl), ("Panel_Door_RR", bm_rr),
    ]:
        doors[dname] = _create_panel_object(dname, dbm, cols["BODY"], [mats["body_paint"]], root, mirror_y=False, subsurf_levels=2)
    return doors


def _build_fuel_flap_right_r1(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> bpy.types.Object:
    """Build flush rounded-trapezoid fuel filler door conformed to refined right rear quarter."""
    bm = bmesh.new()
    xs = [-1.495, -1.435, -1.375, -1.320]
    ts = [0.76, 0.81, 0.86, 0.90]
    vgrid = []
    for ix, x in enumerate(xs):
        row = []
        for it, tval in enumerate(ts):
            pt = eval_side_pt(x, tval)
            pt.y = -pt.y - 0.0018
            if ix == 3 and it == 3:
                pt.x -= 0.024
            row.append(bm.verts.new(pt))
        vgrid.append(row)
    for i in range(3):
        for j in range(3):
            f = bm.faces.new((vgrid[i][j], vgrid[i][j + 1], vgrid[i + 1][j + 1], vgrid[i + 1][j]))
            f.smooth = True
    _add_perimeter_hem_flange(bm, depth=0.004, keep_centerline_mirrored=False, mat_index=0, crease_lip=0.88)
    return _create_panel_object("Panel_Fuel_Flap_R", bm, cols["BODY"], [mats["body_paint"]], root, mirror_y=False, subsurf_levels=1)


def _build_panel_bumper_front_r1(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> bpy.types.Object:
    """Build MY2025 Polo front bumper with recessed headlight pockets, crisp trapezoidal intake mouth, and flush fender seam."""
    bm = bmesh.new()
    # Clean lateral stations with tight support columns at intake outer border (0.680, 0.705, 0.732)
    y_vals = [0.000, 0.145, 0.285, 0.390, 0.510, 0.630, 0.685, 0.715, 0.742]
    vgrid: list[list[bmesh.types.BMVert]] = []
    for iy, y in enumerate(y_vals):
        t_y = y / 0.758
        x_lo = eval_front_bumper_surf_x(y, 0.220)
        x_mid = eval_front_bumper_surf_x(y, 0.450)
        x_up = eval_front_bumper_surf_x(y, 0.590)

        # Crisp trapezoidal mouth recess inside y <= 0.685, closing cleanly at y >= 0.715
        recess_lo = 0.040 if y <= 0.686 else 0.000
        z_bot_lip = 0.222 + 0.018 * (t_y ** 2.0)
        z_top_lip = 0.448 - 0.024 * (t_y ** 1.85)

        if y < 0.395:
            z_hl_seat = 0.610
            x_hl_seat = eval_front_bumper_surf_x(y, 0.610)
            recess_hl = 0.022
        else:
            u_hl = min(0.86, max(0.0, (y - 0.395) / (0.744 - 0.395) * 0.86))
            p_hl = eval_headlight_lower_pt(u_hl)
            z_hl_seat = p_hl.z - 0.0030
            x_hl_seat = p_hl.x
            recess_hl = 0.026

        p0 = Vector((x_lo - 0.055, min(y, 0.71), 0.194))
        p1 = Vector((x_lo - 0.012, y * 0.97, 0.202 + 0.012 * (t_y ** 2)))
        p2 = Vector((x_lo, y * 0.985, z_bot_lip))
        p3 = Vector((x_lo - recess_lo, y * 0.985, z_bot_lip + (0.006 if recess_lo > 0 else 0.022)))
        p4 = Vector((x_mid - recess_lo, y * 0.990, z_top_lip - (0.008 if recess_lo > 0 else 0.024)))
        p5 = Vector((x_mid, y * 0.995, z_top_lip))
        p6 = Vector((x_up - 0.004, y, 0.528 - 0.012 * (t_y ** 1.8)))
        p7 = Vector((x_hl_seat, y, z_hl_seat))
        p8 = Vector((x_hl_seat - recess_hl, y * 0.985, z_hl_seat + 0.006))
        vgrid.append([bm.verts.new(p) for p in (p0, p1, p2, p3, p4, p5, p6, p7, p8)])

    ax0, az0 = _arch_xy(AXLE_FRONT_X, -18.0, FLARE_RADIUS)
    ax1, az1 = _arch_xy(AXLE_FRONT_X, +2.0, FLARE_RADIUS)
    s0 = Vector(FENDER_BUMPER_SEAM_ANCHORS[0])
    s1 = Vector(FENDER_BUMPER_SEAM_ANCHORS[1])
    s2 = Vector(FENDER_BUMPER_SEAM_ANCHORS[2])
    s3 = Vector(FENDER_BUMPER_SEAM_ANCHORS[3])
    col_wrap = [
        Vector((ax0 + 0.050, 0.790, 0.195)),
        Vector((ax0 + 0.042, 0.830, 0.208)),
        Vector((ax0 + 0.032, 0.838, 0.236)),
        Vector((ax0 + 0.030, 0.840, 0.275)),
        Vector((ax1 + 0.032, 0.842, 0.405)),
        Vector((ax1 + 0.030, 0.840, 0.445)),
        Vector((1.734, 0.804, 0.545)),
        Vector((1.766, 0.760, 0.664)),
        Vector((1.748, 0.738, 0.684)),
    ]
    col_seam = [
        Vector((ax0, 0.838, 0.198)),
        Vector((ax0, 0.845, 0.214)),
        Vector((ax0 + 0.004, 0.848, 0.248)),
        Vector((ax1, 0.850, 0.340)),
        Vector((s0.x, s0.y, s0.z - HALF_GAP)),
        Vector((s1.x, s1.y, s1.z - HALF_GAP)),
        Vector((s2.x, s2.y, s2.z - HALF_GAP)),
        Vector((s3.x, s3.y, s3.z - HALF_GAP)),
        Vector((s3.x - 0.022, s3.y - 0.016, s3.z - 0.006)),
    ]
    vgrid.append([bm.verts.new(p) for p in col_wrap])
    vgrid.append([bm.verts.new(p) for p in col_seam])

    for i in range(len(vgrid) - 1):
        for j in range(len(vgrid[0]) - 1):
            f = bm.faces.new((vgrid[i][j], vgrid[i + 1][j], vgrid[i + 1][j + 1], vgrid[i][j + 1]))
            f.smooth = True
            f.material_index = 1 if ((j == 3 and i < 6) or (j == 0)) else 0

    cl = bm.edges.layers.float.new("crease_edge")
    for i in range(len(vgrid) - 1):
        for jr, cw in [(1, 0.82), (2, 0.92), (3, 0.90), (4, 0.90), (5, 0.92), (7, 0.88)]:
            e = bm.edges.get((vgrid[i][jr], vgrid[i + 1][jr]))
            if e:
                e[cl] = cw
    for j in range(2, 6):
        e = bm.edges.get((vgrid[6][j], vgrid[6][j + 1]))
        if e:
            e[cl] = 0.90

    _add_perimeter_hem_flange(bm, depth=0.008, keep_centerline_mirrored=True, mat_index=0, crease_lip=0.84)
    return _create_panel_object(
        "Panel_Bumper_Front", bm, cols["BODY"], [mats["body_paint"], mats["dark"]],
        root, mirror_y=True, subsurf_levels=2,
    )


def _build_panel_tailgate_r1(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> bpy.types.Object:
    """Build smooth Polo tailgate with continuous shutlines, recessed taillight pockets, and integrated spoiler."""
    bm = bmesh.new()
    y_fracs = [0.00, 0.22, 0.42, 0.62, 0.71, 0.86, 1.00]
    z_rows = [0.618, 0.646, 0.785, 0.858, 0.930, 1.028]

    vgrid = []
    for iy, u in enumerate(y_fracs):
        col_v = []
        for ir, z0 in enumerate(z_rows):
            w_max = eval_tailgate_shutline_y(z0) - HALF_GAP
            y = w_max * u
            z = z0 + (0.012 * (u ** 1.6) if ir == 0 else 0.008 * (u ** 1.8) if ir == 1 else 0.0)
            x = eval_tailgate_x(y, z)
            if ir == 0:
                x -= 0.010 * (1.0 - u ** 2)
            # Gradual smooth pocket transition for inner taillight (iy=3..6 -> zero S-kink in raking light!)
            if ir in (3, 4):
                if iy == 3:
                    x += 0.004
                elif iy == 4:
                    x += 0.011
                elif iy >= 5:
                    x += 0.017
            elif ir == 2:
                if iy == 4:
                    x += 0.005
                elif iy >= 5:
                    x += 0.013
            col_v.append(bm.verts.new(Vector((x, y, z))))
        vgrid.append(col_v)

    for i in range(len(y_fracs) - 1):
        for j in range(len(z_rows) - 1):
            f = bm.faces.new((vgrid[i][j], vgrid[i + 1][j], vgrid[i + 1][j + 1], vgrid[i][j + 1]))
            f.smooth = True

    cl = bm.edges.layers.float.new("crease_edge")
    for i in range(len(y_fracs) - 1):
        for jr, cw in [(1, 0.74), (2, 0.84), (4, 0.68), (5, 0.84)]:
            e = bm.edges.get((vgrid[i][jr], vgrid[i + 1][jr]))
            if e:
                e[cl] = cw

    _add_perimeter_hem_flange(bm, depth=0.008, keep_centerline_mirrored=True, mat_index=0, crease_lip=0.86)

    # Integrated Upper Roof Spoiler Wing (smooth continuation of roofline trailing edge!)
    sp_xs = [
        (-1.408, 0.498, 1.422),
        (-1.455, 0.486, 1.418),
        (-1.515, 0.464, 1.404),
        (-1.512, 0.456, 1.384),
        (-1.452, 0.460, 1.382),
    ]
    sp_ys = [0.00, 0.25, 0.55, 0.82, 1.00]
    sgrid = []
    for u in sp_ys:
        row = []
        for sx, max_w, sz in sp_xs:
            y = max_w * u
            x = sx + 0.032 * (u ** 2.1)
            z = sz - 0.020 * (u ** 1.9)
            row.append(bm.verts.new(Vector((x, y, z))))
        sgrid.append(row)
    for i in range(len(sp_ys) - 1):
        for j in range(len(sp_xs) - 1):
            f = bm.faces.new((sgrid[i][j], sgrid[i + 1][j], sgrid[i + 1][j + 1], sgrid[i][j + 1]))
            f.smooth = True
    f_cap = bm.faces.new((sgrid[-1][0], sgrid[-1][1], sgrid[-1][2], sgrid[-1][3]))
    f_cap.smooth = True

    return _create_panel_object("Panel_Tailgate", bm, cols["BODY"], [mats["body_paint"]], root, mirror_y=True, subsurf_levels=2)


def _build_panel_bumper_rear_r1(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> bpy.types.Object:
    """Build MY2025 Polo rear bumper flush with rear quarter & tailgate (zero ear bulge, crisp plate recess)."""
    bm = bmesh.new()
    y_vals = [0.000, 0.145, 0.245, 0.288, 0.435, 0.535, 0.635, 0.720, 0.790]
    vgrid = []
    for iy, y in enumerate(y_vals):
        t_y = y / 0.815
        x_base = -1.974 + 0.125 * (t_y ** 2.05) + (0.095 * ((t_y - 0.74) / 0.26) ** 1.45 if t_y > 0.74 else 0.0)

        recess_plate = 0.028 if (y <= 0.248) else (0.014 if (0.248 < y <= 0.292) else 0.0)
        recess_refl = 0.010 if (0.530 <= y <= 0.725) else 0.0

        p0 = Vector((x_base + 0.092, min(y, 0.70), 0.215 + 0.015 * (t_y ** 2)))
        p1 = Vector((x_base + 0.032, min(y * 0.96, eval_rear_corner_surface(x_base + 0.03, 0.23)), 0.232 + 0.018 * (t_y ** 2)))
        p2 = Vector((x_base + 0.014, min(y * 0.98, eval_rear_corner_surface(x_base + 0.01, 0.32)), 0.326 + 0.010 * (t_y ** 2)))
        p3 = Vector((x_base + 0.004, y * 0.99, 0.342 + 0.008 * (t_y ** 2)))
        p4 = Vector((x_base + 0.008 + recess_plate, y, 0.354))
        p5 = Vector((x_base + 0.002 + recess_plate, y, 0.508))
        p6 = Vector((x_base + recess_refl, y, 0.538 + 0.012 * (t_y ** 1.8)))
        p7 = Vector((x_base + 0.004, y, 0.580 + 0.024 * (t_y ** 1.6)))
        # Match Vehicle_Body corner width (c25..c26) & tailgate lower shutline (~4.5 mm uniform gap!)
        y_top = min(y, eval_rear_corner_surface(x_base + 0.02, 0.628)) if y > 0.64 else y * 0.98
        x_top_off = 0.048 if y <= 0.62 else 0.018
        p8 = Vector((x_base + x_top_off, y_top, 0.614 + 0.014 * (t_y ** 1.5)))

        if iy == 8:
            # Wrap flush into rear wheel arch flare (166..198 deg) matching eval_rear_corner_surface smoothly!
            ax0, az0 = _arch_xy(AXLE_REAR_X, 198.0, FLARE_RADIUS)
            ax1, az1 = _arch_xy(AXLE_REAR_X, 166.0, FLARE_RADIUS)
            p0 = Vector((ax0 + 0.006, 0.785, 0.220))
            p1 = Vector((ax0 - 0.010, eval_rear_corner_surface(ax0 - 0.01, 0.242), 0.242))
            p2 = Vector((ax0 - 0.014, eval_rear_corner_surface(ax0 - 0.01, 0.310), 0.310))
            p3 = Vector((ax0 - 0.012, eval_rear_corner_surface(ax0 - 0.01, 0.355), 0.355))
            p4 = Vector((ax1 + 0.006, eval_rear_corner_surface(ax1 + 0.01, 0.415), 0.415))
            p5 = Vector((ax1 - 0.018, eval_rear_corner_surface(ax1 - 0.018, 0.490) + 0.002, 0.490))
            p6 = Vector((-1.742, eval_rear_corner_surface(-1.742, 0.555) + 0.002, 0.555))
            p7 = Vector((-1.752, eval_rear_corner_surface(-1.752, 0.615) + 0.002, 0.615))
            p8 = Vector((-1.730, eval_rear_corner_surface(-1.730, 0.642) + 0.001, 0.642 - HALF_GAP))

        vgrid.append([bm.verts.new(p) for p in (p0, p1, p2, p3, p4, p5, p6, p7, p8)])

    for i in range(len(vgrid) - 1):
        for j in range(len(vgrid[0]) - 1):
            f = bm.faces.new((vgrid[i][j], vgrid[i + 1][j], vgrid[i + 1][j + 1], vgrid[i][j + 1]))
            f.smooth = True
            f.material_index = 1 if ((j <= 1) and i < 7) else 0

    cl = bm.edges.layers.float.new("crease_edge")
    for i in range(len(vgrid) - 1):
        for jr, cw in [(2, 0.86), (3, 0.86), (4, 0.72), (5, 0.82), (7, 0.84)]:
            e = bm.edges.get((vgrid[i][jr], vgrid[i + 1][jr]))
            if e:
                e[cl] = cw
    for ii in (2, 3):
        e = bm.edges.get((vgrid[ii][4], vgrid[ii][5]))
        if e:
            e[cl] = 0.82

    _add_perimeter_hem_flange(bm, depth=0.008, keep_centerline_mirrored=True, mat_index=0, crease_lip=0.84)
    return _create_panel_object(
        "Panel_Bumper_Rear", bm, cols["BODY"], [mats["body_paint"], mats["dark"]],
        root, mirror_y=True, subsurf_levels=2,
    )


# ==============================================================================
# 3. REFINED GLAZING & DLO WINDOW MOLDINGS (ZERO ROOF GAPS, FLUSH MOLDINGS)
# ==============================================================================

def _make_surface_sheet(
    name: str,
    rows_pts: list[list[tuple[float, float, float]]],
    col: bpy.types.Collection,
    mat: bpy.types.Material,
    root: bpy.types.Object,
    subsurf_levels: int = 2,
    mirror_y: bool = True,
) -> bpy.types.Object:
    bm = bmesh.new()
    vgrid = [[bm.verts.new(Vector(p)) for p in row] for row in rows_pts]
    for i in range(len(vgrid) - 1):
        for j in range(len(vgrid[0]) - 1):
            f = bm.faces.new((vgrid[i][j], vgrid[i + 1][j], vgrid[i + 1][j + 1], vgrid[i][j + 1]))
            f.smooth = True
    return _create_panel_object(name, bm, col, [mat], root, mirror_y=mirror_y, subsurf_levels=subsurf_levels)


def _build_glazing_and_dlo_r1(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> dict[str, bpy.types.Object]:
    objs = {}

    # 1. Windshield with realistic double-curvature (~22 mm lateral crown) & flush A-pillar/roof header fit
    ws_rows = []
    for t_z, (xc, zc, y_edge, x_edge_drop, z_edge_drop) in enumerate([
        (0.872, 0.980, 0.616, 0.052, 0.022),
        (0.684, 1.144, 0.578, 0.044, 0.020),
        (0.490, 1.298, 0.536, 0.036, 0.018),
        (0.270, 1.422, 0.490, 0.024, 0.020),
    ]):
        row = []
        for u_y in (0.0, 0.34, 0.68, 1.0):
            y = y_edge * u_y
            x = xc - x_edge_drop * (u_y ** 1.7)
            z = zc - z_edge_drop * (u_y ** 1.6)
            row.append((x, y, z))
        ws_rows.append(row)
    objs["Glass_Windshield"] = _make_surface_sheet("Glass_Windshield", ws_rows, cols["GLASS"], mats["glass"], root, subsurf_levels=2)

    # 2. Rear Window with clean double curvature inside aero tailgate trim
    rw_rows = []
    for xc, zc, y_edge, x_drop, z_drop in [
        (-1.466, 1.390, 0.436, 0.028, 0.020),
        (-1.574, 1.278, 0.468, 0.032, 0.020),
        (-1.684, 1.160, 0.498, 0.034, 0.018),
        (-1.794, 1.038, 0.526, 0.036, 0.016),
    ]:
        row = []
        for u_y in (0.0, 0.34, 0.68, 1.0):
            y = y_edge * u_y
            x = xc + x_drop * (u_y ** 1.7)
            z = zc - z_drop * (u_y ** 1.6)
            row.append((x, y, z))
        rw_rows.append(row)
    objs["Glass_Rear_Window"] = _make_surface_sheet("Glass_Rear_Window", rw_rows, cols["GLASS"], mats["glass"], root, subsurf_levels=2)

    # 3. Side Windows tucked cleanly behind door frames & clear of Vehicle_Body jamb (+18 mm outboard!)
    xs_f_bot = [0.750, 0.540, 0.220, -0.140]
    zs_f_bot = [0.950, 0.960, 0.972, 0.985]
    xs_f_top = [0.270, 0.175, 0.030, -0.140]
    zs_f_top = [1.396, 1.406, 1.414, 1.418]
    sf_rows = []
    for t in (0.0, 0.33, 0.67, 1.0):
        row = []
        bow = 0.018 * math.sin(math.pi * t)
        for xb, zb, xt, zt in zip(xs_f_bot, zs_f_bot, xs_f_top, zs_f_top):
            x = xb + t * (xt - xb)
            z = zb + t * (zt - zb)
            y = _pchip_eval(PTS_Y_BELT, x) - 0.004 - t * 0.184 + bow
            row.append((x, y, z))
        sf_rows.append(row)
    objs["Glass_Side_Front"] = _make_surface_sheet("Glass_Side_Front", sf_rows, cols["GLASS"], mats["glass"], root, subsurf_levels=1)

    xs_r_bot = [-0.178, -0.450, -0.710, -0.968]
    zs_r_bot = [0.988, 0.998, 1.010, 1.022]
    xs_r_top = [-0.178, -0.450, -0.720, -0.985]
    zs_r_top = [1.418, 1.420, 1.414, 1.394]
    sr_rows = []
    for t in (0.0, 0.33, 0.67, 1.0):
        row = []
        bow = 0.018 * math.sin(math.pi * t)
        for xb, zb, xt, zt in zip(xs_r_bot, zs_r_bot, xs_r_top, zs_r_top):
            x = xb + t * (xt - xb)
            z = zb + t * (zt - zb)
            y = _pchip_eval(PTS_Y_BELT, x) - 0.004 - t * 0.182 + bow
            row.append((x, y, z))
        sr_rows.append(row)
    objs["Glass_Side_Rear"] = _make_surface_sheet("Glass_Side_Rear", sr_rows, cols["GLASS"], mats["glass"], root, subsurf_levels=1)

    xs_q_bot = [-0.955, -1.048, -1.138]
    zs_q_bot = [1.022, 1.042, 1.132]
    xs_q_top = [-0.985, -1.064, -1.148]
    zs_q_top = [1.396, 1.330, 1.212]
    sq_rows = []
    for t in (0.0, 0.50, 1.0):
        row = []
        bow = 0.015 * math.sin(math.pi * t)
        for ix_q, (xb, zb, xt, zt) in enumerate(zip(xs_q_bot, zs_q_bot, xs_q_top, zs_q_top)):
            x = xb + t * (xt - xb)
            z = zb + t * (zt - zb)
            y = 0.768 - 0.45 * max(0.0, z - 1.022) + (0.001 if ix_q < 2 else -0.010) + bow
            row.append((x, y, z))
        sq_rows.append(row)
    objs["Glass_Side_Quarter"] = _make_surface_sheet("Glass_Side_Quarter", sq_rows, cols["GLASS"], mats["glass"], root, subsurf_levels=1)
    # Crease perimeter of Glass_Side_Quarter so trailing C-pillar arc stays full without corner daylight gap!
    bm_sq = bmesh.new()
    bm_sq.from_mesh(objs["Glass_Side_Quarter"].data)
    cl_sq = bm_sq.edges.layers.float.verify()
    for e in bm_sq.edges:
        if e.is_boundary:
            e[cl_sq] = 0.85
    bm_sq.to_mesh(objs["Glass_Side_Quarter"].data)
    bm_sq.free()

    # 4. Sleek Flush DLO Window Moldings & Seals (R1-04: no protruding slabs or bottom B-pillar triangles!)
    bm_tr = bmesh.new()

    def add_strip(p_outer, p_inner, thick=0.005, mat_idx=0, smooth=False):
        n = len(p_outer)
        vo = [bm_tr.verts.new(Vector(p)) for p in p_outer]
        vi = [bm_tr.verts.new(Vector(p)) for p in p_inner]
        vo_b = [bm_tr.verts.new(Vector((p[0], p[1] - thick, p[2]))) for p in p_outer]
        vi_b = [bm_tr.verts.new(Vector((p[0], p[1] - thick, p[2]))) for p in p_inner]
        for k in range(n - 1):
            for q in [
                (vo[k], vo[k + 1], vi[k + 1], vi[k]),
                (vi_b[k], vi_b[k + 1], vo_b[k + 1], vo_b[k]),
                (vo_b[k], vo_b[k + 1], vo[k + 1], vo[k]),
                (vi[k], vi[k + 1], vi_b[k + 1], vi_b[k]),
            ]:
                f = bm_tr.faces.new(q)
                f.smooth = smooth
                f.material_index = mat_idx
        for q in [(vo[0], vi[0], vi_b[0], vo_b[0]), (vi[-1], vo[-1], vo_b[-1], vi_b[-1])]:
            f = bm_tr.faces.new(q)
            f.smooth = smooth
            f.material_index = mat_idx

    # Slim beltline weatherstrip seals (flush outboard of glass face -> ZERO z-fighting!)
    belt_f_out = [(0.822, 0.785, 0.944), (0.550, 0.789, 0.957), (0.200, 0.792, 0.970), (-0.155, 0.792, 0.984)]
    belt_f_in  = [(p[0], p[1] - 0.001, p[2] + 0.011) for p in belt_f_out]
    add_strip(belt_f_out, belt_f_in, thick=0.003, mat_idx=0)

    belt_r_out = [(-0.161, 0.790, 0.984), (-0.550, 0.786, 0.999), (-0.945, 0.775, 1.016), (-1.030, 0.768, 1.028), (-1.045, 0.762, 1.060)]
    belt_r_in  = [(p[0] + (0.008 if k >= 3 else 0.0), p[1] - 0.002, p[2] + 0.010) for k, p in enumerate(belt_r_out)]
    add_strip(belt_r_out, belt_r_in, thick=0.004, mat_idx=0)

    # Flush Dual B-pillar Satin-Black Sashes (matches curved tumblehome glass bow +5 mm outboard -> ZERO clipping!)
    for x0, x1 in [(-0.098, -0.1562), (-0.1598, -0.218)]:
        bp_pts = []
        for t_bp in (0.0, 0.25, 0.50, 0.75, 1.0):
            z_bp = 0.984 + t_bp * (1.434 - 0.984)
            y_bp = 0.788 - 0.194 * t_bp + 0.020 * math.sin(math.pi * t_bp) + 0.005
            bp_pts.append((y_bp, z_bp))
        bp_l = [(x0, y_bp, z_bp) for y_bp, z_bp in bp_pts]
        bp_r = [(x1, y_bp, z_bp) for y_bp, z_bp in bp_pts]
        add_strip(bp_l, bp_r, thick=0.005, mat_idx=0, smooth=False)

    # Slim C-pillar division bar contoured with curved glass bow (+5 mm outboard -> ZERO clipping!)
    cp_f = []
    cp_b = []
    for t_cp in (0.0, 0.50, 1.0):
        z_cp = 1.018 + t_cp * (1.396 - 1.018)
        x_cp = -0.948 - t_cp * 0.032
        y_cp = 0.773 - t_cp * 0.165 + 0.018 * math.sin(math.pi * t_cp) + 0.005
        cp_f.append((x_cp, y_cp, z_cp))
        cp_b.append((x_cp - 0.026, y_cp, z_cp))
    add_strip(cp_f, cp_b, thick=0.005, mat_idx=0)

    # Sleek Mirror Triangle Sail Panel at front lower corner of front door window
    g0 = bm_tr.verts.new(Vector((0.818, 0.778, 0.946)))
    g1 = bm_tr.verts.new(Vector((0.695, 0.778, 0.955)))
    g2 = bm_tr.verts.new(Vector((0.668, 0.708, 1.080)))
    g3 = bm_tr.verts.new(Vector((0.742, 0.746, 1.022)))
    gb0 = bm_tr.verts.new(Vector((0.818, 0.768, 0.946)))
    gb1 = bm_tr.verts.new(Vector((0.695, 0.768, 0.955)))
    gb2 = bm_tr.verts.new(Vector((0.668, 0.698, 1.080)))
    gb3 = bm_tr.verts.new(Vector((0.742, 0.736, 1.022)))
    for q in [
        (g0, g1, g2, g3), (gb3, gb2, gb1, gb0),
        (g0, g1, gb1, gb0), (g1, g2, gb2, gb1), (g2, g3, gb3, gb2), (g3, g0, gb0, gb3),
    ]:
        f = bm_tr.faces.new(q)
        f.material_index = 1

    # Rear Window Gloss-Black Aero Side Trim + Frit Surround (seated clean around glass outer margin -> ZERO clipping!)
    rw_frame_outer = [
        (-1.425, 0.000, 1.402),
        (-1.418, 0.486, 1.374),
        (-1.585, 0.548, 1.212),
        (-1.750, 0.592, 1.032),
        (-1.792, 0.000, 1.026),
    ]
    rw_frame_inner = [
        (-1.460, 0.000, 1.396),
        (-1.446, 0.440, 1.376),
        (-1.600, 0.486, 1.214),
        (-1.766, 0.530, 1.040),
        (-1.794, 0.000, 1.035),
    ]
    vfo = [bm_tr.verts.new(Vector(p)) for p in rw_frame_outer]
    vfi = [bm_tr.verts.new(Vector(p)) for p in rw_frame_inner]
    vfo_b = [bm_tr.verts.new(Vector((p[0] + 0.005, p[1], p[2]))) for p in rw_frame_outer]
    vfi_b = [bm_tr.verts.new(Vector((p[0] + 0.005, p[1], p[2]))) for p in rw_frame_inner]
    for k in range(len(rw_frame_outer) - 1):
        for q in [
            (vfo[k], vfo[k + 1], vfi[k + 1], vfi[k]),
            (vfi_b[k], vfi_b[k + 1], vfo_b[k + 1], vfo_b[k]),
            (vfo_b[k], vfo_b[k + 1], vfo[k + 1], vfo[k]),
            (vfi[k], vfi[k + 1], vfi_b[k + 1], vfi_b[k]),
        ]:
            f = bm_tr.faces.new(q)
            f.material_index = 1

    # Windshield Slim Side Seal Strip (recessed cleanly flush under A-pillar brow!)
    ws_seal_out = [(0.862, 0.620, 0.974), (0.678, 0.582, 1.136), (0.486, 0.540, 1.292), (0.268, 0.492, 1.416)]
    ws_seal_in  = [(p[0] - 0.006, p[1] - 0.010, p[2] - 0.002) for p in ws_seal_out]
    vso = [bm_tr.verts.new(Vector(p)) for p in ws_seal_out]
    vsi = [bm_tr.verts.new(Vector(p)) for p in ws_seal_in]
    vso_b = [bm_tr.verts.new(Vector((p[0] - 0.010, p[1], p[2] - 0.006))) for p in ws_seal_out]
    vsi_b = [bm_tr.verts.new(Vector((p[0] - 0.010, p[1], p[2] - 0.006))) for p in ws_seal_in]
    for k in range(len(ws_seal_out) - 1):
        for q in [
            (vso[k], vso[k + 1], vsi[k + 1], vsi[k]),
            (vsi_b[k], vsi_b[k + 1], vso_b[k + 1], vso_b[k]),
            (vso_b[k], vso_b[k + 1], vso[k + 1], vso[k]),
            (vsi[k], vsi[k + 1], vsi_b[k + 1], vsi_b[k]),
        ]:
            f = bm_tr.faces.new(q)
            f.material_index = 0
    for q in [(vso[0], vsi[0], vsi_b[0], vso_b[0]), (vsi[-1], vso[-1], vso_b[-1], vsi_b[-1])]:
        f = bm_tr.faces.new(q)
        f.material_index = 0

    objs["Trim_Window_Frames"] = _create_panel_object(
        "Trim_Window_Frames", bm_tr, cols["TRIM"], [mats["dark"], mats["gloss_black"]],
        root, mirror_y=True, subsurf_levels=0,
    )
    return objs


# ==============================================================================
# 4. INTEGRATED HEADLIGHTS, SPLIT TAILLIGHTS, GRILLES, C-PODS, MIRRORS, PLATES
# ==============================================================================

def _add_cylinder_medallion(
    bm: bmesh.types.BMesh,
    center: Vector,
    normal: Vector,
    radius: float,
    depth: float,
    segs: int = 24,
    ring_mat: int = 1,
    face_mat: int = 0,
    ring_ratio: float = 0.87,
) -> None:
    up = Vector((0.0, 0.0, 1.0)) if abs(normal.z) < 0.9 else Vector((1.0, 0.0, 0.0))
    u = up.cross(normal).normalized()
    v = normal.cross(u).normalized()

    r_out = radius
    r_in = radius * ring_ratio
    rings_spec = [(r_out, 0.0), (r_out, depth), (r_in, depth), (r_in, depth * 0.55)]
    ring_verts = []
    for rad, off in rings_spec:
        rv = []
        for s in range(segs):
            a = 2.0 * math.pi * s / segs
            rv.append(bm.verts.new(center + normal * off + (u * math.cos(a) + v * math.sin(a)) * rad))
        ring_verts.append(rv)

    for ri, m_idx in [(0, ring_mat), (1, ring_mat), (2, ring_mat)]:
        for s in range(segs):
            sn = (s + 1) % segs
            f = bm.faces.new((ring_verts[ri][s], ring_verts[ri][sn], ring_verts[ri + 1][sn], ring_verts[ri + 1][s]))
            f.smooth = True
            f.material_index = m_idx

    vc = bm.verts.new(center + normal * (depth * 0.55))
    vb = bm.verts.new(center)
    for s in range(segs):
        sn = (s + 1) % segs
        f = bm.faces.new((vc, ring_verts[-1][s], ring_verts[-1][sn]))
        f.smooth = True
        f.material_index = face_mat
        fb = bm.faces.new((vb, ring_verts[0][sn], ring_verts[0][s]))
        fb.smooth = False
        fb.material_index = ring_mat


def _build_angular_lights_r1(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> dict[str, bpy.types.Object]:
    objs = {}

    # 1. Flush Integrated Polo Headlights (R1-01):
    #    - Dark satin recessed pocket bucket tucked inside hood/bumper/fender lips
    #    - Thin L-shaped LED DRL chrome accent aligned with upper grille chrome strip
    #    - Flush double-curved translucent lens matching hood brow & bumper lower shelf
    bm_hl = bmesh.new()
    u_vals = [0.00, 0.22, 0.45, 0.68, 0.86, 1.00]
    bucket_profs = []
    drl_profs = []
    lens_profs = []
    divider_profs = []

    for u_y in u_vals:
        pt_top = eval_headlight_brow_pt(u_y)
        pt_bot = eval_headlight_lower_pt(u_y)
        # Keep 3-4.5 mm bezel clearance around pocket perimeter -> ZERO colliding lenses/DRLs!
        if u_y == 0.0:
            pt_top.y = 0.386
            pt_bot.y = 0.398
        elif u_y == 1.0:
            pt_top = Vector((1.720, 0.714, 0.742))
            pt_bot = Vector((1.725, 0.714, 0.735))
        pt_top = Vector((pt_top.x - 0.0025, pt_top.y, pt_top.z - 0.003))
        pt_bot = Vector((pt_bot.x - 0.0025, pt_bot.y, pt_bot.z + 0.004))

        # Bucket tucked strictly inside recessed pocket (-0.007..-0.016 deep, inset in Z & outer Y!)
        y_b_in = -0.005 if u_y >= 0.86 else 0.0
        bucket_profs.append([
            (pt_bot.x - 0.007, pt_bot.y + y_b_in, pt_bot.z + 0.003),
            (pt_top.x - 0.007, pt_top.y + y_b_in, pt_top.z - 0.002),
            (pt_top.x - 0.016, pt_top.y + y_b_in, pt_top.z - 0.003),
            (pt_bot.x - 0.016, pt_bot.y + y_b_in, pt_bot.z + 0.003),
        ])
        # Slim lower chrome/DRL signature strip stopped cleanly BEFORE outer corner (u_y <= 0.68 -> ZERO protruding corner bar!)
        if u_y <= 0.68:
            drl_z0 = pt_bot.z + 0.0065
            drl_z1 = min(pt_top.z - 0.004, drl_z0 + 0.0055)
            drl_profs.append([
                (pt_bot.x - 0.008, pt_bot.y + (0.002 if u_y == 0 else -0.004 if u_y == 0.68 else 0.0), drl_z0),
                (pt_bot.x - 0.008, pt_bot.y + (0.002 if u_y == 0 else -0.004 if u_y == 0.68 else 0.0), drl_z1),
                (pt_bot.x - 0.016, pt_bot.y + (0.002 if u_y == 0 else -0.004 if u_y == 0.68 else 0.0), drl_z1),
                (pt_bot.x - 0.016, pt_bot.y + (0.002 if u_y == 0 else -0.004 if u_y == 0.68 else 0.0), drl_z0),
            ])
            z_mid = 0.55 * pt_bot.z + 0.45 * pt_top.z
            divider_profs.append([
                (pt_bot.x - 0.012, pt_bot.y, z_mid - 0.002),
                (pt_bot.x - 0.012, pt_bot.y, z_mid + 0.002),
                (pt_bot.x - 0.018, pt_bot.y, z_mid + 0.002),
                (pt_bot.x - 0.018, pt_bot.y, z_mid - 0.002),
            ])
        # Flush outer clear lens (clean 4-vert convex shell matching body surface without lip collisions!)
        lens_profs.append([
            (pt_bot.x, pt_bot.y + y_b_in, pt_bot.z + 0.001),
            (pt_top.x, pt_top.y + y_b_in, pt_top.z - 0.001),
            (pt_top.x - 0.004, pt_top.y + y_b_in, pt_top.z - 0.0015),
            (pt_bot.x - 0.004, pt_bot.y + y_b_in, pt_bot.z + 0.0015),
        ])

    _add_box_strip(bm_hl, bucket_profs, mat_idx=0, cap_start=True, cap_end=True, smooth=True)
    _add_box_strip(bm_hl, drl_profs, mat_idx=1, cap_start=True, cap_end=True, smooth=False)
    _add_box_strip(bm_hl, divider_profs, mat_idx=0, cap_start=True, cap_end=True, smooth=False)
    _add_box_strip(bm_hl, lens_profs, mat_idx=2, cap_start=True, cap_end=True, smooth=True)

    cl_h = bm_hl.edges.layers.float.new("crease_edge")
    for e in bm_hl.edges:
        e[cl_h] = 0.78

    objs["Lights_Headlights"] = _create_panel_object(
        "Lights_Headlights", bm_hl, cols["LIGHTS"],
        [mats["headlight_housing"], mats["headlight_drl"], mats["headlight_lens"]],
        root, mirror_y=True, subsurf_levels=1,
    )

    # 2. Flush Two-Piece Split Angular Polo Taillights (R1-05):
    #    - Outer quarter piece (y=0.632..0.768) & Inner tailgate piece (y=0.438..0.624)
    #    - Seated flush (+1.5 mm proud of body skin) inside recessed pockets!
    bm_tl = bmesh.new()

    def _tl_surface_x(y: float, z: float) -> float:
        # Matches Panel_Tailgate (y<=0.628) & Vehicle_Body rear quarter c24..c25 cleanly without clipping!
        if y <= 0.628:
            return eval_tailgate_x(y, z)
        u_out = (y - 0.628) / (0.764 - 0.628)
        x_seam = eval_tailgate_x(0.628, z)
        x_outer = -1.786 if z < 0.85 else -1.768
        return x_seam + (x_outer - x_seam) * (u_out ** 1.35)

    # Inner tailgate module (y = 0.440..0.622, angled inner-lower chamfer!)
    tl_in_pts = [
        (0.440, 0.834, 0.914),
        (0.506, 0.790, 0.916),
        (0.568, 0.790, 0.918),
        (0.622, 0.790, 0.918),
    ]
    tl_in_h = []
    tl_in_l = []
    for y, zb, zt in tl_in_pts:
        xb = _tl_surface_x(y, zb)
        xt = _tl_surface_x(y, zt)
        tl_in_h.append([(xb - 0.001, y, zb + 0.002), (xt - 0.001, y, zt - 0.002), (xt + 0.005, y, zt - 0.003), (xb + 0.005, y, zb + 0.003)])
        tl_in_l.append([(xb - 0.003, y, zb + 0.003), (xt - 0.003, y, zt - 0.003), (xt + 0.001, y, zt - 0.003), (xb + 0.001, y, zb + 0.003)])
    _add_box_strip(bm_tl, tl_in_h, mat_idx=0, smooth=False)
    _add_box_strip(bm_tl, tl_in_l, mat_idx=1, smooth=True)

    # Outer rear quarter module (y = 0.634..0.754, seated flush below upper pocket shoulder -> ZERO upper black poke!)
    tl_out_pts = [
        (0.634, 0.790, 0.914),
        (0.696, 0.792, 0.910),
        (0.752, 0.802, 0.902),
    ]
    tl_out_h = []
    tl_out_l = []
    for y, zb, zt in tl_out_pts:
        xb = _tl_surface_x(y, zb)
        xt = _tl_surface_x(y, zt)
        tl_out_h.append([(xb - 0.001, y, zb + 0.002), (xt - 0.001, y, zt - 0.002), (xt + 0.002, y - 0.004, zt - 0.003), (xb + 0.002, y - 0.004, zb + 0.003)])
        tl_out_l.append([(xb - 0.003, y, zb + 0.003), (xt - 0.003, y, zt - 0.003), (xt + 0.001, y - 0.002, zt - 0.003), (xb + 0.001, y - 0.002, zb + 0.003)])
    _add_box_strip(bm_tl, tl_out_h, mat_idx=0, smooth=False)
    _add_box_strip(bm_tl, tl_out_l, mat_idx=1, smooth=True)

    cl_t = bm_tl.edges.layers.float.new("crease_edge")
    for e in bm_tl.edges:
        e[cl_t] = 0.86

    objs["Lights_Taillights"] = _create_panel_object(
        "Lights_Taillights", bm_tl, cols["LIGHTS"], [mats["taillight_housing"], mats["taillight_lens"]],
        root, mirror_y=True, subsurf_levels=1,
    )

    # 3. Flush Rear Bumper Red Reflectors (seated cleanly +2 mm proud onto bumper corner without deep housing clip!)
    bm_rf = bmesh.new()
    rf_profs = []
    for y_r in (0.538, 0.630, 0.706):
        t_y = y_r / 0.815
        x_b = -1.974 + 0.125 * (t_y ** 2.05) + (0.095 * ((t_y - 0.74) / 0.26) ** 1.45 if t_y > 0.74 else 0.0) + 0.004
        z_r = 0.532 + 0.008 * (t_y ** 1.6)
        rf_profs.append([
            (x_b - 0.002, y_r, z_r),
            (x_b - 0.002, y_r, z_r + 0.010),
            (x_b + 0.002, y_r, z_r + 0.010),
            (x_b + 0.002, y_r, z_r),
        ])
    _add_box_strip(bm_rf, rf_profs, mat_idx=0, smooth=False)
    objs["Lights_Rear_Reflectors"] = _create_panel_object(
        "Lights_Rear_Reflectors", bm_rf, cols["LIGHTS"], [mats["reflector_red"]],
        root, mirror_y=True, subsurf_levels=0,
    )

    # 4. Rear Spoiler Third Brake Light Strip
    bm_st = bmesh.new()
    st_profs = [
        [(-1.508, 0.000, 1.386), (-1.510, 0.000, 1.398), (-1.484, 0.000, 1.398), (-1.482, 0.000, 1.386)],
        [(-1.502, 0.165, 1.384), (-1.504, 0.165, 1.396), (-1.478, 0.165, 1.396), (-1.476, 0.165, 1.384)],
    ]
    _add_box_strip(bm_st, st_profs, mat_idx=0, cap_start=False, cap_end=True, smooth=False)
    objs["Lights_High_Mount_Stop"] = _create_panel_object(
        "Lights_High_Mount_Stop", bm_st, cols["LIGHTS"], [mats["reflector_red"]],
        root, mirror_y=True, subsurf_levels=0,
    )
    return objs


def _build_mercosul_plate_mesh_r1(
    name: str,
    center: Vector,
    normal_x: float,
    tilt_deg: float,
    col: bpy.types.Collection,
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> tuple[bpy.types.Object, bpy.types.Object]:
    plate_w = 0.400
    plate_h = 0.130
    hw = plate_w * 0.5
    hh = plate_h * 0.5
    band_h = 0.032

    rot = Euler((0.0, math.radians(tilt_deg), 0.0 if normal_x > 0 else math.pi), "XYZ").to_matrix()

    def pt_local(lx: float, ly: float, lz: float) -> Vector:
        return center + rot @ Vector((lx, ly, lz))

    bm_m = bmesh.new()
    mw = hw + 0.008
    mh = hh + 0.008
    p_profs = [
        [pt_local(-0.008, -mw, -mh), pt_local(-0.008, -mw, +mh), pt_local(-0.008, +mw, +mh), pt_local(-0.008, +mw, -mh)],
        [pt_local(+0.004, -mw, -mh), pt_local(+0.004, -mw, +mh), pt_local(+0.004, +mw, +mh), pt_local(+0.004, +mw, -mh)],
    ]
    _add_box_strip(bm_m, p_profs, mat_idx=0, smooth=False)
    mount_obj = _create_panel_object(f"{name}_Mount", bm_m, col, [mats["dark"]], root, mirror_y=False, subsurf_levels=0)

    bm_p = bmesh.new()
    w_profs = [
        [pt_local(+0.004, -hw, -hh), pt_local(+0.004, -hw, hh - band_h), pt_local(+0.004, +hw, hh - band_h), pt_local(+0.004, +hw, -hh)],
        [pt_local(+0.008, -hw, -hh), pt_local(+0.008, -hw, hh - band_h), pt_local(+0.008, +hw, hh - band_h), pt_local(+0.008, +hw, -hh)],
    ]
    _add_box_strip(bm_p, w_profs, mat_idx=0, smooth=False)
    b_profs = [
        [pt_local(+0.004, -hw, hh - band_h), pt_local(+0.004, -hw, +hh), pt_local(+0.004, +hw, +hh), pt_local(+0.004, +hw, hh - band_h)],
        [pt_local(+0.0085, -hw, hh - band_h), pt_local(+0.0085, -hw, +hh), pt_local(+0.0085, +hw, +hh), pt_local(+0.0085, +hw, hh - band_h)],
    ]
    _add_box_strip(bm_p, b_profs, mat_idx=1, smooth=False)
    plate_obj = _create_panel_object(name, bm_p, col, [mats["plate_white"], mats["plate_blue"]], root, mirror_y=False, subsurf_levels=0)

    def add_plate_text(tname: str, text_str: str, size: float, loc_local: Vector, mat: bpy.types.Material, res_u: int = 2, extrude_d: float = 0.0008):
        cu = bpy.data.curves.new(name=f"{tname}_Curve", type="FONT")
        cu.body = text_str
        cu.align_x = "CENTER"
        cu.align_y = "CENTER"
        cu.size = size
        cu.extrude = extrude_d
        cu.space_character = 1.12
        # R1-06: tuned curve resolution preserves crisp Mercosul typography within <= 78,236 tris budget
        cu.resolution_u = res_u
        tobj = bpy.data.objects.new(tname, cu)
        _link_only(tobj, col, parent=plate_obj)
        tobj.location = center + rot @ loc_local
        base_mat = rot @ Euler((math.pi * 0.5, 0.0, math.pi * 0.5), "XYZ").to_matrix()
        tobj.rotation_euler = base_mat.to_euler()
        bpy.context.view_layer.update()
        deps = bpy.context.evaluated_depsgraph_get()
        mesh = bpy.data.meshes.new_from_object(tobj.evaluated_get(deps))
        bm_txt = bmesh.new()
        bm_txt.from_mesh(mesh)
        bmesh.ops.remove_doubles(bm_txt, verts=bm_txt.verts, dist=1e-5)
        bmesh.ops.recalc_face_normals(bm_txt, faces=bm_txt.faces)
        bm_txt.to_mesh(mesh)
        bm_txt.free()
        mesh.materials.clear()
        mesh.materials.append(mat)
        tobj_m = bpy.data.objects.new(tname + "_Text", mesh)
        tobj_m.location = tobj.location.copy()
        tobj_m.rotation_euler = tobj.rotation_euler.copy()
        _link_only(tobj_m, col, parent=plate_obj)
        bpy.data.objects.remove(tobj, do_unlink=True)
        bpy.data.curves.remove(cu)

    add_plate_text(f"{name}_Header", "SMARTTRIP", 0.017, Vector((0.0090, 0.0, hh - band_h * 0.5)), mats["plate_white"], res_u=1, extrude_d=0.0004)
    add_plate_text(f"{name}_Code", "STP 0001", 0.068, Vector((0.0088, 0.0, -0.013)), mats["plate_ink"], res_u=2, extrude_d=0.0005)
    return mount_obj, plate_obj


def _build_exterior_trim_and_details_r1(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> dict[str, bpy.types.Object]:
    objs = {}

    # 1. Trim_Front_Grille_Upper (flush recessed backing + slim continuous lower chrome bar joining headlights!)
    bm_gu = bmesh.new()
    bg_profs = [
        [(2.054, 0.000, 0.616), (2.052, 0.000, 0.692), (2.036, 0.000, 0.692), (2.036, 0.000, 0.616)],
        [(2.044, 0.210, 0.616), (2.042, 0.210, 0.692), (2.026, 0.210, 0.692), (2.026, 0.210, 0.616)],
        [(2.034, 0.382, 0.616), (2.030, 0.382, 0.691), (2.014, 0.382, 0.691), (2.014, 0.382, 0.616)],
    ]
    _add_box_strip(bm_gu, bg_profs, mat_idx=0, cap_start=False, cap_end=True, smooth=False)

    # Slim continuous lower chrome accent (5.5 mm tall, flush inside upper grille aperture!)
    rib_profs = [
        [(2.062, 0.000, 0.617), (2.062, 0.000, 0.622), (2.046, 0.000, 0.622), (2.046, 0.000, 0.617)],
        [(2.052, 0.210, 0.617), (2.052, 0.210, 0.622), (2.036, 0.210, 0.622), (2.036, 0.210, 0.617)],
        [(2.040, 0.382, 0.617), (2.040, 0.382, 0.622), (2.024, 0.382, 0.622), (2.024, 0.382, 0.617)],
    ]
    _add_box_strip(bm_gu, rib_profs, mat_idx=1, cap_start=False, cap_end=True, smooth=False)
    # Subtle dark horizontal slat rib mid-grille
    mid_rib = [
        [(2.058, 0.000, 0.654), (2.058, 0.000, 0.659), (2.046, 0.000, 0.659), (2.046, 0.000, 0.654)],
        [(2.048, 0.210, 0.654), (2.048, 0.210, 0.659), (2.036, 0.210, 0.659), (2.036, 0.210, 0.654)],
        [(2.036, 0.382, 0.654), (2.036, 0.382, 0.659), (2.024, 0.382, 0.659), (2.024, 0.382, 0.654)],
    ]
    _add_box_strip(bm_gu, mid_rib, mat_idx=0, cap_start=False, cap_end=True, smooth=False)
    objs["Trim_Front_Grille_Upper"] = _create_panel_object(
        "Trim_Front_Grille_Upper", bm_gu, cols["TRIM"], [mats["dark"], mats["chrome"]],
        root, mirror_y=True, subsurf_levels=0,
    )

    # Flush Integrated Central VW Emblem Housing (slim ring, sits cleanly recessed inside grille/hood notch!)
    bm_fe = bmesh.new()
    _add_cylinder_medallion(
        bm_fe,
        center=Vector((2.050, 0.0, 0.656)),
        normal=Vector((0.994, 0.0, 0.110)).normalized(),
        radius=0.053,
        depth=0.0085,
        segs=18,
        ring_mat=1,
        face_mat=0,
        ring_ratio=0.89,
    )
    objs["Trim_Front_Emblem_Housing"] = _create_panel_object(
        "Trim_Front_Emblem_Housing", bm_fe, cols["TRIM"], [mats["gloss_black"], mats["chrome"]],
        root, mirror_y=False, subsurf_levels=0,
    )

    # 2. Trim_Front_Intake_Lower (R1-01):
    #    - Strictly contoured INSIDE eval_front_bumper_surf_x(y, z) around bumper corner (zero floating bars!)
    #    - 3 slim recessed central chrome bars, flush sculpted painted C-pods with thin chrome edge,
    #      2 slim contoured side air-curtain strakes!
    bm_gi = bmesh.new()
    low_bg = []
    for y_bg, z0, z1 in [(0.000, 0.242, 0.422), (0.190, 0.242, 0.422), (0.375, 0.242, 0.420), (0.530, 0.245, 0.415), (0.675, 0.248, 0.405)]:
        xb0 = eval_front_bumper_surf_x(y_bg, z0)
        xb1 = eval_front_bumper_surf_x(y_bg, z1)
        low_bg.append([(xb0 - 0.018, y_bg, z0), (xb1 - 0.018, y_bg, z1), (xb1 - 0.026, y_bg, z1), (xb0 - 0.026, y_bg, z0)])
    _add_box_strip(bm_gi, low_bg, mat_idx=0, cap_start=False, cap_end=True, smooth=False)

    # 3 slim recessed center horizontal metallic louvers (4.5 mm thick, -12 mm inside bumper lip!)
    for z_slat in (0.270, 0.328, 0.386):
        slat_profs = []
        for y_s in (0.000, 0.210, 0.375, 0.435):
            xs = eval_front_bumper_surf_x(y_s, z_slat) - 0.011
            slat_profs.append([(xs, y_s, z_slat), (xs, y_s, z_slat + 0.0045), (xs - 0.012, y_s, z_slat + 0.0045), (xs - 0.012, y_s, z_slat)])
        _add_box_strip(bm_gi, slat_profs, mat_idx=1, cap_start=False, cap_end=True, smooth=False)

    # 2 slim outer side air-curtain strakes (contoured tightly along corner curve, -11 mm inside bumper face!)
    for z_side in (0.292, 0.354):
        side_slat = []
        for y_s, dz in [(0.515, 0.0), (0.595, 0.003), (0.672, 0.006)]:
            xs = eval_front_bumper_surf_x(y_s, z_side + dz) - 0.011
            side_slat.append([(xs, y_s, z_side + dz), (xs, y_s, z_side + dz + 0.0045), (xs - 0.012, y_s, z_side + dz + 0.0045), (xs - 0.012, y_s, z_side + dz)])
        _add_box_strip(bm_gi, side_slat, mat_idx=1, cap_start=True, cap_end=True, smooth=False)

    # Sculpted broad flush painted C-pod aerodynamic cheek divider (seated inside lower intake frame!)
    c_spans = [
        (0.398, 0.494, 0.244),
        (0.436, 0.504, 0.262),
        (0.464, 0.516, 0.292),
        (0.476, 0.524, 0.335),
        (0.460, 0.514, 0.380),
        (0.430, 0.500, 0.408),
        (0.394, 0.492, 0.422),
    ]
    c_profs = []
    for yin, yout, zm in c_spans:
        x_in = eval_front_bumper_surf_x(yin, zm) - 0.001
        x_out = eval_front_bumper_surf_x(yout, zm) - 0.002
        c_profs.append([(x_in, yin, zm), (x_out, yout, zm), (x_out - 0.014, yout, zm), (x_in - 0.014, yin, zm)])
    _add_box_strip(bm_gi, c_profs, mat_idx=2, cap_start=True, cap_end=True, smooth=True)

    # Slim flush chrome inner edge accent along C-pod (4 mm bead!)
    c_chrome = []
    for yin, _, zm in c_spans:
        xc = eval_front_bumper_surf_x(yin, zm) - 0.0005
        c_chrome.append([(xc, yin - 0.004, zm), (xc, yin + 0.001, zm), (xc - 0.008, yin + 0.001, zm), (xc - 0.008, yin - 0.004, zm)])
    _add_box_strip(bm_gi, c_chrome, mat_idx=1, cap_start=True, cap_end=True, smooth=False)

    # Tucked lower chin aero lip underneath front bumper (clear of lower chin hem!)
    dam_profs = [
        [(2.044, 0.000, 0.174), (2.054, 0.000, 0.191), (1.980, 0.000, 0.191), (1.975, 0.000, 0.174)],
        [(2.004, 0.450, 0.174), (2.014, 0.450, 0.191), (1.940, 0.450, 0.191), (1.935, 0.450, 0.174)],
        [(1.920, 0.676, 0.178), (1.928, 0.676, 0.193), (1.855, 0.676, 0.193), (1.850, 0.676, 0.178)],
    ]
    _add_box_strip(bm_gi, dam_profs, mat_idx=0, cap_start=False, cap_end=True, smooth=False)
    objs["Trim_Front_Intake_Lower"] = _create_panel_object(
        "Trim_Front_Intake_Lower", bm_gi, cols["TRIM"], [mats["dark"], mats["chrome"], mats["body_paint"]],
        root, mirror_y=True, subsurf_levels=0,
    )

    # 3. Refined Door Handles (sleek tapered Polo grip + hidden recessed shadow pocket)
    def build_door_handle(handle_name: str, x_center: float, z_center: float, y_sign: float):
        bm_h = bmesh.new()
        p_surf = eval_side_pt(x_center, 0.72)
        y_s = y_sign * p_surf.y
        half_len = 0.092
        bowl = [
            [(x_center - 0.030, y_s - y_sign * 0.004, z_center - 0.005), (x_center - 0.030, y_s - y_sign * 0.004, z_center + 0.005),
             (x_center - 0.030, y_s - y_sign * 0.001, z_center + 0.005), (x_center - 0.030, y_s - y_sign * 0.001, z_center - 0.005)],
            [(x_center + 0.030, y_s - y_sign * 0.004, z_center - 0.005), (x_center + 0.030, y_s - y_sign * 0.004, z_center + 0.005),
             (x_center + 0.030, y_s - y_sign * 0.001, z_center + 0.005), (x_center + 0.030, y_s - y_sign * 0.001, z_center - 0.005)],
        ]
        profs = [
            [(x_center + half_len, y_s - y_sign * 0.003, z_center - 0.011),
             (x_center + half_len, y_s - y_sign * 0.003, z_center + 0.012),
             (x_center + half_len - 0.016, y_s + y_sign * 0.012, z_center + 0.012),
             (x_center + half_len - 0.016, y_s + y_sign * 0.012, z_center - 0.011)],
            [(x_center + 0.052, y_s + y_sign * 0.008, z_center - 0.012),
             (x_center + 0.052, y_s + y_sign * 0.008, z_center + 0.012),
             (x_center + 0.052, y_s + y_sign * 0.020, z_center + 0.011),
             (x_center + 0.052, y_s + y_sign * 0.020, z_center - 0.011)],
            [(x_center - 0.012, y_s + y_sign * 0.009, z_center - 0.012),
             (x_center - 0.012, y_s + y_sign * 0.009, z_center + 0.012),
             (x_center - 0.012, y_s + y_sign * 0.021, z_center + 0.011),
             (x_center - 0.012, y_s + y_sign * 0.021, z_center - 0.011)],
            [(x_center - half_len + 0.018, y_s + y_sign * 0.008, z_center - 0.012),
             (x_center - half_len + 0.018, y_s + y_sign * 0.008, z_center + 0.012),
             (x_center - half_len, y_s - y_sign * 0.003, z_center + 0.012),
             (x_center - half_len, y_s - y_sign * 0.003, z_center - 0.012)],
        ]
        _add_box_strip(bm_h, bowl, mat_idx=1, smooth=False)
        _add_box_strip(bm_h, profs, mat_idx=0, smooth=True)
        return _create_panel_object(handle_name, bm_h, cols["TRIM"], [mats["body_paint"], mats["dark"]], root, mirror_y=False, subsurf_levels=1)

    objs["Trim_Door_Handle_FL"] = build_door_handle("Trim_Door_Handle_FL", -0.020, 0.818, +1.0)
    objs["Trim_Door_Handle_FR"] = build_door_handle("Trim_Door_Handle_FR", -0.020, 0.818, -1.0)
    objs["Trim_Door_Handle_RL"] = build_door_handle("Trim_Door_Handle_RL", -0.785, 0.842, +1.0)
    objs["Trim_Door_Handle_RR"] = build_door_handle("Trim_Door_Handle_RR", -0.785, 0.842, -1.0)

    # 4. Refined Side Mirrors (flush base stalk + aerodynamic VW Polo housing preserving 1.964 m total width!)
    bm_mir = bmesh.new()
    stalk_profs = [
        [(0.742, 0.758, 0.962), (0.692, 0.758, 0.964), (0.692, 0.758, 0.996), (0.742, 0.758, 0.994)],
        [(0.735, 0.835, 0.976), (0.675, 0.835, 0.978), (0.675, 0.835, 1.006), (0.735, 0.835, 1.004)],
    ]
    _add_box_strip(bm_mir, stalk_profs, mat_idx=1, smooth=False)
    cap_profs = [
        [(0.780, 0.802, 0.990), (0.654, 0.802, 0.984), (0.650, 0.802, 1.058), (0.768, 0.802, 1.036)],
        [(0.764, 0.888, 0.986), (0.640, 0.888, 0.980), (0.636, 0.888, 1.088), (0.752, 0.888, 1.050)],
        [(0.730, 0.956, 0.990), (0.628, 0.956, 0.986), (0.624, 0.956, 1.078), (0.720, 0.956, 1.044)],
        [(0.698, 0.985, 1.002), (0.626, 0.985, 1.000), (0.624, 0.985, 1.054), (0.692, 0.985, 1.032)],
    ]
    _add_box_strip(bm_mir, cap_profs, mat_idx=0, smooth=True)
    cl_m = bm_mir.edges.layers.float.new("crease_edge")
    for f in bm_mir.faces:
        if len(f.verts) == 4 and all(v.co.y > 0.80 for v in f.verts):
            z_avg = sum(v.co.z for v in f.verts) / 4.0
            if z_avg < 1.000:
                f.material_index = 1
    for e in bm_mir.edges:
        if len(e.verts) == 2 and abs(e.verts[0].co.y - e.verts[1].co.y) > 0.02:
            e[cl_m] = 0.72
    objs["Trim_Side_Mirrors"] = _create_panel_object(
        "Trim_Side_Mirrors", bm_mir, cols["TRIM"], [mats["body_paint"], mats["dark"]],
        root, mirror_y=True, subsurf_levels=1,
    )

    # 5. Sleek Flush Fender Highline Spear Badge (replaces thick floating brick!)
    bm_fb = bmesh.new()
    y_fb_f = eval_side_pt(0.955, 0.81).y
    y_fb_r = eval_side_pt(0.848, 0.81).y
    fb_profs = [
        [(0.955, y_fb_f - 0.002, 0.831), (0.955, y_fb_f - 0.002, 0.837), (0.955, y_fb_f + 0.0022, 0.837), (0.955, y_fb_f + 0.0022, 0.831)],
        [(0.848, y_fb_r - 0.002, 0.828), (0.848, y_fb_r - 0.002, 0.842), (0.848, y_fb_r + 0.0028, 0.842), (0.848, y_fb_r + 0.0028, 0.828)],
    ]
    _add_box_strip(bm_fb, fb_profs, mat_idx=0, smooth=False)
    objs["Trim_Fender_Badges"] = _create_panel_object(
        "Trim_Fender_Badges", bm_fb, cols["TRIM"], [mats["chrome"]],
        root, mirror_y=True, subsurf_levels=0,
    )

    # 6. Contoured Rear Diffuser (nested tightly inside lower rear bumper without corner wings poking out!)
    bm_rd = bmesh.new()
    rd_profs = [
        [(-1.922, 0.000, 0.232), (-1.944, 0.000, 0.326), (-1.860, 0.000, 0.326), (-1.842, 0.000, 0.232)],
        [(-1.894, 0.420, 0.234), (-1.918, 0.420, 0.326), (-1.835, 0.420, 0.326), (-1.815, 0.420, 0.234)],
        [(-1.825, 0.655, 0.244), (-1.844, 0.655, 0.324), (-1.770, 0.655, 0.324), (-1.758, 0.655, 0.244)],
    ]
    _add_box_strip(bm_rd, rd_profs, mat_idx=0, cap_start=False, cap_end=True, smooth=True)
    lip_profs = [
        [(-1.950, 0.000, 0.296), (-1.956, 0.000, 0.310), (-1.928, 0.000, 0.310), (-1.924, 0.000, 0.296)],
        [(-1.928, 0.350, 0.296), (-1.934, 0.350, 0.310), (-1.906, 0.350, 0.310), (-1.902, 0.350, 0.296)],
        [(-1.878, 0.520, 0.250), (-1.882, 0.520, 0.264), (-1.852, 0.520, 0.264), (-1.848, 0.520, 0.250)],
        [(-1.838, 0.635, 0.250), (-1.842, 0.635, 0.264), (-1.815, 0.635, 0.264), (-1.810, 0.635, 0.250)],
    ]
    _add_box_strip(bm_rd, lip_profs, mat_idx=1, cap_start=False, cap_end=True, smooth=False)
    objs["Trim_Rear_Diffuser"] = _create_panel_object(
        "Trim_Rear_Diffuser", bm_rd, cols["TRIM"], [mats["dark"], mats["gloss_black"]],
        root, mirror_y=True, subsurf_levels=1,
    )

    # 7. Tailgate Details (flush VW Emblem housing + Rear Wiper preserved)
    bm_td = bmesh.new()
    _add_cylinder_medallion(
        bm_td,
        center=Vector((-1.876, 0.0, 0.862)),
        normal=Vector((-0.992, 0.0, 0.125)).normalized(),
        radius=0.049,
        depth=0.0085,
        segs=18,
        ring_mat=1,
        face_mat=0,
        ring_ratio=0.89,
    )
    wiper_profs = [
        [(-1.798, 0.015, 1.044), (-1.798, 0.015, 1.064), (-1.774, 0.015, 1.064), (-1.774, 0.015, 1.044)],
        [(-1.800, -0.025, 1.046), (-1.800, -0.025, 1.060), (-1.778, -0.025, 1.060), (-1.778, -0.025, 1.046)],
        [(-1.796, -0.295, 1.048), (-1.796, -0.295, 1.058), (-1.778, -0.295, 1.058), (-1.778, -0.295, 1.048)],
    ]
    _add_box_strip(bm_td, wiper_profs, mat_idx=0, cap_start=True, cap_end=True, smooth=False)
    objs["Trim_Tailgate_Details"] = _create_panel_object(
        "Trim_Tailgate_Details", bm_td, cols["TRIM"], [mats["gloss_black"], mats["chrome"]],
        root, mirror_y=False, subsurf_levels=0,
    )

    # 8. Demonstrative Mercosul Plates (STP 0001 preserved, zero bumper/pocket clipping, D01 <= 4.075 m)
    _build_mercosul_plate_mesh_r1("Trim_Plate_Front", center=Vector((2.092, 0.0, 0.528)), normal_x=+1.0, tilt_deg=0.0, col=cols["TRIM"], mats=mats, root=root)
    _build_mercosul_plate_mesh_r1("Trim_Plate_Rear", center=Vector((-1.950, 0.0, 0.425)), normal_x=-1.0, tilt_deg=-4.0, col=cols["TRIM"], mats=mats, root=root)

    return objs


# ==============================================================================
# 5. LOCAL TARGET CALIBRATION + R1 STUDIO CAMERAS
# ==============================================================================

def _calibrate_ve04b_r1_targets() -> None:
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()

    def eval_minmax(obj: bpy.types.Object) -> tuple[Vector, Vector]:
        eo = obj.evaluated_get(deps)
        m = eo.to_mesh()
        xs = [v.co.x for v in m.vertices]
        ys = [v.co.y for v in m.vertices]
        zs = [v.co.z for v in m.vertices]
        eo.to_mesh_clear()
        return Vector((min(xs), min(ys), min(zs))), Vector((max(xs), max(ys), max(zs)))

    b_front = bpy.data.objects["Panel_Bumper_Front"]
    b_rear = bpy.data.objects["Panel_Bumper_Rear"]
    body = bpy.data.objects["Vehicle_Body"]
    mir = bpy.data.objects["Trim_Side_Mirrors"]
    doors_l = [bpy.data.objects["Panel_Door_FL"], bpy.data.objects["Panel_Door_RL"]]
    doors_r = [bpy.data.objects["Panel_Door_FR"], bpy.data.objects["Panel_Door_RR"]]

    for _ in range(4):
        _, fmax = eval_minmax(b_front)
        dx_f = 2.095 - fmax.x
        for v in b_front.data.vertices:
            if v.co.x > 2.04:
                v.co.x += dx_f
        b_front.data.update()

        rmin, _ = eval_minmax(b_rear)
        dx_r = X_REAR_MIN - rmin.x
        for v in b_rear.data.vertices:
            if v.co.x < -1.92:
                v.co.x += dx_r
        b_rear.data.update()

        bmin, bmax = eval_minmax(body)
        dz_roof = TARGET_HEIGHT_ROOF - bmax.z
        dz_clr = TARGET_CLEARANCE - bmin.z
        for v in body.data.vertices:
            if v.co.z > 1.455:
                v.co.z += dz_roof
            if v.co.z < 0.165:
                v.co.z += dz_clr
        body.data.update()

        max_y_curr = max(eval_minmax(o)[1].y for o in [body] + doors_l)
        dy_w = (TARGET_WIDTH_BODY * 0.5) - max_y_curr
        if abs(dy_w) > 0.0002:
            for o in doors_l:
                for v in o.data.vertices:
                    if v.co.y > 0.860:
                        v.co.y += dy_w
                o.data.update()
            for o in doors_r:
                for v in o.data.vertices:
                    if v.co.y < -0.860:
                        v.co.y -= dy_w
                o.data.update()

        _, mmax = eval_minmax(mir)
        dy_m = (TARGET_WIDTH_MIRRORS * 0.5) - mmax.y
        for v in mir.data.vertices:
            if v.co.y > 0.93:
                v.co.y += dy_m
        mir.data.update()

        bpy.context.view_layer.update()
        deps = bpy.context.evaluated_depsgraph_get()


def _create_or_update_camera(name: str, loc: tuple[float, float, float], target: tuple[float, float, float], col: bpy.types.Collection, lens: float = 55.0) -> bpy.types.Object:
    cam_obj = bpy.data.objects.get(name)
    if cam_obj is None:
        cd = bpy.data.cameras.new(f"{name}_Data")
        cam_obj = bpy.data.objects.new(name, cd)
    cd = cam_obj.data
    cd.type = "PERSP"
    cd.lens = lens
    cd.clip_start = 0.05
    cd.clip_end = 100.0
    cam_obj.location = Vector(loc)
    cam_obj.rotation_euler = (Vector(target) - cam_obj.location).to_track_quat("-Z", "Y").to_euler()
    _link_only(cam_obj, col)
    return cam_obj


def _setup_r1_inspection_cameras(scene: bpy.types.Scene, cols: dict[str, bpy.types.Collection]) -> None:
    """Keep all 12 VE-04B cameras unchanged and add dedicated R1 inspection cameras."""
    st = cols["STUDIO"]
    _create_or_update_camera("Camera_Close_Headlights", (3.05, -1.60, 1.02), (1.76, -0.52, 0.68), st, lens=70.0)
    _create_or_update_camera("Camera_Close_Frames_Pillars", (0.55, 2.85, 1.38), (-0.42, 0.64, 1.18), st, lens=65.0)
    _create_or_update_camera("Camera_Raking_Hood", (2.80, -1.90, 1.48), (1.35, 0.05, 0.84), st, lens=55.0)
    _create_or_update_camera("Camera_Raking_Rear", (-3.50, 2.20, 1.25), (-1.45, 0.10, 0.78), st, lens=55.0)
    scene.camera = bpy.data.objects["Camera_Front_3Q"]


def apply_ve04b_r1(save_blend_path: Path | None = None, finish: str = "vermelho") -> dict[str, Any]:
    scene, cols, root = _prepare_r1_scene_from_ve04b()
    mats = _ensure_r1_materials()

    _build_unibody_chassis_r1(cols, mats, root)
    _build_panel_hood_r1(cols, mats, root)
    _build_panel_fender_front_r1(cols, mats, root)
    _build_four_doors_r1(cols, mats, root)
    _build_fuel_flap_right_r1(cols, mats, root)
    _build_panel_bumper_front_r1(cols, mats, root)
    _build_panel_tailgate_r1(cols, mats, root)
    _build_panel_bumper_rear_r1(cols, mats, root)

    _build_glazing_and_dlo_r1(cols, mats, root)
    _build_angular_lights_r1(cols, mats, root)
    _build_exterior_trim_and_details_r1(cols, mats, root)

    _calibrate_ve04b_r1_targets()
    _setup_r1_inspection_cameras(scene, cols)
    set_body_finish(finish)

    bpy.context.view_layer.update()
    if save_blend_path is not None:
        save_blend_path.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(save_blend_path))

    return {"scene": scene.name, "objects": len(scene.objects), "finish": finish}


def _parse_args() -> argparse.Namespace:
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Refine VE-04B Polo Highline 2025 to VE-04B-R1")
    parser.add_argument("--out", type=Path, default=Path(__file__).resolve().parent.parent / "vehicle.blend")
    parser.add_argument("--finish", choices=["vermelho", "clay"], default="vermelho")
    return parser.parse_args(argv)


if __name__ == "__main__":
    args = _parse_args()
    res = apply_ve04b_r1(save_blend_path=args.out, finish=args.finish)
    print("Refined Polo Highline 2025 VE-04B-R1:", res, "->", args.out)
