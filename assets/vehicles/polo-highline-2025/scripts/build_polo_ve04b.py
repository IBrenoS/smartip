"""Refine the Volkswagen Polo Highline 170 TSI (MY2025 Brazil) Body & Surfaces in Blender.

Implements SmartTrip VE-04B incrementally over the VE-04A dimensional & pivot baseline:
- Preserves Vehicle_Root, independent Wheel_FL/FR/RL/RR pivots/tires/rims, REFERENCES, and VE-04A cameras.
- Shared seam curves ensure exact millimeter alignment across adjoining stamped quad panels
  with 3.6 mm shutline gaps and rolled inward hem flanges:
  - Panel_Hood (full Polo width over headlamps + twin powerdomes + central badge cutout)
  - Panel_Fender_Front (crisp arch bevel, shared hood & bumper seams, shoulder crease origin)
  - Panel_Door_FL, Panel_Door_FR, Panel_Door_RL, Panel_Door_RR (4 independent door panels + unified upper hoops)
  - Panel_Fuel_Flap_R (asymmetric right-side rear quarter pocket)
  - Panel_Bumper_Front (trapezoidal lower intake recess, side C-pods, flush bumper seam)
  - Panel_Tailgate (upper spoiler, angular taillight pockets, horizontal crease, glass frame)
  - Panel_Bumper_Rear (recessed plate pocket, reflector housings, lower diffuser cavity)
- Refines angular Polo headlights, abutting 2-piece split angular taillights, C-pod front intake trim,
  faceted mirrors, 4 door handles, glass apertures (without unibody bleed-through), and Mercosul demo plates.
"""

from __future__ import annotations

import math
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

# Longitudinal panel split coordinates
X_FENDER_DOOR_SEAM_BOT = 0.822
X_FENDER_DOOR_SEAM_BELT = 0.840
X_B_PILLAR_SEAM_BOT = -0.148
X_B_PILLAR_SEAM_BELT = -0.158
HALF_GAP = 0.0018  # 3.6 mm uniform visual gap

DEFAULT_STARTUP_NAMES = {"Cube", "Light", "Camera"}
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


