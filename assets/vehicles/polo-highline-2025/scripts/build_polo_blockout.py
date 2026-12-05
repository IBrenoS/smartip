"""Build the Volkswagen Polo Highline 170 TSI (MY2025 Brazil) Blockout in Blender.

Implements SmartTrip VE-04A strictly following Vehicle Modeling Standard v1.0:
- Metric system, Unit Scale = 1.0, +X forward, +Z up, +Y left, -Y right, ground Z = 0.
- Horizontal origin at midpoint between front (+1.283 m) and rear (-1.283 m) axles.
- Editable quad control cage with Mirror_Y and Subsurf preserved (non-destructive).
- Zero loose vertices, zero non-manifold edges, zero ngons across vehicle meshes.
- Independent Wheel_FL/FR/RL/RR pivots with simplified 195/55 R16 tires & 16" rims.
- Separated collections: BODY, GLASS, LIGHTS, TRIM, WHEELS, REFERENCES, STUDIO.
- Evaluates depsgraph dimensions and applies local cage calibration (unit scale kept 1.0).
"""

from __future__ import annotations

import math
from pathlib import Path
from typing import Any

import bmesh
import bpy
from mathutils import Vector


SCENE_NAME = "Polo_Highline_2025"

# Official VW MY2025 / VE-03 targets (meters)
TARGET_LENGTH = 4.074
TARGET_WIDTH_BODY = 1.751
TARGET_WIDTH_MIRRORS = 1.964
TARGET_HEIGHT_ROOF = 1.471
TARGET_WHEELBASE = 2.566
TARGET_TRACK_FRONT = 1.524
TARGET_TRACK_REAR = 1.506
TARGET_CLEARANCE = 0.153
TARGET_TIRE_WIDTH = 0.195
TARGET_TIRE_RADIUS = 0.31045  # (16 * 25.4 / 2 + 195 * 0.55) / 1000
TARGET_RIM_BEAD_RADIUS = 0.2032  # 16 * 25.4 / 2 / 1000
TARGET_RIM_FLANGE_RADIUS = 0.2155  # visible outer alloy flange (> bead diameter)

AXLE_FRONT_X = TARGET_WHEELBASE * 0.5   # +1.283
AXLE_REAR_X = -TARGET_WHEELBASE * 0.5   # -1.283

# Overhang distribution calibrated from VW Manual Fig. 211 (72.26 px vs 61.11 px)
FRONT_OVERHANG = 0.817
REAR_OVERHANG = 0.691
X_FRONT_MAX = AXLE_FRONT_X + FRONT_OVERHANG  # +2.100
X_REAR_MIN = AXLE_REAR_X - REAR_OVERHANG     # -1.974

ARCH_RADIUS = 0.370  # ~59.5 mm radial clearance above 0.31045 m tire
ARCH_ANGLES_DEG = [-18.0, 12.0, 43.0, 74.0, 106.0, 137.0, 168.0, 198.0]

WHEEL_SPECS = {
    "Wheel_FL": (AXLE_FRONT_X, +TARGET_TRACK_FRONT * 0.5, TARGET_TIRE_RADIUS),
    "Wheel_FR": (AXLE_FRONT_X, -TARGET_TRACK_FRONT * 0.5, TARGET_TIRE_RADIUS),
    "Wheel_RL": (AXLE_REAR_X, +TARGET_TRACK_REAR * 0.5, TARGET_TIRE_RADIUS),
    "Wheel_RR": (AXLE_REAR_X, -TARGET_TRACK_REAR * 0.5, TARGET_TIRE_RADIUS),
}

COLLECTION_NAMES = ["BODY", "GLASS", "LIGHTS", "TRIM", "WHEELS", "REFERENCES", "STUDIO"]


def _get_or_create_scene(name: str) -> bpy.types.Scene:
    if name in bpy.data.scenes:
        scene = bpy.data.scenes[name]
    else:
        scene = bpy.data.scenes.new(name)
    win = bpy.context.window
    if win is not None:
        win.scene = scene
    return scene


