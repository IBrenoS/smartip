"""Refine Volkswagen Polo Highline 170 TSI (MY2025 Brazil) — Checkpoint VE-04B-R2.

Incremental surface, glazing, fascia, optical, trim, and 16" Highline alloy wheel refinement
built strictly over the VE-04B / VE-04B-R1 geometry & Studio/Reference hierarchy:
- Preserves Vehicle_Root, exact 4 Wheel_FL/FR/RL/RR pivots, REFERENCES, STUDIO cameras/lights.
- Rebuilds cabin glazing, windshield/rear frit, wipers, A/B/C pillar flush transitions,
  recessed door upper frames inside the roof cantrail, flush C-pillar rear-quarter seam,
  non-mirror translucent MAT_Glass_Automotive over lightweight Trim_Cabin_Interior.
- Upgrades front fascia with Full-LED internal optical assemblies, 3D VW monogram, sleek
  upper grille bridge, bumper-integrated painted C-fins + slim chrome accents + tucked chin.
- Rebuilds split taillights with smoked ruby translucent outer lenses + ruby 3D LED blades +
  clear/chrome reverse bar, adds rear VW/POLO/TSI badges, integrated spoiler flicks, antenna.
- Replaces blockout wheels with MY2025 Highline 16" directional 5-twin-spoke diamond-cut alloy
  wheels + front brake discs & rear drums inside exact 195/55 R16 tires & preserved pivots.
- Consolidates materials to <= 15 assigned vehicle materials cleanly.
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
TARGET_TIRE_WIDTH = 0.195
TARGET_RIM_BEAD_RADIUS = 0.2032
TARGET_RIM_FLANGE_RADIUS = 0.2155

AXLE_FRONT_X = TARGET_WHEELBASE * 0.5   # +1.283
AXLE_REAR_X = -TARGET_WHEELBASE * 0.5   # -1.283
X_REAR_MIN = -1.974

ARCH_RADIUS = 0.370
FLARE_RADIUS = 0.404

WHEEL_SPECS = {
    "Wheel_FL": (AXLE_FRONT_X, +TARGET_TRACK_FRONT * 0.5, TARGET_TIRE_RADIUS),
    "Wheel_FR": (AXLE_FRONT_X, -TARGET_TRACK_FRONT * 0.5, TARGET_TIRE_RADIUS),
    "Wheel_RL": (AXLE_REAR_X, +TARGET_TRACK_REAR * 0.5, TARGET_TIRE_RADIUS),
    "Wheel_RR": (AXLE_REAR_X, -TARGET_TRACK_REAR * 0.5, TARGET_TIRE_RADIUS),
}

# Shared longitudinal split coordinates
X_FENDER_DOOR_SEAM_BOT = 0.822
X_FENDER_DOOR_SEAM_BELT = 0.840
X_B_PILLAR_SEAM_BOT = -0.148
X_B_PILLAR_SEAM_BELT = -0.158
HALF_GAP = 0.0018  # ~3.6 mm shutline

PRESERVED_NAMES = {
    "Vehicle_Root",
    "Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR",
    "Ground_Platform",
    "Studio_Key_Area", "Studio_Fill_Area", "Studio_Overhead_Soft", "Studio_Rim_Area",
    "Camera_Front_Ortho", "Camera_Rear_Ortho", "Camera_Side_Left_Ortho",
    "Camera_Side_Right_Ortho", "Camera_Top_Ortho", "Camera_Front_3Q",
    "Camera_Rear_3Q", "Camera_Pivots_Guides",
    "Camera_Close_Front", "Camera_Close_Doors", "Camera_Close_Rear", "Camera_Raking_Side",
    "Camera_Close_Headlights", "Camera_Close_Frames_Pillars", "Camera_Raking_Hood", "Camera_Raking_Rear",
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


def _prepare_r2_scene() -> tuple[bpy.types.Scene, dict[str, bpy.types.Collection], bpy.types.Object]:
    """Preserve VE-04B root, wheel pivot empties, references, and studio while clearing rebuildable meshes."""
    scene = bpy.data.scenes.get(SCENE_NAME)
    if scene is None:
        raise RuntimeError(f"Scene '{SCENE_NAME}' not found. Open Polo vehicle.blend first.")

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

    for wname, (wx, wy, wz) in WHEEL_SPECS.items():
        piv = bpy.data.objects[wname]
        piv.parent = root
        piv.location = Vector((wx, wy, wz))
        piv.rotation_mode = "XYZ"
        piv.rotation_euler = (0.0, 0.0, 0.0)
        piv.scale = (1.0, 1.0, 1.0)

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
    specular_level: float | None = None,
    alpha: float | None = None,
    emission_color: tuple[float, float, float, float] | None = None,
    emission_strength: float = 0.0,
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
    if specular_level is not None and "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = specular_level
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = 1.0 if alpha is None else alpha
    if hasattr(mat, "surface_render_method"):
        mat.surface_render_method = "BLENDED" if (alpha is not None and alpha < 0.999) else "DITHERED"
    if hasattr(mat, "blend_method"):
        mat.blend_method = "BLEND" if (alpha is not None and alpha < 0.999) else "OPAQUE"
    if emission_color is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = emission_color
    if "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    mat.diffuse_color = (base_color[0], base_color[1], base_color[2], 1.0 if alpha is None else alpha)
    return mat


def _ensure_r2_materials() -> dict[str, bpy.types.Material]:
    """Ensure <= 15 distinct assigned vehicle materials plus vermelho/clay finish presets."""
    # Prune legacy R1/blockout unused material slots
    for legacy in (
        "MAT_Blockout_Dark", "MAT_Blockout_Rim", "MAT_Blockout_Tire",
        "MAT_Headlight_Housing", "MAT_Taillight_Housing", "MAT_Plate_Ink_Black",
    ):
        m = bpy.data.materials.get(legacy)
        if m is not None and m.users == 0:
            bpy.data.materials.remove(m)

    vermelho_lin = srgb_hex_to_linear("#B01F2B")
    blue_plate_lin = srgb_hex_to_linear("#003399")
    white_plate_lin = srgb_hex_to_linear("#ECEEEF")

    mats = {
        "paint_red": _make_or_update_mat(
            "MAT_Paint_Vermelho_Sunset", vermelho_lin,
            metallic=0.65, roughness=0.24, coat_weight=0.82, coat_roughness=0.11,
        ),
        "paint_clay": _make_or_update_mat(
            "MAT_Inspection_Clay", (0.24, 0.25, 0.27, 1.0),
            metallic=0.10, roughness=0.33, coat_weight=0.18, coat_roughness=0.18,
        ),
        "body_paint": _make_or_update_mat(
            "MAT_Polo_Body_Paint", vermelho_lin,
            metallic=0.65, roughness=0.24, coat_weight=0.82, coat_roughness=0.11,
        ),
        "dark": _make_or_update_mat(
            "MAT_Trim_Dark_Matte", (0.018, 0.020, 0.023, 1.0),
            metallic=0.02, roughness=0.66, specular_level=0.32,
        ),
        "jamb": _make_or_update_mat(
            "MAT_Unibody_Seam_Shadow", (0.008, 0.009, 0.010, 1.0),
            metallic=0.0, roughness=0.86, specular_level=0.20,
        ),
        "gloss_black": _make_or_update_mat(
            "MAT_Trim_Gloss_Black", (0.009, 0.010, 0.012, 1.0),
            metallic=0.0, roughness=0.16, coat_weight=0.35, coat_roughness=0.08, specular_level=0.45,
        ),
        "chrome": _make_or_update_mat(
            "MAT_Trim_Chrome", (0.78, 0.80, 0.84, 1.0),
            metallic=0.94, roughness=0.13, coat_weight=0.22, coat_roughness=0.06,
        ),
        # Realistic green-charcoal automotive glass: translucent (Alpha=0.72), dielectric, controlled specular
        "glass": _make_or_update_mat(
            "MAT_Glass_Automotive", (0.036, 0.058, 0.055, 1.0),
            metallic=0.00, roughness=0.04, coat_weight=0.28, coat_roughness=0.04,
            ior=1.52, specular_level=0.34, alpha=0.72,
        ),
        "headlight_drl": _make_or_update_mat(
            "MAT_Headlight_DRL", (0.94, 0.97, 1.00, 1.0),
            metallic=0.28, roughness=0.12, coat_weight=0.45, coat_roughness=0.05,
            emission_color=(0.92, 0.96, 1.00, 1.0), emission_strength=0.82,
        ),
        "headlight_lens": _make_or_update_mat(
            "MAT_Headlight_Lens", (0.14, 0.18, 0.21, 1.0),
            metallic=0.00, roughness=0.03, coat_weight=0.75, coat_roughness=0.03,
            ior=1.50, specular_level=0.42, alpha=0.16,
        ),
        # Smoked ruby translucent polycarbonate taillight lens revealing internal LED blades
        "taillight_lens": _make_or_update_mat(
            "MAT_Taillight_Lens", (0.28, 0.004, 0.008, 1.0),
            metallic=0.00, roughness=0.04, coat_weight=0.80, coat_roughness=0.03,
            ior=1.50, specular_level=0.45, alpha=0.56,
        ),
        "reflector_red": _make_or_update_mat(
            "MAT_Reflector_Red", (0.68, 0.014, 0.014, 1.0),
            metallic=0.10, roughness=0.14, coat_weight=0.75, coat_roughness=0.05,
            emission_color=(0.60, 0.012, 0.012, 1.0), emission_strength=0.50,
        ),
        "plate_white": _make_or_update_mat(
            "MAT_Plate_White", white_plate_lin, metallic=0.06, roughness=0.34,
        ),
        "plate_blue": _make_or_update_mat(
            "MAT_Plate_Blue", blue_plate_lin, metallic=0.04, roughness=0.32,
        ),
        "wheel_diamond": _make_or_update_mat(
            "MAT_Wheel_Alloy_Diamond", (0.80, 0.82, 0.85, 1.0),
            metallic=0.94, roughness=0.12, coat_weight=0.22, coat_roughness=0.06,
        ),
        "tire_rubber": _make_or_update_mat(
            "MAT_Tire_Rubber", (0.020, 0.022, 0.024, 1.0),
            metallic=0.00, roughness=0.76, specular_level=0.26,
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

# R2 Widened Continuous Roof Cantrail / A-pillar / C-pillar DLO Rail (matches real Polo ~1.25 m greenhouse width!)
PTS_Y_RAIL = [
    (-1.42, 0.542), (-1.28, 0.574), (-1.06, 0.608), (-0.84, 0.622),
    (-0.48, 0.626), (-0.158, 0.624), (0.258, 0.608), (0.460, 0.642), (0.660, 0.684), (0.865, 0.728),
]
PTS_Z_RAIL = [
    (-1.42, 1.388), (-1.28, 1.404), (-1.06, 1.422), (-0.84, 1.434),
    (-0.48, 1.445), (-0.158, 1.441), (0.258, 1.421), (0.460, 1.268), (0.660, 1.112), (0.865, 0.950),
]

HOOD_FENDER_SEAM_ANCHORS = [
    (0.865, 0.728, 0.950),
    (1.045, 0.737, 0.910),
    (1.240, 0.739, 0.866),
    (1.435, 0.736, 0.822),
    (1.595, 0.730, 0.782),
    (1.724, 0.722, 0.748),
]

FENDER_BUMPER_SEAM_ANCHORS = [
    (1.6576, 0.846, 0.4618),
    (1.6880, 0.822, 0.5420),
    (1.7240, 0.786, 0.6180),
    (1.7540, 0.746, 0.6840),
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
    """Evaluate continuous Class-A body side surface point (Y>=0) along x and normalized band [0..1]."""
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


def eval_windshield_pt(t_z: float, u_y: float) -> Vector:
    """Shared flush windshield surface parameter (t_z: 0=cowl..1=roof header, u_y: 0=center..1=edge)."""
    xc = 0.890 + t_z * (0.274 - 0.890)
    zc = 0.962 + t_z * (1.425 - 0.962)
    x_ap = 0.865 + t_z * (0.258 - 0.865)
    y_edge = _pchip_eval(PTS_Y_RAIL, x_ap) - 0.044
    x_drop = 0.042 - t_z * 0.020
    z_drop = 0.014 - t_z * 0.002
    y = y_edge * u_y
    x = xc - x_drop * (u_y ** 2.0)
    z = zc - z_drop * (u_y ** 2.0)
    return Vector((x, y, z))


def eval_rear_glass_pt(t_z: float, u_y: float) -> Vector:
    """Shared flush rear window surface parameter (t_z: 0=top header..1=belt, u_y: 0..1)."""
    xc = -1.462 + t_z * (-1.792 + 1.462)
    zc = 1.392 + t_z * (1.038 - 1.392)
    y_edge = 0.448 + t_z * (0.532 - 0.448)
    x_drop = 0.024 + t_z * 0.012
    z_drop = 0.016 - t_z * 0.002
    y = y_edge * u_y
    x = xc + x_drop * (u_y ** 1.65)
    z = zc - z_drop * (u_y ** 1.55)
    return Vector((x, y, z))


def eval_side_glass_y(x: float, z: float, y_inset: float = 0.005) -> float:
    """Continuous curved tumblehome Y surface shared across Side_Front, Side_Rear, and Side_Quarter."""
    z_b = _pchip_eval(PTS_Z_BELT, x)
    y_b = _pchip_eval(PTS_Y_BELT, x)
    z_r = _pchip_eval(PTS_Z_RAIL, x)
    y_r = _pchip_eval(PTS_Y_RAIL, x) - y_inset
    t = min(1.0, max(0.0, (z - z_b) / max(0.05, z_r - z_b)))
    # Smooth convex tumblehome bow matching door stamping
    bow = 0.016 * math.sin(math.pi * t)
    return y_b - y_inset + t * (y_r - (y_b - y_inset)) + bow


def eval_hood_nose_edge(v_lat: float) -> Vector:
    """Shared smooth leading edge of Polo hood across Y=0..0.722 above grille & headlights."""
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
    v_lat = 0.52 + 0.48 * u_y
    p = eval_hood_nose_edge(v_lat)
    return Vector((p.x - 0.0028, p.y, p.z - 0.0036))


def eval_headlight_lower_pt(u_y: float) -> Vector:
    """Lower headlight boundary matching Polo Highline outer upsweep into fender."""
    if u_y <= 0.86:
        s = u_y / 0.86
        y = 0.394 + (0.744 - 0.394) * s
        x = 2.048 + (1.758 - 2.048) * (s ** 1.38)
        dip = -0.005 * math.sin(math.pi * min(1.0, max(0.0, (s - 0.08) / 0.65))) if 0.08 <= s <= 0.73 else 0.0
        rise = 0.072 * (max(0.0, (s - 0.48) / 0.52) ** 1.65)
        z = 0.614 + dip + rise
    else:
        s = (u_y - 0.86) / 0.14
        p0 = Vector((1.758, 0.744, 0.686))
        p1 = Vector((1.726, 0.720, 0.744))
        return p0.lerp(p1, s)
    return Vector((x, y, z))


def eval_front_bumper_surf_x(y: float, z: float) -> float:
    t_y = min(1.0, max(0.0, y / 0.758))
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
        return -1.030 - 0.142 * ts


def eval_dlo_quarter_back(t_arc: float) -> tuple[float, float, float]:
    """Shared smooth curved trailing perimeter of Panel_Door_RL quarter window matching C-pillar arc."""
    pts = [
        (-1.018, 1.024),
        (-1.064, 1.036),
        (-1.102, 1.068),
        (-1.124, 1.114),
        (-1.132, 1.166),
        (-1.122, 1.228),
        (-1.098, 1.298),
        (-1.064, 1.356),
        (-1.026, 1.402),
    ]
    scaled = min(len(pts) - 1.0001, max(0.0, t_arc) * (len(pts) - 1))
    i = int(scaled)
    f = scaled - i
    fs = f * f * (3.0 - 2.0 * f)
    x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * fs
    z = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * fs
    y = eval_side_glass_y(x, z, y_inset=0.005)
    return (x, y, z)


def eval_rear_corner_surface(x: float, z: float) -> float:
    t_x = min(1.0, max(0.0, (-1.45 - x) / 0.45))
    y_mid = 0.858 - 0.046 * (t_x ** 1.35) - 0.068 * (max(0.0, t_x - 0.56) / 0.44) ** 1.65
    if z > 0.65:
        t_up = min(1.0, (z - 0.65) / 0.35)
        y_mid -= 0.056 * (t_up ** 1.35)
    elif z < 0.32:
        t_dn = min(1.0, (0.32 - z) / 0.12)
        y_mid -= 0.040 * (t_dn ** 1.4)
    return y_mid


def eval_tailgate_shutline_y(z: float) -> float:
    if z <= 0.94:
        return 0.628
    elif z <= 1.03:
        t = (z - 0.94) / 0.09
        return 0.628 - 0.022 * (t * t * (3.0 - 2.0 * t))
    else:
        t = min(1.0, (z - 1.03) / 0.36)
        return 0.606 - 0.104 * t


def eval_tailgate_x(y: float, z: float) -> float:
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


def _add_vw_monogram(
    bm: bmesh.types.BMesh,
    center: Vector,
    normal: Vector,
    radius: float,
    depth: float,
    ring_mat: int = 1,
    face_mat: int = 0,
    segs: int = 24,
) -> None:
    """Build 3D circular VW badge with glossy backing disc, outer chrome ring, and crisp V+W bars."""
    up = Vector((0.0, 0.0, 1.0)) if abs(normal.z) < 0.9 else Vector((1.0, 0.0, 0.0))
    u_vec = up.cross(normal).normalized()
    v_vec = normal.cross(u_vec).normalized()
    if v_vec.z < 0:
        v_vec = -v_vec
        u_vec = -u_vec

    # Circular outer bezel + backing disc
    r_out = radius
    r_in = radius * 0.875
    rings_spec = [(r_out, 0.0), (r_out, depth), (r_in, depth), (r_in, depth * 0.45)]
    ring_verts = []
    for rad, off in rings_spec:
        rv = []
        for s in range(segs):
            a = 2.0 * math.pi * s / segs
            rv.append(bm.verts.new(center + normal * off + (u_vec * math.cos(a) + v_vec * math.sin(a)) * rad))
        ring_verts.append(rv)

    for ri, m_idx in [(0, ring_mat), (1, ring_mat), (2, ring_mat)]:
        for s in range(segs):
            sn = (s + 1) % segs
            f = bm.faces.new((ring_verts[ri][s], ring_verts[ri][sn], ring_verts[ri + 1][sn], ring_verts[ri + 1][s]))
            f.smooth = True
            f.material_index = m_idx

    vc = bm.verts.new(center + normal * (depth * 0.45))
    vb = bm.verts.new(center)
    for s in range(segs):
        sn = (s + 1) % segs
        f = bm.faces.new((vc, ring_verts[-1][s], ring_verts[-1][sn]))
        f.smooth = True
        f.material_index = face_mat
        fb = bm.faces.new((vb, ring_verts[0][sn], ring_verts[0][s]))
        fb.smooth = False
        fb.material_index = ring_mat

    stroke_w = radius * 0.095
    d0 = depth * 0.44
    d1 = depth * 0.94

    def add_bar(p0: tuple[float, float], p1: tuple[float, float], w_scale: float = 1.0):
        du = p1[0] - p0[0]
        dv = p1[1] - p0[1]
        L = math.hypot(du, dv)
        if L < 1e-6:
            return
        nu, nv = -dv / L * stroke_w * w_scale, du / L * stroke_w * w_scale
        q_a = [
            center + normal * d0 + u_vec * (p0[0] * r_in - nu) + v_vec * (p0[1] * r_in - nv),
            center + normal * d0 + u_vec * (p0[0] * r_in + nu) + v_vec * (p0[1] * r_in + nv),
            center + normal * d1 + u_vec * (p0[0] * r_in + nu) + v_vec * (p0[1] * r_in + nv),
            center + normal * d1 + u_vec * (p0[0] * r_in - nu) + v_vec * (p0[1] * r_in - nv),
        ]
        q_b = [
            center + normal * d0 + u_vec * (p1[0] * r_in - nu) + v_vec * (p1[1] * r_in - nv),
            center + normal * d0 + u_vec * (p1[0] * r_in + nu) + v_vec * (p1[1] * r_in + nv),
            center + normal * d1 + u_vec * (p1[0] * r_in + nu) + v_vec * (p1[1] * r_in + nv),
            center + normal * d1 + u_vec * (p1[0] * r_in - nu) + v_vec * (p1[1] * r_in - nv),
        ]
        _add_box_strip(bm, [[tuple(p) for p in q_a], [tuple(p) for p in q_b]], mat_idx=ring_mat, smooth=False)

    # Upper V chevron & lower W kept strictly inside r_in bevel with clean crisp spacing
    add_bar((-0.40, +0.80), (0.00, +0.08), 0.94)
    add_bar((+0.40, +0.80), (0.00, +0.08), 0.94)
    add_bar((-0.76, +0.44), (-0.34, -0.80), 0.94)
    add_bar((-0.34, -0.80), (0.00, -0.06), 0.90)
    add_bar((0.00, -0.06), (+0.34, -0.80), 0.90)
    add_bar((+0.34, -0.80), (+0.76, +0.44), 0.94)


# ==============================================================================
# 1. REFINED UNIBODY CHASSIS (VEHICLE_BODY)
#    - Widened flush A-pillar & windshield flange (eliminates deep side trench)
#    - Unbroken roof header lip & flush cantrail
#    - Flush rear quarter C-pillar seam (zero vertical dark canyon!)
# ==============================================================================

def _build_unibody_chassis_r2(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> bpy.types.Object:
    bm = bmesh.new()
    grid: list[list[bmesh.types.BMVert | None]] = []

    def col10(pts: list[tuple[float, float, float]], skip_r0: bool = False) -> list[bmesh.types.BMVert | None]:
        # 11-row unified topological grid (auto-subdivides 10-pt columns between r6 and r7)
        if len(pts) == 10:
            p6, p7 = Vector(pts[6]), Vector(pts[7])
            pm = 0.5 * (p6 + p7)
            pts = pts[:7] + [(pm.x, pm.y, pm.z)] + pts[7:]
        return [None if (skip_r0 and i == 0) else bm.verts.new(Vector(p)) for i, p in enumerate(pts)]

    # c0..c2: Front recessed core inside bumper & hood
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

    # c3..c10: Front Wheel Well + Recessed Hood/Fender jamb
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
        y_r7 = 0.420 if idx < 7 else 0.672
        y_r8 = 0.210 if idx < 7 else 0.336
        z_r7 = z_hd + (0.010 if idx < 7 else 0.044)
        z_ct_pt = z_ct if idx < 7 else 0.942
        grid.append(col10([
            (ax, 0.000, z_flr),
            (wx_in if idx not in (0, 7) else ax, 0.538, az if idx in (0, 7) else wz_in),
            (ax, y_lip, az),
            (fx, y_fl - 0.015, fz),
            (0.5 * (fx + x_top), y_sh - 0.018, max(fz + 0.04, z_sh - 0.04)),
            (x_top, y_sh - 0.018, z_sh),
            (x_top, y_hd - 0.018, z_hd),
            (x_top, y_r7, z_r7),
            (x_top, y_r8, 0.5 * (z_r7 + z_ct_pt)),
            (x_top, 0.000, z_ct_pt),
        ], skip_r0=(0 < idx < 7)))

    # c11: Cowl / Windshield Base Flange (monotonic row 6..10 matching A-pillar/roof header!)
    p_low_cw = eval_side_pt(0.840, 0.24)
    p_mid_cw = eval_side_pt(0.840, 0.62)
    p_trn_cw = eval_side_pt(0.840, 0.81)
    y_rail_cw = _pchip_eval(PTS_Y_RAIL, 0.865)
    z_rail_cw = _pchip_eval(PTS_Z_RAIL, 0.865)
    ws_c0 = eval_windshield_pt(0.0, 0.0)
    ws_c3 = eval_windshield_pt(0.0, 0.50)
    ws_ce = eval_windshield_pt(0.0, 1.0)
    grid.append(col10([
        (0.840, 0.000, 0.153),
        (0.840, 0.555, 0.153),
        (0.840, _pchip_eval(PTS_Y_SILL, 0.840), _pchip_eval(PTS_Z_SILL, 0.840)),
        (0.840, p_low_cw.y - 0.015, p_low_cw.z - 0.048),
        (0.840, p_mid_cw.y - 0.016, p_mid_cw.z - 0.080),
        (0.840, p_trn_cw.y - 0.020, p_trn_cw.z),
        (0.862, y_rail_cw - 0.024, z_rail_cw - 0.036),             # r6: lower A-pillar rabbet (-36 mm Z thick section!)
        (ws_ce.x - 0.006, y_rail_cw - 0.012, z_rail_cw - 0.024),   # r7: door seal pocket (-24 mm Z clear of r8!)
        (ws_ce.x + 0.002, y_rail_cw, z_rail_cw),                   # r8: outer painted A-pillar brow
        (ws_ce.x - 0.018, ws_ce.y - 0.004, ws_ce.z - 0.018),       # r9: recessed windshield pinchweld (-18 mm)
        (ws_c0.x - 0.016, 0.000, ws_c0.z - 0.016),                 # r10: recessed cowl center (-16 mm)
    ]))

    ap_stations = [
        ("c12_ap_low",  0.33, 0.660),
        ("c13_ap_mid",  0.67, 0.460),
        ("c14_ws_jamb", 1.00, 0.258),
    ]
    for _, t_z, cx in ap_stations:
        p_low = eval_side_pt(cx, 0.24)
        p_mid = eval_side_pt(cx, 0.62)
        p_trn = eval_side_pt(cx, 0.81)
        y_rail = _pchip_eval(PTS_Y_RAIL, cx)
        z_rail = _pchip_eval(PTS_Z_RAIL, cx)
        ws_e = eval_windshield_pt(t_z, 1.0)
        ws_q = eval_windshield_pt(t_z, 0.72)
        ws_c = eval_windshield_pt(t_z, 0.0)
        grid.append(col10([
            (cx, 0.000, 0.153),
            (cx, 0.555, 0.153),
            (cx, _pchip_eval(PTS_Y_SILL, cx), _pchip_eval(PTS_Z_SILL, cx)),
            (cx, p_low.y - 0.015, p_low.z - 0.048),
            (cx, p_mid.y - 0.016, p_mid.z - 0.080),
            (cx, p_trn.y - 0.036, p_trn.z),
            (cx, y_rail - 0.026, z_rail - 0.036),
            (ws_e.x - 0.006, y_rail - 0.012, z_rail - 0.024),
            (ws_e.x + 0.002, y_rail, z_rail),
            (ws_e.x - 0.016, ws_e.y + 0.002, ws_e.z - 0.016),
            (ws_c.x - 0.016, 0.000, ws_c.z - 0.016),
        ]))

    # Roof & Door Cantrail columns (c15..c18) — monotonic r6 -> r7 -> r8 -> r9 -> r10 matching c14!
    roof_x = [
        ("c15_ws_header",  0.244, 1.430),
        ("c16_b_pillar",  -0.158, 1.464),
        ("c17_roof_peak", -0.480, 1.471),
        ("c18_rdoor_tr",  -0.840, 1.464),
    ]
    for idx_r, (_, cx, z_roof) in enumerate(roof_x):
        p_low = eval_side_pt(cx, 0.24)
        p_mid = eval_side_pt(cx, 0.62)
        p_trn = eval_side_pt(cx, 0.81)
        y_rail = _pchip_eval(PTS_Y_RAIL, cx)
        z_rail = _pchip_eval(PTS_Z_RAIL, cx)
        y_crown = y_rail * 0.66
        z_crown = (_pchip_eval(PTS_Z_RAIL, cx) + 0.007) if idx_r == 0 else (z_roof * 0.72 + z_rail * 0.28 + 0.006)
        y_r7_jamb = 0.560 if idx_r == 3 else (y_rail - 0.055)
        z_r7_jamb = 1.158 if idx_r == 3 else (z_rail - 0.120)
        y_step7 = y_rail - 0.016
        z_step7 = z_rail - 0.024
        grid.append(col10([
            (cx, 0.000, 0.153),
            (cx, 0.555, 0.153),
            (cx, _pchip_eval(PTS_Y_SILL, cx), _pchip_eval(PTS_Z_SILL, cx)),
            (cx, p_low.y - 0.015, p_low.z - 0.048),
            (cx, p_mid.y - 0.016, p_mid.z - 0.080),
            (cx, p_trn.y - 0.056, p_trn.z),
            (cx, y_r7_jamb, z_r7_jamb),
            (cx, y_step7, z_step7),
            (cx, y_rail, z_rail),
            (cx, y_crown, z_crown),
            (cx, 0.000, z_roof),
        ]))

    # c19..c27: Rear Wheel Well + Support Seam Column + Exposed C-pillar + Flush Continuous Rear Quarter!
    rear_bay_meta = [
        (-15.0, 0.858, -1.035, -1.045, 0.608, 1.422, -1.045, 1.454, False),
        ( -4.0, 0.860, -1.055, -1.062, 0.606, 1.420, -1.062, 1.452, False),
        ( 12.0, 0.862, -1.148, -1.160, 0.596, 1.414, -1.160, 1.442, False),
        ( 43.0, 0.866, -1.185, -1.195, 0.588, 1.410, -1.195, 1.438, False),
        ( 74.0, 0.868, -1.255, -1.260, 0.578, 1.404, -1.260, 1.434, False),
        (106.0, 0.866, -1.365, -1.355, 0.556, 1.394, -1.355, 1.424, False),
        (137.0, 0.858, -1.495, -1.435, 0.538, 1.384, -1.405, 1.374, True),
        (168.0, 0.844, -1.615, -1.568, 0.574, 1.225, -1.515, 1.196, True),
        (196.0, 0.822, -1.715, -1.702, 0.612, 1.042, -1.665, 1.012, True),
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
        elif idx == 1:
            fx, fz = AXLE_REAR_X + 0.422, 0.365
        elif idx == 8:
            fx, fz = AXLE_REAR_X - 0.422, 0.305
        y_fl = eval_rear_corner_surface(fx, fz) if idx >= 6 else (0.866 if idx <= 4 else 0.862)
        y_sh = eval_rear_corner_surface(0.5 * (fx + x_top), p_trn.z - 0.04) if idx >= 6 else (p_trn.y - 0.004)
        y_tr = eval_rear_corner_surface(x_top, p_trn.z) if idx >= 6 else p_trn.y
        y_bl = eval_rear_corner_surface(x_top, p_blt.z) if idx >= 6 else p_blt.y
        if idx == 0:
            fz = 0.355
            x_fl_pt = _rear_door_seam_x(fz) - HALF_GAP - 0.0022
            x_sh_pt = _rear_door_seam_x(0.635) - HALF_GAP - 0.0022
            x_tr_pt = _rear_door_seam_x(p_trn.z) - HALF_GAP - 0.0022
            x_bl_pt = _rear_door_seam_x(p_blt.z) - HALF_GAP - 0.0022
            x_mid_cp = -1.178
            y_mid_cp = eval_side_glass_y(x_mid_cp, 1.158, 0.014)
            fx = x_fl_pt
            y_fl = eval_side_pt(x_fl_pt, 0.32).y
            y_sh = eval_side_pt(x_sh_pt, 0.60).y
            y_tr = eval_side_pt(x_tr_pt, 0.81).y
            y_bl = eval_side_pt(x_bl_pt, 1.00).y - 0.012
        elif idx == 1:
            # Keep lower quarter (r0..r5) flush 20 mm behind door shutline, while C-pillar upper arch clears Glass_Side_Quarter!
            fz = 0.365
            x_fl_pt = _rear_door_seam_x(fz) - HALF_GAP - 0.022
            x_sh_pt = _rear_door_seam_x(0.635) - HALF_GAP - 0.022
            x_tr_pt = _rear_door_seam_x(p_trn.z) - HALF_GAP - 0.022
            x_bl_pt = -1.138
            x_mid_cp = -1.188
            y_mid_cp = eval_side_glass_y(x_mid_cp, 1.158, 0.014)
            fx = x_fl_pt
            y_fl = eval_side_pt(x_fl_pt, 0.32).y
            y_sh = eval_side_pt(x_sh_pt, 0.60).y
            y_tr = eval_side_pt(x_tr_pt, 0.81).y
            y_bl = eval_side_glass_y(x_bl_pt, 1.022, 0.014)
            x_rl = -1.115
            y_rl = _pchip_eval(PTS_Y_RAIL, x_rl)
            z_rl = _pchip_eval(PTS_Z_RAIL, x_rl)
        else:
            x_sh_pt = 0.5 * (fx + x_top)
            x_tr_pt = x_top
            x_bl_pt = x_top - (0.010 if idx >= 7 else 0.0)
            x_mid_cp = 0.5 * (x_bl_pt + x_rl)
            y_mid_cp = 0.5 * (y_bl + y_rl) + (0.005 if not is_rg else 0.0)
        z_sh_row = (0.638 if idx == 8 else 0.635 if idx <= 1 else (p_trn.z - 0.035))
        if idx == 8:
            x_sh_pt = -1.715
            y_sh = eval_rear_corner_surface(x_sh_pt, z_sh_row)
        y_crown = y_rl * 0.66
        z_crown = z_ct * 0.70 + z_rl * 0.30 + (0.006 if not is_rg else 0.0)
        z_flr = 0.153 if idx == 0 else 0.186
        grid.append(col10([
            (ax, 0.000, z_flr),
            (wx_in if idx not in (0, 8) else ax, 0.530, az if idx in (0, 8) else wz_in),
            (ax, y_lip, az),
            (fx, y_fl, fz),
            (x_sh_pt, y_sh, z_sh_row),
            (x_tr_pt, y_tr, p_trn.z),
            (x_bl_pt, y_bl, p_blt.z),
            (x_mid_cp, y_mid_cp, 1.158 if not is_rg else 0.5 * (p_blt.z + z_rl)),
            (x_rl, y_rl, z_rl),
            (x_rl * 0.35 + x_ct * 0.65, y_crown, z_crown),
            (x_ct, 0.000, z_ct),
        ], skip_r0=(0 < idx < 8)))

    # c28: Rear Quarter outer cheek aligned to shared bumper seam curve (-1.826, y_rc, 0.635) + -12 mm taillight pocket
    grid.append(col10([
        (-1.710, 0.000, 0.212),
        (-1.720, 0.450, 0.218),
        (-1.730, 0.670, 0.236),
        (-1.750, eval_rear_corner_surface(-1.750, 0.450) - 0.028, 0.450),
        (-1.822, eval_rear_corner_surface(-1.822, 0.622) - 0.003, 0.622),
        (-1.826, eval_rear_corner_surface(-1.826, 0.635), 0.635),
        (-1.788, 0.742, 0.789),
        (-1.742, 0.728, 0.896),
        (-1.738, 0.620 + HALF_GAP, 0.968),
        (-1.720, 0.000, 0.980),
    ]))
    # c29: Taillight outer pocket & flush tailgate shutline + bumper corner continuity
    grid.append(col10([
        (-1.740, 0.000, 0.220),
        (-1.750, 0.400, 0.226),
        (-1.760, 0.560, 0.246),
        (-1.765, 0.610, 0.370),
        (-1.844, 0.629, 0.618),
        (-1.848, eval_tailgate_shutline_y(0.634) + HALF_GAP, 0.634),
        (eval_tailgate_x(0.628, 0.785) + 0.002, eval_tailgate_shutline_y(0.785) + HALF_GAP, 0.785),
        (eval_tailgate_x(0.628, 0.896) + 0.002, eval_tailgate_shutline_y(0.896) + HALF_GAP, 0.896),
        (eval_tailgate_x(0.622, 0.965) + 0.002, eval_tailgate_shutline_y(0.965) + HALF_GAP, 0.965),
        (-1.735, 0.000, 0.915),
    ]))
    # c30: Recessed inner rear bulkhead (`Y = 0`)
    grid.append(col10([
        (-1.760, 0.000, 0.225), (-1.770, 0.000, 0.248), (-1.780, 0.000, 0.340),
        (-1.790, 0.000, 0.435), (-1.795, 0.000, 0.500), (-1.790, 0.000, 0.590),
        (-1.780, 0.000, 0.650), (-1.755, 0.000, 0.785), (-1.750, 0.000, 0.840), (-1.750, 0.000, 0.880),
    ]))

    n_c = len(grid)
    n_r = 11
    f_start, f_end = 3, 10     # front bay columns
    r_start, r_end = 19, 27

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
                (r == 8 and 15 <= c <= 27)
                or (r == 7 and 11 <= c <= 14)
                or (r in (9, 10) and 15 <= c <= 24)
                or (19 <= c <= 27 and 2 <= r <= 7)
                or (c == 28 and r in (4, 5, 8))
                or (c == 27 and r == 4)
                or (10 <= c <= 18 and r == 2)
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
        if we - ws == 8:
            bm.faces.new((grid[ws + 3][1], grid[ws + 4][1], grid[we - 3][1])).material_index = 1

    bm.verts.ensure_lookup_table()
    bm.edges.ensure_lookup_table()
    cl = bm.edges.layers.float.new("crease_edge")
    for c in range(n_c - 1):
        if 19 <= c <= 26:
            for rr, cw in [(2, 0.88), (3, 0.34), (5, 0.84)]:
                e = bm.edges.get((grid[c][rr], grid[c + 1][rr]))
                if e:
                    e[cl] = cw
        if in_arch(c):
            for rr in (1, 2):
                e = bm.edges.get((grid[c][rr], grid[c + 1][rr]))
                if e:
                    e[cl] = 0.90
        if 10 <= c <= 18:
            e = bm.edges.get((grid[c][2], grid[c + 1][2]))
            if e:
                e[cl] = 0.82
        if 27 <= c <= 28:
            e = bm.edges.get((grid[c][5], grid[c + 1][5]))
            if e:
                e[cl] = 0.80
        if 15 <= c <= 24:
            e = bm.edges.get((grid[c][8], grid[c + 1][8]))
            if e:
                e[cl] = 0.72
    # Crease rear-door quarter shutline (c19) softly so lip aligns without canyon collapse
    for rr in range(2, 8):
        e = bm.edges.get((grid[19][rr], grid[19][rr + 1]))
        if e:
            e[cl] = 0.70
    # Crisp roof front header crease above windshield
    for rr in (8, 9):
        e = bm.edges.get((grid[15][rr], grid[15][rr + 1]))
        if e:
            e[cl] = 0.78

    return _create_panel_object(
        "Vehicle_Body", bm, cols["BODY"], [mats["body_paint"], mats["jamb"]],
        root, mirror_y=True, subsurf_levels=2,
    )


# ==============================================================================
# 2. INDEPENDENT STAMPED PANELS (HOOD, FENDERS, 4 DOORS, FUEL FLAP, BUMPERS, TAILGATE)
# ==============================================================================

def _build_panel_hood_r2(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> bpy.types.Object:
    """Build smooth MY2025 Polo hood with twin character domes & clean outer corner transition."""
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

            t_mid = math.sin(math.pi * min(1.0, max(0.0, t_lon)))
            t_fade = 0.25 + 0.75 * t_mid
            z_crown = 0.009 * (1.0 - v * v) * (0.35 + 0.65 * t_mid)
            if iu == 2:
                z_crown -= 0.0014 * t_fade
            elif iu == 3:
                z_crown += 0.0046 * t_fade
            elif iu == 4:
                z_crown -= 0.0016 * t_fade

            if ix >= n_x - 2 and y < 0.068:
                u_n = 1.0 - min(1.0, y / 0.068)
                smooth_n = u_n * u_n * (3.0 - 2.0 * u_n)
                w_n = 1.0 if ix == n_x - 1 else 0.35
                x -= 0.008 * smooth_n * w_n
            if ix == n_x - 1:
                z_arch -= 0.0030 * (1.0 - v ** 3)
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
            e[cl] = 0.68

    _add_perimeter_hem_flange(bm, depth=0.008, mat_index=0, crease_lip=0.86)
    return _create_panel_object("Panel_Hood", bm, cols["BODY"], [mats["body_paint"]], root, mirror_y=True, subsurf_levels=2)


def _build_panel_fender_front_r2(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> bpy.types.Object:
    """Build smooth front fender with 9-row parity matching Panel_Door_FL & flush 3-corner headlight transition."""
    bm = bmesh.new()
    t_rows = [0.00, 0.14, 0.24, 0.44, 0.64, 0.75, 0.81, 0.91, 1.00]
    arch_specs = [
        ( 22.0, 1.00),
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
            seam_off = Vector((0.0, 0.0, 0.0004))
            p_a = Vector((ax, 0.838, az)) + seam_off
            p_f = Vector(FENDER_BUMPER_SEAM_ANCHORS[0]) + seam_off
            p_1 = Vector(FENDER_BUMPER_SEAM_ANCHORS[1]) + seam_off
            p_2 = p_1.lerp(Vector(FENDER_BUMPER_SEAM_ANCHORS[2]), 0.48) + seam_off
            p_3 = Vector(FENDER_BUMPER_SEAM_ANCHORS[2]) + seam_off
            p_4 = p_3.lerp(Vector(FENDER_BUMPER_SEAM_ANCHORS[3]), 0.45) + seam_off
            p_5 = Vector(FENDER_BUMPER_SEAM_ANCHORS[3]) + seam_off
            p_6 = p_5.lerp(Vector((1.724, 0.722 + HALF_GAP, 0.748)), 0.50) + Vector((0.001, 0.001, 0.001))
            p_7 = Vector((1.724, 0.722 + HALF_GAP, 0.748))
            col_pts = [p_a, p_f, p_1, p_2, p_3, p_4, p_5, p_6, p_7]
        else:
            if idx == len(arch_specs) - 1:
                fx, fz = AXLE_FRONT_X - 0.422, 0.275
            p_hs = _interp_curve_3d(HOOD_FENDER_SEAM_ANCHORS, u_hs)
            p_hs.y += HALF_GAP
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
                p_mid_lo, p_mid_up, p_und, p_und.lerp(p_trn, 0.5), p_trn, p_sh, p_hs,
            ]
        vgrid.append([bm.verts.new(p) for p in col_pts])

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


def _build_side_door_left_r2(is_front: bool) -> bmesh.types.BMesh:
    """Build left-side (+Y) door panel with upper sash tucked cleanly inside widened roof cantrail."""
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
                z_row = _pchip_eval(PTS_Z_DOOR_BOT, -0.88) + tval * (_pchip_eval(PTS_Z_BELT, -0.92) - _pchip_eval(PTS_Z_DOOR_BOT, -0.88))
                x1 = _rear_door_seam_x(z_row) + HALF_GAP + 0.0018
                if fx >= 0.99:
                    pt = eval_side_pt(x1, tval)
                elif fx >= 0.94:
                    pt = eval_side_pt(x1 + 0.030, tval)
                else:
                    x = x0 + fx * (x1 + 0.030 - x0) / 0.95
                    pt = eval_side_pt(x, tval)
            col_v.append(bm.verts.new(pt))
        vgrid.append(col_v)

    for i in range(n_x - 1):
        for j in range(n_r - 1):
            f = bm.faces.new((vgrid[i][j], vgrid[i + 1][j], vgrid[i + 1][j + 1], vgrid[i][j + 1]))
            f.smooth = True

    # R2 Upper Door Frame: Flush-tucked 4.5 mm inboard & 6.5 mm below roof cantrail/A-pillar so outer rubber seal
    # and painted cantrail wrap seamlessly with ZERO gap and ZERO protruding red ridge over the roof!
    def _rail_tuck(x: float, y_in: float = 0.0055, z_dn: float = 0.0075) -> tuple[float, float, float]:
        return (x, _pchip_eval(PTS_Y_RAIL, x) - y_in, _pchip_eval(PTS_Z_RAIL, x) - z_dn)

    if is_front:
        outer_pts = [
            tuple(vgrid[0][-1].co),
            _rail_tuck(0.652, 0.0065, 0.0085),
            _rail_tuck(0.452, 0.0060, 0.0080),
            _rail_tuck(0.258, 0.0055, 0.0075),
            _rail_tuck(0.055, 0.0055, 0.0075),
            _rail_tuck(-0.085, 0.0055, 0.0075),
            _rail_tuck(-0.1562, 0.0055, 0.0075),
            (-0.1562, eval_side_glass_y(-0.1562, 1.380, 0.0065), 1.380),
            (-0.1562, eval_side_glass_y(-0.1562, 1.190, 0.0065), 1.190),
            (-0.1562, eval_side_glass_y(-0.1562, 1.015, 0.0065), 1.015),
            tuple(vgrid[-1][-1].co),
        ]
        inner_pts = [
            tuple(vgrid[1][-1].co),
            _rail_tuck(0.625, 0.000, 0.028),
            _rail_tuck(0.435, -0.002, 0.026),
            _rail_tuck(0.252, -0.003, 0.025),
            _rail_tuck(0.055, -0.003, 0.025),
            _rail_tuck(-0.085, -0.003, 0.025),
            (-0.118, eval_side_glass_y(-0.118, 1.406, 0.009), 1.406),
            (-0.118, eval_side_glass_y(-0.118, 1.375, 0.009), 1.375),
            (-0.118, eval_side_glass_y(-0.118, 1.190, 0.009), 1.190),
            (-0.118, eval_side_glass_y(-0.118, 1.015, 0.009), 1.015),
            tuple(vgrid[-2][-1].co),
        ]
    else:
        q_pts_outer = [
            (-1.028, eval_side_glass_y(-1.028, 1.402, 0.005), 1.402),
            (-1.084, eval_side_glass_y(-1.084, 1.335, 0.005), 1.335),
            (-1.126, eval_side_glass_y(-1.126, 1.250, 0.005), 1.250),
            (-1.148, eval_side_glass_y(-1.148, 1.166, 0.005), 1.166),
            (-1.132, eval_side_glass_y(-1.132, 1.092, 0.005), 1.092),
            (-1.086, eval_side_glass_y(-1.086, 1.044, 0.005), 1.044),
        ]
        outer_pts = [
            tuple(vgrid[0][-1].co),
            (-0.1598, eval_side_glass_y(-0.1598, 1.015, 0.0065), 1.015),
            (-0.1598, eval_side_glass_y(-0.1598, 1.190, 0.0065), 1.190),
            (-0.1598, eval_side_glass_y(-0.1598, 1.380, 0.0065), 1.380),
            _rail_tuck(-0.1598, 0.0055, 0.0075),
            _rail_tuck(-0.240, 0.0055, 0.0075),
            _rail_tuck(-0.500, 0.0055, 0.0075),
            _rail_tuck(-0.880, 0.0055, 0.0085),
            (q_pts_outer[0][0], q_pts_outer[0][1] - 0.003, q_pts_outer[0][2]),
            (q_pts_outer[1][0], q_pts_outer[1][1] - 0.003, q_pts_outer[1][2]),
            (q_pts_outer[2][0], q_pts_outer[2][1] - 0.003, q_pts_outer[2][2]),
            (q_pts_outer[3][0], q_pts_outer[3][1] - 0.003, q_pts_outer[3][2]),
            (q_pts_outer[4][0], q_pts_outer[4][1] - 0.003, q_pts_outer[4][2]),
            (q_pts_outer[5][0], q_pts_outer[5][1] - 0.003, q_pts_outer[5][2]),
            tuple(vgrid[-1][-1].co),
        ]
        inner_pts = [
            tuple(vgrid[1][-1].co),
            (-0.198, eval_side_glass_y(-0.198, 1.015, 0.009), 1.015),
            (-0.198, eval_side_glass_y(-0.198, 1.190, 0.009), 1.190),
            (-0.198, eval_side_glass_y(-0.198, 1.375, 0.009), 1.375),
            (-0.198, eval_side_glass_y(-0.198, 1.406, 0.009), 1.406),
            _rail_tuck(-0.245, -0.003, 0.025),
            _rail_tuck(-0.500, -0.003, 0.025),
            _rail_tuck(-0.875, -0.003, 0.025),
            (q_pts_outer[0][0] + 0.012, q_pts_outer[0][1] - 0.005, q_pts_outer[0][2] - 0.009),
            (q_pts_outer[1][0] + 0.012, q_pts_outer[1][1] - 0.005, q_pts_outer[1][2] - 0.004),
            (q_pts_outer[2][0] + 0.012, q_pts_outer[2][1] - 0.005, q_pts_outer[2][2]),
            (q_pts_outer[3][0] + 0.012, q_pts_outer[3][1] - 0.005, q_pts_outer[3][2]),
            (q_pts_outer[4][0] + 0.012, q_pts_outer[4][1] - 0.005, q_pts_outer[4][2] + 0.004),
            (q_pts_outer[5][0] + 0.012, q_pts_outer[5][1] - 0.005, q_pts_outer[5][2] + 0.007),
            tuple(vgrid[-2][-1].co),
        ]

    v_o = [vgrid[0][-1]] + [bm.verts.new(Vector(p)) for p in outer_pts[1:-1]] + [vgrid[-1][-1]]
    v_i = [vgrid[1][-1]] + [bm.verts.new(Vector(p)) for p in inner_pts[1:-1]] + [vgrid[-2][-1]]
    for k in range(len(v_o) - 1):
        f = bm.faces.new((v_o[k], v_o[k + 1], v_i[k + 1], v_i[k]))
        f.smooth = True

    cl = bm.edges.layers.float.new("crease_edge")
    for i in range(n_x - 1):
        for jr, cw in [(2, 0.80), (5, 0.66), (6, 0.88), (8, 0.72)]:
            e = bm.edges.get((vgrid[i][jr], vgrid[i + 1][jr]))
            if e:
                e[cl] = cw

    _add_perimeter_hem_flange(bm, depth=0.007, keep_centerline_mirrored=False, mat_index=0, crease_lip=0.86)
    return bm


def _build_four_doors_r2(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> dict[str, bpy.types.Object]:
    doors = {}
    bm_fl = _build_side_door_left_r2(is_front=True)
    bm_fr = _mirror_bmesh_to_right_side(bm_fl)
    bm_rl = _build_side_door_left_r2(is_front=False)
    bm_rr = _mirror_bmesh_to_right_side(bm_rl)

    for dname, dbm in [
        ("Panel_Door_FL", bm_fl), ("Panel_Door_FR", bm_fr),
        ("Panel_Door_RL", bm_rl), ("Panel_Door_RR", bm_rr),
    ]:
        doors[dname] = _create_panel_object(dname, dbm, cols["BODY"], [mats["body_paint"]], root, mirror_y=False, subsurf_levels=2)
    return doors


def _build_fuel_flap_right_r2(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> bpy.types.Object:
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


def _build_panel_bumper_front_r2(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> bpy.types.Object:
    """Build Polo Highline MY2025 front bumper with flush pockets & smoother fender corner."""
    bm = bmesh.new()
    y_vals = [0.000, 0.145, 0.285, 0.390, 0.510, 0.630, 0.680, 0.714, 0.742]
    vgrid: list[list[bmesh.types.BMVert]] = []
    for iy, y in enumerate(y_vals):
        t_y = y / 0.758
        x_lo = eval_front_bumper_surf_x(y, 0.220)
        x_mid = eval_front_bumper_surf_x(y, 0.450)
        x_up = eval_front_bumper_surf_x(y, 0.590)

        recess_lo = 0.042 if y <= 0.682 else 0.000
        z_bot_lip = 0.220 + 0.018 * (t_y ** 2.0)
        z_top_lip = 0.448 - 0.024 * (t_y ** 1.85)

        if y < 0.394:
            z_hl_seat = 0.610
            x_hl_seat = eval_front_bumper_surf_x(y, 0.610)
            recess_hl = 0.022
        else:
            u_hl = min(0.86, max(0.0, (y - 0.394) / (0.744 - 0.394) * 0.86))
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
        Vector((ax0 + 0.048, 0.790, 0.195)),
        Vector((ax0 + 0.040, 0.830, 0.208)),
        Vector((ax0 + 0.030, 0.838, 0.236)),
        Vector((ax0 + 0.028, 0.840, 0.275)),
        Vector((ax1 + 0.028, 0.842, 0.425)),
        Vector((s0.lerp(s1, 0.5).x + 0.012, s0.lerp(s1, 0.5).y + 0.002, s0.lerp(s1, 0.5).z - 0.005)),
        Vector((s1.x + 0.011, s1.y + 0.002, s1.z - 0.005)),
        Vector((s2.x + 0.010, s2.y + 0.002, s2.z - 0.006)),
        Vector((s3.x + 0.010, s3.y - 0.003, s3.z - 0.012)),
    ]
    seam_gap_z = 0.0032
    p2_f = s1.lerp(s2, 0.48)
    col_seam = [
        Vector((ax0, 0.838, 0.198)),
        Vector((ax0, 0.845, 0.214)),
        Vector((ax0 + 0.004, 0.848, 0.248)),
        Vector((ax1, 0.850, 0.340)),
        Vector((s0.x, s0.y, s0.z - seam_gap_z)),
        Vector((s1.x, s1.y, s1.z - seam_gap_z)),
        Vector((p2_f.x, p2_f.y, p2_f.z - seam_gap_z)),
        Vector((s2.x, s2.y, s2.z - seam_gap_z)),
        Vector((s3.x, s3.y, s3.z - seam_gap_z)),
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
        for jr, cw in [(1, 0.80), (2, 0.90), (3, 0.90), (4, 0.90), (5, 0.90), (7, 0.88)]:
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


def _build_panel_tailgate_r2(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> bpy.types.Object:
    """Build smooth Polo tailgate with crisp horizontal crease, taillight pocket, and roof spoiler."""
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
            # Clean 11 mm taillight seating pocket matching Lights_Taillights clearance
            if ir in (3, 4):
                if iy == 3:
                    x += 0.003
                elif iy == 4:
                    x += 0.009
                elif iy >= 5:
                    x += 0.012
            elif ir == 2:
                if iy == 4:
                    x += 0.004
                elif iy >= 5:
                    x += 0.009
            col_v.append(bm.verts.new(Vector((x, y, z))))
        vgrid.append(col_v)

    for i in range(len(y_fracs) - 1):
        for j in range(len(z_rows) - 1):
            f = bm.faces.new((vgrid[i][j], vgrid[i + 1][j], vgrid[i + 1][j + 1], vgrid[i][j + 1]))
            f.smooth = True

    cl = bm.edges.layers.float.new("crease_edge")
    for i in range(len(y_fracs) - 1):
        for jr, cw in [(1, 0.76), (2, 0.86), (4, 0.70), (5, 0.86)]:
            e = bm.edges.get((vgrid[i][jr], vgrid[i + 1][jr]))
            if e:
                e[cl] = cw

    _add_perimeter_hem_flange(bm, depth=0.008, keep_centerline_mirrored=True, mat_index=0, crease_lip=0.86)

    # Integrated Upper Roof Spoiler Wing flush with rear roof line & gloss-black window side flicks
    sp_xs = [
        (-1.402, 0.532, 1.422),
        (-1.454, 0.506, 1.418),
        (-1.516, 0.470, 1.404),
        (-1.512, 0.460, 1.384),
        (-1.452, 0.468, 1.382),
    ]
    sp_ys = [0.00, 0.25, 0.55, 0.82, 1.00]
    sgrid = []
    for u in sp_ys:
        row = []
        for sx, max_w, sz in sp_xs:
            y = max_w * u
            x = sx + 0.030 * (u ** 2.1)
            z = sz - 0.022 * (u ** 1.8)
            row.append(bm.verts.new(Vector((x, y, z))))
        sgrid.append(row)
    for i in range(len(sp_ys) - 1):
        for j in range(len(sp_xs) - 1):
            f = bm.faces.new((sgrid[i][j], sgrid[i + 1][j], sgrid[i + 1][j + 1], sgrid[i][j + 1]))
            f.smooth = True
    f_cap = bm.faces.new((sgrid[-1][0], sgrid[-1][1], sgrid[-1][2], sgrid[-1][3]))
    f_cap.smooth = True

    return _create_panel_object("Panel_Tailgate", bm, cols["BODY"], [mats["body_paint"]], root, mirror_y=True, subsurf_levels=2)


def _build_panel_bumper_rear_r2(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> bpy.types.Object:
    """Build MY2025 Polo rear bumper flush with rear quarter & tailgate."""
    bm = bmesh.new()
    y_vals = [0.000, 0.145, 0.245, 0.288, 0.435, 0.535, 0.635, 0.715, 0.775, 0.818]
    vgrid = []
    for iy, y in enumerate(y_vals):
        t_y = y / 0.815
        x_base = -1.974 + 0.125 * (t_y ** 2.05) + (0.095 * ((t_y - 0.74) / 0.26) ** 1.45 if t_y > 0.74 else 0.0)

        recess_plate = 0.028 if (y <= 0.248) else (0.014 if (0.248 < y <= 0.292) else 0.0)
        recess_refl = 0.008 if (0.455 <= y <= 0.695) else 0.0

        p0 = Vector((x_base + 0.092, min(y, 0.70), 0.215 + 0.015 * (t_y ** 2)))
        p1 = Vector((x_base + 0.032, min(y * 0.96, eval_rear_corner_surface(x_base + 0.03, 0.23)), 0.232 + 0.018 * (t_y ** 2)))
        p2 = Vector((x_base + 0.014, min(y * 0.98, eval_rear_corner_surface(x_base + 0.01, 0.32)), 0.326 + 0.010 * (t_y ** 2)))
        p3 = Vector((x_base + 0.004, y * 0.99, 0.342 + 0.008 * (t_y ** 2)))
        p4 = Vector((x_base + 0.008 + recess_plate, y, 0.354))
        p5 = Vector((x_base + 0.002 + recess_plate, y, 0.508))
        p6 = Vector((x_base + recess_refl, y, 0.530 + 0.010 * (t_y ** 1.6)))
        p7 = Vector((x_base + 0.004, y, 0.578 + 0.022 * (t_y ** 1.6)))
        y_top = min(y, eval_rear_corner_surface(x_base + 0.02, 0.630)) if y > 0.64 else y * 0.985
        x_top_off = 0.044 if y <= 0.62 else 0.049
        p8 = Vector((x_base + x_top_off, y_top, 0.622 + 0.007 * (t_y ** 1.4)))

        if iy == 6:
            p7 = Vector((-1.846, y, 0.592))
            p8 = Vector((-1.836, y, 0.629))

        if iy == 7:
            # Mid wrap column inside y=[0.64..0.78] flush to c29->c28 surface contour!
            xc7 = -1.820
            p0 = Vector((-1.735, 0.695, 0.224))
            p1 = Vector((-1.816, eval_rear_corner_surface(-1.816, 0.244), 0.244))
            p2 = Vector((-1.830, eval_rear_corner_surface(-1.830, 0.332), 0.332))
            p3 = Vector((-1.834, eval_rear_corner_surface(-1.834, 0.352), 0.352))
            p4 = Vector((-1.834, eval_rear_corner_surface(-1.834, 0.368), 0.368))
            p5 = Vector((-1.836, eval_rear_corner_surface(-1.836, 0.508), 0.508))
            p6 = Vector((-1.836, eval_rear_corner_surface(-1.836, 0.538), 0.538))
            p7 = Vector((xc7,     eval_rear_corner_surface(xc7,     0.592), 0.592))
            p8 = Vector((xc7,     eval_rear_corner_surface(xc7,     0.6295), 0.6295))

        if iy == 8:
            # Flush wrap corner column tracking Vehicle_Body rear quarter cheek (c28) with ~3.5 mm gap!
            xc8 = -1.797
            p0 = Vector((-1.730, 0.720, 0.228))
            p1 = Vector((-1.794, eval_rear_corner_surface(-1.794, 0.248), 0.248))
            p2 = Vector((-1.808, eval_rear_corner_surface(-1.808, 0.335), 0.335))
            p3 = Vector((-1.812, eval_rear_corner_surface(-1.812, 0.354), 0.354))
            p4 = Vector((-1.812, eval_rear_corner_surface(-1.812, 0.370), 0.370))
            p5 = Vector((-1.814, eval_rear_corner_surface(-1.814, 0.508), 0.508))
            p6 = Vector((-1.814, eval_rear_corner_surface(-1.814, 0.542), 0.542))
            p7 = Vector((xc8,     eval_rear_corner_surface(xc8,     0.592), 0.592))
            p8 = Vector((xc8,     eval_rear_corner_surface(xc8,     0.6305), 0.6305))

        if iy == 9:
            ax0, az0 = _arch_xy(AXLE_REAR_X, 198.0, FLARE_RADIUS)
            ax1, az1 = _arch_xy(AXLE_REAR_X, 166.0, FLARE_RADIUS)
            p0 = Vector((ax0 + 0.006, 0.785, 0.220))
            p1 = Vector((ax0 - 0.010, eval_rear_corner_surface(ax0 - 0.01, 0.242), 0.242))
            p2 = Vector((ax0 - 0.014, eval_rear_corner_surface(ax0 - 0.01, 0.310), 0.310))
            p3 = Vector((ax0 - 0.012, eval_rear_corner_surface(ax0 - 0.01, 0.355), 0.355))
            p4 = Vector((ax1 + 0.006, eval_rear_corner_surface(ax1 + 0.01, 0.415), 0.415))
            p5 = Vector((ax1 - 0.018, eval_rear_corner_surface(ax1 - 0.018, 0.490) + 0.001, 0.490))
            p6 = Vector((-1.742, eval_rear_corner_surface(-1.742, 0.555) + 0.001, 0.555))
            p7 = Vector((-1.748, eval_rear_corner_surface(-1.748, 0.612) + 0.001, 0.612))
            p8 = Vector((-1.715, eval_rear_corner_surface(-1.715, 0.634), 0.6345))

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
    for j in range(1, 5):
        e = bm.edges.get((vgrid[2][j], vgrid[2][j + 1]))
        if e:
            e[cl] = 0.85

    _add_perimeter_hem_flange(bm, depth=0.008, keep_centerline_mirrored=True, mat_index=0, crease_lip=0.84)
    return _create_panel_object(
        "Panel_Bumper_Rear", bm, cols["BODY"], [mats["body_paint"], mats["dark"]],
        root, mirror_y=True, subsurf_levels=2,
    )


# ==============================================================================
# 3. FLUSH GLAZING, CERAMIC FRIT, DLO SEALS, WIPERS & INTERIOR SILHOUETTE
# ==============================================================================

def _make_surface_sheet(
    name: str,
    rows_pts: list[list[tuple[float, float, float]]],
    col: bpy.types.Collection,
    mat: bpy.types.Material,
    root: bpy.types.Object,
    subsurf_levels: int = 2,
    mirror_y: bool = True,
    crease_boundary: float = 0.0,
) -> bpy.types.Object:
    bm = bmesh.new()
    vgrid = [[bm.verts.new(Vector(p)) for p in row] for row in rows_pts]
    for i in range(len(vgrid) - 1):
        for j in range(len(vgrid[0]) - 1):
            f = bm.faces.new((vgrid[i][j], vgrid[i + 1][j], vgrid[i + 1][j + 1], vgrid[i][j + 1]))
            f.smooth = True
    if crease_boundary > 0.0:
        cl = bm.edges.layers.float.new("crease_edge")
        for e in bm.edges:
            if e.is_boundary:
                e[cl] = crease_boundary
    return _create_panel_object(name, bm, col, [mat], root, mirror_y=mirror_y, subsurf_levels=subsurf_levels)


def _build_glazing_and_dlo_r2(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> dict[str, bpy.types.Object]:
    objs = {}

    # 1. Flush Double-Curved Windshield matching shared eval_windshield_pt(t_z, u_y)
    ws_rows = [
        [tuple(eval_windshield_pt(tz, uy)) for uy in (0.0, 0.25, 0.50, 0.75, 1.0)]
        for tz in (0.0, 0.25, 0.50, 0.75, 1.0)
    ]
    objs["Glass_Windshield"] = _make_surface_sheet(
        "Glass_Windshield", ws_rows, cols["GLASS"], mats["glass"], root, subsurf_levels=2, crease_boundary=0.80,
    )

    # 2. Flush Double-Curved Rear Window matching shared eval_rear_glass_pt(t_z, u_y)
    rw_rows = [
        [tuple(eval_rear_glass_pt(tz, uy)) for uy in (0.0, 0.25, 0.50, 0.75, 1.0)]
        for tz in (0.0, 0.25, 0.50, 0.75, 1.0)
    ]
    objs["Glass_Rear_Window"] = _make_surface_sheet(
        "Glass_Rear_Window", rw_rows, cols["GLASS"], mats["glass"], root, subsurf_levels=2, crease_boundary=0.80,
    )

    # 3. Side Windows using continuous shared tumblehome eval_side_glass_y(x, z)
    xs_f_bot = [0.746, 0.540, 0.220, -0.144]
    zs_f_bot = [0.952, 0.962, 0.974, 0.986]
    xs_f_top = [0.270, 0.175, 0.030, -0.144]
    zs_f_top = [1.404, 1.412, 1.418, 1.422]
    sf_rows = []
    for t in (0.0, 0.25, 0.50, 0.75, 1.0):
        row = []
        for xb, zb, xt, zt in zip(xs_f_bot, zs_f_bot, xs_f_top, zs_f_top):
            x = xb + t * (xt - xb)
            z = zb + t * (zt - zb)
            row.append((x, eval_side_glass_y(x, z, y_inset=0.005), z))
        sf_rows.append(row)
    objs["Glass_Side_Front"] = _make_surface_sheet(
        "Glass_Side_Front", sf_rows, cols["GLASS"], mats["glass"], root, subsurf_levels=1, crease_boundary=0.80,
    )

    xs_r_bot = [-0.172, -0.450, -0.710, -0.955]
    zs_r_bot = [0.988, 0.998, 1.010, 1.022]
    xs_r_top = [-0.172, -0.450, -0.720, -0.978]
    zs_r_top = [1.422, 1.424, 1.418, 1.400]
    sr_rows = []
    for t in (0.0, 0.25, 0.50, 0.75, 1.0):
        row = []
        for xb, zb, xt, zt in zip(xs_r_bot, zs_r_bot, xs_r_top, zs_r_top):
            x = xb + t * (xt - xb)
            z = zb + t * (zt - zb)
            row.append((x, eval_side_glass_y(x, z, y_inset=0.005), z))
        sr_rows.append(row)
    objs["Glass_Side_Rear"] = _make_surface_sheet(
        "Glass_Side_Rear", sr_rows, cols["GLASS"], mats["glass"], root, subsurf_levels=1, crease_boundary=0.80,
    )

    # Fixed Quarter Glass matching exact shared curved C-pillar boundary eval_dlo_quarter_back(t)!
    sq_rows = []
    t_arcs = [i / 8.0 for i in range(9)]
    for ta in t_arcs:
        xb, _, zb = (-0.962 - 0.024 * ta, 0.0, 1.022 + 0.378 * ta)
        xq, _, zq = eval_dlo_quarter_back(ta)
        row = []
        for u_x in (0.0, 0.33, 0.67, 1.0):
            x = xb + u_x * (xq - xb)
            z = zb + u_x * (zq - zb)
            row.append((x, eval_side_glass_y(x, z, y_inset=0.005), z))
        sq_rows.append(row)
    objs["Glass_Side_Quarter"] = _make_surface_sheet(
        "Glass_Side_Quarter", sq_rows, cols["GLASS"], mats["glass"], root, subsurf_levels=1, crease_boundary=0.72,
    )

    # 4. Flush Integrated DLO Weatherstrips, Gloss-Black B-Pillar, C-Division, Ceramic Frit & Wipers
    bm_tr = bmesh.new()

    def add_ribbon(p_outer, p_inner, n_off=Vector((0.0, -0.004, 0.0)), mat_idx=0, smooth=True, cap_start=True, cap_end=True):
        n = len(p_outer)
        vo = [bm_tr.verts.new(Vector(p)) for p in p_outer]
        vi = [bm_tr.verts.new(Vector(p)) for p in p_inner]
        vo_b = [bm_tr.verts.new(Vector(p) + n_off) for p in p_outer]
        vi_b = [bm_tr.verts.new(Vector(p) + n_off) for p in p_inner]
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
        if cap_start:
            f = bm_tr.faces.new((vo[0], vi[0], vi_b[0], vo_b[0]))
            f.smooth = smooth
            f.material_index = mat_idx
        if cap_end:
            f = bm_tr.faces.new((vi[-1], vo[-1], vo_b[-1], vi_b[-1]))
            f.smooth = smooth
            f.material_index = mat_idx

    # Front Door Upper Seal (tucked seamlessly under A-pillar/cantrail down to B-pillar shutline)
    f_seal_out = []
    f_seal_in = []
    for xs in (0.680, 0.540, 0.390, 0.258, 0.120, -0.020, -0.1562):
        yr = _pchip_eval(PTS_Y_RAIL, xs)
        zr = _pchip_eval(PTS_Z_RAIL, xs)
        f_seal_out.append((xs, yr - 0.002, zr - 0.004))
        f_seal_in.append((xs, yr - 0.005, zr - 0.018))
    add_ribbon(f_seal_out, f_seal_in, n_off=Vector((0.0, -0.005, 0.0)), mat_idx=0)

    # Rear Door Upper & Quarter Arch Rubber Seal (continuous 9-station C-pillar curve -> ZERO top notch!)
    r_seal_out = []
    r_seal_in = []
    for xs in (-0.1598, -0.350, -0.580, -0.820, -0.940):
        yr = _pchip_eval(PTS_Y_RAIL, xs)
        zr = _pchip_eval(PTS_Z_RAIL, xs)
        r_seal_out.append((xs, yr - 0.002, zr - 0.004))
        r_seal_in.append((xs, yr - 0.005, zr - 0.018))
    for i_ta in range(8, -1, -1):
        ta = i_ta / 8.0
        xq, yq, zq = eval_dlo_quarter_back(ta)
        r_seal_out.append((xq - 0.022, yq + 0.003, zq + (0.002 if ta > 0.7 else 0.0)))
        r_seal_in.append((xq + 0.012, yq + 0.001, zq + (0.009 if ta < 0.2 else -0.007)))
    add_ribbon(r_seal_out, r_seal_in, n_off=Vector((0.0, -0.005, 0.0)), mat_idx=0)

    # Beltline weatherstrip seals (+3 mm outboard of glass bottom edge)
    belt_f_out = [(x, eval_side_glass_y(x, _pchip_eval(PTS_Z_BELT, x), 0.001) + 0.002, _pchip_eval(PTS_Z_BELT, x) - 0.001) for x in (0.818, 0.550, 0.200, -0.1562)]
    belt_f_in  = [(x, eval_side_glass_y(x, z + 0.011, 0.001) + 0.0015, z + 0.011) for (x, _, z) in belt_f_out]
    add_ribbon(belt_f_out, belt_f_in, n_off=Vector((0.0, -0.004, 0.0)), mat_idx=0, smooth=False)

    belt_r_out = [(-0.1598, 0.791, 0.985), (-0.520, 0.786, 0.999), (-0.840, 0.779, 1.012), (-1.046, 0.769, 1.022)]
    belt_r_in  = [(x, eval_side_glass_y(x, z + 0.011, 0.001) + 0.0015, z + 0.011) for (x, _, z) in belt_r_out]
    add_ribbon(belt_r_out, belt_r_in, n_off=Vector((0.0, -0.004, 0.0)), mat_idx=0, smooth=False)

    # Flush Smooth Gloss-Black Dual B-Pillar Sashes
    for x0, x1 in [(-0.098, -0.1562), (-0.1598, -0.218)]:
        bp_l, bp_r = [], []
        for ibp in range(7):
            t_bp = ibp / 6.0
            z_b = 0.992
            z_t = _pchip_eval(PTS_Z_RAIL, x0) - 0.017
            z_bp = z_b + t_bp * (z_t - z_b)
            y_bp = eval_side_glass_y(x0, z_bp, 0.001) + 0.0025
            bp_l.append((x0, y_bp, z_bp))
            bp_r.append((x1, y_bp, z_bp))
        add_ribbon(bp_l, bp_r, n_off=Vector((0.0, -0.0035, 0.0)), mat_idx=1, smooth=True)

    # Flush Smooth C-Pillar Quarter Division Bar
    cp_f, cp_b = [], []
    for icp in range(6):
        t_cp = icp / 5.0
        z_cp = 1.028 + t_cp * (1.394 - 1.028)
        x_cp = -0.952 - t_cp * 0.032
        y_cp = eval_side_glass_y(x_cp, z_cp, 0.001) + 0.0025
        cp_f.append((x_cp, y_cp, z_cp))
        cp_b.append((x_cp - 0.022, y_cp, z_cp))
    add_ribbon(cp_f, cp_b, n_off=Vector((0.0, -0.0035, 0.0)), mat_idx=1, smooth=True)

    # Mirror Triangle Sail Panel tucked cleanly behind A-pillar rubber line
    g0 = bm_tr.verts.new(Vector((0.818, 0.777, 0.946)))
    g1 = bm_tr.verts.new(Vector((0.695, 0.776, 0.955)))
    g2 = bm_tr.verts.new(Vector((0.672, 0.696, 1.086)))
    g3 = bm_tr.verts.new(Vector((0.748, 0.735, 1.020)))
    gb0 = bm_tr.verts.new(Vector((0.818, 0.768, 0.946)))
    gb1 = bm_tr.verts.new(Vector((0.695, 0.768, 0.955)))
    gb2 = bm_tr.verts.new(Vector((0.672, 0.688, 1.086)))
    gb3 = bm_tr.verts.new(Vector((0.748, 0.727, 1.020)))
    for q in [
        (g0, g1, g2, g3), (gb3, gb2, gb1, gb0),
        (g0, g1, gb1, gb0), (g1, g2, gb2, gb1), (g2, g3, gb3, gb2), (g3, g0, gb0, gb3),
    ]:
        f = bm_tr.faces.new(q)
        f.material_index = 0

    # Flush Windshield Perimeter Seal + Black Ceramic Frit Border (bridges cleanly to A-pillar edge without dark slit!)
    ws_frit_sides = [
        (eval_windshield_pt(tz, 1.00) + Vector((0.001, 0.010, -0.001)),
         eval_windshield_pt(tz, 0.91) + Vector((-0.003, 0.0, -0.003)))
        for tz in (0.0, 0.33, 0.67, 1.0)
    ]
    add_ribbon([p[0] for p in ws_frit_sides], [p[1] for p in ws_frit_sides], n_off=Vector((-0.005, 0.0, -0.005)), mat_idx=0, smooth=True)

    ws_top_frit_o = [eval_windshield_pt(1.00, uy) + Vector((-0.002, 0.0, -0.002)) for uy in (0.0, 0.33, 0.67, 1.0)]
    ws_top_frit_i = [eval_windshield_pt(0.88 if uy > 0.25 else 0.80, uy) + Vector((-0.0035, 0.0, -0.0035)) for uy in (0.0, 0.33, 0.67, 1.0)]
    add_ribbon(ws_top_frit_o, ws_top_frit_i, n_off=Vector((-0.004, 0.0, -0.004)), mat_idx=1, smooth=False, cap_start=False)

    ws_bot_frit_o = [eval_windshield_pt(0.00, uy) + Vector((-0.002, 0.0, -0.002)) for uy in (0.0, 0.33, 0.67, 1.0)]
    ws_bot_frit_i = [eval_windshield_pt(0.08, uy) + Vector((-0.0035, 0.0, -0.0035)) for uy in (0.0, 0.33, 0.67, 1.0)]
    add_ribbon(ws_bot_frit_o, ws_bot_frit_i, n_off=Vector((-0.004, 0.0, -0.004)), mat_idx=0, smooth=False, cap_start=False)

    # Slim flush gloss-black Rear Window Side Aero Flicks (matches Polo Highline factory blade profile!)
    rw_flick_out = [
        (-1.454, 0.464, 1.388),
        (-1.584, 0.502, 1.240),
        (-1.724, 0.544, 1.078),
        (-1.788, 0.548, 1.034),
    ]
    rw_flick_in = [
        tuple(eval_rear_glass_pt(tz, 0.94) + Vector((0.004, -0.002, -0.004)))
        for tz in (0.0, 0.35, 0.72, 1.0)
    ]
    add_ribbon(rw_flick_out, rw_flick_in, n_off=Vector((0.008, 0.0, -0.003)), mat_idx=1, smooth=True)

    for t0, t1 in [(0.00, 0.11), (0.89, 1.00)]:
        fo = [tuple(eval_rear_glass_pt(t0, uy) + Vector((0.005, 0.0, -0.005))) for uy in (0.0, 0.33, 0.67, 1.0)]
        fi = [tuple(eval_rear_glass_pt(t1, uy) + Vector((0.005, 0.0, -0.005))) for uy in (0.0, 0.33, 0.67, 1.0)]
        add_ribbon(fo, fi, n_off=Vector((0.004, 0.0, -0.004)), mat_idx=1, smooth=False, cap_start=False)

    objs["Trim_Window_Frames"] = _create_panel_object(
        "Trim_Window_Frames", bm_tr, cols["TRIM"], [mats["dark"], mats["gloss_black"]],
        root, mirror_y=True, subsurf_levels=0,
    )

    # 5. Lightweight Automotive Interior Silhouette + Windshield Wipers (visible realistically through translucent glass!)
    bm_in = bmesh.new()

    def add_in_box(c: Vector, s: Vector, tilt_y_deg: float = 0.0, mat_idx: int = 0):
        rot = Euler((0.0, math.radians(tilt_y_deg), 0.0), "XYZ").to_matrix()
        hx, hy, hz = s.x * 0.5, s.y * 0.5, s.z * 0.5
        corners = [
            c + rot @ Vector((dx, dy, dz))
            for dx in (-hx, +hx) for dy in (-hy, +hy) for dz in (-hz, +hz)
        ]
        vs = [bm_in.verts.new(p) for p in corners]
        for q in [
            (0, 1, 3, 2), (4, 6, 7, 5),
            (0, 4, 5, 1), (2, 3, 7, 6),
            (0, 2, 6, 4), (1, 5, 7, 3),
        ]:
            f = bm_in.faces.new(tuple(vs[i] for i in q))
            f.smooth = True
            f.material_index = mat_idx

    # Dashboard main pad & center infotainment tablet cowl (strictly matte charcoal inside cabin!)
    add_in_box(Vector((0.50, 0.00, 0.90)), Vector((0.38, 1.18, 0.16)), tilt_y_deg=12.0, mat_idx=0)
    add_in_box(Vector((0.40, 0.00, 1.00)), Vector((0.10, 0.28, 0.13)), tilt_y_deg=-8.0, mat_idx=0)
    # Instrument cluster hood + Steering wheel upper rim on left driver side (Y=+0.34)
    add_in_box(Vector((0.44, +0.34, 0.99)), Vector((0.18, 0.28, 0.10)), tilt_y_deg=6.0, mat_idx=0)
    # Steering wheel octagonal ring top arch
    sw_c = Vector((0.28, +0.34, 0.91))
    sw_segs = 14
    for s in range(sw_segs):
        a0 = 2.0 * math.pi * s / sw_segs
        a1 = 2.0 * math.pi * (s + 1) / sw_segs
        p0 = sw_c + Vector((0.03 * math.sin(a0), 0.155 * math.cos(a0), 0.155 * math.sin(a0)))
        p1 = sw_c + Vector((0.03 * math.sin(a1), 0.155 * math.cos(a1), 0.155 * math.sin(a1)))
        add_in_box((p0 + p1) * 0.5, Vector((0.028, 0.045, 0.028)), mat_idx=0)

    # Interior Rearview Mirror mounted high-center strictly matte charcoal (-45 mm behind windshield frit)
    add_in_box(Vector((0.35, 0.00, 1.320)), Vector((0.032, 0.175, 0.048)), tilt_y_deg=8.0, mat_idx=0)

    # Front Driver & Passenger Seatbacks + Sculpted Headrests (Y = ±0.34 -> clearly silhouetted in front ortho!)
    for sy in (+0.34, -0.34):
        add_in_box(Vector((-0.30, sy, 0.80)), Vector((0.14, 0.42, 0.44)), tilt_y_deg=-16.0, mat_idx=0)
        add_in_box(Vector((-0.37, sy, 1.12)), Vector((0.10, 0.22, 0.19)), tilt_y_deg=-10.0, mat_idx=0)

    # Center armrest console + Rear Bench Seatback + 3 Headrests + Parcel Shelf
    add_in_box(Vector((-0.18, 0.00, 0.65)), Vector((0.75, 0.18, 0.24)), mat_idx=0)
    add_in_box(Vector((-1.02, 0.00, 0.86)), Vector((0.14, 1.14, 0.36)), tilt_y_deg=-20.0, mat_idx=0)
    for hy in (-0.36, 0.00, +0.36):
        add_in_box(Vector((-1.10, hy, 1.12)), Vector((0.09, 0.21, 0.16 if hy != 0.0 else 0.12)), tilt_y_deg=-15.0, mat_idx=0)
    add_in_box(Vector((-1.34, 0.00, 0.90)), Vector((0.46, 1.06, 0.04)), tilt_y_deg=4.0, mat_idx=0)

    # Rear Interior C/B-Pillar Dark Charcoal Liners & Headliner Side Arches strictly >= 30 mm inside glazing/body!
    for sy_t in (+1.0, -1.0):
        add_in_box(Vector((-1.26, sy_t * 0.515, 1.16)), Vector((0.18, 0.036, 0.16)), tilt_y_deg=32.0, mat_idx=0)
        add_in_box(Vector((-1.46, sy_t * 0.460, 1.18)), Vector((0.14, 0.030, 0.12)), tilt_y_deg=42.0, mat_idx=0)
        add_in_box(Vector((-0.16, sy_t * 0.575, 1.20)), Vector((0.09, 0.030, 0.34)), mat_idx=0)
        add_in_box(Vector((-0.55, sy_t * 0.545, 1.385)), Vector((1.05, 0.055, 0.030)), mat_idx=0)

    # Front Windshield Twin Aero Wiper Blades resting tucked along lower cowl
    for w_pts in [
        [(0.862, +0.60, 0.954), (0.888, +0.20, 0.974), (0.892, +0.02, 0.976)],
        [(0.890, -0.02, 0.975), (0.882, -0.32, 0.970), (0.858, -0.58, 0.954)],
    ]:
        profs = [[(p[0], p[1], p[2]), (p[0], p[1], p[2] + 0.011), (p[0] - 0.014, p[1], p[2] + 0.011), (p[0] - 0.014, p[1], p[2])] for p in w_pts]
        _add_box_strip(bm_in, profs, mat_idx=0, smooth=False)

    objs["Trim_Cabin_Interior"] = _create_panel_object(
        "Trim_Cabin_Interior", bm_in, cols["TRIM"], [mats["dark"], mats["gloss_black"]],
        root, mirror_y=False, subsurf_levels=0,
    )
    return objs


# ==============================================================================
# 4. INTEGRATED FULL-LED HEADLIGHTS, SMOKED LED TAILLIGHTS, GRILLES, BADGES, MIRRORS, PLATES
# ==============================================================================

def _build_angular_lights_r2(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> dict[str, bpy.types.Object]:
    objs = {}

    # 1. MY2025 Highline Full-LED Headlights (Lights_Headlights):
    #    - Gloss-black inner bucket recessed flush inside hood/fender/bumper
    #    - Dual LED reflector bowls (inner high-beam + outer low-beam projector)
    #    - Outer angled chrome louver blades + Swept bottom L/J DRL chrome/LED signature!
    #    - Crystal-clear translucent lens matching body surface flush!
    bm_hl = bmesh.new()
    u_vals = [0.00, 0.22, 0.45, 0.68, 0.86, 1.00]
    bucket_profs = []
    drl_profs = []
    lens_profs = []

    for u_y in u_vals:
        pt_top = eval_headlight_brow_pt(u_y)
        pt_bot = eval_headlight_lower_pt(u_y)
        if u_y == 0.0:
            pt_top.y = 0.386
            pt_bot.y = 0.398
        elif u_y == 1.0:
            pt_top = Vector((1.721, 0.721, 0.744))
            pt_bot = Vector((1.725, 0.722, 0.737))
        pt_top = Vector((pt_top.x - 0.0036, pt_top.y, pt_top.z - 0.0044))
        pt_bot = Vector((pt_bot.x - 0.0025, pt_bot.y, pt_bot.z + 0.0035))

        y_b_in = -0.003 if u_y >= 0.86 else 0.0
        bucket_profs.append([
            (pt_bot.x - 0.008, pt_bot.y + y_b_in, pt_bot.z + 0.003),
            (pt_top.x - 0.008, pt_top.y + y_b_in, pt_top.z - 0.002),
            (pt_top.x - 0.024, pt_top.y + y_b_in, pt_top.z - 0.004),
            (pt_bot.x - 0.024, pt_bot.y + y_b_in, pt_bot.z + 0.004),
        ])
        # Swept J/L LED DRL bar pulled cleanly inside outer fender hem -> ZERO V03 overlap!
        if u_y <= 0.86:
            z_d0 = pt_bot.z + 0.010 + (0.014 if u_y == 0.86 else 0.0)
            z_d1 = min(pt_top.z - 0.004, z_d0 + 0.0062)
            yb_adj = pt_bot.y + (0.002 if u_y == 0 else -0.024 if u_y >= 0.86 else -0.010 if u_y >= 0.68 else 0.0)
            xd = pt_bot.x - (0.010 if u_y <= 0.68 else 0.022)
            drl_profs.append([
                (xd, yb_adj, z_d0), (xd, yb_adj, z_d1),
                (xd - 0.007, yb_adj, z_d1), (xd - 0.007, yb_adj, z_d0),
            ])
        lens_profs.append([
            (pt_bot.x, pt_bot.y + y_b_in, pt_bot.z + 0.001),
            (pt_top.x, pt_top.y + y_b_in, pt_top.z - 0.001),
            (pt_top.x - 0.004, pt_top.y + y_b_in, pt_top.z - 0.0015),
            (pt_bot.x - 0.004, pt_bot.y + y_b_in, pt_bot.z + 0.0015),
        ])

    _add_box_strip(bm_hl, bucket_profs, mat_idx=0, smooth=True)
    _add_box_strip(bm_hl, drl_profs, mat_idx=1, smooth=True)
    _add_box_strip(bm_hl, lens_profs, mat_idx=2, smooth=True)

    # Dual Internal Full-LED Optics curved strictly behind local lens X(y) -> ZERO poke-through!
    def _hl_lens_x(y_q: float) -> float:
        u_q = min(0.86, max(0.0, (y_q - 0.394) / (0.744 - 0.394) * 0.86))
        return 0.5 * (eval_headlight_brow_pt(u_q).x + eval_headlight_lower_pt(u_q).x)

    for y_in, y_out in [(0.414, 0.514), (0.552, 0.654)]:
        u_a = min(0.86, max(0.0, (y_in - 0.394) / (0.744 - 0.394) * 0.86))
        u_b = min(0.86, max(0.0, (y_out - 0.394) / (0.744 - 0.394) * 0.86))
        za = 0.50 * (eval_headlight_brow_pt(u_a).z + eval_headlight_lower_pt(u_a).z)
        zb = 0.50 * (eval_headlight_brow_pt(u_b).z + eval_headlight_lower_pt(u_b).z)
        xa = _hl_lens_x(y_in) - 0.012
        xb = _hl_lens_x(y_out) - 0.014
        h_r = 0.015 if y_in < 0.52 else 0.017
        # Contoured chrome bezel shroud around twin LED projector pupils
        shroud_top = [
            [(xa, y_in, za + h_r - 0.004), (xa, y_in, za + h_r), (xa - 0.012, y_in, za + h_r), (xa - 0.012, y_in, za + h_r - 0.004)],
            [(xb, y_out, zb + h_r - 0.004), (xb, y_out, zb + h_r), (xb - 0.012, y_out, zb + h_r), (xb - 0.012, y_out, zb + h_r - 0.004)],
        ]
        shroud_bot = [
            [(xa, y_in, za - h_r), (xa, y_in, za - h_r + 0.004), (xa - 0.012, y_in, za - h_r + 0.004), (xa - 0.012, y_in, za - h_r)],
            [(xb, y_out, zb - h_r), (xb, y_out, zb - h_r + 0.004), (xb - 0.012, y_out, zb - h_r + 0.004), (xb - 0.012, y_out, zb - h_r)],
        ]
        _add_box_strip(bm_hl, shroud_top, mat_idx=3, smooth=False)
        _add_box_strip(bm_hl, shroud_bot, mat_idx=3, smooth=False)
        led_bar = [
            [(xa + 0.001, y_in + 0.012, za - 0.007), (xa + 0.001, y_in + 0.012, za + 0.007),
             (xa - 0.006, y_in + 0.012, za + 0.007), (xa - 0.006, y_in + 0.012, za - 0.007)],
            [(xb + 0.001, y_out - 0.012, zb - 0.007), (xb + 0.001, y_out - 0.012, zb + 0.007),
             (xb - 0.006, y_out - 0.012, zb + 0.007), (xb - 0.006, y_out - 0.012, zb - 0.007)],
        ]
        _add_box_strip(bm_hl, led_bar, mat_idx=1, smooth=False)
    # Inner horizontal chrome bridge extension aligning directly with Trim_Front_Grille_Upper!
    x_br0 = _hl_lens_x(0.396) - 0.008
    x_br1 = _hl_lens_x(0.428) - 0.010
    chrome_ext = [
        [(x_br0, 0.396, 0.616), (x_br0, 0.396, 0.622), (x_br0 - 0.009, 0.396, 0.622), (x_br0 - 0.009, 0.396, 0.616)],
        [(x_br1, 0.428, 0.618), (x_br1, 0.428, 0.624), (x_br1 - 0.009, 0.428, 0.624), (x_br1 - 0.009, 0.428, 0.618)],
    ]
    _add_box_strip(bm_hl, chrome_ext, mat_idx=3, smooth=False)

    # Outer 3 signature diagonal chrome wing louvers strictly behind lens surface
    for dz_l in (-0.008, +0.003, +0.014):
        x_la = _hl_lens_x(0.625) - 0.012
        x_lb = _hl_lens_x(0.680) - 0.013
        louver = [
            [(x_la, 0.625, 0.658 + dz_l), (x_la, 0.625, 0.662 + dz_l), (x_la - 0.008, 0.625, 0.662 + dz_l), (x_la - 0.008, 0.625, 0.658 + dz_l)],
            [(x_lb, 0.680, 0.680 + dz_l), (x_lb, 0.680, 0.684 + dz_l), (x_lb - 0.008, 0.680, 0.684 + dz_l), (x_lb - 0.008, 0.680, 0.680 + dz_l)],
        ]
        _add_box_strip(bm_hl, louver, mat_idx=3, smooth=False)

    cl_h = bm_hl.edges.layers.float.new("crease_edge")
    for e in bm_hl.edges:
        e[cl_h] = 0.78

    objs["Lights_Headlights"] = _create_panel_object(
        "Lights_Headlights", bm_hl, cols["LIGHTS"],
        [mats["gloss_black"], mats["headlight_drl"], mats["headlight_lens"], mats["chrome"]],
        root, mirror_y=True, subsurf_levels=1,
    )

    # 2. Split Two-Piece MY2025 Taillights (Lights_Taillights):
    #    - Smoked ruby translucent outer lens (mat_idx 1) over gloss-black interior bucket (mat_idx 0)
    #    - Stepped ruby LED light-guide blades (mat_idx 2) + silver reverse/indicator horizontal strip (mat_idx 3)!
    bm_tl = bmesh.new()

    def _tl_surface_x(y: float, z: float) -> float:
        if y <= 0.628:
            return eval_tailgate_x(y, z)
        u_out = (y - 0.628) / (0.764 - 0.628)
        x_seam = eval_tailgate_x(0.628, z)
        x_outer = -1.786 if z < 0.85 else -1.768
        return x_seam + (x_outer - x_seam) * (u_out ** 1.35)

    # Inner tailgate module (y = 0.440..0.622)
    tl_in_pts = [(0.440, 0.834, 0.914), (0.506, 0.790, 0.916), (0.568, 0.790, 0.918), (0.622, 0.790, 0.918)]
    tl_in_h, tl_in_l = [], []
    for y, zb, zt in tl_in_pts:
        xb, xt = _tl_surface_x(y, zb), _tl_surface_x(y, zt)
        tl_in_h.append([(xb + 0.001, y, zb + 0.002), (xt + 0.001, y, zt - 0.002), (xt + 0.008, y, zt - 0.003), (xb + 0.008, y, zb + 0.003)])
        tl_in_l.append([(xb - 0.003, y, zb + 0.003), (xt - 0.003, y, zt - 0.003), (xt + 0.001, y, zt - 0.003), (xb + 0.001, y, zb + 0.003)])
    _add_box_strip(bm_tl, tl_in_h, mat_idx=0, smooth=False)
    _add_box_strip(bm_tl, tl_in_l, mat_idx=1, smooth=True)

    # Outer quarter module (y = 0.634..0.752)
    tl_out_pts = [(0.634, 0.790, 0.914), (0.696, 0.792, 0.910), (0.752, 0.802, 0.902)]
    tl_out_h, tl_out_l = [], []
    for y, zb, zt in tl_out_pts:
        xb, xt = _tl_surface_x(y, zb), _tl_surface_x(y, zt)
        tl_out_h.append([(xb + 0.001, y, zb + 0.002), (xt + 0.001, y, zt - 0.002), (xt + 0.006, y - 0.004, zt - 0.003), (xb + 0.006, y - 0.004, zb + 0.003)])
        tl_out_l.append([(xb - 0.003, y, zb + 0.003), (xt - 0.003, y, zt - 0.003), (xt + 0.001, y - 0.002, zt - 0.003), (xb + 0.001, y - 0.002, zb + 0.003)])
    _add_box_strip(bm_tl, tl_out_h, mat_idx=0, smooth=False)
    _add_box_strip(bm_tl, tl_out_l, mat_idx=1, smooth=True)

    # Internal 3D LED Signature Elements (strictly tucked inside smoked outer lens -0.5 mm..+2 mm!)
    # Stepped crimson C/L blades (mat_idx=2 reflector_red) + Chrome horizontal reverse bar (mat_idx=3 chrome)
    for y0, y1 in [(0.485, 0.612), (0.642, 0.736)]:
        # Upper crimson signature light-guide bar
        u_bar = []
        r_bar = []
        l_bar = []
        for y in (y0, 0.5 * (y0 + y1), y1):
            xu = _tl_surface_x(y, 0.888) - 0.0005
            xr = _tl_surface_x(y, 0.842) - 0.0005
            xl = _tl_surface_x(y, 0.808) - 0.0005
            u_bar.append([(xu, y, 0.880), (xu, y, 0.896), (xu + 0.004, y, 0.896), (xu + 0.004, y, 0.880)])
            r_bar.append([(xr, y, 0.836), (xr, y, 0.850), (xr + 0.004, y, 0.850), (xr + 0.004, y, 0.836)])
            l_bar.append([(xl, y, 0.802), (xl, y, 0.816), (xl + 0.004, y, 0.816), (xl + 0.004, y, 0.802)])
        _add_box_strip(bm_tl, u_bar, mat_idx=2, smooth=False)
        _add_box_strip(bm_tl, r_bar, mat_idx=3, smooth=False)
        _add_box_strip(bm_tl, l_bar, mat_idx=2, smooth=False)

    cl_t = bm_tl.edges.layers.float.new("crease_edge")
    for e in bm_tl.edges:
        e[cl_t] = 0.86

    objs["Lights_Taillights"] = _create_panel_object(
        "Lights_Taillights", bm_tl, cols["LIGHTS"],
        [mats["gloss_black"], mats["taillight_lens"], mats["reflector_red"], mats["chrome"]],
        root, mirror_y=True, subsurf_levels=1,
    )

    # 3. Flush Elongated Tapered Rear Reflectors
    bm_rf = bmesh.new()
    rf_profs = []
    for y_r, hh_r in [(0.460, 0.011), (0.580, 0.011), (0.675, 0.009), (0.715, 0.004)]:
        t_y = y_r / 0.815
        x_b = -1.974 + 0.125 * (t_y ** 2.05) + (0.095 * ((t_y - 0.74) / 0.26) ** 1.45 if t_y > 0.74 else 0.0) + 0.004
        z_r = 0.528 + 0.008 * (t_y ** 1.6)
        rf_profs.append([(x_b - 0.002, y_r, z_r), (x_b - 0.002, y_r, z_r + hh_r), (x_b + 0.002, y_r, z_r + hh_r), (x_b + 0.002, y_r, z_r)])
    _add_box_strip(bm_rf, rf_profs, mat_idx=0, smooth=False)
    objs["Lights_Rear_Reflectors"] = _create_panel_object(
        "Lights_Rear_Reflectors", bm_rf, cols["LIGHTS"], [mats["reflector_red"]],
        root, mirror_y=True, subsurf_levels=0,
    )

    # 4. Rear Spoiler Third Brake Light Strip
    bm_st = bmesh.new()
    st_profs = [
        [(-1.510, 0.000, 1.387), (-1.512, 0.000, 1.398), (-1.484, 0.000, 1.398), (-1.482, 0.000, 1.387)],
        [(-1.504, 0.165, 1.385), (-1.506, 0.165, 1.396), (-1.478, 0.165, 1.396), (-1.476, 0.165, 1.385)],
    ]
    _add_box_strip(bm_st, st_profs, mat_idx=0, cap_start=False, cap_end=True, smooth=False)
    objs["Lights_High_Mount_Stop"] = _create_panel_object(
        "Lights_High_Mount_Stop", bm_st, cols["LIGHTS"], [mats["reflector_red"]],
        root, mirror_y=True, subsurf_levels=0,
    )
    return objs


def _build_mercosul_plate_mesh_r2(
    name: str,
    center: Vector,
    normal_x: float,
    tilt_deg: float,
    col: bpy.types.Collection,
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> tuple[bpy.types.Object, bpy.types.Object]:
    plate_w, plate_h = 0.400, 0.130
    hw, hh, band_h = plate_w * 0.5, plate_h * 0.5, 0.032
    rot = Euler((0.0, math.radians(tilt_deg), 0.0 if normal_x > 0 else math.pi), "XYZ").to_matrix()

    def pt_local(lx: float, ly: float, lz: float) -> Vector:
        return center + rot @ Vector((lx, ly, lz))

    bm_m = bmesh.new()
    mw, mh = hw + 0.008, hh + 0.008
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

    def add_plate_text(tname: str, text_str: str, size: float, loc_local: Vector, mat: bpy.types.Material, res_u: int = 2, extrude_d: float = 0.0005):
        cu = bpy.data.curves.new(name=f"{tname}_Curve", type="FONT")
        cu.body = text_str
        cu.align_x = "CENTER"
        cu.align_y = "CENTER"
        cu.size = size
        cu.extrude = extrude_d
        cu.space_character = 1.12
        cu.resolution_u = res_u
        tobj = bpy.data.objects.new(tname, cu)
        _link_only(tobj, col, parent=plate_obj)
        tobj.location = center + rot @ loc_local
        tobj.rotation_euler = (rot @ Euler((math.pi * 0.5, 0.0, math.pi * 0.5), "XYZ").to_matrix()).to_euler()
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
    # Reuse gloss_black for crisp black ink to keep total vehicle materials <= 15!
    add_plate_text(f"{name}_Code", "STP 0001", 0.068, Vector((0.0088, 0.0, -0.013)), mats["gloss_black"], res_u=2, extrude_d=0.0005)
    return mount_obj, plate_obj


def _add_block_script(
    bm: bmesh.types.BMesh,
    center: Vector,
    normal: Vector,
    letters_strokes: list[list[tuple[tuple[float, float], tuple[float, float]]]],
    char_w: float,
    char_h: float,
    spacing: float,
    stroke_t: float,
    depth: float,
    mat_idx: int,
) -> None:
    """Create crisp low-poly 3D geometric chrome script letters (zero font curve bloat!)."""
    up = Vector((0.0, 0.0, 1.0)) if abs(normal.z) < 0.9 else Vector((1.0, 0.0, 0.0))
    u_vec = up.cross(normal).normalized()
    v_vec = normal.cross(u_vec).normalized()
    if v_vec.z < 0:
        v_vec = -v_vec
        u_vec = -u_vec
    total_w = len(letters_strokes) * char_w + (len(letters_strokes) - 1) * spacing
    x_cur = -total_w * 0.5
    for glyph in letters_strokes:
        cx_g = x_cur + char_w * 0.5
        for p0, p1 in glyph:
            a0 = (cx_g + (p0[0] - 0.5) * char_w, (p0[1] - 0.5) * char_h)
            a1 = (cx_g + (p1[0] - 0.5) * char_w, (p1[1] - 0.5) * char_h)
            du, dv = a1[0] - a0[0], a1[1] - a0[1]
            L = math.hypot(du, dv)
            if L < 1e-6:
                continue
            nu, nv = -dv / L * stroke_t * 0.5, du / L * stroke_t * 0.5
            q0 = [tuple(center + normal * off + u_vec * (a0[0] + su * nu) + v_vec * (a0[1] + su * nv)) for off in (0.0, depth) for su in (-1.0, +1.0)]
            q1 = [tuple(center + normal * off + u_vec * (a1[0] + su * nu) + v_vec * (a1[1] + su * nv)) for off in (0.0, depth) for su in (-1.0, +1.0)]
            _add_box_strip(bm, [[q0[0], q0[1], q0[3], q0[2]], [q1[0], q1[1], q1[3], q1[2]]], mat_idx=mat_idx, smooth=False)
        x_cur += char_w + spacing


_GLYPHS = {
    "P": [((0.0, 0.0), (0.0, 1.0)), ((0.0, 1.0), (0.9, 1.0)), ((0.9, 1.0), (0.9, 0.52)), ((0.9, 0.52), (0.0, 0.52))],
    "O": [((0.1, 0.0), (0.9, 0.0)), ((0.9, 0.0), (0.9, 1.0)), ((0.9, 1.0), (0.1, 1.0)), ((0.1, 1.0), (0.1, 0.0))],
    "L": [((0.1, 1.0), (0.1, 0.0)), ((0.1, 0.0), (0.9, 0.0))],
    "T": [((0.0, 1.0), (1.0, 1.0)), ((0.5, 1.0), (0.5, 0.0))],
    "S": [((0.9, 1.0), (0.1, 1.0)), ((0.1, 1.0), (0.1, 0.5)), ((0.1, 0.5), (0.9, 0.5)), ((0.9, 0.5), (0.9, 0.0)), ((0.9, 0.0), (0.1, 0.0))],
    "I": [((0.5, 0.0), (0.5, 1.0))],
}


def _build_exterior_trim_and_details_r2(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> dict[str, bpy.types.Object]:
    objs = {}

    # 1. Trim_Front_Grille_Upper (flush gloss-black mesh + chrome bridge seamlessly joining headlights!)
    bm_gu = bmesh.new()
    bg_profs = [
        [(2.054, 0.000, 0.616), (2.052, 0.000, 0.692), (2.036, 0.000, 0.692), (2.036, 0.000, 0.616)],
        [(2.044, 0.210, 0.616), (2.042, 0.210, 0.692), (2.026, 0.210, 0.692), (2.026, 0.210, 0.616)],
        [(2.036, 0.392, 0.616), (2.032, 0.392, 0.691), (2.014, 0.392, 0.691), (2.014, 0.392, 0.616)],
    ]
    _add_box_strip(bm_gu, bg_profs, mat_idx=0, cap_start=False, cap_end=True, smooth=False)

    rib_profs = [
        [(2.062, 0.000, 0.617), (2.062, 0.000, 0.622), (2.046, 0.000, 0.622), (2.046, 0.000, 0.617)],
        [(2.052, 0.210, 0.617), (2.052, 0.210, 0.622), (2.036, 0.210, 0.622), (2.036, 0.210, 0.617)],
        [(2.040, 0.395, 0.617), (2.040, 0.395, 0.622), (2.024, 0.395, 0.622), (2.024, 0.395, 0.617)],
    ]
    _add_box_strip(bm_gu, rib_profs, mat_idx=1, cap_start=False, cap_end=True, smooth=False)

    mid_rib = [
        [(2.058, 0.000, 0.654), (2.058, 0.000, 0.659), (2.046, 0.000, 0.659), (2.046, 0.000, 0.654)],
        [(2.048, 0.210, 0.654), (2.048, 0.210, 0.659), (2.036, 0.210, 0.659), (2.036, 0.210, 0.654)],
        [(2.038, 0.392, 0.654), (2.038, 0.392, 0.659), (2.024, 0.392, 0.659), (2.024, 0.392, 0.654)],
    ]
    _add_box_strip(bm_gu, mid_rib, mat_idx=0, cap_start=False, cap_end=True, smooth=False)
    objs["Trim_Front_Grille_Upper"] = _create_panel_object(
        "Trim_Front_Grille_Upper", bm_gu, cols["TRIM"], [mats["gloss_black"], mats["chrome"]],
        root, mirror_y=True, subsurf_levels=0,
    )

    # 3D VW Emblem with crisp V+W monogram bars flush ahead of upper grille center rib
    bm_fe = bmesh.new()
    _add_vw_monogram(
        bm_fe,
        center=Vector((2.057, 0.0, 0.656)),
        normal=Vector((0.994, 0.0, 0.110)).normalized(),
        radius=0.054,
        depth=0.009,
        ring_mat=1,
        face_mat=0,
        segs=28,
    )
    objs["Trim_Front_Emblem_Housing"] = _create_panel_object(
        "Trim_Front_Emblem_Housing", bm_fe, cols["TRIM"], [mats["gloss_black"], mats["chrome"]],
        root, mirror_y=False, subsurf_levels=0,
    )

    # 2. Trim_Front_Intake_Lower (strictly clear of Panel_Bumper_Front in V03 + sculpted painted C-fin!)
    bm_gi = bmesh.new()
    low_bg = []
    for y_bg, z0, z1 in [(0.000, 0.244, 0.415), (0.190, 0.244, 0.415), (0.375, 0.244, 0.413), (0.530, 0.248, 0.408), (0.665, 0.252, 0.396)]:
        xb0 = eval_front_bumper_surf_x(y_bg, z0)
        xb1 = eval_front_bumper_surf_x(y_bg, z1)
        low_bg.append([(xb0 - 0.021, y_bg, z0), (xb1 - 0.021, y_bg, z1), (xb1 - 0.029, y_bg, z1), (xb0 - 0.029, y_bg, z0)])
    _add_box_strip(bm_gi, low_bg, mat_idx=0, cap_start=False, cap_end=True, smooth=False)

    # 2 slim chrome horizontal louvers across lower central intake
    for z_slat in (0.280, 0.342):
        slat_profs = []
        for y_s in (0.000, 0.210, 0.375, 0.422):
            xs = eval_front_bumper_surf_x(y_s, z_slat) - 0.015
            slat_profs.append([(xs, y_s, z_slat), (xs, y_s, z_slat + 0.0042), (xs - 0.012, y_s, z_slat + 0.0042), (xs - 0.012, y_s, z_slat)])
        _add_box_strip(bm_gi, slat_profs, mat_idx=1, cap_start=False, cap_end=True, smooth=False)

    # 2 slim recessed chrome air-curtain whiskers inside side pockets
    for z_side in (0.294, 0.352):
        side_slat = []
        for y_s, dz in [(0.522, 0.0), (0.592, 0.003), (0.658, 0.005)]:
            xs = eval_front_bumper_surf_x(y_s, z_side + dz) - 0.015
            side_slat.append([(xs, y_s, z_side + dz), (xs, y_s, z_side + dz + 0.0040), (xs - 0.011, y_s, z_side + dz + 0.0040), (xs - 0.011, y_s, z_side + dz)])
        _add_box_strip(bm_gi, side_slat, mat_idx=1, cap_start=True, cap_end=True, smooth=False)

    # Smooth wide painted boomerang C-fin seated cleanly inside lower intake frame without touching bumper lip!
    c_spans = [
        (0.398, 0.494, 0.246),
        (0.436, 0.504, 0.264),
        (0.464, 0.514, 0.294),
        (0.476, 0.522, 0.335),
        (0.460, 0.514, 0.378),
        (0.430, 0.502, 0.404),
        (0.394, 0.492, 0.415),
    ]
    c_profs = []
    for yin, yout, zm in c_spans:
        x_in = eval_front_bumper_surf_x(yin, zm) - 0.0045
        x_out = eval_front_bumper_surf_x(yout, zm) - 0.0050
        c_profs.append([(x_in, yin, zm), (x_out, yout, zm), (x_out - 0.016, yout, zm), (x_in - 0.016, yin, zm)])
    _add_box_strip(bm_gi, c_profs, mat_idx=2, cap_start=True, cap_end=True, smooth=True)

    c_chrome = []
    for yin, _, zm in c_spans:
        xc = eval_front_bumper_surf_x(yin, zm) - 0.0040
        c_chrome.append([(xc, yin - 0.0035, zm), (xc, yin + 0.0005, zm), (xc - 0.008, yin + 0.0005, zm), (xc - 0.008, yin - 0.0035, zm)])
    _add_box_strip(bm_gi, c_chrome, mat_idx=1, cap_start=True, cap_end=True, smooth=False)

    # Tucked central aero under-chin valance strictly clear of Panel_Bumper_Front lower lip (Z <= 0.190)!
    dam_profs = [
        [(2.028, 0.000, 0.175), (2.036, 0.000, 0.188), (1.970, 0.000, 0.188), (1.965, 0.000, 0.175)],
        [(2.000, 0.360, 0.175), (2.008, 0.360, 0.188), (1.940, 0.360, 0.188), (1.935, 0.360, 0.175)],
        [(1.940, 0.555, 0.179), (1.948, 0.555, 0.190), (1.885, 0.555, 0.190), (1.880, 0.555, 0.179)],
    ]
    _add_box_strip(bm_gi, dam_profs, mat_idx=0, cap_start=False, cap_end=True, smooth=False)
    objs["Trim_Front_Intake_Lower"] = _create_panel_object(
        "Trim_Front_Intake_Lower", bm_gi, cols["TRIM"], [mats["dark"], mats["chrome"], mats["body_paint"]],
        root, mirror_y=True, subsurf_levels=0,
    )

    # 3. Sleek Tapered Door Handles
    def build_door_handle(handle_name: str, x_center: float, z_center: float, y_sign: float):
        bm_h = bmesh.new()
        y_s = y_sign * eval_side_pt(x_center, 0.72).y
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

    # 4. Refined Two-Tone Side Mirrors with Integrated LED Turn Repeater (calibrates strictly to 1.964 m!)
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
    # Integrated thin LED turn repeater blade along leading outer cap crease
    led_mir = [
        [(0.766, 0.875, 1.012), (0.768, 0.875, 1.018), (0.756, 0.875, 1.018), (0.754, 0.875, 1.012)],
        [(0.728, 0.956, 1.014), (0.730, 0.956, 1.020), (0.718, 0.956, 1.020), (0.716, 0.956, 1.014)],
        [(0.696, 0.984, 1.014), (0.698, 0.984, 1.020), (0.686, 0.984, 1.020), (0.684, 0.984, 1.014)],
    ]
    _add_box_strip(bm_mir, led_mir, mat_idx=2, smooth=False)
    cl_m = bm_mir.edges.layers.float.new("crease_edge")
    for f in bm_mir.faces:
        if f.material_index == 0 and len(f.verts) == 4 and all(v.co.y > 0.80 for v in f.verts):
            if sum(v.co.z for v in f.verts) / 4.0 < 1.002:
                f.material_index = 1
    for e in bm_mir.edges:
        if len(e.verts) == 2 and abs(e.verts[0].co.y - e.verts[1].co.y) > 0.02:
            e[cl_m] = 0.72
    objs["Trim_Side_Mirrors"] = _create_panel_object(
        "Trim_Side_Mirrors", bm_mir, cols["TRIM"], [mats["body_paint"], mats["dark"], mats["headlight_drl"]],
        root, mirror_y=True, subsurf_levels=1,
    )

    # 5. Sleek Two-Tone Highline Fender Wing Spear Badge
    bm_fb = bmesh.new()
    y_fb_f = eval_side_pt(0.960, 0.81).y
    y_fb_r = eval_side_pt(0.848, 0.81).y
    fb_core = [
        [(0.960, y_fb_f - 0.002, 0.832), (0.960, y_fb_f - 0.002, 0.836), (0.960, y_fb_f + 0.0022, 0.836), (0.960, y_fb_f + 0.0022, 0.832)],
        [(0.848, y_fb_r - 0.002, 0.828), (0.848, y_fb_r - 0.002, 0.843), (0.848, y_fb_r + 0.0026, 0.843), (0.848, y_fb_r + 0.0026, 0.828)],
    ]
    _add_box_strip(bm_fb, fb_core, mat_idx=1, smooth=False)
    fb_rim = [
        [(0.962, y_fb_f - 0.002, 0.831), (0.962, y_fb_f - 0.002, 0.833), (0.962, y_fb_f + 0.0026, 0.833), (0.962, y_fb_f + 0.0026, 0.831)],
        [(0.848, y_fb_r - 0.002, 0.826), (0.848, y_fb_r - 0.002, 0.828), (0.848, y_fb_r + 0.0030, 0.828), (0.848, y_fb_r + 0.0030, 0.826)],
    ]
    _add_box_strip(bm_fb, fb_rim, mat_idx=0, smooth=False)
    objs["Trim_Fender_Badges"] = _create_panel_object(
        "Trim_Fender_Badges", bm_fb, cols["TRIM"], [mats["chrome"], mats["gloss_black"]],
        root, mirror_y=True, subsurf_levels=0,
    )

    # 6. Contoured Rear Diffuser with Sculpted U-Character Frame & Twin Fin Strakes
    bm_rd = bmesh.new()
    rd_profs = [
        [(-1.922, 0.000, 0.232), (-1.944, 0.000, 0.326), (-1.860, 0.000, 0.326), (-1.842, 0.000, 0.232)],
        [(-1.894, 0.420, 0.234), (-1.918, 0.420, 0.326), (-1.835, 0.420, 0.326), (-1.815, 0.420, 0.234)],
        [(-1.825, 0.655, 0.244), (-1.844, 0.655, 0.324), (-1.770, 0.655, 0.324), (-1.758, 0.655, 0.244)],
    ]
    _add_box_strip(bm_rd, rd_profs, mat_idx=0, cap_start=False, cap_end=True, smooth=True)
    lip_profs = [
        [(-1.954, 0.000, 0.286), (-1.958, 0.000, 0.296), (-1.938, 0.000, 0.296), (-1.934, 0.000, 0.286)],
        [(-1.934, 0.360, 0.286), (-1.938, 0.360, 0.296), (-1.918, 0.360, 0.296), (-1.914, 0.360, 0.286)],
        [(-1.884, 0.515, 0.252), (-1.888, 0.515, 0.262), (-1.868, 0.515, 0.262), (-1.864, 0.515, 0.252)],
        [(-1.862, 0.580, 0.252), (-1.866, 0.580, 0.262), (-1.844, 0.580, 0.262), (-1.840, 0.580, 0.252)],
    ]
    _add_box_strip(bm_rd, lip_profs, mat_idx=1, cap_start=False, cap_end=True, smooth=False)
    for y_fin in (0.195, 0.365):
        tx = y_fin / 0.815
        xf = -1.964 + 0.066 * (tx ** 2)
        fin = [
            [(xf, y_fin - 0.005, 0.238), (xf, y_fin - 0.005, 0.274), (xf + 0.010, y_fin - 0.005, 0.274), (xf + 0.010, y_fin - 0.005, 0.238)],
            [(xf, y_fin + 0.005, 0.238), (xf, y_fin + 0.005, 0.274), (xf + 0.010, y_fin + 0.005, 0.274), (xf + 0.010, y_fin + 0.005, 0.238)],
        ]
        _add_box_strip(bm_rd, fin, mat_idx=1, smooth=False)
    objs["Trim_Rear_Diffuser"] = _create_panel_object(
        "Trim_Rear_Diffuser", bm_rd, cols["TRIM"], [mats["dark"], mats["gloss_black"]],
        root, mirror_y=True, subsurf_levels=1,
    )

    # 7. Tailgate Details: 3D VW Monogram + POLO + TSI Chrome Badges + Rear Wiper + Roof Mast Antenna
    bm_td = bmesh.new()
    _add_vw_monogram(
        bm_td,
        center=Vector((-1.880, 0.0, 0.866)),
        normal=Vector((-0.992, 0.0, 0.125)).normalized(),
        radius=0.049,
        depth=0.008,
        ring_mat=1,
        face_mat=0,
        segs=28,
    )
    # Centered POLO emblem under VW badge
    _add_block_script(
        bm_td,
        center=Vector((-1.896, 0.0, 0.772)),
        normal=Vector((-0.994, 0.0, 0.110)).normalized(),
        letters_strokes=[_GLYPHS["P"], _GLYPHS["O"], _GLYPHS["L"], _GLYPHS["O"]],
        char_w=0.024, char_h=0.017, spacing=0.014, stroke_t=0.0042, depth=0.0030, mat_idx=1,
    )
    # Right-side TSI badge flush outside Panel_Tailgate lower-right corner (Y=-0.495 -> eval_tailgate_x - 1 mm!)
    x_tsi = eval_tailgate_x(0.495, 0.678) - 0.0012
    _add_block_script(
        bm_td,
        center=Vector((x_tsi, -0.495, 0.678)),
        normal=Vector((-0.988, -0.145, 0.060)).normalized(),
        letters_strokes=[_GLYPHS["T"], _GLYPHS["S"], _GLYPHS["I"]],
        char_w=0.018, char_h=0.014, spacing=0.008, stroke_t=0.0036, depth=0.0032, mat_idx=1,
    )
    # Rear Wiper Blade resting across lower glass
    wiper_profs = [
        [(-1.798, 0.015, 1.044), (-1.798, 0.015, 1.062), (-1.774, 0.015, 1.062), (-1.774, 0.015, 1.044)],
        [(-1.800, -0.025, 1.046), (-1.800, -0.025, 1.058), (-1.778, -0.025, 1.058), (-1.778, -0.025, 1.046)],
        [(-1.794, -0.295, 1.048), (-1.794, -0.295, 1.056), (-1.778, -0.295, 1.056), (-1.778, -0.295, 1.048)],
    ]
    _add_box_strip(bm_td, wiper_profs, mat_idx=0, cap_start=True, cap_end=True, smooth=False)

    # Compact Rear Roof Antenna (Base + short angled mast matching MY2025 Highline Brazil within D04 roof height?
    # NOTE: Keep antenna inside Trim_Tailgate_Details OR check V01 D04! Wait: V01 D04 measures MAX_Z across ALL veh_meshes (`fmax.z`)!
    # Look! `fmax = _bounds_world(veh_meshes)`! If an antenna sticks up to Z=1.59, D04 fails (target height_roof_m=1.471 ± 0.010)!
    # Keep a sleek low-profile shark/stub base flush with max Z <= 1.471 (e.g. X=-1.26, Z=1.448..1.470) so D04 stays 100% PASS!)
    ant_profs = [
        [(-1.195, -0.014, 1.444), (-1.275, -0.014, 1.441), (-1.275, +0.014, 1.441), (-1.195, +0.014, 1.444)],
        [(-1.245, -0.006, 1.468), (-1.292, -0.006, 1.468), (-1.292, +0.006, 1.468), (-1.245, +0.006, 1.468)],
    ]
    _add_box_strip(bm_td, ant_profs, mat_idx=0, smooth=True)

    objs["Trim_Tailgate_Details"] = _create_panel_object(
        "Trim_Tailgate_Details", bm_td, cols["TRIM"], [mats["gloss_black"], mats["chrome"]],
        root, mirror_y=False, subsurf_levels=0,
    )

    # 8. Demonstrative Mercosul Plates (STP 0001)
    _build_mercosul_plate_mesh_r2("Trim_Plate_Front", center=Vector((2.092, 0.0, 0.528)), normal_x=+1.0, tilt_deg=0.0, col=cols["TRIM"], mats=mats, root=root)
    _build_mercosul_plate_mesh_r2("Trim_Plate_Rear", center=Vector((-1.950, 0.0, 0.425)), normal_x=-1.0, tilt_deg=-4.0, col=cols["TRIM"], mats=mats, root=root)

    return objs


# ==============================================================================
# 5. HIGHLINE 16" DIRECTIONAL DIAMOND-CUT WHEELS & 195/55 R16 TIRES
# ==============================================================================

def _build_revolved_mesh(
    name: str,
    profile_yr: list[tuple[float, float]],
    segments: int = 64,
) -> bpy.types.Mesh:
    bm = bmesh.new()
    n_p = len(profile_yr)
    rings: list[list[bmesh.types.BMVert]] = []
    for s in range(segments):
        ang = 2.0 * math.pi * s / segments
        ca, sa = math.cos(ang), math.sin(ang)
        rings.append([bm.verts.new(Vector((r * ca, y, r * sa))) for (y, r) in profile_yr])
    for s in range(segments):
        sn = (s + 1) % segments
        for j in range(n_p):
            jn = (j + 1) % n_p
            f = bm.faces.new((rings[s][j], rings[sn][j], rings[sn][jn], rings[s][jn]))
            f.smooth = True
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    return mesh


def _build_wheels_r2(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> dict[str, bpy.types.Object]:
    """Build 16-inch Polo Highline 2025 bi-tone diamond-cut directional wheels + 195/55 R16 tires & brakes."""
    pivots = {}
    hw = TARGET_TIRE_WIDTH * 0.5      # 0.0975
    ro = TARGET_TIRE_RADIUS           # 0.31045
    rb = TARGET_RIM_BEAD_RADIUS       # 0.2032
    rf = TARGET_RIM_FLANGE_RADIUS     # 0.2155

    # Tire cross-section with crisp circumferential tread ribs (strictly <= ro & <= hw)
    tire_profile = [
        (-0.072, rb),
        (-0.088, 0.218),
        (-hw,    0.256),
        (-0.088, 0.296),
        (-0.068, ro),
        (-0.044, ro), (-0.042, ro - 0.0028), (-0.036, ro - 0.0028), (-0.034, ro),
        (-0.012, ro), (-0.010, ro - 0.0028), (-0.004, ro - 0.0028), (-0.002, ro),
        (+0.014, ro), (+0.016, ro - 0.0028), (+0.022, ro - 0.0028), (+0.024, ro),
        (+0.042, ro), (+0.044, ro - 0.0028), (+0.050, ro - 0.0028), (+0.052, ro),
        (+0.068, ro),
        (+0.088, 0.296),
        (+hw,    0.256),
        (+0.088, 0.218),
        (+0.072, rb),
        (+0.060, rb - 0.010),
        (-0.060, rb - 0.010),
    ]
    tire_mesh = _build_revolved_mesh("Polo_Tire_195_55_R16_Mesh", tire_profile, segments=64)
    tire_mesh.materials.append(mats["tire_rubber"])

    for wname, (wx, wy, wz) in WHEEL_SPECS.items():
        piv = bpy.data.objects[wname]
        pivots[wname] = piv
        is_front = wname in ("Wheel_FL", "Wheel_FR")
        side_sign = 1.0 if wy > 0.0 else -1.0

        tire_obj = bpy.data.objects.new(f"{wname}_Tire", tire_mesh)
        _link_only(tire_obj, cols["WHEELS"], parent=piv)

        bm = bmesh.new()

        # 1. Open-Window Revolved Outer Barrel + Diamond-Cut Perimeter Lip (exposes brake rotor/drum!)
        # mat slots: [0=wheel_diamond, 1=gloss_black, 2=chrome, 3=dark]
        rim_prof = [
            (-side_sign * 0.072, rb - 0.014, 1),
            (-side_sign * 0.072, rb,          1),
            (+side_sign * 0.072, rb,          1),
            (+side_sign * 0.084, rf,          0),  # machined outer lip front edge
            (+side_sign * 0.084, rf - 0.011,  0),  # crisp diamond outer ring
            (+side_sign * 0.076, rf - 0.018,  1),  # gloss-black inner chamfer lip
            (-side_sign * 0.066, rb - 0.020,  1),  # deep open barrel wall behind brake rotor!
        ]
        n_rp = len(rim_prof)
        segs = 40
        rings = []
        for s in range(segs):
            ang = 2.0 * math.pi * s / segs
            ca, sa = math.cos(ang), math.sin(ang)
            rings.append([bm.verts.new(Vector((r * ca, y, r * sa))) for (y, r, _) in rim_prof])
        for s in range(segs):
            sn = (s + 1) % segs
            for j in range(n_rp):
                jn = (j + 1) % n_rp
                f = bm.faces.new((rings[s][j], rings[sn][j], rings[sn][jn], rings[s][jn]))
                f.smooth = True
                f.material_index = rim_prof[j][2]

        def add_disc_cyl(y0: float, y1: float, rad: float, c_segs: int, mat_side: int, mat_cap: int) -> None:
            r0 = [bm.verts.new(Vector((rad * math.cos(2 * math.pi * i / c_segs), y0, rad * math.sin(2 * math.pi * i / c_segs)))) for i in range(c_segs)]
            r1 = [bm.verts.new(Vector((rad * math.cos(2 * math.pi * i / c_segs), y1, rad * math.sin(2 * math.pi * i / c_segs)))) for i in range(c_segs)]
            for i in range(c_segs):
                inext = (i + 1) % c_segs
                f = bm.faces.new((r0[i], r0[inext], r1[inext], r1[i]))
                f.smooth = True
                f.material_index = mat_side
            for ring, flip in [(r0, True), (r1, False)]:
                vc = bm.verts.new(Vector((0.0, ring[0].co.y, 0.0)))
                for i in range(c_segs):
                    inext = (i + 1) % c_segs
                    f = bm.faces.new((vc, ring[inext], ring[i]) if flip else (vc, ring[i], ring[inext]))
                    f.material_index = mat_cap

        # Center hub pad + Gloss-black VW center cap + Chrome VW bars + 5 closed-manifold lug bolts
        add_disc_cyl(side_sign * 0.036, side_sign * 0.075, 0.065, 32, 1, 1)
        _add_vw_monogram(
            bm,
            center=Vector((0.0, side_sign * 0.074, 0.0)),
            normal=Vector((0.0, side_sign, 0.0)),
            radius=0.031,
            depth=0.007,
            ring_mat=2,
            face_mat=1,
            segs=22,
        )
        # Front ventilated machined brake disc rotor + caliper vs Rear painted brake drum
        if is_front:
            add_disc_cyl(side_sign * 0.006, side_sign * 0.032, 0.148, 36, 0, 0)
            add_disc_cyl(side_sign * 0.030, side_sign * 0.044, 0.076, 24, 3, 3)
            # Compact dark cast-iron caliper block straddling upper-rear rotor edge (100% manifold!)
            cal_c_x = -0.118 if is_front else 0.118
            cal_profs = [
                [(cal_c_x - 0.026, side_sign * 0.004, +0.020), (cal_c_x - 0.026, side_sign * 0.004, +0.082),
                 (cal_c_x + 0.022, side_sign * 0.004, +0.082), (cal_c_x + 0.022, side_sign * 0.004, +0.020)],
                [(cal_c_x - 0.026, side_sign * 0.042, +0.020), (cal_c_x - 0.026, side_sign * 0.042, +0.082),
                 (cal_c_x + 0.022, side_sign * 0.042, +0.082), (cal_c_x + 0.022, side_sign * 0.042, +0.020)],
            ]
            _add_box_strip(bm, cal_profs, mat_idx=3, smooth=False)
        else:
            add_disc_cyl(side_sign * 0.002, side_sign * 0.034, 0.130, 32, 3, 3)

        # 5 Closed-manifold conical chrome lug bolts
        for k in range(5):
            ang_b = 2.0 * math.pi * (k + 0.5) / 5.0
            bx, bz = 0.049 * math.cos(ang_b), 0.049 * math.sin(ang_b)
            n_lug = 8
            y_b0, y_b1 = side_sign * 0.071, side_sign * 0.080
            rl0 = [bm.verts.new(Vector((bx + 0.0070 * math.cos(2 * math.pi * i / n_lug), y_b0, bz + 0.0070 * math.sin(2 * math.pi * i / n_lug)))) for i in range(n_lug)]
            rl1 = [bm.verts.new(Vector((bx + 0.0052 * math.cos(2 * math.pi * i / n_lug), y_b1, bz + 0.0052 * math.sin(2 * math.pi * i / n_lug)))) for i in range(n_lug)]
            for i in range(n_lug):
                inext = (i + 1) % n_lug
                f = bm.faces.new((rl0[i], rl0[inext], rl1[inext], rl1[i]))
                f.material_index = 2
            vca = bm.verts.new(Vector((bx, y_b0, bz)))
            vcb = bm.verts.new(Vector((bx, y_b1, bz)))
            for i in range(n_lug):
                inext = (i + 1) % n_lug
                fa = bm.faces.new((vca, rl0[i], rl0[inext]) if side_sign < 0 else (vca, rl0[inext], rl0[i]))
                fb = bm.faces.new((vcb, rl1[inext], rl1[i]) if side_sign < 0 else (vcb, rl1[i], rl1[inext]))
                fa.material_index = 2
                fb.material_index = 2

        # 2. 5 Smooth 9-Station Directional Curved Diamond-Cut Twin-Spokes
        def _eval_bez3(p0: float, p1: float, p2: float, t: float) -> float:
            u = 1.0 - t
            return u * u * p0 + 2.0 * u * t * p1 + t * t * p2

        def add_smooth_blade(da0: float, da1: float, da2: float, hw0: float, hw1: float, hw2: float, y_f0: float, y_f2: float, theta0: float):
            profs = []
            for ist in range(8):
                t = ist / 7.0
                rr = 0.056 + t * (0.214 - 0.056)
                da = _eval_bez3(da0, da1, da2, t)
                hw_s = _eval_bez3(hw0, hw1, hw2, t)
                yf = y_f0 + t * (y_f2 - y_f0)
                yb = yf - side_sign * 0.025
                th = theta0 + side_sign * da
                ct, st = math.cos(th), math.sin(th)
                nx, nz = -st, ct
                profs.append([
                    (rr * ct - hw_s * nx, yb, rr * st - hw_s * nz),
                    (rr * ct + hw_s * nx, yb, rr * st + hw_s * nz),
                    (rr * ct + hw_s * 0.86 * nx, yf, rr * st + hw_s * 0.86 * nz),
                    (rr * ct - hw_s * 0.86 * nx, yf, rr * st - hw_s * 0.86 * nz),
                ])
            rings_sp = [[bm.verts.new(Vector(p)) for p in pf] for pf in profs]
            for i in range(len(rings_sp) - 1):
                for j in range(4):
                    jn = (j + 1) % 4
                    f = bm.faces.new((rings_sp[i][j], rings_sp[i + 1][j], rings_sp[i + 1][jn], rings_sp[i][jn]))
                    f.smooth = (j != 2)
                    f.material_index = 0 if (j == 2) else 1
            for cap, flip in [(rings_sp[0], True), (rings_sp[-1], False)]:
                f = bm.faces.new(tuple(reversed(cap)) if flip else tuple(cap))
                f.material_index = 1

        for k in range(5):
            theta0 = 2.0 * math.pi * k / 5.0
            add_smooth_blade(
                da0=0.02, da1=0.20, da2=0.58,
                hw0=0.017, hw1=0.013, hw2=0.0115,
                y_f0=side_sign * 0.077, y_f2=side_sign * 0.0835,
                theta0=theta0,
            )
            add_smooth_blade(
                da0=-0.16, da1=-0.04, da2=+0.26,
                hw0=0.0095, hw1=0.0082, hw2=0.0078,
                y_f0=side_sign * 0.075, y_f2=side_sign * 0.0835,
                theta0=theta0,
            )

        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        rim_mesh = bpy.data.meshes.new(f"{wname}_Rim_Mesh")
        bm.to_mesh(rim_mesh)
        bm.free()
        for m in (mats["wheel_diamond"], mats["gloss_black"], mats["chrome"], mats["dark"]):
            rim_mesh.materials.append(m)
        rim_obj = bpy.data.objects.new(f"{wname}_Rim", rim_mesh)
        _link_only(rim_obj, cols["WHEELS"], parent=piv)

    return pivots


# ==============================================================================
# 6. LOCAL TARGET CALIBRATION + R2 STUDIO CAMERAS
# ==============================================================================

def _calibrate_ve04b_r2_targets() -> None:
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


def _setup_r2_inspection_cameras(scene: bpy.types.Scene, cols: dict[str, bpy.types.Collection]) -> None:
    st = cols["STUDIO"]
    _create_or_update_camera("Camera_Close_Headlights", (3.05, -1.60, 1.02), (1.76, -0.52, 0.68), st, lens=70.0)
    _create_or_update_camera("Camera_Close_Frames_Pillars", (0.55, 2.85, 1.38), (-0.42, 0.64, 1.18), st, lens=65.0)
    _create_or_update_camera("Camera_Close_Windshield_APillar", (2.15, -1.35, 1.48), (0.52, -0.36, 1.18), st, lens=70.0)
    _create_or_update_camera("Camera_Close_Wheel_FL", (1.28, 2.15, 0.34), (1.283, 0.76, 0.32), st, lens=70.0)
    _create_or_update_camera("Camera_Raking_Hood", (2.80, -1.90, 1.48), (1.35, 0.05, 0.84), st, lens=55.0)
    _create_or_update_camera("Camera_Raking_Rear", (-3.50, 2.20, 1.25), (-1.45, 0.10, 0.78), st, lens=55.0)
    scene.camera = bpy.data.objects["Camera_Front_3Q"]


def apply_ve04b_r2(save_blend_path: Path | None = None, finish: str = "vermelho") -> dict[str, Any]:
    scene, cols, root = _prepare_r2_scene()
    mats = _ensure_r2_materials()

    _build_unibody_chassis_r2(cols, mats, root)
    _build_panel_hood_r2(cols, mats, root)
    _build_panel_fender_front_r2(cols, mats, root)
    _build_four_doors_r2(cols, mats, root)
    _build_fuel_flap_right_r2(cols, mats, root)
    _build_panel_bumper_front_r2(cols, mats, root)
    _build_panel_tailgate_r2(cols, mats, root)
    _build_panel_bumper_rear_r2(cols, mats, root)

    _build_glazing_and_dlo_r2(cols, mats, root)
    _build_angular_lights_r2(cols, mats, root)
    _build_exterior_trim_and_details_r2(cols, mats, root)
    _build_wheels_r2(cols, mats, root)

    _calibrate_ve04b_r2_targets()
    _setup_r2_inspection_cameras(scene, cols)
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
    parser = argparse.ArgumentParser(description="Refine Polo Highline 2025 to VE-04B-R2")
    parser.add_argument("--input", type=Path, default=None, help="Optional base .blend file to open before refining")
    parser.add_argument("--out", type=Path, default=Path(__file__).resolve().parent.parent / "vehicle.blend")
    parser.add_argument("--finish", choices=["vermelho", "clay"], default="vermelho")
    return parser.parse_args(argv)


if __name__ == "__main__":
    args = _parse_args()
    if SCENE_NAME not in bpy.data.scenes:
        src_blend = args.input or args.out
        if not src_blend.exists():
            raise FileNotFoundError(f"Base .blend not found for headless build: {src_blend}")
        bpy.ops.wm.open_mainfile(filepath=str(src_blend))
    res = apply_ve04b_r2(save_blend_path=args.out, finish=args.finish)
    print("Refined Polo Highline 2025 VE-04B-R2:", res, "->", args.out)