def _prepare_clean_ve04b_scene() -> tuple[bpy.types.Scene, dict[str, bpy.types.Collection], bpy.types.Object]:
    """Keep Vehicle_Root, WHEELS, REFERENCES, and base STUDIO while resetting editable body/trim meshes."""
    scene = bpy.data.scenes.get(SCENE_NAME)
    if scene is None:
        raise RuntimeError(f"Scene '{SCENE_NAME}' not found. Open VE-04A vehicle.blend first.")

    win = bpy.context.window
    if win is not None:
        win.scene = scene

    for other_sc in list(bpy.data.scenes):
        if other_sc != scene:
            for obj in list(other_sc.objects):
                if obj.name in DEFAULT_STARTUP_NAMES or obj.name not in PRESERVED_NAMES:
                    bpy.data.objects.remove(obj, do_unlink=True)
            bpy.data.scenes.remove(other_sc)

    cols = {
        cname: _get_or_create_collection(scene, cname)
        for cname in ["BODY", "GLASS", "LIGHTS", "TRIM", "WHEELS", "REFERENCES", "STUDIO"]
    }

    for obj in list(bpy.data.objects):
        if obj.name not in PRESERVED_NAMES:
            bpy.data.objects.remove(obj, do_unlink=True)

    for col_data in (bpy.data.meshes, bpy.data.curves, bpy.data.cameras, bpy.data.lights):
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
    if scene.world and scene.world.use_nodes:
        bg = next((n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND"), None)
        if bg is not None:
            bg.inputs["Color"].default_value = (0.20, 0.21, 0.23, 1.0)
            bg.inputs["Strength"].default_value = 0.90

    cols["REFERENCES"].hide_render = True
    cols["REFERENCES"].hide_viewport = False
    return scene, cols, root


def _make_mat(
    name: str,
    base_color: tuple[float, float, float, float],
    metallic: float = 0.0,
    roughness: float = 0.5,
    coat_weight: float = 0.0,
    coat_roughness: float = 0.1,
    ior: float = 1.48,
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
    mat.diffuse_color = base_color
    return mat


def _create_ve04b_materials() -> dict[str, bpy.types.Material]:
    vermelho_lin = srgb_hex_to_linear("#B01F2B")
    blue_plate_lin = srgb_hex_to_linear("#003399")
    white_plate_lin = srgb_hex_to_linear("#ECEEEF")
    mats_dict = {
        "paint_red": _make_mat(
            "MAT_Paint_Vermelho_Sunset",
            vermelho_lin,
            metallic=0.65,
            roughness=0.25,
            coat_weight=0.80,
            coat_roughness=0.12,
        ),
        "paint_clay": _make_mat(
            "MAT_Inspection_Clay",
            (0.24, 0.25, 0.27, 1.0),
            metallic=0.10,
            roughness=0.33,
            coat_weight=0.18,
            coat_roughness=0.18,
        ),
        "body_paint": _make_mat(
            "MAT_Polo_Body_Paint",
            vermelho_lin,
            metallic=0.65,
            roughness=0.25,
            coat_weight=0.80,
            coat_roughness=0.12,
        ),
        "dark": _make_mat(
            "MAT_Trim_Dark_Matte",
            (0.022, 0.024, 0.027, 1.0),
            metallic=0.02,
            roughness=0.64,
        ),
        "jamb": _make_mat(
            "MAT_Unibody_Seam_Shadow",
            (0.010, 0.011, 0.012, 1.0),
            metallic=0.0,
            roughness=0.84,
        ),
        "gloss_black": _make_mat(
            "MAT_Trim_Gloss_Black",
            (0.008, 0.009, 0.011, 1.0),
            metallic=0.02,
            roughness=0.14,
            coat_weight=0.55,
            coat_roughness=0.06,
        ),
        "chrome": _make_mat(
            "MAT_Trim_Chrome",
            (0.78, 0.80, 0.84, 1.0),
            metallic=0.94,
            roughness=0.16,
            coat_weight=0.25,
            coat_roughness=0.08,
        ),
        "glass": _make_mat(
            "MAT_Glass_Automotive",
            (0.016, 0.026, 0.036, 1.0),
            metallic=0.08,
            roughness=0.06,
            coat_weight=0.88,
            coat_roughness=0.04,
            ior=1.52,
        ),
        "headlight_housing": _make_mat(
            "MAT_Headlight_Housing",
            (0.020, 0.024, 0.028, 1.0),
            metallic=0.35,
            roughness=0.22,
        ),
        "headlight_drl": _make_mat(
            "MAT_Headlight_DRL",
            (0.92, 0.95, 1.00, 1.0),
            metallic=0.85,
            roughness=0.10,
            coat_weight=0.60,
            coat_roughness=0.04,
        ),
        "headlight_lens": _make_mat(
            "MAT_Headlight_Lens",
            (0.75, 0.82, 0.88, 1.0),
            metallic=0.05,
            roughness=0.04,
            coat_weight=0.95,
            coat_roughness=0.02,
            ior=1.50,
        ),
        "taillight_housing": _make_mat(
            "MAT_Taillight_Housing",
            (0.026, 0.012, 0.014, 1.0),
            metallic=0.12,
            roughness=0.24,
        ),
        "taillight_lens": _make_mat(
            "MAT_Taillight_Lens",
            (0.38, 0.010, 0.014, 1.0),
            metallic=0.12,
            roughness=0.10,
            coat_weight=0.94,
            coat_roughness=0.04,
        ),
        "reflector_red": _make_mat(
            "MAT_Reflector_Red",
            (0.58, 0.018, 0.018, 1.0),
            metallic=0.15,
            roughness=0.16,
            coat_weight=0.70,
            coat_roughness=0.06,
        ),
        "plate_white": _make_mat(
            "MAT_Plate_White",
            white_plate_lin,
            metallic=0.10,
            roughness=0.35,
        ),
        "plate_blue": _make_mat(
            "MAT_Plate_Blue",
            blue_plate_lin,
            metallic=0.05,
            roughness=0.32,
        ),
        "plate_ink": _make_mat(
            "MAT_Plate_Ink_Black",
            (0.015, 0.015, 0.017, 1.0),
            metallic=0.05,
            roughness=0.30,
        ),
    }
    hl_lens = mats_dict["headlight_lens"]
    bsdf_hl = next(n for n in hl_lens.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    if "Alpha" in bsdf_hl.inputs:
        bsdf_hl.inputs["Alpha"].default_value = 0.15
    if hasattr(hl_lens, "blend_method"):
        hl_lens.blend_method = "BLEND"
    return mats_dict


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
# SHARED PARAMETRIC CLASS-A CURVES & SEAM CONTRACTS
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


PTS_Z_SILL = [(-1.80, 0.215), (-1.55, 0.198), (-0.85, 0.195), (0.0, 0.195), (0.85, 0.195), (1.62, 0.198), (1.85, 0.205)]
PTS_Y_SILL = [(-1.80, 0.720), (-1.45, 0.780), (-0.85, 0.785), (0.0, 0.785), (0.85, 0.785), (1.45, 0.780), (1.85, 0.710)]

PTS_Z_DOOR_BOT = [(-1.75, 0.242), (-0.90, 0.245), (-0.15, 0.243), (0.82, 0.242), (1.65, 0.248)]
PTS_Y_DOOR_BOT = [(-1.75, 0.755), (-0.90, 0.852), (-0.15, 0.856), (0.82, 0.852), (1.65, 0.835)]

PTS_Z_LOW_CREASE = [(-1.75, 0.320), (-0.90, 0.304), (-0.15, 0.296), (0.82, 0.290), (1.65, 0.298)]
PTS_Y_LOW_VALLEY = [(-1.75, 0.750), (-0.90, 0.850), (-0.15, 0.854), (0.82, 0.850), (1.65, 0.836)]
PTS_Y_LOW_PEAK = [(-1.75, 0.768), (-0.90, 0.864), (-0.15, 0.866), (0.82, 0.862), (1.65, 0.848)]

PTS_Y_MID = [(-1.82, 0.780), (-1.45, 0.856), (-0.95, 0.873), (-0.15, 0.8755), (0.82, 0.873), (1.45, 0.868), (1.72, 0.845), (1.92, 0.775)]

PTS_Z_UNDERCUT = [(-1.80, 0.892), (-1.55, 0.888), (-1.20, 0.872), (-0.85, 0.858), (-0.15, 0.835), (0.82, 0.805), (1.28, 0.782), (1.68, 0.735), (1.88, 0.690)]
PTS_Y_UNDERCUT = [(-1.80, 0.752), (-1.55, 0.798), (-1.20, 0.826), (-0.85, 0.836), (-0.15, 0.840), (0.82, 0.836), (1.28, 0.826), (1.68, 0.780), (1.88, 0.735)]

PTS_Z_TORNADO = [(-1.80, 0.916), (-1.55, 0.912), (-1.20, 0.898), (-0.85, 0.884), (-0.15, 0.862), (0.82, 0.832), (1.28, 0.812), (1.68, 0.752), (1.88, 0.708)]
PTS_Y_TORNADO = [(-1.80, 0.756), (-1.55, 0.806), (-1.20, 0.838), (-0.85, 0.850), (-0.15, 0.852), (0.82, 0.846), (1.28, 0.835), (1.68, 0.775), (1.88, 0.732)]

PTS_Z_BELT = [(-1.80, 1.002), (-1.45, 1.018), (-1.00, 1.022), (-0.15, 0.985), (0.84, 0.946), (1.283, 0.882), (1.70, 0.742), (1.95, 0.715), (2.065, 0.704)]
PTS_Y_BELT = [(-1.80, 0.720), (-1.45, 0.742), (-1.00, 0.768), (-0.15, 0.785), (0.84, 0.778), (1.283, 0.748), (1.70, 0.712), (1.95, 0.620), (2.065, 0.420)]

PTS_Z_RAIL = [(-1.48, 1.388), (-1.28, 1.416), (-0.85, 1.442), (-0.48, 1.448), (-0.10, 1.444), (0.26, 1.425), (0.59, 1.210), (0.84, 0.970)]
PTS_Y_RAIL = [(-1.48, 0.515), (-1.28, 0.558), (-0.85, 0.585), (-0.48, 0.592), (-0.10, 0.592), (0.26, 0.590), (0.59, 0.648), (0.84, 0.740)]

# Shared Hood-to-Fender Seam (runs straight along top fender brow from cowl into top outer corner of headlight!)
HOOD_FENDER_SEAM_ANCHORS = [
    # (x, y, z) from cowl (t=0) to pointed headlight rear-upper corner (t=1)
    (0.865, 0.726, 0.948),
    (1.040, 0.736, 0.908),
    (1.240, 0.738, 0.864),
    (1.440, 0.734, 0.822),
    (1.620, 0.722, 0.780),
    (1.735, 0.706, 0.744),
]

# Shared Bumper-to-Fender Seam (from headlight outer rear corner forward-bottom down to wheel arch 24 deg!)
FENDER_BUMPER_SEAM_ANCHORS = [
    # (x, y, z) from outer headlight pocket (0) to front wheel arch lip (3)
    (1.785, 0.746, 0.665),
    (1.715, 0.806, 0.622),
    (1.662, 0.842, 0.555),
    (1.635, 0.855, 0.460),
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
        (0.91, 0.5 * (_pchip_eval(PTS_Y_TORNADO, x) + _pchip_eval(PTS_Y_BELT, x)) + 0.006, 0.5 * (_pchip_eval(PTS_Z_TORNADO, x) + _pchip_eval(PTS_Z_BELT, x)) + 0.004),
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
    """Shared leading edge of Polo hood across Y=0..0.706 above grille & headlights."""
    # From (2.078, 0.000, 0.704) -> across grille outer edge (2.060, 0.395, 0.704) -> sweeping along headlight top brow to (1.735, 0.706, 0.744)
    if v_lat <= 0.56:
        u = v_lat / 0.56
        y = 0.395 * u
        x = 2.078 - 0.020 * (u ** 1.6)
        z = 0.704 + 0.002 * u
    else:
        u = (v_lat - 0.56) / 0.44
        y = 0.395 + (0.706 - 0.395) * u
        x = 2.058 + (1.735 - 2.058) * (u ** 1.35)
        z = 0.706 + (0.744 - 0.706) * (u ** 1.1)
    return Vector((x, y, z))


def _arch_xy(x_axle: float, deg: float, r: float) -> tuple[float, float]:
    rad = math.radians(deg)
    return x_axle + r * math.cos(rad), TARGET_TIRE_RADIUS + r * math.sin(rad)


# ==============================================================================
# STAMPED PANEL BUILDERS & HELPERS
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


# ==============================================================================
# 1. STRUCTURAL UNIBODY CHASSIS (VEHICLE_BODY) — ZERO GLASS/BUMPER CLIPPING!
# ==============================================================================

def _build_unibody_chassis(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> bpy.types.Object:
    """Watertight structural unibody:
    - Front & rear crash core recessed 35-45 mm inside outer bumper/hood/tailgate skins (zero black poke-through!).
    - Exposed painted roof deck, A/C pillars, rear quarters, rocker sill lips.
    - Windshield & Rear Window glazing zones cleanly recessed 28 mm beneath glazing planes!
    """
    bm = bmesh.new()
    grid: list[list[bmesh.types.BMVert | None]] = []

    def col9(pts: list[tuple[float, float, float]], skip_r0: bool = False) -> list[bmesh.types.BMVert | None]:
        return [None if (skip_r0 and i == 0) else bm.verts.new(Vector(p)) for i, p in enumerate(pts)]

    # c0..c2: Front recessed core cleanly inside Panel_Bumper_Front (-45 mm) & Panel_Hood (-32 mm)
    grid.append(col9([
        (1.940, 0.000, 0.190), (1.940, 0.250, 0.194), (1.970, 0.340, 0.215),
        (1.985, 0.370, 0.340), (1.995, 0.370, 0.480), (1.995, 0.370, 0.595),
        (1.995, 0.350, 0.675), (1.950, 0.200, 0.688), (1.880, 0.000, 0.710),
    ]))
    grid.append(col9([
        (1.850, 0.000, 0.185), (1.850, 0.400, 0.190), (1.870, 0.540, 0.210),
        (1.885, 0.600, 0.330), (1.900, 0.625, 0.480), (1.900, 0.625, 0.590),
        (1.875, 0.610, 0.678), (1.840, 0.380, 0.715), (1.790, 0.000, 0.742),
    ]))
    grid.append(col9([
        (1.740, 0.000, 0.175), (1.740, 0.460, 0.180), (1.740, 0.675, 0.200),
        (1.750, 0.710, 0.340), (1.755, 0.725, 0.490), (1.750, 0.715, 0.600),
        (1.725, 0.685, 0.690), (1.710, 0.420, 0.750), (1.700, 0.000, 0.770),
    ]))

    # c3..c10: Front Wheel Well + Recessed Hood/Fender jamb ledges (-22 mm under hood & fender!)
    front_bay_meta = [
        (-16.0, 0.830, 0.835, 1.655, 0.755, 0.725, 0.710, 0.745, 0.770),
        ( 12.0, 0.832, 0.836, 1.555, 0.768, 0.735, 0.715, 0.768, 0.790),
        ( 43.0, 0.835, 0.838, 1.435, 0.778, 0.750, 0.720, 0.795, 0.818),
        ( 74.0, 0.838, 0.840, 1.315, 0.785, 0.765, 0.724, 0.822, 0.845),
        (106.0, 0.838, 0.840, 1.185, 0.788, 0.778, 0.726, 0.848, 0.870),
        (137.0, 0.835, 0.838, 1.065, 0.786, 0.786, 0.724, 0.874, 0.895),
        (168.0, 0.832, 0.836, 0.955, 0.782, 0.792, 0.720, 0.896, 0.916),
        (196.0, 0.828, 0.832, 0.865, 0.776, 0.796, 0.715, 0.918, 0.935),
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
        grid.append(col9([
            (ax, 0.000, z_flr),
            (wx_in if idx not in (0, 7) else ax, 0.538, az if idx in (0, 7) else wz_in),
            (ax, y_lip, az),
            (fx, y_fl - 0.015, fz),
            (0.5 * (fx + x_top), y_sh - 0.018, max(fz + 0.04, z_sh - 0.04)),
            (x_top, y_sh - 0.018, z_sh),
            (x_top, y_hd - 0.018, z_hd),
            (x_top, 0.420 if idx < 7 else 0.660, z_hd + (0.010 if idx < 7 else 0.025)),
            (x_top, 0.000, z_ct),
        ], skip_r0=(0 < idx < 7)))

    # c11..c15: Cabin Sill, Door Jamb Backing (-14 mm inset), Recessed Windshield Center Backing, Roof!
    cabin_x = [
        ("c11_fdoor_ws",   0.590, 0.630, 1.195, 1.155, True),
        ("c12_ws_top",     0.260, 0.576, 1.420, 1.438, False),
        ("c13_b_pillar",  -0.155, 0.576, 1.438, 1.466, False),
        ("c14_roof_peak", -0.480, 0.576, 1.440, 1.471, False),
        ("c14b_rdoor_tr", -0.840, 0.574, 1.434, 1.464, False),
    ]
    for _, cx, y_rail, z_rail, z_roof, is_ws in cabin_x:
        p_low = eval_side_pt(cx, 0.24)
        p_mid = eval_side_pt(cx, 0.62)
        p_trn = eval_side_pt(cx, 0.81)
        p_blt = eval_side_pt(cx, 1.00)
        grid.append(col9([
            (cx, 0.000, 0.153),
            (cx, 0.555, 0.153),
            (cx, _pchip_eval(PTS_Y_SILL, cx), _pchip_eval(PTS_Z_SILL, cx)),
            (cx, p_low.y - 0.015, p_low.z - 0.048),  # exposed lower rocker sill face!
            (cx, p_mid.y - 0.016, p_mid.z - 0.080),
            (cx, p_trn.y - 0.030, p_trn.z),
            (cx, p_blt.y - 0.036, p_blt.z),
            (cx, y_rail, z_rail),
            (cx, 0.000, z_roof),
        ]))

    # c16..c23: Rear Wheel Well + Exposed C-pillar + Painted Rear Quarter (arch front lip exposed while upper rows clear Panel_Door_RL!)
    rear_bay_meta = [
        # (deg, y_lip, y_fl, x_top, x_rl, y_rl, z_rl, x_ct, z_ct, is_outer, is_rear_glass_zone)
        (-16.0, 0.858, 0.864, -1.015, -1.005, 0.560, 1.438, -1.005, 1.460, False, False),  # keeps arch lip exposed below; tucks upper jamb behind Door_RL!
        ( 12.0, 0.862, 0.866, -1.050, -1.055, 0.555, 1.432, -1.055, 1.454, True,  False),
        ( 43.0, 0.866, 0.868, -1.140, -1.145, 0.550, 1.424, -1.145, 1.446, True,  False),
        ( 74.0, 0.868, 0.870, -1.240, -1.240, 0.545, 1.416, -1.240, 1.438, True,  False),
        (106.0, 0.866, 0.868, -1.360, -1.340, 0.540, 1.404, -1.340, 1.428, True,  False),
        (137.0, 0.858, 0.862, -1.500, -1.435, 0.525, 1.388, -1.410, 1.375, True,  True),
        (168.0, 0.842, 0.848, -1.620, -1.585, 0.585, 1.215, -1.530, 1.195, True,  True),
        (196.0, 0.816, 0.822, -1.725, -1.735, 0.640, 1.030, -1.710, 1.010, True,  True),
    ]
    for idx, (deg, y_lip, y_fl, x_top, x_rl, y_rl, z_rl, x_ct, z_ct, is_outer, _) in enumerate(rear_bay_meta):
        ax, az = _arch_xy(AXLE_REAR_X, deg, ARCH_RADIUS)
        wx_in, wz_in = _arch_xy(AXLE_REAR_X, deg, 0.405)
        fx, fz = _arch_xy(AXLE_REAR_X, deg, FLARE_RADIUS)
        p_trn = eval_side_pt(x_top, 0.81)
        p_blt = eval_side_pt(x_top, 1.00)
        fz = min(fz, p_trn.z - 0.06)
        if idx == 0:
            fx, fz = AXLE_REAR_X + 0.415, 0.295
        elif idx == 7:
            fx, fz = AXLE_REAR_X - 0.428, 0.305
        y_off = 0.0 if is_outer else -0.018
        # Keep c17..c24 outer body skin flush (no dark recessed step behind rear door!); c16 jamb stays -18 mm inset.
        z_flr = 0.153 if idx == 0 else 0.185
        grid.append(col9([
            (ax, 0.000, z_flr),
            (wx_in if idx not in (0, 7) else ax, 0.530, az if idx in (0, 7) else wz_in),
            (ax, y_lip, az),
            (fx, y_fl if idx == 0 else y_fl + y_off, fz),
            (0.5 * (fx + x_top), p_trn.y + y_off - 0.012, p_trn.z - 0.035),
            (x_top, p_trn.y + y_off, p_trn.z),
            (x_top - (0.015 if idx >= 6 else 0.0), p_blt.y + y_off, p_blt.z),
            (x_rl, y_rl, z_rl),
            (x_ct, 0.000, z_ct),
        ], skip_r0=(0 < idx < 7)))

    # c24: Exposed Rear Quarter outer cheek extending smoothly to tailgate shutline seam
    # c25: Rear Quarter Tailgate-Shutline Flange (upper rows r=7..8 tucked +45 mm ahead of tailgate pocket so NO black triangle pokes through!)
    # c26: Deeply recessed inner core (`Y = 0`, behind Panel_Tailgate & Panel_Bumper_Rear)
    grid.append(col9([
        (-1.735, 0.000, 0.210), (-1.745, 0.470, 0.216), (-1.785, 0.675, 0.232),
        (-1.815, 0.735, 0.360), (-1.842, 0.752, 0.500), (-1.848, 0.750, 0.625),
        (-1.792, 0.742, 0.875), (-1.750, 0.585, 0.990), (-1.720, 0.000, 0.995),
    ]))
    grid.append(col9([
        (-1.815, 0.000, 0.220), (-1.825, 0.400, 0.226), (-1.845, 0.560, 0.246),
        (-1.868, 0.605, 0.370), (-1.878, 0.625, 0.495), (-1.852, 0.641, 0.620),
        (-1.780, 0.641, 0.790), (-1.735, 0.582, 0.960), (-1.735, 0.000, 0.920),
    ]))
    grid.append(col9([
        (-1.835, 0.000, 0.225), (-1.855, 0.000, 0.248), (-1.868, 0.000, 0.340),
        (-1.878, 0.000, 0.435), (-1.884, 0.000, 0.500), (-1.872, 0.000, 0.590),
        (-1.805, 0.000, 0.650), (-1.760, 0.000, 0.785), (-1.755, 0.000, 0.880),
    ]))

    n_c = len(grid)
    n_r = 9
    f_start, f_end = 3, 10
    r_start, r_end = 16, 23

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
                (r == 7 and 10 <= c <= 23)  # Full A-pillar (from c10 cowl!), roof outer rail, C-pillar
                or (r == 8 and 12 <= c <= 20)  # Roof top panel ONLY
                or (16 <= c <= 24 and r >= 3 and not (r == 7 and c >= 21))  # Exposed C-pillar & Rear quarter + arch flare!
                or (10 <= c <= 16 and r == 2)  # Rocker sill exterior bottom flange
            )
            add_q(grid[c][r], grid[c + 1][r], grid[c + 1][r + 1], grid[c][r + 1], 0 if is_exposed_paint else 1)

    for c in range(n_c - 1):
        if not in_arch(c):
            add_q(grid[c][0], grid[c + 1][0], grid[c + 1][1], grid[c][1], 1)
            add_q(grid[c][1], grid[c + 1][1], grid[c + 1][2], grid[c][2], 1)

    # Cap front structural bulkhead (c=0) cleanly to make Vehicle_Body a closed watertight manifold (0 boundary edges)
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
        if 16 <= c <= 22:
            for rr, cw in [(2, 0.90), (3, 0.55), (5, 0.85)]:
                e = bm.edges.get((grid[c][rr], grid[c + 1][rr]))
                if e:
                    e[cl] = cw
        if in_arch(c):
            for rr in (1, 2):
                e = bm.edges.get((grid[c][rr], grid[c + 1][rr]))
                if e:
                    e[cl] = 0.90
        if 10 <= c <= 15:
            e = bm.edges.get((grid[c][2], grid[c + 1][2]))
            if e:
                e[cl] = 0.82
        if 12 <= c <= 20:
            e = bm.edges.get((grid[c][7], grid[c + 1][7]))
            if e:
                e[cl] = 0.72

    return _create_panel_object(
        "Vehicle_Body",
        bm,
        cols["BODY"],
        [mats["body_paint"], mats["jamb"]],
        root,
        mirror_y=True,
        subsurf_levels=2,
    )


# ==============================================================================
# 2. INDEPENDENT STAMPED EXTERIOR PANELS
# ==============================================================================

def _build_panel_hood(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> bpy.types.Object:
    """Build full-width MY2025 Polo hood wrapping cleanly down to headlight upper brow & cowl."""
    bm = bmesh.new()
    # u_long: 0 at cowl (rear) -> 1 at front leading edge above grille & headlights
    n_x = 9
    # v_lat: 0 at center Y=0 -> 1 at shared HOOD_FENDER_SEAM / headlight corner
    v_fracs = [0.00, 0.16, 0.28, 0.44, 0.60, 0.76, 0.90, 1.00]

    vgrid: list[list[bmesh.types.BMVert]] = []
    for ix in range(n_x):
        t_lon = ix / (n_x - 1)  # 0 at rear cowl -> 1 at front leading edge
        row_v = []
        for iu, v in enumerate(v_fracs):
            # Shared outer fender seam coordinate along t_lon
            p_seam = _interp_curve_3d(HOOD_FENDER_SEAM_ANCHORS, t_lon)
            p_seam.y -= HALF_GAP  # leave clean 3.6 mm shutline to Panel_Fender_Front!
            # Front edge wraps smoothly from centerline (2.078) to headlight outer-top corner (1.735)
            p_nose = eval_hood_nose_edge(v)
            p_cowl = Vector((0.865, 0.726 * v, 0.968 - 0.020 * (v ** 1.8)))

            # Blend smoothly between cowl (t_lon=0), lateral seam (v=1), and nose edge (t_lon=1)
            base_pt = p_cowl.lerp(p_nose, t_lon ** 0.92)
            # Pull outer edge strictly onto shared p_seam so fender/hood seam never diverges!
            w_seam = v ** 2.2
            x = base_pt.x * (1.0 - w_seam) + p_seam.x * w_seam
            y = base_pt.y * (1.0 - w_seam) + p_seam.y * w_seam
            z_arch = base_pt.z * (1.0 - w_seam) + p_seam.z * w_seam

            # Add twin Polo powerdome ridges along v ~ 0.28..0.44
            t_mid = math.sin(math.pi * min(1.0, max(0.0, t_lon)))
            z_crown = 0.010 * (1.0 - v * v) * (0.4 + 0.6 * t_mid)
            if iu == 2:  # inner valley of powerdome crease
                z_crown -= 0.002
            elif iu == 3:  # sharp outer powerdome crease ridge!
                z_crown += 0.0065 * (0.45 + 0.55 * t_mid)
            elif iu == 4:
                z_crown -= 0.003

            # Central VW medallion semi-circular notch at front tip center
            if ix >= n_x - 2 and y < 0.068:
                notch = math.sqrt(max(0.0, 0.068 ** 2 - y ** 2))
                w_n = 1.0 if ix == n_x - 1 else 0.45
                x -= 0.016 * (notch / 0.068) * w_n
            if ix == n_x - 1:
                z_arch -= 0.005  # tight hood front chamfer
                x -= 0.002

            row_v.append(bm.verts.new(Vector((x, y, z_arch + z_crown))))
        vgrid.append(row_v)

    for i in range(n_x - 1):
        for j in range(len(v_fracs) - 1):
            f = bm.faces.new((vgrid[i][j], vgrid[i][j + 1], vgrid[i + 1][j + 1], vgrid[i + 1][j]))
            f.smooth = True

    cl = bm.edges.layers.float.new("crease_edge")
    for i in range(n_x - 1):
        for jr, cw in [(2, 0.72), (3, 0.84), (4, 0.74)]:
            e = bm.edges.get((vgrid[i][jr], vgrid[i + 1][jr]))
            if e:
                e[cl] = cw

    _add_perimeter_hem_flange(bm, depth=0.0085, mat_index=0, crease_lip=0.88)
    return _create_panel_object("Panel_Hood", bm, cols["BODY"], [mats["body_paint"]], root, mirror_y=True, subsurf_levels=2)


def _build_panel_fender_front(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> bpy.types.Object:
    """Build front fender with shared hood seam, shared bumper seam, 34 mm crisp wheel arch flare,
    and continuous 9-row door shutline boundary matching Panel_Door_FL."""
    bm = bmesh.new()

    # Columns 0..7 wrap front wheel arch cleanly from bumper seam (~16 deg) back to ~196 deg!
    # Then Column 8 (final column) lies flush along X_FENDER_DOOR_SEAM (+HALF_GAP) matching Door_FL height-for-height!
    specs = [
        # (arch_deg, t_hood_seam_u, row4_t_bumper_z)
        ( 22.0, 0.94, 0.62),  # col 0: bumper/headlight outer corner!
        ( 46.0, 0.82, 0.72),
        ( 72.0, 0.68, 0.76),
        ( 98.0, 0.54, 0.79),
        (124.0, 0.40, 0.81),
        (150.0, 0.26, 0.81),
        (174.0, 0.14, 0.81),
        (196.0, 0.05, 0.81),
    ]
    vgrid: list[list[bmesh.types.BMVert]] = []
    for idx, (deg, u_hs, t_trn) in enumerate(specs):
        ax, az = _arch_xy(AXLE_FRONT_X, deg, ARCH_RADIUS)
        fx, fz = _arch_xy(AXLE_FRONT_X, deg, FLARE_RADIUS)
        if idx == 0:
            # Front seam aligns with FENDER_BUMPER_SEAM_ANCHORS (plus HALF_GAP upward/back!)
            ax, az = _arch_xy(AXLE_FRONT_X, 22.0, ARCH_RADIUS)
            fx, fz = 1.662, 0.555
        elif idx == len(specs) - 1:
            ax, az = _arch_xy(AXLE_FRONT_X, 196.0, ARCH_RADIUS)
            fx, fz = AXLE_FRONT_X - 0.422, 0.275

        y_mid = _pchip_eval(PTS_Y_MID, fx)
        y_lip = y_mid - 0.008
        # Compute tornado crease & upper hood seam
        p_hs = _interp_curve_3d(HOOD_FENDER_SEAM_ANCHORS, u_hs)
        p_hs.y += HALF_GAP
        p_trn = eval_side_pt(0.55 * fx + 0.45 * p_hs.x, t_trn)
        p_trn.y = min(y_mid + 0.002, p_trn.y)
        p_sh = 0.5 * (p_trn + p_hs) + Vector((0.0, 0.015, 0.006))

        if idx == 0:
            p0 = Vector(FENDER_BUMPER_SEAM_ANCHORS[3]) + Vector((0.0, -0.008, HALF_GAP))
            p1 = Vector(FENDER_BUMPER_SEAM_ANCHORS[2]) + Vector((0.0, 0.0, HALF_GAP))
            pm = Vector(FENDER_BUMPER_SEAM_ANCHORS[1]).lerp(Vector(FENDER_BUMPER_SEAM_ANCHORS[2]), 0.4) + Vector((0.0, 0.0, HALF_GAP))
            p2 = Vector(FENDER_BUMPER_SEAM_ANCHORS[1]) + Vector((0.0, 0.0, HALF_GAP))
            p3 = Vector(FENDER_BUMPER_SEAM_ANCHORS[0]) + Vector((0.0, 0.0, HALF_GAP))
            p4 = Vector((1.735, 0.706 + HALF_GAP, 0.744))
            col_pts = [p0, p1, pm, p2, p3, p4]
        else:
            p_mid = eval_side_pt(0.55 * fx + 0.45 * p_hs.x, 0.64)
            p_mid.y = max(y_mid, p_mid.y)
            col_pts = [
                Vector((ax, y_lip, az)),
                Vector((fx, y_mid, fz)),
                p_mid,
                p_trn,
                p_sh,
                p_hs,
            ]
        vgrid.append([bm.verts.new(p) for p in col_pts])

    # Column 8 & 9: Exact 6-row parity with Fender arch columns -> matches Panel_Door_FL curvature (zero mid-door step!)
    sb_rows = [0.00, 0.24, 0.64, 0.81, 0.91]
    sb = [eval_side_pt(0.870, tv) for tv in sb_rows] + [Vector((0.870, 0.726 + HALF_GAP, 0.947))]
    vgrid.append([bm.verts.new(p) for p in sb])

    sx_vals = [X_FENDER_DOOR_SEAM_BOT + tv * (X_FENDER_DOOR_SEAM_BELT - X_FENDER_DOOR_SEAM_BOT) for tv in sb_rows]
    ss = [eval_side_pt(xv + HALF_GAP, tv) for xv, tv in zip(sx_vals, sb_rows)] + [Vector((X_FENDER_DOOR_SEAM_BELT + HALF_GAP, 0.726 + HALF_GAP, 0.948))]
    vgrid.append([bm.verts.new(p) for p in ss])

    for i in range(len(vgrid) - 1):
        for j in range(5):
            f = bm.faces.new((vgrid[i][j], vgrid[i + 1][j], vgrid[i + 1][j + 1], vgrid[i][j + 1]))
            f.smooth = True

    cl = bm.edges.layers.float.new("crease_edge")
    for i in range(len(vgrid) - 1):
        for jr, cw in [(0, 0.88), (1, 0.82), (3, 0.86)]:
            e = bm.edges.get((vgrid[i][jr], vgrid[i + 1][jr]))
            if e:
                e[cl] = cw

    _add_perimeter_hem_flange(bm, depth=0.0085, keep_centerline_mirrored=False, mat_index=0, crease_lip=0.88)
    return _create_panel_object("Panel_Fender_Front", bm, cols["BODY"], [mats["body_paint"]], root, mirror_y=True, subsurf_levels=2)


def _rear_door_seam_x(z: float) -> float:
    """Strictly C1-continuous monotonic rear door trailing shutline around rear wheel arch up to C-pillar corner."""
    # Arch radius R=0.416 tangent at z=0.560 gives dx=0.333 -> x=-0.950; matches segment 2 seamlessly with zero Z-step!
    if z <= 0.560:
        dz = max(-0.07, z - TARGET_TIRE_RADIUS)
        r_seam = 0.416
        dx = math.sqrt(max(0.01, r_seam * r_seam - dz * dz))
        return AXLE_REAR_X + dx
    elif z <= 1.030:
        t = (z - 0.560) / (1.030 - 0.560)
        ts = t * t * (3.0 - 2.0 * t)
        return -0.950 - 0.080 * ts  # -0.950 smoothly back to -1.030 at beltline corner!
    else:
        t = min(1.0, (z - 1.030) / (1.160 - 1.030))
        ts = t * t * (3.0 - 2.0 * t)
        return -1.030 - 0.130 * ts


def _build_side_door_left(is_front: bool) -> bmesh.types.BMesh:
    """Build left-side (+Y) door panel + unified top steel window frame integrated cleanly into beltline."""
    bm = bmesh.new()
    t_rows = [0.00, 0.14, 0.24, 0.44, 0.64, 0.75, 0.81, 0.91, 1.00]
    n_x = 9
    n_r = len(t_rows)

    vgrid: list[list[bmesh.types.BMVert]] = []
    for ix in range(n_x):
        fx = ix / (n_x - 1)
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

    # Unified Door Upper Window Frame Hoop (flush to A-pillar tumblehome & roof gutter!)
    if is_front:
        outer_pts = [
            tuple(vgrid[0][-1].co),
            (0.660, 0.688, 1.132),
            (0.460, 0.630, 1.298),
            (0.265, 0.576, 1.418),
            (0.060, 0.576, 1.430),
            (-0.156, 0.578, 1.434),
            (-0.156, 0.706, 1.210),
            tuple(vgrid[-1][-1].co),
        ]
        inner_pts = [
            tuple(vgrid[1][-1].co),
            (0.625, 0.696, 1.114),
            (0.435, 0.638, 1.272),
            (0.252, 0.588, 1.394),
            (0.055, 0.588, 1.406),
            (-0.195, 0.590, 1.406),
            (-0.195, 0.706, 1.210),
            tuple(vgrid[-2][-1].co),
        ]
        v_o = [vgrid[0][-1]] + [bm.verts.new(Vector(p)) for p in outer_pts[1:-1]] + [vgrid[-1][-1]]
        v_i = [vgrid[1][-1]] + [bm.verts.new(Vector(p)) for p in inner_pts[1:-1]] + [vgrid[-2][-1]]
    else:
        outer_pts = [
            tuple(vgrid[0][-1].co),
            (-0.162, 0.706, 1.210),
            (-0.162, 0.578, 1.434),
            (-0.500, 0.578, 1.436),
            (-0.880, 0.574, 1.428),
            (-1.075, 0.590, 1.402),
            (-1.175, 0.684, 1.215),
            (-1.168, 0.754, 1.152),
            tuple(vgrid[-1][-1].co),
        ]
        inner_pts = [
            tuple(vgrid[1][-1].co),
            (-0.198, 0.706, 1.210),
            (-0.198, 0.592, 1.406),
            (-0.500, 0.592, 1.408),
            (-0.875, 0.588, 1.398),
            (-1.045, 0.606, 1.372),
            (-1.132, 0.692, 1.198),
            (-1.124, 0.752, 1.148),
            tuple(vgrid[-2][-1].co),
        ]
        v_o = [vgrid[0][-1]] + [bm.verts.new(Vector(p)) for p in outer_pts[1:-1]] + [vgrid[-1][-1]]
        v_i = [vgrid[1][-1]] + [bm.verts.new(Vector(p)) for p in inner_pts[1:-1]] + [vgrid[-2][-1]]

    for k in range(len(v_o) - 1):
        f = bm.faces.new((v_o[k], v_o[k + 1], v_i[k + 1], v_i[k]))
        f.smooth = True

    cl = bm.edges.layers.float.new("crease_edge")
    for i in range(n_x - 1):
        for jr, cw in [(2, 0.80), (5, 0.62), (6, 0.88), (8, 0.74)]:
            e = bm.edges.get((vgrid[i][jr], vgrid[i + 1][jr]))
            if e:
                e[cl] = cw

    _add_perimeter_hem_flange(bm, depth=0.0075, keep_centerline_mirrored=False, mat_index=0, crease_lip=0.86)
    return bm


def _build_four_doors(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> dict[str, bpy.types.Object]:
    doors = {}
    bm_fl = _build_side_door_left(is_front=True)
    bm_fr = _mirror_bmesh_to_right_side(bm_fl)
    bm_rl = _build_side_door_left(is_front=False)
    bm_rr = _mirror_bmesh_to_right_side(bm_rl)

    for dname, dbm in [
        ("Panel_Door_FL", bm_fl),
        ("Panel_Door_FR", bm_fr),
        ("Panel_Door_RL", bm_rl),
        ("Panel_Door_RR", bm_rr),
    ]:
        doors[dname] = _create_panel_object(dname, dbm, cols["BODY"], [mats["body_paint"]], root, mirror_y=False, subsurf_levels=2)
    return doors


def _build_fuel_flap_right(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> bpy.types.Object:
    """Build flush VW Polo rounded-trapezoid fuel filler door panel on right rear quarter (-Y only)."""
    bm = bmesh.new()
    xs = [-1.495, -1.435, -1.375, -1.320]
    ts = [0.76, 0.81, 0.86, 0.90]
    vgrid = []
    for ix, x in enumerate(xs):
        row = []
        for it, tval in enumerate(ts):
            pt = eval_side_pt(x, tval)
            pt.y = -pt.y - 0.0020
            if ix == 3 and it == 3:
                pt.x -= 0.025
            row.append(bm.verts.new(pt))
        vgrid.append(row)
    for i in range(3):
        for j in range(3):
            f = bm.faces.new((vgrid[i][j], vgrid[i][j + 1], vgrid[i + 1][j + 1], vgrid[i + 1][j]))
            f.smooth = True
    _add_perimeter_hem_flange(bm, depth=0.004, keep_centerline_mirrored=False, mat_index=0, crease_lip=0.88)
    return _create_panel_object("Panel_Fuel_Flap_R", bm, cols["BODY"], [mats["body_paint"]], root, mirror_y=False, subsurf_levels=1)


def _build_panel_bumper_front(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> bpy.types.Object:
    """Build sculpted MY2025 Polo front bumper matching Panel_Fender_Front seam cleanly at corners."""
    bm = bmesh.new()

    # 8 lateral stations from center (0.00) around corner cleanly onto FENDER_BUMPER_SEAM (index 7)!
    y_vals = [0.000, 0.160, 0.300, 0.390, 0.500, 0.610, 0.700, 0.760]
    vgrid: list[list[bmesh.types.BMVert]] = []
    for iy, y in enumerate(y_vals):
        t_y = y / 0.760
        x_base = 2.100 - 0.145 * (t_y ** 2.1) - (0.095 * ((t_y - 0.75) / 0.25) ** 1.5 if t_y > 0.75 else 0.0)
        recess_lo = 0.044 if y <= 0.69 else 0.015
        recess_up = 0.036 if y <= 0.72 else 0.010
        dip = -0.010 if 0.52 <= y <= 0.68 else 0.0

        p0 = Vector((x_base - 0.065, min(y, 0.72), 0.194))
        p1 = Vector((x_base - 0.018, y * 0.96, 0.200 + 0.010 * (t_y ** 2)))
        p2 = Vector((x_base - 0.014, y * 0.975, 0.224 + 0.018 * (t_y ** 2)))
        p3 = Vector((x_base - 0.014 - recess_lo, y * 0.975, 0.232 + 0.020 * (t_y ** 2)))
        p4 = Vector((x_base - 0.008 - recess_lo, y * 0.985, 0.438 - 0.022 * (t_y ** 1.8)))
        p5 = Vector((x_base - 0.004, y * 0.990, 0.450 - 0.022 * (t_y ** 1.8)))
        p6 = Vector((x_base, y, 0.525 - 0.020 * (t_y ** 1.8)))
    # Bring bumper top headlight pocket shelf snugly up to meet outer headlight bottom lens!
        p7 = Vector((x_base - 0.002, y, 0.608 + 0.044 * (t_y ** 2.0) + dip * 0.4))
        p8 = Vector((x_base - 0.015 - recess_up * 0.55, y * 0.985, p7.z + 0.025))
        vgrid.append([bm.verts.new(p) for p in (p0, p1, p2, p3, p4, p5, p6, p7, p8)])

    # Column 8 & 9: Clean smooth corner wrap from Y=0.760 right into the shared FENDER_BUMPER_SEAM & front arch!
    ax0, az0 = _arch_xy(AXLE_FRONT_X, -18.0, FLARE_RADIUS)
    ax1, az1 = _arch_xy(AXLE_FRONT_X, +2.0, FLARE_RADIUS)
    col8 = [
        Vector((AXLE_FRONT_X + 0.42, 0.785, 0.194)),
        Vector((ax0 + 0.06, 0.836, 0.204)),
        Vector((ax0 + 0.04, 0.844, 0.232)),
        Vector((ax0 + 0.04, 0.846, 0.270)),
        Vector((ax1 + 0.05, 0.848, 0.405)),
        Vector((ax1 + 0.04, 0.846, 0.435)),
        Vector((1.720, 0.828, 0.545)),
        Vector((1.752, 0.772, 0.652)),
        Vector((1.748, 0.750, 0.668)),
    ]
    ax_s3 = FENDER_BUMPER_SEAM_ANCHORS[3]
    ax_s2 = FENDER_BUMPER_SEAM_ANCHORS[2]
    ax_s1 = FENDER_BUMPER_SEAM_ANCHORS[1]
    ax_s0 = FENDER_BUMPER_SEAM_ANCHORS[0]
    col9 = [
        Vector((ax0, 0.840, 0.198)),
        Vector((ax0, 0.846, 0.212)),
        Vector((ax0 + 0.005, 0.850, 0.245)),
        Vector((ax1, 0.854, 0.340)),
        Vector((ax_s3[0], ax_s3[1], ax_s3[2] - HALF_GAP)),
        Vector((ax_s2[0], ax_s2[1], ax_s2[2] - HALF_GAP)),
        Vector((ax_s1[0], ax_s1[1], ax_s1[2] - HALF_GAP)),
        Vector((ax_s0[0], ax_s0[1], ax_s0[2] - HALF_GAP)),
        Vector((ax_s0[0] + 0.01, ax_s0[1] - 0.02, ax_s0[2] - 0.01)),
    ]
    vgrid.append([bm.verts.new(p) for p in col8])
    vgrid.append([bm.verts.new(p) for p in col9])

    for i in range(len(vgrid) - 1):
        for j in range(len(vgrid[0]) - 1):
            f = bm.faces.new((vgrid[i][j], vgrid[i + 1][j], vgrid[i + 1][j + 1], vgrid[i][j + 1]))
            f.smooth = True
            f.material_index = 1 if ((j == 3 and i < 7) or (j == 0)) else 0

    cl = bm.edges.layers.float.new("crease_edge")
    for i in range(len(vgrid) - 1):
        for jr, cw in [(1, 0.85), (2, 0.90), (3, 0.82), (4, 0.82), (5, 0.90), (7, 0.88)]:
            e = bm.edges.get((vgrid[i][jr], vgrid[i + 1][jr]))
            if e:
                e[cl] = cw
    for j in range(2, 6):
        e = bm.edges.get((vgrid[6][j], vgrid[6][j + 1]))
        if e:
            e[cl] = 0.84

    _add_perimeter_hem_flange(bm, depth=0.008, keep_centerline_mirrored=True, mat_index=0, crease_lip=0.84)
    return _create_panel_object(
        "Panel_Bumper_Front",
        bm,
        cols["BODY"],
        [mats["body_paint"], mats["dark"]],
        root,
        mirror_y=True,
        subsurf_levels=2,
    )


def _build_panel_tailgate(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> bpy.types.Object:
    """Build Polo tailgate with discreet upper spoiler, framed rear glass zone, angular inner taillight pocket & crease."""
    bm = bmesh.new()
    y_fracs = [0.00, 0.22, 0.42, 0.62, 0.72, 0.86, 1.00]
    z_rows = [0.618, 0.644, 0.785, 0.862, 0.936, 1.028]
    x_rows = [-1.908, -1.924, -1.894, -1.880, -1.848, -1.795]

    vgrid = []
    for iy, u in enumerate(y_fracs):
        col_v = []
        for ir, (z0, x0) in enumerate(zip(z_rows, x_rows)):
            w_max = 0.635 if ir <= 4 else 0.565
            y = w_max * u
            x = x0 + 0.068 * (u ** 2.1)
            z = z0 + (0.008 * (u ** 2) if ir <= 1 else 0.0)
            if ir in (2, 3, 4) and u >= 0.70:
                if not (ir == 2 and u <= 0.75):
                    x += 0.024
            if ir == 3 and iy == 0:
                x += 0.010
            col_v.append(bm.verts.new(Vector((x, y, z))))
        vgrid.append(col_v)

    for i in range(len(y_fracs) - 1):
        for j in range(len(z_rows) - 1):
            f = bm.faces.new((vgrid[i][j], vgrid[i + 1][j], vgrid[i + 1][j + 1], vgrid[i][j + 1]))
            f.smooth = True

    cl = bm.edges.layers.float.new("crease_edge")
    for i in range(len(y_fracs) - 1):
        for jr, cw in [(1, 0.78), (2, 0.88), (4, 0.72), (5, 0.84)]:
            e = bm.edges.get((vgrid[i][jr], vgrid[i + 1][jr]))
            if e:
                e[cl] = cw

    _add_perimeter_hem_flange(bm, depth=0.008, keep_centerline_mirrored=True, mat_index=0, crease_lip=0.86)

    # Discreet Upper Spoiler Wing
    sp_xs = [
        (-1.425, 0.485, 1.418),
        (-1.465, 0.470, 1.414),
        (-1.512, 0.445, 1.402),
        (-1.510, 0.440, 1.382),
        (-1.455, 0.445, 1.382),
    ]
    sp_ys = [0.00, 0.25, 0.55, 0.82, 1.00]
    sgrid = []
    for u in sp_ys:
        row = []
        for sx, max_w, sz in sp_xs:
            y = max_w * u
            x = sx + 0.032 * (u ** 2.2)
            z = sz - 0.022 * (u ** 2.0)
            row.append(bm.verts.new(Vector((x, y, z))))
        sgrid.append(row)
    for i in range(len(sp_ys) - 1):
        for j in range(len(sp_xs) - 1):
            f = bm.faces.new((sgrid[i][j], sgrid[i + 1][j], sgrid[i + 1][j + 1], sgrid[i][j + 1]))
            f.smooth = True
    f_cap = bm.faces.new((sgrid[-1][0], sgrid[-1][1], sgrid[-1][2], sgrid[-1][3]))
    f_cap.smooth = True

    return _create_panel_object("Panel_Tailgate", bm, cols["BODY"], [mats["body_paint"]], root, mirror_y=True, subsurf_levels=2)


def _build_panel_bumper_rear(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> bpy.types.Object:
    """Build MY2025 Polo rear bumper cleanly clear of Vehicle_Body core."""
    bm = bmesh.new()
    y_vals = [0.000, 0.140, 0.240, 0.285, 0.450, 0.540, 0.720, 0.785, 0.832]
    vgrid = []
    for iy, y in enumerate(y_vals):
        t_y = y / 0.832
        x_base = -1.974 + 0.125 * (t_y ** 2.1) + (0.145 * ((t_y - 0.76) / 0.24) ** 1.5 if t_y > 0.76 else 0.0)

        recess_plate = 0.024 if (y <= 0.245) else (0.012 if (0.245 < y <= 0.295) else 0.0)
        recess_refl = 0.012 if (0.535 <= y <= 0.750) else 0.0

        p0 = Vector((x_base + 0.095, min(y, 0.72), 0.215 + 0.015 * (t_y ** 2)))
        p1 = Vector((x_base + 0.032, y * 0.96, 0.232 + 0.018 * (t_y ** 2)))
        p2 = Vector((x_base + 0.014, y * 0.98, 0.326 + 0.010 * (t_y ** 2)))
        p3 = Vector((x_base + 0.004, y * 0.99, 0.342 + 0.008 * (t_y ** 2)))
        p4 = Vector((x_base + 0.008 + recess_plate, y, 0.354))
        p5 = Vector((x_base + 0.002 + recess_plate, y, 0.510))
        p6 = Vector((x_base + recess_refl, y, 0.542 + 0.014 * (t_y ** 1.8)))
        p7 = Vector((x_base + 0.002, y, 0.578 + 0.025 * (t_y ** 1.6)))
        p8 = Vector((x_base + 0.048, y * 0.97, 0.612 + 0.032 * (t_y ** 1.5)))

        if iy == 8:
            ax0, az0 = _arch_xy(AXLE_REAR_X, 198.0, FLARE_RADIUS)
            ax1, az1 = _arch_xy(AXLE_REAR_X, 166.0, FLARE_RADIUS)
            p0 = Vector((ax0 + 0.005, 0.785, 0.220))
            p1 = Vector((ax0 - 0.012, 0.818, 0.242))
            p2 = Vector((ax0 - 0.016, 0.835, 0.310))
            p3 = Vector((ax0 - 0.014, 0.842, 0.355))
            p4 = Vector((ax1 + 0.008, 0.846, 0.415))
            p5 = Vector((ax1, 0.844, 0.490))
            p6 = Vector((ax1 - 0.004, 0.840, 0.555))
            p7 = Vector((-1.685, 0.832, 0.618))
            p8 = Vector((-1.660, 0.818, 0.655))

        vgrid.append([bm.verts.new(p) for p in (p0, p1, p2, p3, p4, p5, p6, p7, p8)])

    for i in range(len(vgrid) - 1):
        for j in range(len(vgrid[0]) - 1):
            f = bm.faces.new((vgrid[i][j], vgrid[i + 1][j], vgrid[i + 1][j + 1], vgrid[i][j + 1]))
            f.smooth = True
            f.material_index = 1 if ((j <= 1) and i < 7) else 0

    cl = bm.edges.layers.float.new("crease_edge")
    for i in range(len(vgrid) - 1):
        for jr, cw in [(2, 0.88), (3, 0.88), (4, 0.75), (5, 0.86), (7, 0.86)]:
            e = bm.edges.get((vgrid[i][jr], vgrid[i + 1][jr]))
            if e:
                e[cl] = cw
    for ii in (2, 3):
        e = bm.edges.get((vgrid[ii][4], vgrid[ii][5]))
        if e:
            e[cl] = 0.85

    _add_perimeter_hem_flange(bm, depth=0.008, keep_centerline_mirrored=True, mat_index=0, crease_lip=0.84)
    return _create_panel_object(
        "Panel_Bumper_Rear",
        bm,
        cols["BODY"],
        [mats["body_paint"], mats["dark"]],
        root,
        mirror_y=True,
        subsurf_levels=2,
    )


# ==============================================================================
# 3. REFINED GLAZING & DLO WINDOW MOLDINGS (FLUSH & ZERO UNIBODY CLIP!)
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


def _build_glazing_and_dlo(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> dict[str, bpy.types.Object]:
    objs = {}

    # 1. Windshield sitting cleanly OUTSIDE recessed Vehicle_Body cowl/interior (`+0.008` proud of dark flange!)
    ws_rows = [
        [(0.868, 0.000, 0.976), (0.860, 0.215, 0.974), (0.846, 0.425, 0.970), (0.822, 0.598, 0.966)],
        [(0.682, 0.000, 1.138), (0.675, 0.205, 1.135), (0.662, 0.398, 1.130), (0.642, 0.560, 1.124)],
        [(0.490, 0.000, 1.292), (0.484, 0.192, 1.288), (0.472, 0.370, 1.282), (0.454, 0.524, 1.274)],
        [(0.295, 0.000, 1.430), (0.288, 0.178, 1.426), (0.278, 0.345, 1.420), (0.265, 0.492, 1.412)],
    ]
    objs["Glass_Windshield"] = _make_surface_sheet("Glass_Windshield", ws_rows, cols["GLASS"], mats["glass"], root, subsurf_levels=2)

    # 2. Rear Window sitting cleanly inside gloss black tailgate surround & clear of Vehicle_Body
    rw_rows = [
        [(-1.466, 0.000, 1.384), (-1.460, 0.160, 1.380), (-1.450, 0.305, 1.372), (-1.436, 0.432, 1.362)],
        [(-1.572, 0.000, 1.272), (-1.566, 0.175, 1.268), (-1.555, 0.335, 1.260), (-1.540, 0.464, 1.250)],
        [(-1.682, 0.000, 1.155), (-1.675, 0.188, 1.152), (-1.662, 0.358, 1.144), (-1.648, 0.494, 1.136)],
        [(-1.790, 0.000, 1.036), (-1.784, 0.202, 1.034), (-1.770, 0.382, 1.028), (-1.754, 0.525, 1.020)],
    ]
    objs["Glass_Rear_Window"] = _make_surface_sheet("Glass_Rear_Window", rw_rows, cols["GLASS"], mats["glass"], root, subsurf_levels=2)

    # 3. Side Windows (tucked cleanly BEHIND door steel hoop perimeter + bowed +24 mm outboard clear of jamb!)
    xs_f_bot = [0.765, 0.560, 0.260, -0.140]
    zs_f_bot = [0.950, 0.960, 0.972, 0.984]
    xs_f_top = [0.270, 0.180, 0.045, -0.140]
    zs_f_top = [1.400, 1.410, 1.418, 1.420]
    sf_rows = []
    for t in (0.0, 0.33, 0.67, 1.0):
        row = []
        bow = 0.024 * math.sin(math.pi * t)
        for xb, zb, xt, zt in zip(xs_f_bot, zs_f_bot, xs_f_top, zs_f_top):
            x = xb + t * (xt - xb)
            z = zb + t * (zt - zb)
            y = _pchip_eval(PTS_Y_BELT, x) - 0.008 - t * 0.210 + bow
            row.append((x, y, z))
        sf_rows.append(row)
    objs["Glass_Side_Front"] = _make_surface_sheet("Glass_Side_Front", sf_rows, cols["GLASS"], mats["glass"], root, subsurf_levels=1)

    xs_r_bot = [-0.172, -0.450, -0.700, -0.955]
    zs_r_bot = [0.988, 0.998, 1.010, 1.020]
    xs_r_top = [-0.172, -0.450, -0.720, -0.980]
    zs_r_top = [1.420, 1.422, 1.416, 1.394]
    sr_rows = []
    for t in (0.0, 0.33, 0.67, 1.0):
        row = []
        bow = 0.024 * math.sin(math.pi * t)
        for xb, zb, xt, zt in zip(xs_r_bot, zs_r_bot, xs_r_top, zs_r_top):
            x = xb + t * (xt - xb)
            z = zb + t * (zt - zb)
            y = _pchip_eval(PTS_Y_BELT, x) - 0.008 - t * 0.208 + bow
            row.append((x, y, z))
        sr_rows.append(row)
    objs["Glass_Side_Rear"] = _make_surface_sheet("Glass_Side_Rear", sr_rows, cols["GLASS"], mats["glass"], root, subsurf_levels=1)

    xs_q_bot = [-0.955, -1.032, -1.115]
    zs_q_bot = [1.022, 1.040, 1.148]
    xs_q_top = [-0.990, -1.060, -1.125]
    zs_q_top = [1.384, 1.326, 1.202]
    sq_rows = []
    for t in (0.0, 0.50, 1.0):
        row = []
        bow = 0.022 * math.sin(math.pi * t)
        for xb, zb, xt, zt in zip(xs_q_bot, zs_q_bot, xs_q_top, zs_q_top):
            x = xb + t * (xt - xb)
            z = zb + t * (zt - zb)
            y = 0.764 - 0.48 * max(0.0, z - 1.022) - 0.002 + bow
            row.append((x, y, z))
        sq_rows.append(row)
    objs["Glass_Side_Quarter"] = _make_surface_sheet("Glass_Side_Quarter", sq_rows, cols["GLASS"], mats["glass"], root, subsurf_levels=1)

    # 4. DLO Trim Moldings (beltline rubber strips, dual B-pillar sash, C-pillar division bar, mirror gusset, rear glass frame)
    bm_tr = bmesh.new()

    def add_strip(p_outer, p_inner, thick=0.008, mat_idx=0):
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
                f.material_index = mat_idx
        for q in [(vo[0], vi[0], vi_b[0], vo_b[0]), (vi[-1], vo[-1], vo_b[-1], vi_b[-1])]:
            f = bm_tr.faces.new(q)
            f.material_index = mat_idx

    belt_outer = [
        (0.818, 0.782, 0.942), (0.550, 0.784, 0.955), (0.200, 0.786, 0.968), (-0.145, 0.786, 0.980),
        (-0.162, 0.786, 0.980), (-0.550, 0.782, 0.998), (-0.945, 0.770, 1.015), (-1.030, 0.762, 1.032), (-1.128, 0.716, 1.150),
    ]
    belt_inner = [(p[0], p[1] - 0.004, p[2] + 0.015) for p in belt_outer]
    add_strip(belt_outer[:4], belt_inner[:4], thick=0.010, mat_idx=0)
    add_strip(belt_outer[4:], belt_inner[4:], thick=0.010, mat_idx=0)

    # Dual B-pillar gloss/matte black sashes proud of recessed steel doors (read unmistakably black!)
    for x0, x1 in [(-0.095, -0.150), (-0.158, -0.218)]:
        bp_l = [(x0, 0.786, 0.985), (x0 - 0.004, 0.708, 1.210), (x0 - 0.008, 0.586, 1.404)]
        bp_r = [(x1, 0.786, 0.985), (x1 - 0.004, 0.708, 1.210), (x1 - 0.008, 0.586, 1.404)]
        add_strip(bp_l, bp_r, thick=0.014, mat_idx=0)

    cp_f = [(-0.922, 0.770, 1.020), (-0.942, 0.696, 1.210), (-0.964, 0.594, 1.384)]
    cp_b = [(-0.964, 0.770, 1.022), (-0.982, 0.696, 1.210), (-1.005, 0.594, 1.380)]
    add_strip(cp_f, cp_b, thick=0.014, mat_idx=0)

    g0 = bm_tr.verts.new(Vector((0.818, 0.780, 0.948)))
    g1 = bm_tr.verts.new(Vector((0.700, 0.780, 0.956)))
    g2 = bm_tr.verts.new(Vector((0.680, 0.715, 1.062)))
    g3 = bm_tr.verts.new(Vector((0.750, 0.750, 1.008)))
    gb0 = bm_tr.verts.new(Vector((0.818, 0.766, 0.948)))
    gb1 = bm_tr.verts.new(Vector((0.700, 0.766, 0.956)))
    gb2 = bm_tr.verts.new(Vector((0.680, 0.702, 1.062)))
    gb3 = bm_tr.verts.new(Vector((0.750, 0.736, 1.008)))
    for q in [
        (g0, g1, g2, g3), (gb3, gb2, gb1, gb0),
        (g0, g1, gb1, gb0), (g1, g2, gb2, gb1), (g2, g3, gb3, gb2), (g3, g0, gb0, gb3),
    ]:
        f = bm_tr.faces.new(q)
        f.material_index = 0

    # Rear glass gloss ceramic frame
    rw_frame_outer = [(-1.434, 0.000, 1.390), (-1.428, 0.452, 1.368), (-1.635, 0.510, 1.148), (-1.792, 0.544, 1.024), (-1.794, 0.000, 1.030)]
    rw_frame_inner = [(-1.460, 0.000, 1.376), (-1.452, 0.430, 1.356), (-1.646, 0.488, 1.144), (-1.782, 0.520, 1.032), (-1.784, 0.000, 1.038)]
    vfo = [bm_tr.verts.new(Vector(p)) for p in rw_frame_outer]
    vfi = [bm_tr.verts.new(Vector(p)) for p in rw_frame_inner]
    vfo_b = [bm_tr.verts.new(Vector((p[0] + 0.012, p[1], p[2]))) for p in rw_frame_outer]
    vfi_b = [bm_tr.verts.new(Vector((p[0] + 0.012, p[1], p[2]))) for p in rw_frame_inner]
    for k in range(len(rw_frame_outer) - 1):
        for q in [
            (vfo[k], vfo[k + 1], vfi[k + 1], vfi[k]),
            (vfi_b[k], vfi_b[k + 1], vfo_b[k + 1], vfo_b[k]),
            (vfo_b[k], vfo_b[k + 1], vfo[k + 1], vfo[k]),
            (vfi[k], vfi[k + 1], vfi_b[k + 1], vfi_b[k]),
        ]:
            f = bm_tr.faces.new(q)
            f.material_index = 1

    objs["Trim_Window_Frames"] = _create_panel_object(
        "Trim_Window_Frames",
        bm_tr,
        cols["TRIM"],
        [mats["dark"], mats["gloss_black"]],
        root,
        mirror_y=True,
        subsurf_levels=0,
    )
    return objs


# ==============================================================================
# 4. ANGULAR HEADLIGHTS, UNIFIED SPLIT TAILLIGHTS, GRILLES, C-PODS, MIRRORS, PLATES
# ==============================================================================

def _add_box_strip(bm: bmesh.types.BMesh, profiles: list[list[tuple[float, float, float]]], mat_idx: int = 0, cap_start: bool = True, cap_end: bool = True, smooth: bool = True) -> None:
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


def _build_angular_lights(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> dict[str, bpy.types.Object]:
    objs = {}

    # 1. Translucent-Lens Flush Polo Headlights (clear glass over dark bucket + chrome L-DRL wing + projector pod!)
    bm_hl = bmesh.new()
    hl_y = [0.394, 0.485, 0.575, 0.662, 0.728]
    bucket_profs = []
    drl_profs = []
    lens_profs = []
    for y in hl_y:
        t_u = (y - 0.394) / (0.728 - 0.394)
        x_front = 2.062 - 0.295 * (t_u ** 1.35)
        x_back = x_front - 0.068
        z_bot = 0.606 - 0.008 * math.sin(math.pi * t_u) + 0.060 * (t_u ** 2.1)
        z_top = 0.698 + 0.042 * (t_u ** 1.3)
        if t_u > 0.85:
            z_bot += 0.018
        bucket_profs.append([
            (x_front - 0.014, y, z_bot + 0.003),
            (x_front - 0.010, y, z_top - 0.002),
            (x_back, y, z_top - 0.005),
            (x_back, y, z_bot + 0.002),
        ])
        drl_profs.append([
            (x_front - 0.005, y, z_bot + 0.004),
            (x_front - 0.004, y, z_bot + 0.016),
            (x_front - 0.026, y, z_bot + 0.016),
            (x_front - 0.026, y, z_bot + 0.004),
        ])
        lens_profs.append([
            (x_front + 0.002, y, z_bot),
            (x_front + 0.000, y, z_top),
            (x_front - 0.008, y, z_top),
            (x_front - 0.008, y, z_bot),
        ])

    _add_box_strip(bm_hl, bucket_profs, mat_idx=0, cap_start=True, cap_end=True, smooth=True)
    _add_box_strip(bm_hl, drl_profs, mat_idx=1, cap_start=True, cap_end=True, smooth=False)
    _add_box_strip(bm_hl, lens_profs, mat_idx=2, cap_start=True, cap_end=True, smooth=True)
    # Add internal projector ring bezel + dark optical module cleanly INSIDE lens envelope!
    _add_cylinder_medallion(
        bm_hl,
        center=Vector((1.892, 0.595, 0.672)),
        normal=Vector((0.92, 0.36, 0.05)).normalized(),
        radius=0.017,
        depth=0.012,
        segs=20,
        ring_mat=1,
        face_mat=0,
    )

    cl_h = bm_hl.edges.layers.float.new("crease_edge")
    for e in bm_hl.edges:
        e[cl_h] = 0.82

    objs["Lights_Headlights"] = _create_panel_object(
        "Lights_Headlights",
        bm_hl,
        cols["LIGHTS"],
        [mats["headlight_housing"], mats["headlight_drl"], mats["headlight_lens"]],
        root,
        mirror_y=True,
        subsurf_levels=1,
    )

    # 2. Proud Flush Curved Split Two-Piece Polo Taillights (strictly OUTSIDE Panel_Tailgate & Rear Quarter!)
    bm_tl = bmesh.new()
    # Notice Panel_Tailgate outer pockets sit around -1.894..-1.848 + 0.068*u^2.1 + 0.024 -> around -1.835..-1.795!
    # We position the lens outer face 10 mm proud of pocket (-1.902..-1.855 inner -> -1.830 outer!)
    tl_in_pts = [(0.440, 0.822), (0.505, 0.788), (0.575, 0.788), (0.634, 0.788)]
    tl_in_h = []
    tl_in_l = []
    for y, zb in tl_in_pts:
        u = y / 0.635
        x_tg = -1.894 + 0.068 * (u ** 2.1)
        tl_in_h.append([(x_tg + 0.002, y, zb), (x_tg + 0.022, y, 0.930), (x_tg + 0.044, y, 0.928), (x_tg + 0.032, y, zb)])
        tl_in_l.append([(x_tg - 0.004, y, zb + 0.004), (x_tg + 0.016, y, 0.926), (x_tg + 0.026, y, 0.925), (x_tg + 0.008, y, zb + 0.004)])
    _add_box_strip(bm_tl, tl_in_h, mat_idx=0, smooth=False)
    _add_box_strip(bm_tl, tl_in_l, mat_idx=1, smooth=False)

    tl_out_pts = [(0.640, 0.788, -1.842), (0.715, 0.790, -1.816), (0.768, 0.802, -1.762)]
    tl_out_h = []
    tl_out_l = []
    for y, zb, x_surf in tl_out_pts:
        tl_out_h.append([(x_surf + 0.002, y, zb), (x_surf + 0.022, y, 0.928), (x_surf + 0.046, y, 0.924), (x_surf + 0.034, y, zb)])
        tl_out_l.append([(x_surf - 0.004, y, zb + 0.004), (x_surf + 0.016, y, 0.924), (x_surf + 0.028, y, 0.922), (x_surf + 0.010, y, zb + 0.004)])
    _add_box_strip(bm_tl, tl_out_h, mat_idx=0, smooth=False)
    _add_box_strip(bm_tl, tl_out_l, mat_idx=1, smooth=False)

    cl_t = bm_tl.edges.layers.float.new("crease_edge")
    for e in bm_tl.edges:
        e[cl_t] = 0.88

    objs["Lights_Taillights"] = _create_panel_object(
        "Lights_Taillights",
        bm_tl,
        cols["LIGHTS"],
        [mats["taillight_housing"], mats["taillight_lens"]],
        root,
        mirror_y=True,
        subsurf_levels=1,
    )

    # 3. Flush Rear Bumper Red Reflectors (conformed tightly onto Panel_Bumper_Rear corner curvature!)
    bm_rf = bmesh.new()
    rf_profs = [
        [(-1.918, 0.540, 0.532), (-1.916, 0.540, 0.546), (-1.898, 0.540, 0.546), (-1.900, 0.540, 0.532)],
        [(-1.878, 0.665, 0.536), (-1.876, 0.665, 0.550), (-1.858, 0.665, 0.550), (-1.860, 0.665, 0.536)],
        [(-1.840, 0.742, 0.542), (-1.838, 0.742, 0.556), (-1.820, 0.742, 0.556), (-1.822, 0.742, 0.542)],
    ]
    _add_box_strip(bm_rf, rf_profs, mat_idx=0, smooth=False)
    objs["Lights_Rear_Reflectors"] = _create_panel_object("Lights_Rear_Reflectors", bm_rf, cols["LIGHTS"], [mats["reflector_red"]], root, mirror_y=True, subsurf_levels=0)

    # 4. Rear Spoiler Third Brake Light Strip
    bm_st = bmesh.new()
    st_profs = [
        [(-1.504, 0.000, 1.384), (-1.506, 0.000, 1.398), (-1.482, 0.000, 1.398), (-1.480, 0.000, 1.384)],
        [(-1.498, 0.165, 1.382), (-1.500, 0.165, 1.396), (-1.476, 0.165, 1.396), (-1.474, 0.165, 1.382)],
    ]
    _add_box_strip(bm_st, st_profs, mat_idx=0, cap_start=False, cap_end=True, smooth=False)
    objs["Lights_High_Mount_Stop"] = _create_panel_object("Lights_High_Mount_Stop", bm_st, cols["LIGHTS"], [mats["reflector_red"]], root, mirror_y=True, subsurf_levels=0)

    return objs


def _add_cylinder_medallion(
    bm: bmesh.types.BMesh,
    center: Vector,
    normal: Vector,
    radius: float,
    depth: float,
    segs: int = 32,
    ring_mat: int = 1,
    face_mat: int = 0,
) -> None:
    up = Vector((0.0, 0.0, 1.0)) if abs(normal.z) < 0.9 else Vector((1.0, 0.0, 0.0))
    u = up.cross(normal).normalized()
    v = normal.cross(u).normalized()

    r_out = radius
    r_in = radius * 0.80
    rings_spec = [(r_out, 0.0), (r_out, depth), (r_in, depth), (r_in, depth * 0.45)]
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


def _build_mercosul_plate_mesh(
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

    def add_plate_text(tname: str, text_str: str, size: float, loc_local: Vector, mat: bpy.types.Material):
        cu = bpy.data.curves.new(name=f"{tname}_Curve", type="FONT")
        cu.body = text_str
        cu.align_x = "CENTER"
        cu.align_y = "CENTER"
        cu.size = size
        cu.extrude = 0.0012
        cu.space_character = 1.12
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

    add_plate_text(f"{name}_Header", "SMARTTRIP", 0.017, Vector((0.0092, 0.0, hh - band_h * 0.5)), mats["plate_white"])
    add_plate_text(f"{name}_Code", "STP 0001", 0.068, Vector((0.0090, 0.0, -0.013)), mats["plate_ink"])

    return mount_obj, plate_obj


def _build_exterior_trim_and_details(
    cols: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> dict[str, bpy.types.Object]:
    objs = {}

    # 1. Trim_Front_Grille_Upper
    bm_gu = bmesh.new()
    bg_profs = [
        [(2.062, 0.000, 0.608), (2.068, 0.000, 0.700), (2.032, 0.000, 0.700), (2.028, 0.000, 0.608)],
        [(2.046, 0.220, 0.608), (2.052, 0.220, 0.700), (2.018, 0.220, 0.700), (2.014, 0.220, 0.608)],
        [(2.026, 0.394, 0.608), (2.030, 0.394, 0.698), (1.995, 0.394, 0.698), (1.992, 0.394, 0.608)],
    ]
    _add_box_strip(bm_gu, bg_profs, mat_idx=0, cap_start=False, cap_end=True, smooth=False)

    for z0, z1, x_out, mat_i in [
        (0.612, 0.623, 2.086, 1),  # continuous horizontal lower chrome strip uniting headlights cleanly!
    ]:
        rib_profs = [
            [(x_out, 0.000, z0), (x_out + 0.001, 0.000, z1), (x_out - 0.025, 0.000, z1), (x_out - 0.025, 0.000, z0)],
            [(x_out - 0.018, 0.220, z0), (x_out - 0.017, 0.220, z1), (x_out - 0.042, 0.220, z1), (x_out - 0.042, 0.220, z0)],
            [(x_out - 0.042, 0.396, z0), (x_out - 0.041, 0.396, z1), (x_out - 0.068, 0.396, z1), (x_out - 0.068, 0.396, z0)],
        ]
        _add_box_strip(bm_gu, rib_profs, mat_idx=mat_i, cap_start=False, cap_end=True, smooth=False)
    objs["Trim_Front_Grille_Upper"] = _create_panel_object("Trim_Front_Grille_Upper", bm_gu, cols["TRIM"], [mats["dark"], mats["chrome"]], root, mirror_y=True, subsurf_levels=0)

    bm_fe = bmesh.new()
    _add_cylinder_medallion(
        bm_fe,
        center=Vector((2.068, 0.0, 0.654)),
        normal=Vector((0.996, 0.0, 0.089)).normalized(),
        radius=0.058,
        depth=0.014,
        segs=32,
        ring_mat=1,
        face_mat=0,
    )
    objs["Trim_Front_Emblem_Housing"] = _create_panel_object("Trim_Front_Emblem_Housing", bm_fe, cols["TRIM"], [mats["gloss_black"], mats["chrome"]], root, mirror_y=False, subsurf_levels=0)

    # 2. Trim_Front_Intake_Lower (recessed intake + 3 recessed center slats + broad smooth painted C-pods flush with bumper lips!)
    bm_gi = bmesh.new()
    low_bg = [
        [(2.054, 0.000, 0.230), (2.052, 0.000, 0.436), (2.025, 0.000, 0.436), (2.025, 0.000, 0.230)],
        [(2.025, 0.400, 0.230), (2.022, 0.400, 0.432), (1.995, 0.400, 0.432), (1.995, 0.400, 0.230)],
        [(1.906, 0.704, 0.244), (1.902, 0.704, 0.415), (1.878, 0.704, 0.415), (1.878, 0.704, 0.244)],
    ]
    _add_box_strip(bm_gi, low_bg, mat_idx=0, cap_start=False, cap_end=True, smooth=False)

    # Center 3 slim metallic louver bars recessed slightly cleanly behind painted C-brackets
    for z_slat in (0.272, 0.326, 0.382):
        slat_profs = [
            [(2.066, 0.000, z_slat), (2.066, 0.000, z_slat + 0.008), (2.040, 0.000, z_slat + 0.008), (2.040, 0.000, z_slat)],
            [(2.042, 0.370, z_slat), (2.042, 0.370, z_slat + 0.008), (2.015, 0.370, z_slat + 0.008), (2.015, 0.370, z_slat)],
            [(2.028, 0.440, z_slat), (2.028, 0.440, z_slat + 0.008), (2.002, 0.440, z_slat + 0.008), (2.002, 0.440, z_slat)],
        ]
        _add_box_strip(bm_gi, slat_profs, mat_idx=1, cap_start=False, cap_end=True, smooth=False)

    # Outer side air-curtain pod 2 slim metallic strakes strictly outside C-pods
    for z_side in (0.292, 0.354):
        side_slat = [
            [(2.008, 0.505, z_side), (2.008, 0.505, z_side + 0.008), (1.982, 0.505, z_side + 0.008), (1.982, 0.505, z_side)],
            [(1.946, 0.696, z_side + 0.006), (1.946, 0.696, z_side + 0.014), (1.918, 0.696, z_side + 0.014), (1.918, 0.696, z_side + 0.006)],
        ]
        _add_box_strip(bm_gi, side_slat, mat_idx=1, cap_start=True, cap_end=True, smooth=False)

    # Flush flat-chamfered angular VW Polo C-bracket painted cheek dividers seated tightly inside bumper mouth!
    c_profs = [
        [(2.052, 0.394, 0.228), (2.050, 0.394, 0.252), (2.022, 0.394, 0.252), (2.024, 0.394, 0.228)],
        [(2.032, 0.488, 0.236), (2.030, 0.488, 0.262), (2.004, 0.488, 0.262), (2.006, 0.488, 0.236)],
        [(2.020, 0.518, 0.326), (2.018, 0.518, 0.352), (1.992, 0.518, 0.352), (1.994, 0.518, 0.326)],
        [(2.028, 0.484, 0.402), (2.026, 0.484, 0.428), (2.002, 0.484, 0.428), (2.004, 0.484, 0.402)],
        [(2.046, 0.394, 0.412), (2.044, 0.394, 0.436), (2.018, 0.394, 0.436), (2.020, 0.394, 0.412)],
    ]
    _add_box_strip(bm_gi, c_profs, mat_idx=2, cap_start=True, cap_end=True, smooth=False)

    dam_profs = [
        [(2.050, 0.000, 0.175), (2.062, 0.000, 0.198), (1.980, 0.000, 0.198), (1.975, 0.000, 0.175)],
        [(2.010, 0.450, 0.175), (2.022, 0.450, 0.198), (1.940, 0.450, 0.198), (1.935, 0.450, 0.175)],
        [(1.925, 0.680, 0.180), (1.935, 0.680, 0.202), (1.855, 0.680, 0.202), (1.850, 0.680, 0.180)],
    ]
    _add_box_strip(bm_gi, dam_profs, mat_idx=0, cap_start=False, cap_end=True, smooth=False)
    objs["Trim_Front_Intake_Lower"] = _create_panel_object("Trim_Front_Intake_Lower", bm_gi, cols["TRIM"], [mats["dark"], mats["chrome"], mats["body_paint"]], root, mirror_y=True, subsurf_levels=0)

    # 3. Four Door Handles (bowl completely nested inside handle shadow behind grip!)
    def build_door_handle(handle_name: str, x_center: float, z_center: float, y_sign: float):
        bm_h = bmesh.new()
        p_surf = eval_side_pt(x_center, 0.72)
        y_s = y_sign * p_surf.y
        half_len = 0.095
        bowl = [
            [(x_center - 0.032, y_s - y_sign * 0.004, z_center - 0.006), (x_center - 0.032, y_s - y_sign * 0.004, z_center + 0.006),
             (x_center - 0.032, y_s - y_sign * 0.001, z_center + 0.006), (x_center - 0.032, y_s - y_sign * 0.001, z_center - 0.006)],
            [(x_center + 0.032, y_s - y_sign * 0.004, z_center - 0.006), (x_center + 0.032, y_s - y_sign * 0.004, z_center + 0.006),
             (x_center + 0.032, y_s - y_sign * 0.001, z_center + 0.006), (x_center + 0.032, y_s - y_sign * 0.001, z_center - 0.006)],
        ]
        profs = [
            [(x_center + half_len, y_s - y_sign * 0.004, z_center - 0.013),
             (x_center + half_len, y_s - y_sign * 0.004, z_center + 0.015),
             (x_center + half_len - 0.018, y_s + y_sign * 0.016, z_center + 0.015),
             (x_center + half_len - 0.018, y_s + y_sign * 0.016, z_center - 0.013)],
            [(x_center + 0.055, y_s + y_sign * 0.011, z_center - 0.014),
             (x_center + 0.055, y_s + y_sign * 0.011, z_center + 0.014),
             (x_center + 0.055, y_s + y_sign * 0.025, z_center + 0.013),
             (x_center + 0.055, y_s + y_sign * 0.025, z_center - 0.013)],
            [(x_center - 0.010, y_s + y_sign * 0.012, z_center - 0.014),
             (x_center - 0.010, y_s + y_sign * 0.012, z_center + 0.014),
             (x_center - 0.010, y_s + y_sign * 0.027, z_center + 0.013),
             (x_center - 0.010, y_s + y_sign * 0.027, z_center - 0.013)],
            [(x_center - half_len + 0.020, y_s + y_sign * 0.010, z_center - 0.014),
             (x_center - half_len + 0.020, y_s + y_sign * 0.010, z_center + 0.014),
             (x_center - half_len, y_s - y_sign * 0.004, z_center + 0.014),
             (x_center - half_len, y_s - y_sign * 0.004, z_center - 0.014)],
        ]
        _add_box_strip(bm_h, bowl, mat_idx=1, smooth=False)
        _add_box_strip(bm_h, profs, mat_idx=0, smooth=True)
        return _create_panel_object(handle_name, bm_h, cols["TRIM"], [mats["body_paint"], mats["dark"]], root, mirror_y=False, subsurf_levels=1)

    objs["Trim_Door_Handle_FL"] = build_door_handle("Trim_Door_Handle_FL", -0.020, 0.818, +1.0)
    objs["Trim_Door_Handle_FR"] = build_door_handle("Trim_Door_Handle_FR", -0.020, 0.818, -1.0)
    objs["Trim_Door_Handle_RL"] = build_door_handle("Trim_Door_Handle_RL", -0.785, 0.842, +1.0)
    objs["Trim_Door_Handle_RR"] = build_door_handle("Trim_Door_Handle_RR", -0.785, 0.842, -1.0)

    # 4. Angular Faceted Side Mirrors (with crisp VW horizontal ridge + black bottom housing + stalk!)
    bm_mir = bmesh.new()
    stalk_profs = [
        [(0.742, 0.768, 0.962), (0.692, 0.768, 0.964), (0.692, 0.768, 0.996), (0.742, 0.768, 0.994)],
        [(0.735, 0.838, 0.978), (0.675, 0.838, 0.980), (0.675, 0.838, 1.008), (0.735, 0.838, 1.006)],
    ]
    _add_box_strip(bm_mir, stalk_profs, mat_idx=1, smooth=False)
    # 4-corner quad aerodynamic VW Polo mirror housing (zero ngons, crisp brow ridge + dark lower chin shell!)
    cap_profs = [
        [(0.780, 0.805, 0.992), (0.655, 0.805, 0.986), (0.652, 0.805, 1.058), (0.768, 0.805, 1.036)],
        [(0.764, 0.890, 0.988), (0.642, 0.890, 0.982), (0.638, 0.890, 1.090), (0.752, 0.890, 1.052)],
        [(0.730, 0.958, 0.992), (0.628, 0.958, 0.988), (0.625, 0.958, 1.080), (0.720, 0.958, 1.046)],
        [(0.698, 0.985, 1.004), (0.626, 0.985, 1.002), (0.624, 0.985, 1.056), (0.692, 0.985, 1.034)],
    ]
    _add_box_strip(bm_mir, cap_profs, mat_idx=0, smooth=True)
    # Mark angular horizontal fold creases on mirror caps & lower dark chin faces
    cl_m = bm_mir.edges.layers.float.new("crease_edge")
    for f in bm_mir.faces:
        if len(f.verts) == 4 and all(v.co.y > 0.80 for v in f.verts):
            z_avg = sum(v.co.z for v in f.verts) / 4.0
            if z_avg < 1.002:
                f.material_index = 1
    for e in bm_mir.edges:
        if len(e.verts) == 2 and abs(e.verts[0].co.y - e.verts[1].co.y) > 0.02:
            e[cl_m] = 0.72
    objs["Trim_Side_Mirrors"] = _create_panel_object("Trim_Side_Mirrors", bm_mir, cols["TRIM"], [mats["body_paint"], mats["dark"]], root, mirror_y=True, subsurf_levels=1)

    # 5. Trim_Fender_Badges
    bm_fb = bmesh.new()
    fb_profs = [
        [(1.035, 0.838, 0.835), (1.035, 0.838, 0.854), (1.035, 0.850, 0.854), (1.035, 0.850, 0.835)],
        [(0.905, 0.842, 0.832), (0.905, 0.842, 0.850), (0.905, 0.852, 0.850), (0.905, 0.852, 0.832)],
    ]
    _add_box_strip(bm_fb, fb_profs, mat_idx=0, smooth=False)
    objs["Trim_Fender_Badges"] = _create_panel_object("Trim_Fender_Badges", bm_fb, cols["TRIM"], [mats["chrome"]], root, mirror_y=True, subsurf_levels=0)

    # 6. Trim_Rear_Diffuser
    bm_rd = bmesh.new()
    rd_profs = [
        [(-1.922, 0.000, 0.232), (-1.946, 0.000, 0.332), (-1.860, 0.000, 0.332), (-1.842, 0.000, 0.232)],
        [(-1.895, 0.440, 0.232), (-1.920, 0.440, 0.332), (-1.835, 0.440, 0.332), (-1.815, 0.440, 0.232)],
        [(-1.830, 0.690, 0.242), (-1.850, 0.690, 0.332), (-1.775, 0.690, 0.332), (-1.760, 0.690, 0.242)],
    ]
    _add_box_strip(bm_rd, rd_profs, mat_idx=0, cap_start=False, cap_end=True, smooth=True)
    lip_profs = [
        [(-1.954, 0.000, 0.296), (-1.960, 0.000, 0.312), (-1.930, 0.000, 0.312), (-1.926, 0.000, 0.296)],
        [(-1.932, 0.360, 0.296), (-1.938, 0.360, 0.312), (-1.908, 0.360, 0.312), (-1.904, 0.360, 0.296)],
        [(-1.882, 0.560, 0.248), (-1.886, 0.560, 0.264), (-1.855, 0.560, 0.264), (-1.850, 0.560, 0.248)],
        [(-1.844, 0.675, 0.248), (-1.848, 0.675, 0.264), (-1.820, 0.675, 0.264), (-1.815, 0.675, 0.248)],
    ]
    _add_box_strip(bm_rd, lip_profs, mat_idx=1, cap_start=False, cap_end=True, smooth=False)
    objs["Trim_Rear_Diffuser"] = _create_panel_object("Trim_Rear_Diffuser", bm_rd, cols["TRIM"], [mats["dark"], mats["gloss_black"]], root, mirror_y=True, subsurf_levels=1)

    # 7. Trim_Tailgate_Details (VW Emblem boss + Rear Wiper)
    bm_td = bmesh.new()
    _add_cylinder_medallion(
        bm_td,
        center=Vector((-1.874, 0.0, 0.864)),
        normal=Vector((-0.992, 0.0, 0.125)).normalized(),
        radius=0.052,
        depth=0.015,
        segs=32,
        ring_mat=1,
        face_mat=0,
    )
    wiper_profs = [
        [(-1.798, 0.015, 1.042), (-1.798, 0.015, 1.064), (-1.772, 0.015, 1.064), (-1.772, 0.015, 1.042)],
        [(-1.800, -0.025, 1.044), (-1.800, -0.025, 1.060), (-1.778, -0.025, 1.060), (-1.778, -0.025, 1.044)],
        [(-1.796, -0.295, 1.046), (-1.796, -0.295, 1.056), (-1.778, -0.295, 1.056), (-1.778, -0.295, 1.046)],
    ]
    _add_box_strip(bm_td, wiper_profs, mat_idx=0, cap_start=True, cap_end=True, smooth=False)
    objs["Trim_Tailgate_Details"] = _create_panel_object("Trim_Tailgate_Details", bm_td, cols["TRIM"], [mats["gloss_black"], mats["chrome"]], root, mirror_y=False, subsurf_levels=0)

    # 8. Demonstrative Plates
    _build_mercosul_plate_mesh("Trim_Plate_Front", center=Vector((2.092, 0.0, 0.525)), normal_x=+1.0, tilt_deg=0.0, col=cols["TRIM"], mats=mats, root=root)
    _build_mercosul_plate_mesh("Trim_Plate_Rear", center=Vector((-1.944, 0.0, 0.425)), normal_x=-1.0, tilt_deg=-4.0, col=cols["TRIM"], mats=mats, root=root)

    return objs


# ==============================================================================
# 5. LOCAL CALIBRATION + VE-04B STUDIO CAMERAS
# ==============================================================================

def _calibrate_ve04b_targets() -> None:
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
        dx_f = X_FRONT_MAX - fmax.x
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


def _setup_ve04b_studio_extras(scene: bpy.types.Scene, cols: dict[str, bpy.types.Collection]) -> None:
    st = cols["STUDIO"]
    _create_or_update_camera("Camera_Close_Front", (3.85, -1.65, 0.92), (1.72, 0.00, 0.52), st, lens=60.0)
    _create_or_update_camera("Camera_Close_Doors", (1.85, 3.05, 1.02), (-0.32, 0.65, 0.72), st, lens=55.0)
    _create_or_update_camera("Camera_Close_Rear", (-3.75, 1.68, 0.98), (-1.62, 0.00, 0.62), st, lens=60.0)
    _create_or_update_camera("Camera_Raking_Side", (3.65, 2.55, 1.05), (-0.25, 0.55, 0.68), st, lens=55.0)
    scene.camera = bpy.data.objects["Camera_Front_3Q"]


def build_ve04b(save_blend_path: Path | None = None, finish: str = "vermelho") -> dict[str, Any]:
    scene, cols, root = _prepare_clean_ve04b_scene()
    mats = _create_ve04b_materials()

    _build_unibody_chassis(cols, mats, root)
    _build_panel_hood(cols, mats, root)
    _build_panel_fender_front(cols, mats, root)
    _build_four_doors(cols, mats, root)
    _build_fuel_flap_right(cols, mats, root)
    _build_panel_bumper_front(cols, mats, root)
    _build_panel_tailgate(cols, mats, root)
    _build_panel_bumper_rear(cols, mats, root)

    _build_glazing_and_dlo(cols, mats, root)
    _build_angular_lights(cols, mats, root)
    _build_exterior_trim_and_details(cols, mats, root)

    _calibrate_ve04b_targets()
    _setup_ve04b_studio_extras(scene, cols)
    set_body_finish(finish)

    bpy.context.view_layer.update()
    if save_blend_path is not None:
        save_blend_path.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(save_blend_path))

    return {"scene": scene.name, "objects": len(scene.objects), "finish": finish}


if __name__ == "__main__":
    blend_path = Path(__file__).resolve().parent.parent / "vehicle.blend"
    res = build_ve04b(save_blend_path=blend_path, finish="vermelho")
    print("Built Polo Highline 2025 VE-04B:", res, "->", blend_path)