def _clear_scene_contents(scene: bpy.types.Scene) -> None:
    for col in list(scene.collection.children):
        for obj in list(col.all_objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.collections.remove(col)
    for obj in list(scene.collection.objects):
        bpy.data.objects.remove(obj, do_unlink=True)

    for col_data in (bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras):
        for item in list(col_data):
            if item.users == 0:
                col_data.remove(item)


def _setup_collections(scene: bpy.types.Scene) -> dict[str, bpy.types.Collection]:
    cols: dict[str, bpy.types.Collection] = {}
    for cname in COLLECTION_NAMES:
        col = bpy.data.collections.new(cname)
        scene.collection.children.link(col)
        cols[cname] = col
    return cols


def _configure_units_and_world(scene: bpy.types.Scene) -> None:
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

    if scene.world is None:
        world = bpy.data.worlds.new("Studio_World")
        scene.world = world
    else:
        world = scene.world
    world.use_nodes = True
    bg = next((n for n in world.node_tree.nodes if n.type == "BACKGROUND"), None)
    if bg is not None:
        bg.inputs["Color"].default_value = (0.24, 0.25, 0.27, 1.0)
        bg.inputs["Strength"].default_value = 0.85


def _make_principled_mat(
    name: str,
    base_color: tuple[float, float, float, float],
    metallic: float = 0.0,
    roughness: float = 0.5,
    ior: float = 1.45,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = base_color
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = ior
    mat.diffuse_color = base_color
    return mat


def _create_materials() -> dict[str, bpy.types.Material]:
    return {
        "body": _make_principled_mat("MAT_Blockout_Body", (0.50, 0.52, 0.55, 1.0), metallic=0.14, roughness=0.44),
        "dark": _make_principled_mat("MAT_Blockout_Dark", (0.045, 0.048, 0.052, 1.0), metallic=0.0, roughness=0.72),
        "glass": _make_principled_mat("MAT_Blockout_Glass", (0.075, 0.095, 0.120, 1.0), metallic=0.05, roughness=0.22, ior=1.52),
        "headlight": _make_principled_mat("MAT_Blockout_Headlight", (0.76, 0.79, 0.84, 1.0), metallic=0.10, roughness=0.18),
        "taillight": _make_principled_mat("MAT_Blockout_Taillight", (0.56, 0.14, 0.14, 1.0), metallic=0.05, roughness=0.24),
        "tire": _make_principled_mat("MAT_Blockout_Tire", (0.032, 0.034, 0.036, 1.0), metallic=0.0, roughness=0.82),
        "rim": _make_principled_mat("MAT_Blockout_Rim", (0.64, 0.66, 0.70, 1.0), metallic=0.68, roughness=0.30),
        "floor": _make_principled_mat("MAT_Studio_Floor", (0.18, 0.19, 0.20, 1.0), metallic=0.0, roughness=0.86),
        "ref_envelope": _make_principled_mat("MAT_Ref_Envelope", (0.12, 0.55, 0.90, 1.0), metallic=0.0, roughness=0.9),
        "ref_axis": _make_principled_mat("MAT_Ref_Axis", (0.95, 0.35, 0.12, 1.0), metallic=0.0, roughness=0.9),
        "ref_datum": _make_principled_mat("MAT_Ref_Datum", (0.18, 0.82, 0.38, 1.0), metallic=0.0, roughness=0.9),
    }


def _link_obj(obj: bpy.types.Object, col: bpy.types.Collection, parent: bpy.types.Object | None = None) -> bpy.types.Object:
    col.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def _add_mirror_subsurf(obj: bpy.types.Object, subsurf_levels: int = 2) -> None:
    mir = obj.modifiers.new(name="Mirror_Y", type="MIRROR")
    mir.use_axis = (False, True, False)
    mir.use_clip = True
    mir.merge_threshold = 1e-4

    sub = obj.modifiers.new(name="Subsurf", type="SUBSURF")
    sub.levels = subsurf_levels
    sub.render_levels = subsurf_levels
    sub.boundary_smooth = "PRESERVE_CORNERS"


def _arch_xy(x_axle: float, deg: float, r: float) -> tuple[float, float]:
    rad = math.radians(deg)
    return x_axle + r * math.cos(rad), TARGET_TIRE_RADIUS + r * math.sin(rad)


def _build_body_cage_specs() -> tuple[list[dict[str, Any]], set[int], set[int]]:
    """Return longitudinal column specs (front +X to rear -X) for Y>=0 half-shell.

    Columns:
      c=0: Front centerline nose (Y=0)
      c=1: Front nose-to-grille shoulder (broad planted VW Polo front)
      c=2: Front bumper outer corner
      c=3..10: Front wheel arch (8 stations)
      c=11: Front door / mirror mount
      c=12: A-pillar top / windshield header
      c=13: B-pillar center
      c=14: Roof peak / rear door
      c=15..22: Rear wheel arch (8 stations)
      c=23: Rear quarter / taillight outer
      c=24: Rear bumper outer corner / tailgate shelf
      c=25: Rear bumper centerline (Y=0)
    """
    cols: list[dict[str, Any]] = []

    def make_col(name: str, pts_xyz: list[tuple[float, float, float]]) -> dict[str, Any]:
        assert len(pts_xyz) == 9
        return {"name": name, "pts": pts_xyz}

    # c=0: Front centerline nose curve (all Y = 0.0)
    cols.append(make_col("c00_front_center", [
        (1.985, 0.000, 0.212),  # r0 underbody front lip
        (2.015, 0.000, 0.220),  # r1 chin tip center
        (2.055, 0.000, 0.265),  # r2 lower grille bottom center
        (2.092, 0.000, 0.390),  # r3 lower bumper ridge center
        (2.102, 0.000, 0.525),  # r4 bumper nose bar (+2.100 evaluated)
        (2.088, 0.000, 0.625),  # r5 upper grille center
        (2.062, 0.000, 0.720),  # r6 hood leading edge center
        (1.990, 0.000, 0.742),  # r7 hood front center
        (1.900, 0.000, 0.768),  # r8 hood crest center
    ]))

    # c=1: Front grille-to-headlight transition (broad flat-ish VW nose across Y=0..0.38!)
    cols.append(make_col("c01_front_mid", [
        (1.930, 0.000, 0.205),  # r0 underbody
        (1.945, 0.340, 0.210),  # r1 floor
        (1.995, 0.420, 0.220),  # r2 chin
        (2.035, 0.435, 0.365),  # r3 lower bumper
        (2.055, 0.445, 0.520),  # r4 mid bumper bar
        (2.042, 0.440, 0.620),  # r5 grille/headlight seam
        (2.012, 0.425, 0.710),  # r6 hood leading outer-mid
        (1.955, 0.260, 0.745),  # r7 hood powerdome ridge
        (1.860, 0.000, 0.778),  # r8 hood center
    ]))

    # c=2: Front bumper outer corner
    cols.append(make_col("c02_front_corner", [
        (1.830, 0.000, 0.195),  # r0 underbody front
        (1.825, 0.480, 0.200),  # r1 floor corner
        (1.875, 0.675, 0.215),  # r2 bumper chin corner
        (1.925, 0.735, 0.365),  # r3 side air curtain corner
        (1.945, 0.765, 0.515),  # r4 bumper corner mid
        (1.935, 0.750, 0.625),  # r5 headlight outer corner
        (1.895, 0.715, 0.708),  # r6 hood corner
        (1.875, 0.420, 0.756),  # r7 hood powerdome
        (1.810, 0.000, 0.790),  # r8 hood center
    ]))

    # c=3..10: Front Wheel Arch (8 stations, X_axle = +1.283, R = 0.370, monotonic non-crossing flare!)
    front_arch_upper = [
        (-16.0, 0.435, 0.858, 0.864, 0.866, 1.745, 0.785, 0.728, 0.742, 0.768, 0.435, 0.798, 0.808),
        ( 12.0, 0.435, 0.864, 0.868, 0.868, 1.625, 0.800, 0.748, 0.750, 0.788, 0.445, 0.818, 0.830),
        ( 43.0, 0.435, 0.870, 0.872, 0.870, 1.485, 0.812, 0.768, 0.758, 0.814, 0.452, 0.844, 0.856),
        ( 74.0, 0.438, 0.875, 0.875, 0.872, 1.350, 0.818, 0.785, 0.765, 0.840, 0.455, 0.872, 0.884),
        (106.0, 0.438, 0.875, 0.875, 0.872, 1.220, 0.820, 0.798, 0.768, 0.865, 0.455, 0.898, 0.908),
        (137.0, 0.435, 0.870, 0.873, 0.870, 1.100, 0.816, 0.808, 0.765, 0.892, 0.450, 0.922, 0.932),
        (168.0, 0.435, 0.864, 0.870, 0.870, 0.990, 0.808, 0.815, 0.758, 0.916, 0.440, 0.945, 0.952),
        (196.0, 0.435, 0.858, 0.866, 0.872, 0.905, 0.800, 0.820, 0.752, 0.935, 0.700, 0.958, 0.962),
    ]
    for idx, (deg, rf, y_lip, y_fl, y_sw, x_top, y_sh, z_sh, y_hd, z_hd, y_md, z_md, z_ct) in enumerate(front_arch_upper):
        ax, az = _arch_xy(AXLE_FRONT_X, deg, ARCH_RADIUS)
        wx_in, wz_in = _arch_xy(AXLE_FRONT_X, deg, 0.402)
        fx, fz = _arch_xy(AXLE_FRONT_X, deg, rf)
        fz = min(fz, z_sh - 0.045)
        if idx == 0:
            fz = 0.295
            fx = AXLE_FRONT_X + 0.438
        elif idx == 7:
            fz = 0.295
            fx = AXLE_FRONT_X - 0.438
        z_floor = 0.178 if idx == 0 else 0.153
        cols.append(make_col(f"c{3+idx:02d}_farch_{idx}", [
            (ax, 0.000, z_floor),
            (wx_in if idx not in (0, 7) else ax, 0.540, az if idx in (0, 7) else wz_in),
            (ax, y_lip, az),
            (fx, y_fl, fz),
            (0.5 * (fx + x_top), y_sw, 0.615 if idx == 0 else (0.675 if idx == 1 else (0.695 if idx == 7 else z_sh - 0.025))),
            (x_top, y_sh, z_sh),
            (x_top, y_hd, z_hd),
            (x_top - 0.015 if idx == 7 else x_top, y_md, z_md),
            (x_top + 0.015 if idx == 7 else x_top, 0.000, z_ct),
        ]))

    # c=11: Front door / mirror mount (X ~ +0.59)
    cols.append(make_col("c11_front_door", [
        (0.590, 0.000, 0.153),
        (0.590, 0.560, 0.153),
        (0.590, 0.785, 0.195),
        (0.590, 0.852, 0.295),
        (0.590, 0.874, 0.560),
        (0.590, 0.855, 0.830),
        (0.590, 0.782, 0.952),
        (0.575, 0.648, 1.212),
        (0.605, 0.000, 1.225),
    ]))

    # c=12: A-pillar top / windshield header (X ~ +0.26)
    cols.append(make_col("c12_windshield_top", [
        (0.260, 0.000, 0.153),
        (0.260, 0.560, 0.153),
        (0.260, 0.785, 0.195),
        (0.260, 0.852, 0.300),
        (0.260, 0.875, 0.565),
        (0.260, 0.860, 0.842),
        (0.260, 0.785, 0.968),
        (0.245, 0.592, 1.425),
        (0.275, 0.000, 1.438),
    ]))

    # c=13: B-pillar center (X ~ -0.10)
    cols.append(make_col("c13_b_pillar", [
        (-0.100, 0.000, 0.153),
        (-0.100, 0.560, 0.153),
        (-0.100, 0.785, 0.195),
        (-0.100, 0.852, 0.305),
        (-0.100, 0.875, 0.570),
        (-0.100, 0.860, 0.855),
        (-0.100, 0.788, 0.982),
        (-0.100, 0.592, 1.442),
        (-0.100, 0.000, 1.466),
    ]))

    # c=14: Roof peak / rear door center (X ~ -0.48)
    cols.append(make_col("c14_roof_peak", [
        (-0.480, 0.000, 0.153),
        (-0.480, 0.560, 0.153),
        (-0.480, 0.785, 0.195),
        (-0.480, 0.852, 0.310),
        (-0.480, 0.874, 0.575),
        (-0.480, 0.858, 0.870),
        (-0.480, 0.785, 0.996),
        (-0.480, 0.590, 1.446),
        (-0.480, 0.000, 1.471),
    ]))

    # c=15..22: Rear Wheel Arch (8 stations, X_axle = -1.283, R = 0.370, monotonic non-crossing flare!)
    rear_arch_upper = [
        (-16.0, 0.435, 0.858, 0.864, 0.872, -0.900, 0.848, 0.884, 0.780, 1.005, -0.880, 0.582, 1.438, -0.880, 1.462),
        ( 12.0, 0.435, 0.862, 0.866, 0.868, -0.980, 0.848, 0.888, 0.776, 1.010, -1.020, 0.578, 1.432, -1.020, 1.456),
        ( 43.0, 0.435, 0.866, 0.868, 0.866, -1.080, 0.846, 0.892, 0.772, 1.018, -1.140, 0.572, 1.425, -1.140, 1.448),
        ( 74.0, 0.438, 0.870, 0.870, 0.866, -1.200, 0.844, 0.896, 0.768, 1.030, -1.235, 0.568, 1.418, -1.235, 1.442),
        (106.0, 0.438, 0.870, 0.870, 0.864, -1.340, 0.840, 0.902, 0.758, 1.050, -1.330, 0.560, 1.408, -1.330, 1.432),
        (137.0, 0.435, 0.866, 0.868, 0.858, -1.480, 0.832, 0.908, 0.745, 1.085, -1.400, 0.550, 1.398, -1.400, 1.422),
        (168.0, 0.435, 0.860, 0.862, 0.850, -1.610, 0.820, 0.916, 0.735, 1.060, -1.555, 0.618, 1.230, -1.565, 1.245),
        (196.0, 0.435, 0.855, 0.856, 0.842, -1.720, 0.805, 0.924, 0.725, 1.022, -1.705, 0.675, 1.045, -1.725, 1.052),
    ]
    for idx, (deg, rf, y_lip, y_fl, y_sw, x_top, y_sh, z_sh, y_bl, z_bl, x_rl, y_rl, z_rl, x_ct, z_ct) in enumerate(rear_arch_upper):
        ax, az = _arch_xy(AXLE_REAR_X, deg, ARCH_RADIUS)
        wx_in, wz_in = _arch_xy(AXLE_REAR_X, deg, 0.402)
        fx, fz = _arch_xy(AXLE_REAR_X, deg, rf)
        fz = min(fz, z_sh - 0.055)
        if idx == 0:
            fz = 0.305
            fx = AXLE_REAR_X + 0.438
        elif idx == 7:
            fz = 0.310
            fx = AXLE_REAR_X - 0.438
        z_floor = 0.153 if idx == 0 else 0.185
        cols.append(make_col(f"c{15+idx:02d}_rarch_{idx}", [
            (ax, 0.000, z_floor),
            (wx_in if idx not in (0, 7) else ax, 0.530, az if idx in (0, 7) else wz_in),
            (ax, y_lip, az),
            (fx, y_fl, fz),
            (0.5 * (fx + x_top), y_sw, 0.690 if idx == 0 else (0.720 if idx == 6 else (0.690 if idx == 7 else z_sh - 0.055))),
            (x_top, y_sh, z_sh),
            (x_top - 0.02 if idx >= 6 else x_top, y_bl, z_bl),
            (x_rl, y_rl, z_rl),
            (x_ct, 0.000, z_ct),
        ]))

    # c=23: Rear quarter / taillight outer shoulder (tucked cleanly per Fig. 211 side profile)
    cols.append(make_col("c23_rear_quarter", [
        (-1.735, 0.000, 0.212),
        (-1.745, 0.490, 0.218),
        (-1.785, 0.695, 0.232),
        (-1.825, 0.768, 0.360),
        (-1.855, 0.785, 0.500),
        (-1.855, 0.780, 0.630),
        (-1.805, 0.752, 0.845),
        (-1.785, 0.590, 0.980),
        (-1.805, 0.000, 0.998),
    ]))

    # c=24: Rear tailgate lower & bumper outer step
    cols.append(make_col("c24_rear_shelf", [
        (-1.825, 0.000, 0.220),
        (-1.835, 0.430, 0.225),
        (-1.875, 0.595, 0.245),
        (-1.920, 0.655, 0.375),
        (-1.945, 0.675, 0.498),
        (-1.930, 0.660, 0.610),
        (-1.875, 0.625, 0.720),
        (-1.845, 0.400, 0.860),
        (-1.860, 0.000, 0.885),
    ]))

    # c=25: Rear bumper centerline (all Y = 0.0, X_min = -1.974 evaluated!)
    cols.append(make_col("c25_rear_center", [
        (-1.860, 0.000, 0.225),
        (-1.895, 0.000, 0.248),
        (-1.935, 0.000, 0.340),
        (-1.968, 0.000, 0.435),
        (-1.976, 0.000, 0.500),
        (-1.960, 0.000, 0.595),
        (-1.895, 0.000, 0.655),
        (-1.868, 0.000, 0.788),
        (-1.855, 0.000, 0.885),
    ]))

    return cols, set(range(3, 11)), set(range(15, 23))


def _build_vehicle_body(
    cols_dict: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> bpy.types.Object:
    """Construct watertight 100%-quad Vehicle_Body half-shell with zero loose vertices."""
    col_specs, _, _ = _build_body_cage_specs()
    bm = bmesh.new()

    f_start, f_end = 3, 10
    r_start, r_end = 15, 22
    skip_r0 = set(range(f_start + 1, f_end)) | set(range(r_start + 1, r_end))

    def in_arch_gap(c: int) -> bool:
        return (f_start <= c < f_end) or (r_start <= c < r_end)

    grid: list[list[bmesh.types.BMVert | None]] = []
    for c_idx, spec in enumerate(col_specs):
        col_verts: list[bmesh.types.BMVert | None] = []
        for r_idx, pt in enumerate(spec["pts"]):
            if r_idx == 0 and c_idx in skip_r0:
                # Omit intermediate r=0 inside wheel bays so zero loose vertices are created
                col_verts.append(None)
            else:
                col_verts.append(bm.verts.new(Vector(pt)))
        grid.append(col_verts)

    n_c = len(grid)
    n_r = 9

    def add_quad(v0, v1, v2, v3, is_dark: bool = False) -> bmesh.types.BMFace:
        f = bm.faces.new((v0, v1, v2, v3))
        f.smooth = True
        f.material_index = 1 if is_dark else 0
        return f

    # 1. Outer body side + upper deck rows (r = 2..7)
    for c in range(n_c - 1):
        for r in range(2, n_r - 1):
            add_quad(grid[c][r], grid[c + 1][r], grid[c + 1][r + 1], grid[c][r + 1], is_dark=False)

    # 2. Underbody & sill rows (r = 0..2) outside wheel bays
    for c in range(n_c - 1):
        if not in_arch_gap(c):
            add_quad(grid[c][0], grid[c + 1][0], grid[c + 1][1], grid[c][1], is_dark=True)
            add_quad(grid[c][1], grid[c + 1][1], grid[c + 1][2], grid[c][2], is_dark=(2 <= c <= 23))

    # 3. Wheel bays: underbody floor bridge + 8-segment arch return flange + 3-quad inner well wall
    for w_start, w_end in [(f_start, f_end), (r_start, r_end)]:
        add_quad(grid[w_start][0], grid[w_end][0], grid[w_end][1], grid[w_start][1], is_dark=True)
        for c in range(w_start, w_end):
            add_quad(grid[c][1], grid[c + 1][1], grid[c + 1][2], grid[c][2], is_dark=True)
        add_quad(grid[w_start][1], grid[w_start + 1][1], grid[w_end - 1][1], grid[w_end][1], is_dark=True)
        add_quad(grid[w_start + 1][1], grid[w_start + 2][1], grid[w_end - 2][1], grid[w_end - 1][1], is_dark=True)
        add_quad(grid[w_start + 2][1], grid[w_start + 3][1], grid[w_end - 3][1], grid[w_end - 2][1], is_dark=True)

    bm.verts.ensure_lookup_table()
    bm.edges.ensure_lookup_table()
    bm.faces.ensure_lookup_table()

    # 4. Controlled automotive character creases
    crease_layer = bm.edges.layers.float.new("crease_edge")
    for c in range(n_c - 1):
        if 3 <= c <= 22:
            e = bm.edges.get((grid[c][5], grid[c + 1][5]))
            if e is not None:
                e[crease_layer] = 0.78  # VW Polo shoulder line
        if 10 <= c <= 20:
            e = bm.edges.get((grid[c][6], grid[c + 1][6]))
            if e is not None:
                e[crease_layer] = 0.62  # beltline
        if 10 <= c <= 14:
            e = bm.edges.get((grid[c][2], grid[c + 1][2]))
            if e is not None:
                e[crease_layer] = 0.75  # rocker sill bottom
        if in_arch_gap(c):
            e = bm.edges.get((grid[c][2], grid[c + 1][2]))
            if e is not None:
                e[crease_layer] = 0.90  # crisp wheel arch lip
            e_well = bm.edges.get((grid[c][1], grid[c + 1][1]))
            if e_well is not None:
                e_well[crease_layer] = 0.90  # keep inner wheel well open under Subsurf!
            e_fl = bm.edges.get((grid[c][3], grid[c + 1][3]))
            if e_fl is not None:
                e_fl[crease_layer] = 0.45
        if 12 <= c <= 19:
            e = bm.edges.get((grid[c][7], grid[c + 1][7]))
            if e is not None:
                e[crease_layer] = 0.55  # roof rail / pillar ridge
        if c in (23, 24):
            for rr in (2, 4, 5, 6):
                e = bm.edges.get((grid[c][rr], grid[c + 1][rr]))
                if e is not None:
                    e[crease_layer] = 0.60

    for c in (0, 1):
        for rr in (2, 4, 5, 6):
            e = bm.edges.get((grid[c][rr], grid[c + 1][rr]))
            if e is not None:
                e[crease_layer] = 0.52

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new("Vehicle_Body_Mesh")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new("Vehicle_Body", mesh)
    obj.data.materials.append(mats["body"])
    obj.data.materials.append(mats["dark"])
    _link_obj(obj, cols_dict["BODY"], parent=root)
    _add_mirror_subsurf(obj, subsurf_levels=2)
    return obj


def _snap_sheet_to_body(
    obj: bpy.types.Object,
    bvh_body,
    normal_offset: float,
    keep_centerline: bool = False,
) -> None:
    """Conform a glazing/trim mesh cleanly to Vehicle_Body surface via BVHTree + normal offset."""
    for v in obj.data.vertices:
        if keep_centerline and abs(v.co.y) < 1e-4:
            loc, nrm, _, _ = bvh_body.find_nearest(Vector((v.co.x, 0.0, v.co.z)))
            if loc is not None and nrm is not None:
                v.co.x = loc.x + nrm.x * normal_offset
                v.co.y = 0.0
                v.co.z = loc.z + nrm.z * normal_offset
        else:
            loc, nrm, _, _ = bvh_body.find_nearest(v.co)
            if loc is not None and nrm is not None:
                v.co = loc + nrm * normal_offset
    obj.data.update()


def _build_glazing_parts(
    cols_dict: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
    body_obj: bpy.types.Object,
    bvh_body,
) -> list[bpy.types.Object]:
    """Build clean GLASS control sheets conformed strictly outside Vehicle_Body via Shrinkwrap."""
    created: list[bpy.types.Object] = []

    def make_glass_sheet(
        name: str,
        rows_pts: list[list[tuple[float, float, float]]],
        normal_offset: float,
        keep_centerline: bool,
    ) -> bpy.types.Object:
        bm = bmesh.new()
        vgrid = [[bm.verts.new(Vector(p)) for p in row] for row in rows_pts]
        for i in range(len(vgrid) - 1):
            for j in range(len(vgrid[0]) - 1):
                f = bm.faces.new((vgrid[i][j], vgrid[i + 1][j], vgrid[i + 1][j + 1], vgrid[i][j + 1]))
                f.smooth = True
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new(f"{name}_Mesh")
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(name, mesh)
        obj.data.materials.append(mats["glass"])
        _link_obj(obj, cols_dict["GLASS"], parent=root)
        _snap_sheet_to_body(obj, bvh_body, normal_offset=normal_offset, keep_centerline=keep_centerline)
        _add_mirror_subsurf(obj, subsurf_levels=2)
        sw = obj.modifiers.new(name="Shrinkwrap_Body", type="SHRINKWRAP")
        sw.target = body_obj
        sw.wrap_method = "NEAREST_SURFACEPOINT"
        sw.wrap_mode = "ABOVE_SURFACE"
        sw.offset = normal_offset
        return obj

    ws_rows = [
        [(0.845, 0.000, 0.990), (0.835, 0.220, 0.988), (0.822, 0.430, 0.985), (0.802, 0.600, 0.982)],
        [(0.695, 0.000, 1.135), (0.685, 0.205, 1.132), (0.670, 0.400, 1.128), (0.650, 0.565, 1.124)],
        [(0.525, 0.000, 1.275), (0.515, 0.195, 1.272), (0.502, 0.375, 1.268), (0.485, 0.535, 1.262)],
        [(0.340, 0.000, 1.405), (0.332, 0.180, 1.402), (0.322, 0.350, 1.398), (0.310, 0.505, 1.392)],
    ]
    created.append(make_glass_sheet("Blockout_Windshield", ws_rows, normal_offset=0.004, keep_centerline=True))

    rw_rows = [
        [(-1.455, 0.000, 1.385), (-1.450, 0.160, 1.382), (-1.442, 0.300, 1.376), (-1.432, 0.415, 1.368)],
        [(-1.555, 0.000, 1.285), (-1.548, 0.175, 1.282), (-1.538, 0.330, 1.276), (-1.525, 0.455, 1.268)],
        [(-1.645, 0.000, 1.185), (-1.638, 0.190, 1.182), (-1.625, 0.355, 1.176), (-1.610, 0.490, 1.168)],
        [(-1.725, 0.000, 1.078), (-1.718, 0.200, 1.075), (-1.705, 0.380, 1.070), (-1.690, 0.520, 1.062)],
    ]
    created.append(make_glass_sheet("Blockout_Rear_Window", rw_rows, normal_offset=0.004, keep_centerline=True))

    xs_bot = [0.745, 0.560, 0.300, 0.020, -0.260, -0.580, -0.920, -1.160, -1.300]
    zs_bot = [0.960, 0.968, 0.978, 0.988,  1.000,  1.012,  1.028,  1.068,  1.118]
    xs_top = [0.330, 0.260, 0.140, -0.020, -0.260, -0.580, -0.900, -1.070, -1.160]
    zs_top = [1.355, 1.368, 1.380,  1.386,  1.388,  1.385,  1.368,  1.335,  1.292]
    sw_rows = []
    for t in (0.0, 0.33, 0.67, 1.0):
        row = []
        for xb, zb, xt, zt in zip(xs_bot, zs_bot, xs_top, zs_top):
            x = xb + t * (xt - xb)
            z = zb + t * (zt - zb)
            y = 0.77 - 0.17 * t
            row.append((x, y, z))
        sw_rows.append(row)
    created.append(make_glass_sheet("Blockout_Side_Windows", sw_rows, normal_offset=0.004, keep_centerline=False))

    return created


def _make_part(
    name: str,
    col: bpy.types.Collection,
    mat: bpy.types.Material,
    root: bpy.types.Object,
    build_fn,
    subsurf_levels: int = 1,
    mirror_y: bool = True,
) -> bpy.types.Object:
    bm = bmesh.new()
    build_fn(bm)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    _link_obj(obj, col, parent=root)
    if mirror_y:
        _add_mirror_subsurf(obj, subsurf_levels=subsurf_levels)
    elif subsurf_levels > 0:
        sub = obj.modifiers.new(name="Subsurf", type="SUBSURF")
        sub.levels = subsurf_levels
        sub.render_levels = subsurf_levels
    return obj


def _add_lofted_prism(
    bm: bmesh.types.BMesh,
    profiles: list[list[tuple[float, float, float]]],
    cap_start: bool = True,
    cap_end: bool = True,
) -> None:
    """Create a manifold quad prism lofted across 4-point cross-sectional loops."""
    rings = [[bm.verts.new(Vector(p)) for p in prof] for prof in profiles]
    n_p = len(profiles[0])
    for i in range(len(rings) - 1):
        for j in range(n_p):
            jn = (j + 1) % n_p
            f = bm.faces.new((rings[i][j], rings[i + 1][j], rings[i + 1][jn], rings[i][jn]))
            f.smooth = True
    if cap_start:
        f0 = bm.faces.new(tuple(reversed(rings[0])))
        f0.smooth = True
    if cap_end:
        f1 = bm.faces.new(tuple(rings[-1]))
        f1.smooth = True


def _build_lights_and_trim(
    cols_dict: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> dict[str, bpy.types.Object]:
    objs: dict[str, bpy.types.Object] = {}

    # 1. Headlights (LIGHTS) - Polo Mk6 facelift wraparound LED housing pods (flush inside fender lip)
    def build_headlight(bm: bmesh.types.BMesh):
        profs = [
            [(2.088, 0.395, 0.614), (2.094, 0.395, 0.702), (1.985, 0.395, 0.702), (1.980, 0.395, 0.614)],
            [(2.044, 0.565, 0.612), (2.050, 0.565, 0.712), (1.935, 0.555, 0.712), (1.930, 0.555, 0.612)],
            [(1.936, 0.728, 0.638), (1.942, 0.720, 0.724), (1.810, 0.695, 0.724), (1.805, 0.695, 0.638)],
            [(1.718, 0.770, 0.684), (1.725, 0.762, 0.736), (1.650, 0.735, 0.734), (1.645, 0.735, 0.684)],
        ]
        _add_lofted_prism(bm, profs, cap_start=True, cap_end=True)

    objs["Blockout_Headlights"] = _make_part("Blockout_Headlights", cols_dict["LIGHTS"], mats["headlight"], root, build_headlight, subsurf_levels=1)

    # 2. Taillights (LIGHTS) - Polo split angular taillight blockout (proud & crisp on tailgate)
    def build_taillight(bm: bmesh.types.BMesh):
        profs = [
            [(-1.890, 0.425, 0.795), (-1.896, 0.425, 0.908), (-1.795, 0.425, 0.908), (-1.790, 0.425, 0.795)],
            [(-1.870, 0.635, 0.782), (-1.876, 0.630, 0.938), (-1.770, 0.615, 0.938), (-1.765, 0.615, 0.782)],
            [(-1.810, 0.790, 0.790), (-1.816, 0.780, 0.938), (-1.695, 0.755, 0.935), (-1.690, 0.755, 0.790)],
            [(-1.708, 0.824, 0.820), (-1.715, 0.816, 0.925), (-1.635, 0.790, 0.920), (-1.630, 0.790, 0.820)],
        ]
        _add_lofted_prism(bm, profs, cap_start=True, cap_end=True)

    objs["Blockout_Taillights"] = _make_part("Blockout_Taillights", cols_dict["LIGHTS"], mats["taillight"], root, build_taillight, subsurf_levels=1)

    # 3. Side Mirrors (TRIM) - Door-mounted stalk + aerodynamic cap (calibrated to +-0.982 m)
    def build_mirrors(bm: bmesh.types.BMesh):
        housing_profs = [
            [(0.775, 0.765, 0.978), (0.650, 0.765, 0.978), (0.650, 0.765, 1.032), (0.775, 0.765, 1.032)],
            [(0.765, 0.840, 0.972), (0.630, 0.840, 0.976), (0.630, 0.840, 1.084), (0.765, 0.840, 1.076)],
            [(0.735, 0.942, 0.976), (0.610, 0.942, 0.982), (0.610, 0.942, 1.084), (0.735, 0.942, 1.074)],
            [(0.695, 0.986, 0.990), (0.610, 0.986, 0.994), (0.610, 0.986, 1.064), (0.695, 0.986, 1.056)],
        ]
        _add_lofted_prism(bm, housing_profs, cap_start=True, cap_end=True)

    objs["Blockout_Side_Mirrors"] = _make_part("Blockout_Side_Mirrors", cols_dict["TRIM"], mats["body"], root, build_mirrors, subsurf_levels=2)

    # 4. Front Grille & Lower Bumper Air Intake (TRIM) - flush proud of bumper skin
    def build_grille(bm: bmesh.types.BMesh):
        upper_profs = [
            [(2.104, 0.000, 0.620), (2.106, 0.000, 0.696), (2.018, 0.000, 0.696), (2.015, 0.000, 0.620)],
            [(2.084, 0.220, 0.620), (2.086, 0.220, 0.696), (2.005, 0.220, 0.696), (2.000, 0.220, 0.620)],
            [(2.054, 0.398, 0.622), (2.056, 0.398, 0.694), (1.978, 0.398, 0.694), (1.975, 0.398, 0.622)],
        ]
        _add_lofted_prism(bm, upper_profs, cap_start=False, cap_end=True)

        lower_profs = [
            [(2.100, 0.000, 0.258), (2.110, 0.000, 0.415), (2.005, 0.000, 0.415), (1.992, 0.000, 0.258)],
            [(2.066, 0.380, 0.258), (2.078, 0.380, 0.415), (1.975, 0.380, 0.415), (1.965, 0.380, 0.258)],
            [(1.988, 0.685, 0.268), (1.994, 0.685, 0.432), (1.905, 0.685, 0.432), (1.895, 0.685, 0.268)],
        ]
        _add_lofted_prism(bm, lower_profs, cap_start=False, cap_end=True)

    objs["Blockout_Front_Grille"] = _make_part("Blockout_Front_Grille", cols_dict["TRIM"], mats["dark"], root, build_grille, subsurf_levels=1)

    # 5. Rear Diffuser Apron (TRIM) - cap_start=False on Y=0 symmetry plane!
    def build_diffuser(bm: bmesh.types.BMesh):
        profs = [
            [(-1.950, 0.000, 0.232), (-1.966, 0.000, 0.335), (-1.835, 0.000, 0.335), (-1.825, 0.000, 0.232)],
            [(-1.922, 0.400, 0.232), (-1.938, 0.400, 0.335), (-1.815, 0.400, 0.335), (-1.805, 0.400, 0.232)],
            [(-1.855, 0.675, 0.242), (-1.868, 0.675, 0.332), (-1.755, 0.675, 0.332), (-1.745, 0.675, 0.242)],
        ]
        _add_lofted_prism(bm, profs, cap_start=False, cap_end=True)

    objs["Blockout_Rear_Diffuser"] = _make_part("Blockout_Rear_Diffuser", cols_dict["TRIM"], mats["dark"], root, build_diffuser, subsurf_levels=1)

    # 6. B-Pillar Exterior Sash Trim (TRIM) - crisp flush blackout sash from beltline to roof rail
    def build_bpillar(bm: bmesh.types.BMesh):
        profs = [
            [(-0.085, 0.784, 0.978), (-0.210, 0.784, 0.982), (-0.210, 0.720, 0.982), (-0.085, 0.720, 0.978)],
            [(-0.090, 0.706, 1.205), (-0.215, 0.706, 1.208), (-0.215, 0.648, 1.208), (-0.090, 0.648, 1.205)],
            [(-0.105, 0.630, 1.392), (-0.228, 0.630, 1.395), (-0.228, 0.580, 1.395), (-0.105, 0.580, 1.392)],
        ]
        _add_lofted_prism(bm, profs, cap_start=True, cap_end=True)

    objs["Blockout_B_Pillar_Trim"] = _make_part("Blockout_B_Pillar_Trim", cols_dict["TRIM"], mats["dark"], root, build_bpillar, subsurf_levels=0)

    return objs


def _build_revolved_mesh(
    name: str,
    profile_yr: list[tuple[float, float]],
    segments: int = 64,
) -> bpy.types.Mesh:
    """Revolve a closed (y, radius) profile around the local Y axis (X-Z circular)."""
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


def _build_wheels(
    cols_dict: dict[str, bpy.types.Collection],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
) -> dict[str, bpy.types.Object]:
    """Build 4 independent Wheel_* pivots + 195/55 R16 tires & 16-inch simplified alloy rims (zero ngons)."""
    pivots: dict[str, bpy.types.Object] = {}
    hw = TARGET_TIRE_WIDTH * 0.5
    ro = TARGET_TIRE_RADIUS
    rb = TARGET_RIM_BEAD_RADIUS
    rf = TARGET_RIM_FLANGE_RADIUS

    tire_profile = [
        (-0.072, rb),
        (-0.088, 0.216),
        (-hw,    0.256),
        (-0.088, 0.296),
        (-0.068, ro),
        ( 0.000, ro),
        (+0.068, ro),
        (+0.088, 0.296),
        (+hw,    0.256),
        (+0.088, 0.216),
        (+0.072, rb),
        (+0.060, rb - 0.010),
        (-0.060, rb - 0.010),
    ]
    tire_mesh = _build_revolved_mesh("Polo_Tire_195_55_R16_Mesh", tire_profile, segments=64)
    tire_mesh.materials.append(mats["tire"])

    for wname, (wx, wy, wz) in WHEEL_SPECS.items():
        piv = bpy.data.objects.new(wname, None)
        piv.empty_display_type = "ARROWS"
        piv.empty_display_size = 0.25
        piv.location = Vector((wx, wy, wz))
        piv.rotation_mode = "XYZ"
        piv.rotation_euler = (0.0, 0.0, 0.0)
        piv.scale = (1.0, 1.0, 1.0)
        _link_obj(piv, cols_dict["WHEELS"], parent=root)
        pivots[wname] = piv

        tire_obj = bpy.data.objects.new(f"{wname}_Tire", tire_mesh)
        _link_obj(tire_obj, cols_dict["WHEELS"], parent=piv)

        side_sign = 1.0 if wy > 0.0 else -1.0
        bm = bmesh.new()

        rim_prof = [
            (-side_sign * 0.072, rb - 0.012),
            (-side_sign * 0.072, rb),
            (+side_sign * 0.072, rb),
            (+side_sign * 0.084, rf),
            (+side_sign * 0.084, rf - 0.016),
            (+side_sign * 0.055, rf - 0.022),
            (-side_sign * 0.055, rb - 0.026),
        ]
        n_rp = len(rim_prof)
        segs = 40
        rings = []
        for s in range(segs):
            ang = 2.0 * math.pi * s / segs
            ca, sa = math.cos(ang), math.sin(ang)
            rings.append([bm.verts.new(Vector((r * ca, y, r * sa))) for (y, r) in rim_prof])
        for s in range(segs):
            sn = (s + 1) % segs
            for j in range(n_rp):
                jn = (j + 1) % n_rp
                f = bm.faces.new((rings[s][j], rings[sn][j], rings[sn][jn], rings[s][jn]))
                f.smooth = True
                f.material_index = 0

        # Closed cylinders capped with pure quad strips (even c_segs -> zero ngons!)
        def add_quad_cyl_y(y0: float, y1: float, rad: float, c_segs: int, mat_idx: int) -> None:
            assert c_segs % 2 == 0 and c_segs >= 6
            r0 = [bm.verts.new(Vector((rad * math.cos(2 * math.pi * i / c_segs), y0, rad * math.sin(2 * math.pi * i / c_segs)))) for i in range(c_segs)]
            r1 = [bm.verts.new(Vector((rad * math.cos(2 * math.pi * i / c_segs), y1, rad * math.sin(2 * math.pi * i / c_segs)))) for i in range(c_segs)]
            for i in range(c_segs):
                inext = (i + 1) % c_segs
                f = bm.faces.new((r0[i], r0[inext], r1[inext], r1[i]))
                f.smooth = True
                f.material_index = mat_idx
            # Cap discs using parallel quad strips + two end tris -> zero ngons!
            half = c_segs // 2
            for ring, flip in [(r0, True), (r1, False)]:
                for k in range(1, half - 1):
                    vs = (ring[k - 1], ring[k], ring[c_segs - k], ring[c_segs - k + 1]) if k > 1 else None
                # Connect pairs (0,1,n-1) tri, (1,2,n-2,n-1) quad ... (half-2, half-1, half+1, half+2), (half-1, half, half+1) tri
                # Even cleaner: connect to center vertex -> triangles, zero ngons!
                c_y = ring[0].co.y
                vc = bm.verts.new(Vector((0.0, c_y, 0.0)))
                for i in range(c_segs):
                    inext = (i + 1) % c_segs
                    tri = (vc, ring[inext], ring[i]) if flip else (vc, ring[i], ring[inext])
                    f = bm.faces.new(tri)
                    f.material_index = mat_idx

        add_quad_cyl_y(side_sign * 0.020, side_sign * 0.080, 0.052, 20, 0)
        add_quad_cyl_y(-side_sign * 0.050, side_sign * 0.018, 0.148, 24, 1)

        for k in range(5):
            theta = 2.0 * math.pi * k / 5.0
            ct, st = math.cos(theta), math.sin(theta)
            nx, nz = -st, ct
            r_in, r_out = 0.044, rf - 0.015
            w_in, w_out = 0.019, 0.013
            y_hi, y_lo = side_sign * 0.077, side_sign * 0.052
            y_oh, y_ol = side_sign * 0.073, side_sign * 0.048
            p0 = Vector((r_in * ct - w_in * nx, y_lo, r_in * st - w_in * nz))
            p1 = Vector((r_in * ct + w_in * nx, y_lo, r_in * st + w_in * nz))
            p2 = Vector((r_in * ct + w_in * nx, y_hi, r_in * st + w_in * nz))
            p3 = Vector((r_in * ct - w_in * nx, y_hi, r_in * st - w_in * nz))
            q0 = Vector((r_out * ct - w_out * nx, y_ol, r_out * st - w_out * nz))
            q1 = Vector((r_out * ct + w_out * nx, y_ol, r_out * st + w_out * nz))
            q2 = Vector((r_out * ct + w_out * nx, y_oh, r_out * st + w_out * nz))
            q3 = Vector((r_out * ct - w_out * nx, y_oh, r_out * st - w_out * nz))
            vs = [bm.verts.new(p) for p in (p0, p1, p2, p3, q0, q1, q2, q3)]
            for quad in [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]:
                f = bm.faces.new(tuple(vs[i] for i in quad))
                f.material_index = 0

        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        rim_mesh = bpy.data.meshes.new(f"{wname}_Rim_Mesh")
        bm.to_mesh(rim_mesh)
        bm.free()
        rim_mesh.materials.append(mats["rim"])
        rim_mesh.materials.append(mats["dark"])
        rim_obj = bpy.data.objects.new(f"{wname}_Rim", rim_mesh)
        _link_obj(rim_obj, cols_dict["WHEELS"], parent=piv)

    return pivots


def _calibrate_body_and_mirrors(body_obj: bpy.types.Object, mirrors_obj: bpy.types.Object) -> None:
    """Apply targeted boundary-profile vertex calibration so evaluated Subsurf bounds hit exact targets."""
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()

    def eval_bounds(obj: bpy.types.Object) -> tuple[Vector, Vector]:
        eo = obj.evaluated_get(depsgraph)
        m = eo.to_mesh()
        xs = [v.co.x for v in m.vertices]
        ys = [v.co.y for v in m.vertices]
        zs = [v.co.z for v in m.vertices]
        eo.to_mesh_clear()
        return Vector((min(xs), min(ys), min(zs))), Vector((max(xs), max(ys), max(zs)))

    for _ in range(4):
        bmin, bmax = eval_bounds(body_obj)
        dx_front = X_FRONT_MAX - bmax.x
        dx_rear = X_REAR_MIN - bmin.x
        dy_body = (TARGET_WIDTH_BODY * 0.5) - bmax.y
        dz_roof = TARGET_HEIGHT_ROOF - bmax.z
        dz_clear = TARGET_CLEARANCE - bmin.z

        for v in body_obj.data.vertices:
            if v.co.x > 2.02:
                v.co.x += dx_front
            if v.co.x < -1.91:
                v.co.x += dx_rear
            if v.co.y > 0.855:
                v.co.y += dy_body
            if v.co.z > 1.455:
                v.co.z += dz_roof
            if v.co.z < 0.165:
                v.co.z += dz_clear

        body_obj.data.update()
        bpy.context.view_layer.update()
        depsgraph = bpy.context.evaluated_depsgraph_get()

    for _ in range(4):
        _, mmax = eval_bounds(mirrors_obj)
        dy_mir = (TARGET_WIDTH_MIRRORS * 0.5) - mmax.y
        for v in mirrors_obj.data.vertices:
            if v.co.y > 0.92:
                v.co.y += dy_mir
        mirrors_obj.data.update()
        bpy.context.view_layer.update()
        depsgraph = bpy.context.evaluated_depsgraph_get()


def _make_strut_mesh(
    name: str,
    segments: list[tuple[Vector, Vector]],
    col: bpy.types.Collection,
    mat: bpy.types.Material,
    radius: float = 0.004,
) -> bpy.types.Object:
    bm = bmesh.new()
    for p0, p1 in segments:
        d = p1 - p0
        length = d.length
        if length < 1e-6:
            continue
        dir_v = d / length
        up = Vector((0, 0, 1)) if abs(dir_v.z) < 0.9 else Vector((1, 0, 0))
        u = dir_v.cross(up).normalized() * radius
        v = dir_v.cross(u).normalized() * radius
        ring0 = [bm.verts.new(p0 + s1 * u + s2 * v) for s1, s2 in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        ring1 = [bm.verts.new(p1 + s1 * u + s2 * v) for s1, s2 in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        for i in range(4):
            inext = (i + 1) % 4
            bm.faces.new((ring0[i], ring1[i], ring1[inext], ring0[inext]))
        bm.faces.new(tuple(reversed(ring0)))
        bm.faces.new(tuple(ring1))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    _link_obj(obj, col)
    return obj


def _make_wire_box(
    name: str,
    xmin: float,
    xmax: float,
    ymin: float,
    ymax: float,
    zmin: float,
    zmax: float,
    col: bpy.types.Collection,
    mat: bpy.types.Material,
    thickness: float = 0.004,
) -> bpy.types.Object:
    corners = [
        Vector((xmin, ymin, zmin)), Vector((xmax, ymin, zmin)),
        Vector((xmax, ymax, zmin)), Vector((xmin, ymax, zmin)),
        Vector((xmin, ymin, zmax)), Vector((xmax, ymin, zmax)),
        Vector((xmax, ymax, zmax)), Vector((xmin, ymax, zmax)),
    ]
    edges = [(0,1),(1,2),(2,3),(3,0), (4,5),(5,6),(6,7),(7,4), (0,4),(1,5),(2,6),(3,7)]
    return _make_strut_mesh(name, [(corners[a], corners[b]) for a, b in edges], col, mat, thickness)


def _build_references(cols_dict: dict[str, bpy.types.Collection], mats: dict[str, bpy.types.Material]) -> None:
    col = cols_dict["REFERENCES"]
    hb = TARGET_WIDTH_BODY * 0.5
    hm = TARGET_WIDTH_MIRRORS * 0.5

    _make_wire_box("Ref_Envelope_Body", X_REAR_MIN, X_FRONT_MAX, -hb, hb, 0.0, TARGET_HEIGHT_ROOF, col, mats["ref_envelope"], 0.004)
    _make_wire_box("Ref_Envelope_Mirrors", 0.56, 0.80, -hm, hm, 0.94, 1.11, col, mats["ref_envelope"], 0.0035)

    _make_strut_mesh("Ref_Clearance_Z0153", [
        (Vector((X_REAR_MIN, -hb, TARGET_CLEARANCE)), Vector((X_FRONT_MAX, -hb, TARGET_CLEARANCE))),
        (Vector((X_FRONT_MAX, -hb, TARGET_CLEARANCE)), Vector((X_FRONT_MAX, hb, TARGET_CLEARANCE))),
        (Vector((X_FRONT_MAX, hb, TARGET_CLEARANCE)), Vector((X_REAR_MIN, hb, TARGET_CLEARANCE))),
        (Vector((X_REAR_MIN, hb, TARGET_CLEARANCE)), Vector((X_REAR_MIN, -hb, TARGET_CLEARANCE))),
    ], col, mats["ref_datum"], 0.0035)

    _make_strut_mesh("Ref_Axles_And_Tracks", [
        (Vector((AXLE_FRONT_X, -1.15, 0.004)), Vector((AXLE_FRONT_X, 1.15, 0.004))),
        (Vector((AXLE_FRONT_X, -1.15, TARGET_TIRE_RADIUS)), Vector((AXLE_FRONT_X, 1.15, TARGET_TIRE_RADIUS))),
        (Vector((AXLE_REAR_X, -1.15, 0.004)), Vector((AXLE_REAR_X, 1.15, 0.004))),
        (Vector((AXLE_REAR_X, -1.15, TARGET_TIRE_RADIUS)), Vector((AXLE_REAR_X, 1.15, TARGET_TIRE_RADIUS))),
        (Vector((0.0, -1.15, 0.004)), Vector((0.0, 1.15, 0.004))),
        (Vector((-2.15, 0.0, 0.004)), Vector((2.25, 0.0, 0.004))),
        (Vector((AXLE_FRONT_X - 0.45, +TARGET_TRACK_FRONT * 0.5, 0.004)), Vector((AXLE_FRONT_X + 0.45, +TARGET_TRACK_FRONT * 0.5, 0.004))),
        (Vector((AXLE_FRONT_X - 0.45, -TARGET_TRACK_FRONT * 0.5, 0.004)), Vector((AXLE_FRONT_X + 0.45, -TARGET_TRACK_FRONT * 0.5, 0.004))),
        (Vector((AXLE_REAR_X - 0.45, +TARGET_TRACK_REAR * 0.5, 0.004)), Vector((AXLE_REAR_X + 0.45, +TARGET_TRACK_REAR * 0.5, 0.004))),
        (Vector((AXLE_REAR_X - 0.45, -TARGET_TRACK_REAR * 0.5, 0.004)), Vector((AXLE_REAR_X + 0.45, -TARGET_TRACK_REAR * 0.5, 0.004))),
    ], col, mats["ref_axis"], 0.004)

    for wname, (wx, wy, wz) in WHEEL_SPECS.items():
        segs = []
        n = 48
        y_off = wy + (0.115 if wy > 0 else -0.115)
        for i in range(n):
            a0 = 2 * math.pi * i / n
            a1 = 2 * math.pi * (i + 1) / n
            p0 = Vector((wx + TARGET_TIRE_RADIUS * math.cos(a0), y_off, wz + TARGET_TIRE_RADIUS * math.sin(a0)))
            p1 = Vector((wx + TARGET_TIRE_RADIUS * math.cos(a1), y_off, wz + TARGET_TIRE_RADIUS * math.sin(a1)))
            segs.append((p0, p1))
        segs.append((Vector((wx - 0.08, y_off, wz)), Vector((wx + 0.08, y_off, wz))))
        segs.append((Vector((wx, y_off, wz - 0.08)), Vector((wx, y_off, wz + 0.08))))
        _make_strut_mesh(f"Ref_Target_{wname}", segs, col, mats["ref_datum"], 0.003)

    # Calibrated Side Orthographic Reference Silhouette (from VW Fig. 211 / Fig. 3 measurements)
    side_pts = [
        (2.100, 0.520), (2.060, 0.715), (1.900, 0.750), (1.650, 0.805), (1.283, 0.880), (0.910, 0.955),
        (0.580, 1.225), (0.270, 1.438), (-0.100, 1.466), (-0.480, 1.471), (-0.980, 1.456), (-1.240, 1.442),
        (-1.430, 1.422), (-1.600, 1.250), (-1.765, 1.052), (-1.840, 0.995), (-1.895, 0.880), (-1.915, 0.650),
        (-1.958, 0.590), (-1.974, 0.500), (-1.925, 0.335), (-1.855, 0.225), (-1.660, 0.200),
        (-0.900, 0.195), (0.900, 0.195), (1.660, 0.200), (1.965, 0.220), (2.085, 0.390), (2.100, 0.520),
    ]
    side_segs = [(Vector((side_pts[i][0], +1.05, side_pts[i][1])), Vector((side_pts[i + 1][0], +1.05, side_pts[i + 1][1]))) for i in range(len(side_pts) - 1)]
    _make_strut_mesh("Ref_Silhouette_Side_Calibrated", side_segs, col, mats["ref_datum"], 0.004)


def _create_camera(
    name: str,
    location: tuple[float, float, float],
    target: tuple[float, float, float],
    col: bpy.types.Collection,
    ortho: bool = False,
    ortho_scale: float = 4.6,
    lens: float = 50.0,
) -> bpy.types.Object:
    cam_data = bpy.data.cameras.new(f"{name}_Data")
    if ortho:
        cam_data.type = "ORTHO"
        cam_data.ortho_scale = ortho_scale
    else:
        cam_data.type = "PERSP"
        cam_data.lens = lens
    cam_data.clip_start = 0.05
    cam_data.clip_end = 100.0
    cam_obj = bpy.data.objects.new(name, cam_data)
    cam_obj.location = Vector(location)
    direction = Vector(target) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    _link_obj(cam_obj, col)
    return cam_obj


def _build_studio(scene: bpy.types.Scene, cols_dict: dict[str, bpy.types.Collection], mats: dict[str, bpy.types.Material]) -> dict[str, bpy.types.Object]:
    col = cols_dict["STUDIO"]

    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= 80.0
        v.co.y *= 80.0
        v.co.z = v.co.z * 0.10 - 0.05
    mesh = bpy.data.meshes.new("Ground_Platform_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mats["floor"])
    ground = bpy.data.objects.new("Ground_Platform", mesh)
    _link_obj(ground, col)

    def add_area(lname: str, loc: tuple[float, float, float], target: tuple[float, float, float], energy: float, size: float, size_y: float | None = None):
        ld = bpy.data.lights.new(f"{lname}_Data", type="AREA")
        ld.energy = energy
        ld.color = (1.0, 0.995, 0.99)
        if size_y is not None:
            ld.shape = "RECTANGLE"
            ld.size = size
            ld.size_y = size_y
        else:
            ld.size = size
        lo = bpy.data.objects.new(lname, ld)
        lo.location = Vector(loc)
        lo.rotation_euler = (Vector(target) - lo.location).to_track_quat("-Z", "Y").to_euler()
        _link_obj(lo, col)

    center = (0.06, 0.0, 0.72)
    add_area("Studio_Key_Area", (5.5, -5.2, 4.8), center, energy=650.0, size=5.0)
    add_area("Studio_Fill_Area", (-4.8, 5.5, 4.2), center, energy=420.0, size=6.0)
    add_area("Studio_Overhead_Soft", (0.0, 0.0, 5.5), (0.0, 0.0, 0.7), energy=500.0, size=6.5, size_y=3.2)
    add_area("Studio_Rim_Area", (-5.5, -4.5, 3.4), center, energy=360.0, size=4.5)

    cx = 0.063
    cz = 0.735
    cams = {
        "Camera_Front_Ortho": _create_camera("Camera_Front_Ortho", (10.0, 0.0, cz), (cx, 0.0, cz), col, ortho=True, ortho_scale=2.55),
        "Camera_Rear_Ortho": _create_camera("Camera_Rear_Ortho", (-10.0, 0.0, cz), (cx, 0.0, cz), col, ortho=True, ortho_scale=2.55),
        "Camera_Side_Left_Ortho": _create_camera("Camera_Side_Left_Ortho", (cx, 10.0, cz), (cx, 0.0, cz), col, ortho=True, ortho_scale=4.65),
        "Camera_Side_Right_Ortho": _create_camera("Camera_Side_Right_Ortho", (cx, -10.0, cz), (cx, 0.0, cz), col, ortho=True, ortho_scale=4.65),
        "Camera_Top_Ortho": _create_camera("Camera_Top_Ortho", (cx, 0.0, 10.0), (cx, 0.0, cz), col, ortho=True, ortho_scale=4.65),
        "Camera_Front_3Q": _create_camera("Camera_Front_3Q", (5.2, -3.7, 1.95), (cx + 0.15, 0.0, 0.68), col, ortho=False, lens=50.0),
        "Camera_Rear_3Q": _create_camera("Camera_Rear_3Q", (-4.9, 3.6, 1.90), (cx - 0.10, 0.0, 0.68), col, ortho=False, lens=50.0),
        "Camera_Pivots_Guides": _create_camera("Camera_Pivots_Guides", (4.8, -4.1, 2.35), (cx, 0.0, 0.65), col, ortho=False, lens=45.0),
    }
    scene.camera = cams["Camera_Front_3Q"]
    return cams


def _build_body_bvh(body_obj: bpy.types.Object):
    from mathutils.bvhtree import BVHTree
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    eo = body_obj.evaluated_get(deps)
    bm = bmesh.new()
    m = eo.to_mesh()
    bm.from_mesh(m)
    eo.to_mesh_clear()
    bvh = BVHTree.FromBMesh(bm)
    bm.free()
    return bvh


def build_all(save_blend_path: Path | None = None) -> dict[str, Any]:
    scene = _get_or_create_scene(SCENE_NAME)
    _clear_scene_contents(scene)
    cols_dict = _setup_collections(scene)
    _configure_units_and_world(scene)
    mats = _create_materials()

    root = bpy.data.objects.new("Vehicle_Root", None)
    root.empty_display_type = "PLAIN_AXES"
    root.empty_display_size = 0.55
    root.location = Vector((0.0, 0.0, 0.0))
    root.rotation_mode = "XYZ"
    root.rotation_euler = (0.0, 0.0, 0.0)
    root.scale = (1.0, 1.0, 1.0)
    _link_obj(root, cols_dict["BODY"])

    body_obj = _build_vehicle_body(cols_dict, mats, root)
    trim_objs = _build_lights_and_trim(cols_dict, mats, root)
    _calibrate_body_and_mirrors(body_obj, trim_objs["Blockout_Side_Mirrors"])

    # Conform glazing & B-pillar directly to final calibrated Vehicle_Body surface
    bpy.data.objects.remove(trim_objs["Blockout_B_Pillar_Trim"], do_unlink=True)
    bvh_final = _build_body_bvh(body_obj)
    _build_glazing_parts(cols_dict, mats, root, body_obj, bvh_final)

    def build_bpillar_final(bm: bmesh.types.BMesh):
        rows = []
        for t in (0.0, 0.33, 0.67, 1.0):
            x_f = -0.095 - 0.015 * t
            x_r = -0.215 - 0.015 * t
            z = 0.990 + t * (1.386 - 0.990)
            y_base = 0.77 - 0.17 * t
            loc_f, nrm_f, _, _ = bvh_final.find_nearest(Vector((x_f, y_base, z)))
            loc_r, nrm_r, _, _ = bvh_final.find_nearest(Vector((x_r, y_base, z)))
            pf_out = loc_f + nrm_f * 0.008
            pr_out = loc_r + nrm_r * 0.008
            pf_in = loc_f - nrm_f * 0.015
            pr_in = loc_r - nrm_r * 0.015
            rows.append([tuple(pf_out), tuple(pr_out), tuple(pr_in), tuple(pf_in)])
        _add_lofted_prism(bm, rows, cap_start=True, cap_end=True)

    _make_part("Blockout_B_Pillar_Trim", cols_dict["TRIM"], mats["dark"], root, build_bpillar_final, subsurf_levels=0)
    _build_wheels(cols_dict, mats, root)
    _build_references(cols_dict, mats)
    _build_studio(scene, cols_dict, mats)

    cols_dict["REFERENCES"].hide_render = True
    cols_dict["REFERENCES"].hide_viewport = False

    bpy.context.view_layer.update()
    if save_blend_path is not None:
        save_blend_path.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(save_blend_path))

    return {"scene": scene.name, "objects": len(scene.objects)}


if __name__ == "__main__":
    out_blend = Path(__file__).resolve().parent.parent / "vehicle.blend"
    res = build_all(out_blend)
    print("Built Polo Highline 2025 blockout:", res, "-> saved to", out_blend)
