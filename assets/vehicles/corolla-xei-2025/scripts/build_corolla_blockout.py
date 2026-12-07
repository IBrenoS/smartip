"""SmartTrip VE-06-COR-B: Toyota Corolla XEi 2.0 Flex MY2025 (Brasil) — Body & Surface Builder.

Synchronized generator script producing assets/vehicles/corolla-xei-2025/vehicle.blend
inside both headless background Blender and live interactive Blender MCP sessions.
"""

from __future__ import annotations

import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from corolla_surface_math import (  # noqa: E402
    BODY_WIDTH_M,
    COLLECTIONS,
    FRONT_AXLE_X,
    FRONT_TRACK_HALF,
    GROUND_CLEARANCE_M,
    HEIGHT_M,
    REAR_AXLE_X,
    REAR_TRACK_HALF,
    R_REAR_DOOR_ARC,
    TIRE_RADIUS_M,
    WHEEL_ARCH_R,
    X_FRONT_MAX,
    X_REAR_MIN,
    _ROOF_CENTER_CTRL,
    _ROOF_RAIL_Y_CTRL,
    _ROOF_RAIL_Z_CTRL,
    apply_crease_pairs,
    bridge_loops,
    build_hemmed_panel_from_pos_grid,
    clamp,
    eval_hood_surface,
    eval_pw_linear,
    eval_side_flank,
    grid_to_faces,
    lerp,
    smootherstep,
    smoothstep,
    y_beltline,
    y_hood_edge,
    z_beltline,
    z_hood_center,
    z_rocker_bottom,
)
from corolla_surface_parts import (  # noqa: E402
    build_fixed_brake_calipers,
    build_front_grilles,
    build_glazing,
    build_interior,
    build_lights,
    build_mirrors_and_handles,
    build_rear_identity_and_badges,
    build_rim_mesh,
    build_tire_mesh,
    build_window_trim_and_cowl,
)

ASSET_DIR = SCRIPT_DIR.parent
BLEND_PATH = ASSET_DIR / "vehicle.blend"
SCENE_NAME = "Corolla_XEi_2025"

WHEEL_SPECS = [
    ("Wheel_FL", FRONT_AXLE_X, +FRONT_TRACK_HALF, TIRE_RADIUS_M, +1.0),
    ("Wheel_FR", FRONT_AXLE_X, -FRONT_TRACK_HALF, TIRE_RADIUS_M, -1.0),
    ("Wheel_RL", REAR_AXLE_X,  +REAR_TRACK_HALF,  TIRE_RADIUS_M, +1.0),
    ("Wheel_RR", REAR_AXLE_X,  -REAR_TRACK_HALF,  TIRE_RADIUS_M, -1.0),
]


def reset_clean_scene() -> bpy.types.Scene:
    """Clears scene objects, collections, and datablocks safely without resetting add-ons/MCP."""
    scene = bpy.context.scene
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for col in list(scene.collection.children):
        scene.collection.children.unlink(col)
    for col in list(bpy.data.collections):
        if col != scene.collection and col.users == 0:
            bpy.data.collections.remove(col)
    for store in (
        bpy.data.meshes,
        bpy.data.curves,
        bpy.data.materials,
        bpy.data.lights,
        bpy.data.cameras,
        bpy.data.worlds,
        bpy.data.images,
    ):
        for item in list(store):
            if item.users == 0:
                store.remove(item)
    scene.name = SCENE_NAME
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    scene.unit_settings.length_unit = "METERS"
    return scene


def setup_collections(scene: bpy.types.Scene) -> dict[str, bpy.types.Collection]:
    cols: dict[str, bpy.types.Collection] = {}
    for name in COLLECTIONS:
        c = bpy.data.collections.new(name)
        scene.collection.children.link(c)
        cols[name] = c
    return cols


def link_obj(obj: bpy.types.Object, col: bpy.types.Collection, parent: bpy.types.Object | None) -> bpy.types.Object:
    col.objects.link(obj)
    if parent is not None:
        obj.parent = parent
        obj.matrix_parent_inverse = Matrix.Identity(4)
    obj.rotation_mode = "QUATERNION"
    return obj


def create_empty(
    name: str,
    location: tuple[float, float, float],
    col: bpy.types.Collection,
    parent: bpy.types.Object | None = None,
    display_type: str = "PLAIN_AXES",
    display_size: float = 0.22,
) -> bpy.types.Object:
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_type = display_type
    obj.empty_display_size = display_size
    obj.location = Vector(location)
    obj.scale = Vector((1.0, 1.0, 1.0))
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
    return link_obj(obj, col, parent)


def _make_pbr_mat(
    name: str,
    rgba: tuple[float, float, float, float],
    metallic: float = 0.0,
    roughness: float = 0.5,
    coat_weight: float = 0.0,
    coat_roughness: float = 0.05,
    specular_ior: float = 0.50,
    emission_rgba: tuple[float, float, float, float] | None = None,
    emission_strength: float = 0.0,
    alpha: float = 1.0,
    transmission: float = 0.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    if mat.node_tree is None:
        mat.use_nodes = True
    mat.diffuse_color = rgba
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = specular_ior
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat_weight
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = coat_roughness
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    if alpha < 0.99:
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
        if hasattr(mat, "surface_render_method"):
            mat.surface_render_method = "BLENDED"
        if hasattr(mat, "use_raytrace_refraction"):
            mat.use_raytrace_refraction = False
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    if emission_rgba is not None and emission_strength > 0.0:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = emission_rgba
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def create_materials() -> dict[str, bpy.types.Material]:
    """Creates 15 distinct vehicle PBR materials (strictly <= 15 VE-03 limit)."""
    trim_matte = _make_pbr_mat(
        "MAT_Trim_Matte_Black",
        (0.024, 0.026, 0.029, 1.0),
        metallic=0.0,
        roughness=0.72,
        specular_ior=0.32,
    )
    return {
        "body": _make_pbr_mat(
            "MAT_Paint_Prata_Supernova",
            (0.56, 0.585, 0.615, 1.0),  # Toyota Prata Supernova (1E7)
            metallic=0.88,
            roughness=0.21,
            coat_weight=1.0,
            coat_roughness=0.04,
            specular_ior=0.52,
        ),
        "black_piano": _make_pbr_mat(
            "MAT_Trim_Black_Piano",
            (0.014, 0.015, 0.018, 1.0),
            metallic=0.04,
            roughness=0.10,
            coat_weight=0.85,
            coat_roughness=0.04,
        ),
        "trim_matte": trim_matte,
        "shutline": trim_matte,
        "chrome": _make_pbr_mat(
            "MAT_Trim_Chrome",
            (0.84, 0.85, 0.87, 1.0),
            metallic=1.0,
            roughness=0.08,
        ),
        "satin_metal": _make_pbr_mat(
            "MAT_Trim_Satin_Metal",
            (0.54, 0.56, 0.60, 1.0),
            metallic=0.86,
            roughness=0.24,
        ),
        "glass": _make_pbr_mat(
            "MAT_Glass_Automotive",
            (0.014, 0.022, 0.028, 1.0),  # deep tinted safety glass, zero metallic mirror look, noise-free EEVEE
            metallic=0.0,
            roughness=0.06,
            specular_ior=0.34,
            coat_weight=0.08,
            coat_roughness=0.04,
            alpha=0.72,
            transmission=0.0,
        ),
        "glass_lens": _make_pbr_mat(
            "MAT_Glass_Headlight_Lens",
            (0.90, 0.93, 0.97, 1.0),
            metallic=0.0,
            roughness=0.04,
            coat_weight=0.45,
            coat_roughness=0.03,
            specular_ior=0.52,
            alpha=0.14,
            transmission=0.0,
        ),
        "hl_optic": _make_pbr_mat(
            "MAT_Headlight_Clear_Optic",
            (0.92, 0.94, 0.98, 1.0),
            metallic=0.15,
            roughness=0.06,
            emission_rgba=(0.95, 0.97, 1.0, 1.0),
            emission_strength=1.5,
        ),
        "amber": _make_pbr_mat(
            "MAT_Optic_Amber_Signal",
            (0.88, 0.42, 0.03, 1.0),
            metallic=0.25,
            roughness=0.14,
            emission_rgba=(0.95, 0.45, 0.05, 1.0),
            emission_strength=0.35,
        ),
        "taillight_red": _make_pbr_mat(
            "MAT_Taillight_Red_LED",
            (0.46, 0.015, 0.018, 1.0),
            metallic=0.08,
            roughness=0.08,
            coat_weight=0.75,
            coat_roughness=0.04,
            emission_rgba=(0.75, 0.02, 0.02, 1.0),
            emission_strength=0.65,
        ),
        "tire": _make_pbr_mat(
            "MAT_Tire_Rubber",
            (0.036, 0.038, 0.042, 1.0),
            metallic=0.0,
            roughness=0.84,
            specular_ior=0.28,
        ),
        "rim": _make_pbr_mat(
            "MAT_Rim_Silver_Alloy",
            (0.72, 0.74, 0.77, 1.0),
            metallic=0.92,
            roughness=0.18,
            coat_weight=0.30,
            coat_roughness=0.10,
        ),
        "interior": _make_pbr_mat(
            "MAT_Interior_Charcoal",
            (0.045, 0.048, 0.052, 1.0),
            metallic=0.0,
            roughness=0.86,
            specular_ior=0.25,
        ),
        "plate_white": _make_pbr_mat(
            "MAT_Plate_Card_White",
            (0.76, 0.77, 0.79, 1.0),
            metallic=0.05,
            roughness=0.45,
        ),
        "plate_blue": _make_pbr_mat(
            "MAT_Plate_Blue_Stripe",
            (0.025, 0.115, 0.380, 1.0),
            metallic=0.0,
            roughness=0.42,
        ),
        "guide_cage": _make_pbr_mat("MAT_Guide_Cage", (0.08, 0.55, 0.82, 1.0), roughness=0.40),
        "guide_axle": _make_pbr_mat("MAT_Guide_Axle", (0.88, 0.40, 0.08, 1.0), roughness=0.40),
    }


def finish_object(
    bm: bmesh.types.BMesh,
    name: str,
    col: bpy.types.Collection,
    parent: bpy.types.Object | None,
    materials: list[bpy.types.Material],
    subsurf: int = 1,
    mirror: bool = True,
    smooth: bool = True,
) -> bpy.types.Object:
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.normal_update()
    if len(bm.faces) > 0:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = smooth
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for m in materials:
        mesh.materials.append(m)
    obj = bpy.data.objects.new(name, mesh)
    link_obj(obj, col, parent)
    if mirror:
        m = obj.modifiers.new("Mirror_Y", "MIRROR")
        m.use_axis = (False, True, False)
        m.use_clip = True
        m.merge_threshold = 0.0005
    if subsurf > 0:
        s = obj.modifiers.new("Subsurf", "SUBSURF")
        s.levels = subsurf
        s.render_levels = subsurf
        s.boundary_smooth = "PRESERVE_CORNERS"
    return obj


def _grid_normals(pos_grid: list[list[Vector]], center_ref: Vector) -> list[list[Vector]]:
    m = len(pos_grid)
    n = len(pos_grid[0])
    norms = [[Vector((0.0, 1.0, 0.0)) for _ in range(n)] for _ in range(m)]
    for i in range(m):
        i0, i1 = max(0, i - 1), min(m - 1, i + 1)
        for j in range(n):
            j0, j1 = max(0, j - 1), min(n - 1, j + 1)
            du = pos_grid[i1][j] - pos_grid[i0][j]
            dv = pos_grid[i][j1] - pos_grid[i][j0]
            nrm = du.cross(dv)
            if nrm.length < 1e-9:
                nrm = pos_grid[i][j] - center_ref
            nrm.normalize()
            if nrm.dot(pos_grid[i][j] - center_ref) < 0.0:
                nrm = -nrm
            norms[i][j] = nrm
    return norms


def _side_inset(x: float, t_v: float, inset_y: float = 0.022) -> Vector:
    p = eval_side_flank(x, t_v)
    p.y -= inset_y
    return p


def _rear_door_cut_x(z: float) -> float:
    """Exact curved Corolla rear door aft shutline X(z) concentric with rear wheel arch."""
    dz = z - TIRE_RADIUS_M
    x_arc = REAR_AXLE_X + math.sqrt(max(0.01, R_REAR_DOOR_ARC * R_REAR_DOOR_ARC - dz * dz))
    t_top = clamp((z - 0.645) / (0.985 - 0.645), 0.0, 1.0)
    x_slope = lerp(-1.067, -1.036, smoothstep(t_top))
    if z <= 0.610:
        return x_arc
    if z >= 0.680:
        return x_slope
    return lerp(x_arc, x_slope, smoothstep((z - 0.610) / 0.070))


# ---------------------------------------------------------------------------
# 1. WATERTIGHT UNIBODY CORE (Zero Poke-Through via Shared Parametric Skin!)
# ---------------------------------------------------------------------------
def build_vehicle_body(
    col_body: bpy.types.Collection,
    root: bpy.types.Object,
    mats: dict[str, bpy.types.Material],
) -> bpy.types.Object:
    bm = bmesh.new()
    hard_pairs = []
    soft_pairs = []

    def add_crease(loop, hard=True):
        tgt = hard_pairs if hard else soft_pairs
        for a, b in zip(loop, loop[1:]):
            tgt.append((a, b))

    def arch_pt(cx, cz, rad, deg):
        a = math.radians(deg)
        return cx + rad * math.cos(a), cz + rad * math.sin(a)

    # A. Wheel Arches & Tubs (16 segments matching surround cleanly)
    front_degs = [198.0 - k * (212.0 / 16.0) for k in range(17)]
    rear_degs = [194.0 - k * (210.0 / 16.0) for k in range(17)]

    f_arch_out, f_arch_flange, f_arch_tub = [], [], []
    for deg in front_degs:
        ax, az = arch_pt(FRONT_AXLE_X, TIRE_RADIUS_M, WHEEL_ARCH_R, deg)
        az_c = max(az, 0.160) if deg > 180.0 else (max(az, 0.172) if deg < 0.0 else az)
        w = max(0.0, math.sin(math.radians(clamp(deg, 0.0, 180.0))))
        ay_in = 0.858 - 0.022 * (1.0 - w)  # strictly -25 mm inset inside Panel_Fenders_Front!
        f_arch_out.append(bm.verts.new((ax, ay_in, az_c)))
        f_arch_flange.append(bm.verts.new((ax, ay_in - 0.024, max(0.154, az_c - 0.008))))
        tx, tz = arch_pt(FRONT_AXLE_X, TIRE_RADIUS_M, WHEEL_ARCH_R - 0.024, deg)
        f_arch_tub.append(bm.verts.new((tx, 0.515, max(0.155, tz))))

    r_arch_out, r_arch_flange, r_arch_tub = [], [], []
    for k_r, deg in enumerate(rear_degs):
        ax, az = arch_pt(REAR_AXLE_X, TIRE_RADIUS_M, WHEEL_ARCH_R, deg)
        az_c = max(az, 0.206) if deg > 180.0 else (max(az, 0.158) if deg < 0.0 else az)
        w = max(0.0, math.sin(math.radians(clamp(deg, 0.0, 180.0))))
        # Exposed rear quarter wheel arch continuously from bumper corner (k_r=3, 155 deg) ALL THE WAY around front arch to rocker (k_r=15)!
        y_peak = 0.890 if (3 <= k_r <= 15) else 0.835
        ay = y_peak - 0.018 * (1.0 - w)
        r_arch_out.append(bm.verts.new((ax, ay, az_c)))
        r_arch_flange.append(bm.verts.new((ax, ay - 0.024, max(0.152, az_c - 0.008))))
        tx, tz = arch_pt(REAR_AXLE_X, TIRE_RADIUS_M, WHEEL_ARCH_R - 0.024, deg)
        r_arch_tub.append(bm.verts.new((tx, 0.515, max(0.155, tz))))

    add_crease(r_arch_out, hard=False)
    bridge_loops(bm, f_arch_out, f_arch_flange, mat_index=1)
    bridge_loops(bm, f_arch_flange, f_arch_tub, mat_index=1)
    bridge_loops(bm, r_arch_out, r_arch_flange, mat_index=1)
    bridge_loops(bm, r_arch_flange, r_arch_tub, mat_index=1)

    f_hub = bm.verts.new((FRONT_AXLE_X, 0.515, GROUND_CLEARANCE_M))
    r_hub = bm.verts.new((REAR_AXLE_X, 0.515, GROUND_CLEARANCE_M))
    for i in range(len(f_arch_tub) - 1):
        bm.faces.new([f_arch_tub[i], f_arch_tub[i + 1], f_hub]).material_index = 1
        bm.faces.new([r_arch_tub[i], r_arch_tub[i + 1], r_hub]).material_index = 1

    def interp_ring(anchors):
        pts = [None] * 17
        for idx, pt in anchors:
            pts[idx] = pt
        for (i0, p0), (i1, p1) in zip(anchors, anchors[1:]):
            for k in range(i0 + 1, i1):
                t = (k - i0) / (i1 - i0)
                pts[k] = (lerp(p0[0], p1[0], t), lerp(p0[1], p1[1], t), lerp(p0[2], p1[2], t))
        return [bm.verts.new(p) for p in pts]

    # Front surround: rocker corner (0) exposed in body paint, indices 1..16 inset inside Panel_Fenders_Front & Panel_Bumper_Front
    f_surr = interp_ring([
        (0,  (0.915, 0.848, 0.154)),
        (1,  (0.880, 0.835, 0.272)),
        (2,  (0.840, 0.822, 0.305)),
        (4,  (0.790, 0.848, 0.550)),
        (6,  (0.855, 0.828, 0.855)),
        (8,  (1.350, 0.822, 0.838)),
        (10, (1.680, 0.772, 0.766)),
        (11, (1.768, 0.752, 0.728)),
        (12, (1.856, 0.738, 0.696)),
        (13, (1.945, 0.735, 0.662)),
        (15, (2.015, 0.768, 0.445)),
        (16, (1.910, 0.775, 0.176)),
    ])
    # Rear surround:
    #   0..2 recessed -28 mm inside Panel_Bumper_Rear!
    #   3..16 EXPOSED Prata Supernova Rear Quarter + curved rear-arch bridge strip cleanly up to R_REAR_DOOR_ARC!
    def _rear_arch_surr_pt(z_v: float) -> Vector:
        p = eval_side_flank(_rear_door_cut_x(z_v) - 0.001, clamp((z_v - 0.154) / (0.985 - 0.154), 0.10, 0.99))
        return p

    q10_bot = _rear_arch_surr_pt(0.645)
    q11_arch = _rear_arch_surr_pt(0.610)
    q12_arch = _rear_arch_surr_pt(0.510)
    q13_arch = _rear_arch_surr_pt(0.410)
    q14_arch = _rear_arch_surr_pt(0.310)
    q15_arch = _rear_arch_surr_pt(0.220)
    r_surr = interp_ring([
        (0,  (-1.965, 0.765, 0.218)),
        (2,  (-2.035, 0.790, 0.455)),
        (3,  (-2.045, 0.826, 0.626)),  # exact bumper/quarter seam vertex matching r_arch_out[3] (-1.705, 0.490)!
        (4,  (-2.042, 0.826, 0.775)),
        (6,  (-1.790, 0.854, 0.960)),
        (8,  (-1.350, 0.880, 0.942)),
        (10, (q10_bot.x, q10_bot.y, q10_bot.z)),
        (11, (q11_arch.x, q11_arch.y, q11_arch.z)),
        (12, (q12_arch.x, q12_arch.y, q12_arch.z)),
        (13, (q13_arch.x, q13_arch.y, q13_arch.z)),
        (14, (q14_arch.x, q14_arch.y, q14_arch.z)),
        (15, (q15_arch.x, q15_arch.y, q15_arch.z)),
        (16, (-0.955, 0.848, 0.154)),
    ])
    for k in range(16):
        m_i_f = 0 if k == 0 else 1
        bm.faces.new([f_arch_out[k], f_arch_out[k + 1], f_surr[k + 1], f_surr[k]]).material_index = m_i_f
    for k in range(16):
        # Exposed body paint along rear quarter + arch lip up to rear door seam (k in 2..15 tightens bumper corner!)
        m_i = 0 if 2 <= k <= 15 else 1
        bm.faces.new([r_surr[k], r_surr[k + 1], r_arch_out[k + 1], r_arch_out[k]]).material_index = m_i

    # B. Side Door Backing Bay (inset -24 mm via _side_inset!) + EXPOSED Rocker Skirt + Floorpan Z=0.148!
    def side_col_exact(x_sill: float, x_top: float, x_belt: float) -> list[bmesh.types.BMVert]:
        p0 = (x_sill, 0.720, GROUND_CLEARANCE_M)
        p1 = (x_sill, 0.848, 0.154)
        p_rk = eval_side_flank(x_sill, 0.148)   # EXPOSED rocker sill ridge tucked cleanly under door bottom hem!
        p2 = _side_inset(lerp(x_sill, x_top, 0.28), 0.24, inset_y=0.026)
        p3 = _side_inset(lerp(x_sill, x_top, 0.45), 0.40, inset_y=0.026)
        p4 = _side_inset(lerp(x_sill, x_top, 0.62), 0.56, inset_y=0.026)
        p5 = _side_inset(lerp(x_sill, x_top, 0.78), 0.72, inset_y=0.026)
        p6 = _side_inset(x_top, 0.86, inset_y=0.026)
        p7 = _side_inset(x_belt, 0.99, inset_y=0.024)
        p8 = Vector((x_belt, p7.y - 0.022, p7.z))
        return [
            bm.verts.new(p0),
            bm.verts.new(p1),
            bm.verts.new(p_rk),
            bm.verts.new(p2),
            bm.verts.new(p3),
            bm.verts.new(p4),
            bm.verts.new(p5),
            bm.verts.new(p6),
            bm.verts.new(p7),
            bm.verts.new(p8),
        ]

    f_belt_out = bm.verts.new(_side_inset(0.760, 0.99, inset_y=0.024))
    f_belt_in = bm.verts.new(f_belt_out.co - Vector((0.0, 0.022, 0.0)))
    f_rock_in = bm.verts.new((0.915, 0.720, GROUND_CLEARANCE_M))

    r_x_belt = _rear_door_cut_x(0.985) + 0.0020
    r_belt_out = bm.verts.new(eval_side_flank(r_x_belt, 0.99))
    r_belt_in = bm.verts.new(r_belt_out.co - Vector((0.0, 0.024, 0.0)))
    r_rock_in = bm.verts.new((-0.955, 0.720, GROUND_CLEARANCE_M))

    col_f_seam = [f_rock_in, f_surr[0], f_surr[1], f_surr[2], f_surr[3], f_surr[4], f_surr[5], f_surr[6], f_belt_out, f_belt_in]
    col_f_mid = side_col_exact(+0.34, +0.32, +0.30)
    col_b_pil = side_col_exact(-0.20, -0.22, -0.23)
    col_r_mid = side_col_exact(-0.62, -0.62, -0.64)
    col_r_pre = side_col_exact(-0.92, -1.00, -1.01)  # inset -24 mm step strictly inside rear door shutline!
    col_r_seam = [r_rock_in, r_surr[16], r_surr[15], r_surr[14], r_surr[13], r_surr[12], r_surr[11], r_surr[10], r_belt_out, r_belt_in]

    add_crease([r_surr[10], r_belt_out], hard=True)
    add_crease([r_surr[3], r_arch_out[3]], hard=True)

    side_cols = [col_f_seam, col_f_mid, col_b_pil, col_r_mid, col_r_pre, col_r_seam]
    for k in range(len(side_cols) - 1):
        for r_i in range(9):
            m_i = 0 if r_i == 1 else 1
            bm.faces.new([side_cols[k][r_i], side_cols[k+1][r_i], side_cols[k+1][r_i+1], side_cols[k][r_i+1]]).material_index = m_i

    floor_center_cols = [bm.verts.new((c[0].co.x, 0.000, GROUND_CLEARANCE_M)) for c in side_cols]
    for k in range(len(side_cols) - 1):
        bm.faces.new([floor_center_cols[k], floor_center_cols[k + 1], side_cols[k + 1][0], side_cols[k][0]]).material_index = 1

    bm.faces.new([col_f_seam[0], f_surr[0], f_arch_out[0], f_arch_flange[0]]).material_index = 1
    bm.faces.new([col_f_seam[0], f_arch_flange[0], f_arch_tub[0], f_hub]).material_index = 1
    bm.faces.new([col_r_seam[0], r_hub, r_arch_tub[-1], r_arch_flange[-1]]).material_index = 1
    bm.faces.new([col_r_seam[0], r_arch_flange[-1], r_arch_out[-1], r_surr[16]]).material_index = 1

    # C. Front Recessed Unibody Bay (sunken -24 mm in Z & Y so ZERO hood/fender shoulder poke-through!)
    f_belt_7 = bm.verts.new((1.110, 0.745, 0.875))
    f_belt_ax = bm.verts.new((FRONT_AXLE_X, 0.735, 0.845))
    f_belt_9 = bm.verts.new((1.515, 0.705, 0.818))
    f_belt_hl = bm.verts.new((1.685, 0.670, 0.790))

    f_belt_7_in = bm.verts.new((1.110, 0.710, 0.876))
    f_belt_ax_in = bm.verts.new((FRONT_AXLE_X, 0.695, 0.848))
    f_belt_9_in = bm.verts.new((1.515, 0.665, 0.822))
    f_belt_hl_in = bm.verts.new((1.685, 0.625, 0.795))

    f_belt_outer = [f_belt_out, f_belt_7, f_belt_ax, f_belt_9, f_belt_hl]
    f_belt_inner = [f_belt_in, f_belt_7_in, f_belt_ax_in, f_belt_9_in, f_belt_hl_in]
    bridge_loops(bm, [f_surr[6], f_surr[7], f_surr[8], f_surr[9], f_surr[10]], f_belt_outer, mat_index=1)
    bridge_loops(bm, f_belt_outer, f_belt_inner, mat_index=1)

    def hood_in(x, y):
        p = eval_hood_surface(x, y)
        return bm.verts.new((p.x, p.y, p.z - 0.018))

    hood_bay = [
        [hood_in(0.745, 0.0), hood_in(0.748, 0.24), hood_in(0.752, 0.48), hood_in(0.758, 0.67), f_belt_in],
        [hood_in(1.110, 0.0), hood_in(1.110, 0.23), hood_in(1.110, 0.46), hood_in(1.110, 0.65), f_belt_7_in],
        [hood_in(1.350, 0.0), hood_in(1.350, 0.22), hood_in(1.350, 0.44), hood_in(1.350, 0.63), f_belt_ax_in],
        [hood_in(1.525, 0.0), hood_in(1.522, 0.21), hood_in(1.520, 0.42), hood_in(1.518, 0.60), f_belt_9_in],
        [hood_in(1.720, 0.0), hood_in(1.715, 0.19), hood_in(1.705, 0.39), hood_in(1.695, 0.56), f_belt_hl_in],
        [hood_in(2.140, 0.0), hood_in(2.120, 0.16), hood_in(2.075, 0.33), bm.verts.new((2.005, 0.520, 0.715)), bm.verts.new((1.880, 0.650, 0.688))],
    ]
    grid_to_faces(bm, hood_bay, mat_index=1)
    hood_r0 = hood_bay[0]
    hood_r5 = hood_bay[-1]
    bm.faces.new([f_belt_hl, f_surr[10], f_surr[11], hood_r5[4]]).material_index = 1
    bm.faces.new([f_surr[11], f_surr[12], f_surr[13], hood_r5[4]]).material_index = 1
    bm.faces.new([f_belt_hl, hood_r5[4], f_belt_hl_in]).material_index = 1

    hb_in = [
        bm.verts.new((2.165, 0.000, 0.645)),
        bm.verts.new((2.140, 0.175, 0.648)),
        bm.verts.new((2.095, 0.345, 0.642)),
        bm.verts.new((2.025, 0.550, 0.648)),
        f_surr[13],
    ]
    bridge_loops(bm, hood_r5, hb_in, mat_index=1)
    bm_top_in = [
        bm.verts.new((2.170, 0.000, 0.576)),
        bm.verts.new((2.155, 0.210, 0.574)),
        bm.verts.new((2.115, 0.425, 0.570)),
        bm.verts.new((2.065, 0.620, 0.568)),
        f_surr[14],
    ]
    bridge_loops(bm, hb_in, bm_top_in, mat_index=1)
    bm_mid_in = [
        bm.verts.new((2.085, 0.000, 0.395)),
        bm.verts.new((2.080, 0.235, 0.395)),
        bm.verts.new((2.070, 0.480, 0.395)),
        bm.verts.new((2.100, 0.650, 0.415)),
        f_surr[15],
    ]
    bridge_loops(bm, bm_top_in, bm_mid_in, mat_index=1)
    bm_bot_in = [
        bm.verts.new((2.135, 0.000, 0.228)),
        bm.verts.new((2.125, 0.265, 0.228)),
        bm.verts.new((2.095, 0.540, 0.230)),
        bm.verts.new((2.070, 0.695, 0.242)),
        bm.verts.new((1.955, 0.770, 0.305)),
    ]
    bridge_loops(bm, bm_mid_in, bm_bot_in, mat_index=1)
    chin_in = [
        bm.verts.new((2.155, 0.000, 0.176)),
        bm.verts.new((2.145, 0.265, 0.176)),
        bm.verts.new((2.110, 0.545, 0.176)),
        bm.verts.new((2.050, 0.710, 0.176)),
        f_surr[16],
    ]
    bridge_loops(bm, bm_bot_in, chin_in, mat_index=1)
    bm.faces.new([f_surr[15], f_surr[16], bm_bot_in[4]]).material_index = 1

    front_tray_back = [
        bm.verts.new((FRONT_AXLE_X, 0.000, GROUND_CLEARANCE_M)),
        bm.verts.new((FRONT_AXLE_X, 0.265, GROUND_CLEARANCE_M)),
        f_hub,
    ]
    bm.faces.new([chin_in[0], front_tray_back[0], front_tray_back[1], chin_in[1]]).material_index = 1
    bm.faces.new([chin_in[1], front_tray_back[1], front_tray_back[2], chin_in[2]]).material_index = 1
    bm.faces.new([chin_in[2], front_tray_back[2], f_arch_tub[-1], chin_in[3]]).material_index = 1
    bm.faces.new([chin_in[3], f_arch_tub[-1], f_arch_flange[-1], f_arch_out[-1]]).material_index = 1
    bm.faces.new([chin_in[3], f_arch_out[-1], chin_in[4]]).material_index = 1
    bm.faces.new([floor_center_cols[0], front_tray_back[0], front_tray_back[1], col_f_seam[0]]).material_index = 1
    bm.faces.new([col_f_seam[0], front_tray_back[1], front_tray_back[2]]).material_index = 1

    # D. Exposed Rear Quarter Shoulder + Recessed Trunk Bay & Rear Crash Tub!
    r_belt_9 = bm.verts.new(eval_side_flank(-1.200, 0.99))
    r_belt_ax = bm.verts.new(eval_side_flank(REAR_AXLE_X, 0.99))
    r_belt_7 = bm.verts.new(eval_side_flank(-1.560, 0.99))
    r_belt_cp = bm.verts.new((-1.792, 0.788, 1.035))

    r_belt_9_in = bm.verts.new((-1.200, 0.778, 0.998))
    r_belt_ax_in = bm.verts.new((REAR_AXLE_X, 0.774, 1.010))
    r_belt_7_in = bm.verts.new((-1.560, 0.742, 1.026))
    r_belt_cp_in = bm.verts.new((-1.792, 0.708, 1.036))

    r_belt_outer = [r_belt_out, r_belt_9, r_belt_ax, r_belt_7, r_belt_cp]
    r_belt_inner = [r_belt_in, r_belt_9_in, r_belt_ax_in, r_belt_7_in, r_belt_cp_in]
    bridge_loops(bm, [r_surr[10], r_surr[9], r_surr[8], r_surr[7], r_surr[6]], r_belt_outer, mat_index=0)
    bridge_loops(bm, r_belt_outer, r_belt_inner, mat_index=0)
    add_crease(r_belt_outer, hard=True)

    trunk_r0 = [
        bm.verts.new((-1.805, 0.000, 1.022)),
        bm.verts.new((-1.800, 0.255, 1.022)),
        bm.verts.new((-1.795, 0.556, 1.024)),
        r_belt_cp_in,
    ]
    trunk_r1 = [
        bm.verts.new((-2.045, 0.000, 1.014)),
        bm.verts.new((-2.040, 0.250, 1.014)),
        bm.verts.new((-2.035, 0.502, 1.016)),
        bm.verts.new((-2.015, 0.710, 1.014)),
    ]
    trunk_r2 = [
        bm.verts.new((-2.265, 0.000, 1.016)),
        bm.verts.new((-2.258, 0.235, 1.016)),
        bm.verts.new((-2.260, 0.461, 1.018)),
        bm.verts.new((-2.208, 0.692, 1.002)),
    ]
    for row_a, row_b in [(trunk_r0, trunk_r1), (trunk_r1, trunk_r2)]:
        for j in range(3):
            bm.faces.new([row_a[j], row_a[j+1], row_b[j+1], row_b[j]]).material_index = 0 if j == 2 else 1

    bm.faces.new([r_belt_cp, trunk_r0[3], trunk_r1[3], r_surr[6]]).material_index = 0
    bm.faces.new([r_surr[6], trunk_r1[3], trunk_r2[3], r_surr[5]]).material_index = 0
    bm.faces.new([r_surr[5], trunk_r2[3], r_surr[4]]).material_index = 0

    tl_top = [
        bm.verts.new((-2.266, 0.000, 0.942)),
        bm.verts.new((-2.260, 0.250, 0.942)),
        bm.verts.new((-2.258, 0.459, 0.942)),
        bm.verts.new((-2.182, 0.700, 0.935)),
    ]
    for j in range(3):
        bm.faces.new([trunk_r2[j], trunk_r2[j+1], tl_top[j+1], tl_top[j]]).material_index = 0 if j == 2 else 1
    bm.faces.new([trunk_r2[3], tl_top[3], r_surr[4]]).material_index = 0

    tl_bot = [
        bm.verts.new((-2.256, 0.000, 0.858)),
        bm.verts.new((-2.250, 0.258, 0.858)),
        bm.verts.new((-2.250, 0.461, 0.856)),
        bm.verts.new((-2.172, 0.715, 0.852)),
    ]
    for j in range(3):
        bm.faces.new([tl_top[j], tl_top[j+1], tl_bot[j+1], tl_bot[j]]).material_index = 1
    bm.faces.new([tl_top[3], tl_bot[3], r_surr[4]]).material_index = 1

    plate_bot = [
        bm.verts.new((-2.265, 0.000, 0.612)),
        bm.verts.new((-2.258, 0.215, 0.612)),
        bm.verts.new((-2.248, 0.461, 0.615)),
        bm.verts.new((-2.185, 0.736, 0.620)),
    ]
    for j in range(3):
        bm.faces.new([tl_bot[j], tl_bot[j+1], plate_bot[j+1], plate_bot[j]]).material_index = 0 if j == 2 else 1
    bm.faces.new([tl_bot[3], plate_bot[3], r_surr[3], r_surr[4]]).material_index = 0

    # Rear bumper crash backing recessed >= 35 mm safely inside Panel_Bumper_Rear!
    rb_peak = [
        bm.verts.new((-2.270, 0.000, 0.540)),
        bm.verts.new((-2.265, 0.240, 0.540)),
        bm.verts.new((-2.235, 0.505, 0.536)),
        bm.verts.new((-2.160, 0.730, 0.532)),
    ]
    bridge_loops(bm, plate_bot, rb_peak, mat_index=1)
    bm.faces.new([plate_bot[3], rb_peak[3], r_surr[2], r_surr[3]]).material_index = 1

    rb_val = [
        bm.verts.new((-2.260, 0.000, 0.312)),
        bm.verts.new((-2.255, 0.260, 0.312)),
        bm.verts.new((-2.220, 0.530, 0.310)),
        bm.verts.new((-2.130, 0.735, 0.314)),
    ]
    bridge_loops(bm, rb_peak, rb_val, mat_index=1)
    bm.faces.new([rb_peak[3], rb_val[3], r_surr[1], r_surr[2]]).material_index = 1

    rb_bot = [
        bm.verts.new((-2.235, 0.000, 0.218)),
        bm.verts.new((-2.230, 0.265, 0.218)),
        bm.verts.new((-2.195, 0.538, 0.218)),
        bm.verts.new((-2.090, 0.728, 0.222)),
    ]
    bridge_loops(bm, rb_val, rb_bot, mat_index=1)
    bm.faces.new([rb_val[3], rb_bot[3], r_surr[0], r_surr[1]]).material_index = 1

    rear_tray_front = [
        bm.verts.new((REAR_AXLE_X, 0.000, GROUND_CLEARANCE_M)),
        bm.verts.new((REAR_AXLE_X, 0.265, GROUND_CLEARANCE_M)),
        r_hub,
    ]
    bm.faces.new([rb_bot[0], rb_bot[1], rear_tray_front[1], rear_tray_front[0]]).material_index = 1
    bm.faces.new([rb_bot[1], rb_bot[2], rear_tray_front[2], rear_tray_front[1]]).material_index = 1
    bm.faces.new([rb_bot[2], rb_bot[3], r_arch_tub[0], rear_tray_front[2]]).material_index = 1
    bm.faces.new([rb_bot[3], r_surr[0], r_arch_out[0], r_arch_flange[0]]).material_index = 1
    bm.faces.new([rb_bot[3], r_arch_flange[0], r_arch_tub[0]]).material_index = 1
    bm.faces.new([rear_tray_front[0], rear_tray_front[1], col_r_seam[0], floor_center_cols[-1]]).material_index = 1
    bm.faces.new([rear_tray_front[1], rear_tray_front[2], col_r_seam[0]]).material_index = 1

    # E. Sleek Roof (crown 1.445 m) + Painted A/C Pillars + Cantrail + Integrated Glass Rebates
    roof_xs = [+0.080, -0.080, -0.240, -0.460, -0.700, -0.900, -1.080]
    roof_grid = []
    for rx in roof_xs:
        zc = eval_pw_linear(_ROOF_CENTER_CTRL, rx)
        zr = eval_pw_linear(_ROOF_RAIL_Z_CTRL, rx)
        yr = eval_pw_linear(_ROOF_RAIL_Y_CTRL, rx)
        z1 = lerp(zc, zr, 0.14)
        z2 = lerp(zc, zr, 0.48)
        roof_grid.append([
            bm.verts.new((rx, 0.000, zc)),
            bm.verts.new((rx, yr * 0.38, z1)),
            bm.verts.new((rx, yr * 0.76, z2)),
            bm.verts.new((rx, yr, zr)),
        ])
    grid_to_faces(bm, roof_grid, mat_index=0)
    add_crease([r[3] for r in roof_grid], hard=False)

    # Recessed Windshield bay (inset -10 mm below painted A-pillar outer crown & header!)
    cowl_step = [
        bm.verts.new((0.735, 0.000, 0.934)),
        bm.verts.new((0.738, 0.245, 0.932)),
        bm.verts.new((0.742, 0.480, 0.928)),
        bm.verts.new((0.746, 0.706, 0.924)),
    ]
    bridge_loops(bm, hood_r0[:4], cowl_step, mat_index=1)
    ws_mid_back = [
        bm.verts.new((0.405, 0.000, 1.168)),
        bm.verts.new((0.410, 0.230, 1.164)),
        bm.verts.new((0.416, 0.445, 1.156)),
        bm.verts.new((0.422, 0.638, 1.148)),
    ]
    ws_up_back = [
        bm.verts.new((0.245, 0.000, 1.272)),
        bm.verts.new((0.248, 0.222, 1.268)),
        bm.verts.new((0.250, 0.432, 1.258)),
        bm.verts.new((0.252, 0.602, 1.248)),
    ]
    ws_top_back = [
        bm.verts.new((0.086, 0.000, 1.372)),
        bm.verts.new((0.086, roof_grid[0][1].co.y, roof_grid[0][1].co.z - 0.016)),
        bm.verts.new((0.086, roof_grid[0][2].co.y, roof_grid[0][2].co.z - 0.016)),
        bm.verts.new((0.086, roof_grid[0][3].co.y - 0.036, roof_grid[0][3].co.z - 0.018)),
    ]
    grid_to_faces(bm, [cowl_step, ws_mid_back, ws_up_back, ws_top_back], mat_index=1)
    bridge_loops(bm, ws_top_back, roof_grid[0], mat_index=1)

    # Recessed Rear Window bay (inset -12 mm under painted C-pillar outer sail & header!)
    rw_top_back = [
        bm.verts.new((-1.086, 0.000, roof_grid[-1][0].co.z - 0.016)),
        bm.verts.new((-1.086, roof_grid[-1][1].co.y, roof_grid[-1][1].co.z - 0.016)),
        bm.verts.new((-1.086, roof_grid[-1][2].co.y, roof_grid[-1][2].co.z - 0.016)),
        bm.verts.new((-1.086, roof_grid[-1][3].co.y - 0.030, roof_grid[-1][3].co.z - 0.018)),
    ]
    rw_mid_back = [
        bm.verts.new((-1.450, 0.000, 1.196)),
        bm.verts.new((-1.450, 0.225, 1.192)),
        bm.verts.new((-1.450, 0.445, 1.182)),
        bm.verts.new((-1.450, 0.625, 1.174)),
    ]
    rw_bot_step = [
        bm.verts.new((-1.785, 0.000, 1.016)),
        bm.verts.new((-1.782, 0.250, 1.016)),
        bm.verts.new((-1.778, 0.545, 1.018)),
        bm.verts.new((-1.776, 0.684, 1.018)),
    ]
    bridge_loops(bm, roof_grid[-1], rw_top_back, mat_index=1)
    grid_to_faces(bm, [rw_top_back, rw_mid_back, rw_bot_step], mat_index=1)
    bridge_loops(bm, rw_bot_step[:3], trunk_r0[:3], mat_index=1)

    # Side DLO inner weatherstrip rebate rail (dense 7 stations matching roof_grid!)
    sw_rail = [
        bm.verts.new((r[3].co.x, r[3].co.y - 0.016 if idx == 0 else r[3].co.y - 0.012, r[3].co.z - 0.016))
        for idx, r in enumerate(roof_grid)
    ]
    for i in range(len(roof_grid) - 1):
        bm.faces.new([roof_grid[i][3], roof_grid[i + 1][3], sw_rail[i + 1], sw_rail[i]]).material_index = 1

    # Painted Prata Supernova A-Pillar outer shell + rear silver roll + recessed DLO channel!
    a_bot_out = bm.verts.new((0.758, 0.784, 0.949))
    a_mid_out = bm.verts.new((0.436, 0.698, 1.180))
    a_up_out = bm.verts.new((0.262, 0.642, 1.280))
    a_mid_ret = bm.verts.new((0.430, 0.688, 1.170))
    a_up_ret = bm.verts.new((0.256, 0.632, 1.270))
    a_mid_dlo = bm.verts.new((0.418, 0.660, 1.150))
    a_up_dlo = bm.verts.new((0.246, 0.606, 1.248))
    add_crease([a_bot_out, a_mid_out, a_up_out, roof_grid[0][3]], hard=False)

    bm.faces.new([hood_r0[3], f_belt_in, a_bot_out, cowl_step[3]]).material_index = 1
    bm.faces.new([cowl_step[3], a_bot_out, a_mid_out, ws_mid_back[3]]).material_index = 0
    bm.faces.new([ws_mid_back[3], a_mid_out, a_up_out, ws_up_back[3]]).material_index = 0
    bm.faces.new([ws_up_back[3], a_up_out, roof_grid[0][3], ws_top_back[3]]).material_index = 0
    bm.faces.new([f_belt_in, a_mid_ret, a_mid_out, a_bot_out]).material_index = 0
    bm.faces.new([a_mid_ret, a_up_ret, a_up_out, a_mid_out]).material_index = 0
    bm.faces.new([a_up_ret, roof_grid[0][3], a_up_out]).material_index = 0
    bm.faces.new([f_belt_in, a_mid_dlo, a_mid_ret]).material_index = 1
    bm.faces.new([a_mid_dlo, a_up_dlo, a_up_ret, a_mid_ret]).material_index = 1
    bm.faces.new([a_up_dlo, sw_rail[0], roof_grid[0][3], a_up_ret]).material_index = 1
    bm.faces.new([f_belt_in, col_f_mid[9], a_mid_dlo]).material_index = 1
    bm.faces.new([a_mid_dlo, col_f_mid[9], sw_rail[0], a_up_dlo]).material_index = 1

    # Side door bay inner bridge cleanly up to cantrail sw_rail[0..6]
    bm.faces.new([col_f_mid[9], col_b_pil[9], sw_rail[2], sw_rail[1]]).material_index = 1
    bm.faces.new([col_f_mid[9], sw_rail[1], sw_rail[0]]).material_index = 1
    bm.faces.new([col_b_pil[9], col_r_mid[9], sw_rail[4], sw_rail[3]]).material_index = 1
    bm.faces.new([col_b_pil[9], sw_rail[3], sw_rail[2]]).material_index = 1
    bm.faces.new([col_r_mid[9], col_r_pre[9], sw_rail[5], sw_rail[4]]).material_index = 1
    bm.faces.new([col_r_pre[9], r_belt_in, sw_rail[6], sw_rail[5]]).material_index = 1

    # Painted Prata Supernova C-Pillar outer sail + flush quarter DLO rebate!
    c_mid_out = bm.verts.new((-1.438, 0.720, 1.196))
    c_mid_dlo = bm.verts.new((-1.428, 0.706, 1.178))
    add_crease([roof_grid[-1][3], c_mid_out, r_belt_cp_in], hard=False)

    bm.faces.new([roof_grid[-1][3], c_mid_out, rw_mid_back[3], rw_top_back[3]]).material_index = 0
    bm.faces.new([c_mid_out, r_belt_cp_in, rw_bot_step[3], rw_mid_back[3]]).material_index = 0
    bm.faces.new([rw_bot_step[2], rw_bot_step[3], r_belt_cp_in, trunk_r0[2]]).material_index = 1

    bm.faces.new([sw_rail[6], c_mid_dlo, c_mid_out, roof_grid[-1][3]]).material_index = 1
    bm.faces.new([c_mid_dlo, r_belt_ax_in, r_belt_7_in, r_belt_cp_in]).material_index = 1
    bm.faces.new([c_mid_dlo, r_belt_cp_in, c_mid_out]).material_index = 1
    bm.faces.new([r_belt_in, r_belt_9_in, r_belt_ax_in, sw_rail[6]]).material_index = 1
    bm.faces.new([sw_rail[6], r_belt_ax_in, c_mid_dlo]).material_index = 1

    apply_crease_pairs(bm, hard_pairs, soft_pairs)
    body_obj = finish_object(bm, "Vehicle_Body", col_body, root, [mats["body"], mats["shutline"]], subsurf=2, mirror=True)

    # Shark-Fin Antenna on rear roof (peaks cleanly near 1.455 m target)
    bm_ant = bmesh.new()
    af0 = [bm_ant.verts.new(p) for p in [(-0.88, 0.0, 1.400), (-0.98, 0.024, 1.394), (-1.07, 0.018, 1.382), (-1.07, -0.018, 1.382), (-0.98, -0.024, 1.394)]]
    af1 = [bm_ant.verts.new(p) for p in [(-0.98, 0.0, 1.425), (-1.02, 0.012, 1.438), (-1.06, 0.008, 1.454), (-1.06, -0.008, 1.454), (-1.02, -0.012, 1.438)]]
    af_t = [bm_ant.verts.new(p) for p in [(-1.02, 0.0, 1.442), (-1.045, 0.005, 1.456), (-1.065, 0.004, 1.457), (-1.065, -0.004, 1.457), (-1.045, -0.005, 1.456)]]
    for loop_a, loop_b in [(af0, af1), (af1, af_t)]:
        for k in range(5):
            kn = (k + 1) % 5
            bm_ant.faces.new([loop_a[k], loop_a[kn], loop_b[kn], loop_b[k]]).material_index = 0
    bm_ant.faces.new(list(reversed(af0))).material_index = 0
    bm_ant.faces.new(af_t).material_index = 0
    finish_object(bm_ant, "Roof_Shark_Antenna", col_body, root, [mats["body"]], subsurf=1, mirror=False)

    return body_obj


# ---------------------------------------------------------------------------
# 2. SEPARATE HEMMED STAMPED EXTERIOR BODY PANELS (Sharp 3 mm Shutlines!)
# ---------------------------------------------------------------------------
def build_exterior_panels(
    col_body: bpy.types.Collection,
    root: bpy.types.Object,
    mats: dict[str, bpy.types.Material],
) -> list[bpy.types.Object]:
    objs = []
    panel_mats = [mats["body"], mats["shutline"]]

    # 2a. Panel_Hood (12 x 10 grid hugging top of headlights cleanly at (2.035, 0.568) -> (2.198, 0.0)!)
    nu_h, nv_h = 12, 10
    hood_pts = []
    for i in range(nu_h):
        tu = i / (nu_h - 1)
        row = []
        for j in range(nv_h):
            tv = j / (nv_h - 1)
            x_front_end = lerp(2.196, 2.035, tv ** 1.48)
            x_cowl_end = 0.750 + 0.012 * (tv ** 2)
            x_p = lerp(x_cowl_end, x_front_end, tu)
            y_outer = y_hood_edge(x_p)
            y_p = 0.0 if j == 0 else y_outer * tv
            row.append(eval_hood_surface(x_p, y_p))
        hood_pts.append(row)

    hood_nrm = _grid_normals(hood_pts, Vector((1.4, 0.0, 0.40)))
    bm_hood = build_hemmed_panel_from_pos_grid(
        hood_pts, hood_nrm, mirror_y0=True, hem_depth_m=0.005, soft_col_creases=[3, 7]
    )
    objs.append(finish_object(bm_hood, "Panel_Hood", col_body, root, panel_mats, subsurf=1, mirror=True))

    # 2b. Front & Rear Doors
    def build_door_grid(is_front: bool) -> tuple[list[list[Vector]], list[list[Vector]]]:
        nu, nv = 10, 10
        grid = []
        for j in range(nv):
            tv = lerp(0.144, 0.992, j / (nv - 1))
            z_true = lerp(0.153, 0.985, tv)
            row = []
            for i in range(nu):
                tu = i / (nu - 1)
                if is_front:
                    x_f = lerp(0.854, 0.774, (j / (nv - 1)) ** 0.9) - 0.0018
                    x_b = lerp(-0.194, -0.234, j / (nv - 1)) + 0.0018
                    x_p = lerp(x_b, x_f, tu)
                else:
                    x_f = lerp(-0.194, -0.234, j / (nv - 1)) - 0.0018
                    x_b = _rear_door_cut_x(z_true) - 0.0015
                    x_p = lerp(x_b, x_f, tu)
                row.append(eval_side_flank(x_p, tv))
            grid.append(row)
        norms = _grid_normals(grid, Vector((grid[5][5].x, 0.0, 0.55)))
        return grid, norms

    df_pts, df_nrm = build_door_grid(True)
    bm_df = build_hemmed_panel_from_pos_grid(df_pts, df_nrm, mirror_y0=False, hem_depth_m=0.005, soft_row_creases=[2, 7])
    objs.append(finish_object(bm_df, "Panel_Doors_Front", col_body, root, panel_mats, subsurf=1, mirror=True))

    dr_pts, dr_nrm = build_door_grid(False)
    bm_dr = build_hemmed_panel_from_pos_grid(dr_pts, dr_nrm, mirror_y0=False, hem_depth_m=0.005, soft_row_creases=[2, 7])
    objs.append(finish_object(bm_dr, "Panel_Doors_Rear", col_body, root, panel_mats, subsurf=1, mirror=True))

    # 2c. Panel_Fenders_Front (flush door seam up to cowl top, smooth A-pillar triangle onto hood seam, wraps to headlight outer corner!)
    nu_ff, nv_ff = 18, 8
    ff_pts = []
    for i in range(nu_ff):
        t_th = i / (nu_ff - 1)
        deg = lerp(198.0, 16.0, t_th)
        rad = math.radians(deg)
        x_in = FRONT_AXLE_X + WHEEL_ARCH_R * math.cos(rad)
        z_in = max(0.184, TIRE_RADIUS_M + WHEEL_ARCH_R * math.sin(rad))

        if t_th <= 0.30:
            # Rear edge traces front door shutline 100% on eval_side_flank up to door beltline corner (0.777, 0.816, 0.935)!
            t_seg = t_th / 0.30
            x_out = lerp(0.857, 0.777, t_seg ** 0.9)
            z_out = lerp(0.184, z_beltline(0.777), t_seg)
        elif t_th <= 0.39:
            # Smooth cowl bridge connecting door beltline top (0.777, 0.816) inboard onto hood cowl corner (0.768, 0.764)!
            t_seg = (t_th - 0.30) / 0.09
            x_out = lerp(0.777, 0.768, smoothstep(t_seg))
            z_out = lerp(z_beltline(0.777), eval_hood_surface(0.768, y_hood_edge(0.768) + 0.003).z - 0.001, smoothstep(t_seg))
        elif t_th <= 0.82:
            # Top edge traces exact hood cutline up to triple corner above headlight (2.035, 0.568)!
            t_seg = (t_th - 0.39) / 0.43
            x_out = lerp(0.768, 2.035, t_seg)
            z_out = eval_hood_surface(x_out, y_hood_edge(x_out)).z - 0.001
        else:
            # Outer wing wrapping cleanly behind headlight side edge down to front bumper corner (1.965, 0.785, 0.692)!
            t_seg = (t_th - 0.82) / 0.18
            x_out = lerp(2.035, 1.965, t_seg)
            z_out = lerp(eval_hood_surface(2.035, 0.568).z - 0.002, 0.692, t_seg)

        row = []
        for j in range(nv_ff):
            s = j / (nv_ff - 1)
            px = lerp(x_in, x_out, s)
            pz = lerp(z_in, z_out, s)
            z0 = z_rocker_bottom(px)
            z1 = z_beltline(px)
            t_v = clamp((pz - z0) / max(0.20, z1 - z0), 0.04, 1.0)
            pt = eval_side_flank(px, t_v)
            if t_th <= 0.30:
                pt.z = pz
            elif t_th <= 0.39:
                t_seg = (t_th - 0.30) / 0.09
                px_h = clamp(px, 0.750, 2.035)
                p_hood = eval_hood_surface(px_h, y_hood_edge(px_h) + 0.003)
                blend = smoothstep(clamp((s - 0.48) / 0.52, 0.0, 1.0)) * smoothstep(t_seg)
                pt.y = lerp(pt.y, p_hood.y, blend)
                pt.z = lerp(pz, p_hood.z - 0.001, blend)
            elif t_th <= 0.82:
                px_h = clamp(px, 0.750, 2.035)
                p_hood = eval_hood_surface(px_h, y_hood_edge(px_h) + 0.003)
                blend = smoothstep(clamp((s - 0.52) / 0.48, 0.0, 1.0))
                crown = 0.012 * math.sin(math.pi * s)
                pt.y = lerp(pt.y, p_hood.y, blend)
                pt.z = lerp(pz + crown, p_hood.z - 0.001, blend)
            else:
                t_seg = (t_th - 0.82) / 0.18
                y_corner = lerp(0.571, 0.788, t_seg)
                blend = smoothstep(clamp((s - 0.54) / 0.46, 0.0, 1.0))
                pt.y = lerp(pt.y, y_corner, blend)
                pt.z = pz
            row.append(pt)
        ff_pts.append(row)

    ff_nrm = _grid_normals(ff_pts, Vector((FRONT_AXLE_X, 0.0, 0.40)))
    bm_ff = build_hemmed_panel_from_pos_grid(ff_pts, ff_nrm, mirror_y0=False, hem_depth_m=0.005)
    objs.append(finish_object(bm_ff, "Panel_Fenders_Front", col_body, root, panel_mats, subsurf=1, mirror=True))

    # 2d. Panel_Fuel_Flap (Left side +Y ONLY! Flush circular/rounded-square filler door behind rear door)
    bm_fuel_pts = []
    for i in range(6):
        x_p = lerp(-1.605, -1.445, i / 5.0)
        row = []
        for j in range(6):
            tv = lerp(0.71, 0.88, j / 5.0)
            p = eval_side_flank(x_p, tv)
            p.y += 0.0015
            row.append(p)
        bm_fuel_pts.append(row)
    fflap_nrm = _grid_normals(bm_fuel_pts, Vector((-1.52, 0.0, 0.75)))
    bm_flap = build_hemmed_panel_from_pos_grid(bm_fuel_pts, fflap_nrm, mirror_y0=False, hem_depth_m=0.004)
    objs.append(finish_object(bm_flap, "Panel_Fuel_Flap", col_body, root, panel_mats, subsurf=1, mirror=False))

    # 2e. Panel_Trunk_Lid (Trailing ducktail lip + trapezoidal license plate recess)
    trunk_profile = [
        (-1.825, -1.805, 1.036, 1.034, 0.555),
        (-1.950, -1.930, 1.033, 1.028, 0.525),
        (-2.090, -2.070, 1.032, 1.024, 0.495),
        (-2.220, -2.195, 1.036, 1.022, 0.475),
        (-2.292, -2.264, 1.042, 1.022, 0.460),
        (-2.302, -2.268, 0.975, 0.962, 0.458),
        (-2.292, -2.262, 0.878, 0.875, 0.454),
        (-2.286, -2.256, 0.848, 0.848, 0.456),
        (-2.278, -2.248, 0.745, 0.745, 0.462),
        (-2.275, -2.248, 0.665, 0.665, 0.460),
        (-2.288, -2.256, 0.618, 0.620, 0.460),
    ]
    nv_t = 9
    trunk_pts = []
    for r_idx, (xc, xo, zc, zo, ym) in enumerate(trunk_profile):
        row = []
        for j in range(nv_t):
            tv = j / (nv_t - 1)
            yp = 0.0 if j == 0 else ym * tv
            curve_t = tv ** 1.85
            xp = lerp(xc, xo, curve_t)
            zp = lerp(zc, zo, curve_t)
            if 7 <= r_idx <= 9:
                y_rec_edge = lerp(0.245, 0.215, (r_idx - 7) / 2.0)
                if yp < y_rec_edge:
                    edge_w = smoothstep(clamp((y_rec_edge - yp) / 0.025, 0.0, 1.0))
                    xp += 0.022 * edge_w
            row.append(Vector((xp, yp, zp)))
        trunk_pts.append(row)

    trunk_nrm = _grid_normals(trunk_pts, Vector((-2.05, 0.0, 0.75)))
    bm_trunk = build_hemmed_panel_from_pos_grid(
        trunk_pts, trunk_nrm, mirror_y0=True, hem_depth_m=0.005, soft_row_creases=[4, 6, 9]
    )
    objs.append(finish_object(bm_trunk, "Panel_Trunk_Lid", col_body, root, panel_mats, subsurf=1, mirror=True))

    # 2f. Panel_Bumper_Front (Curved forward arch opening matching Fender diagonal seam at 16 deg -> (1.725, 0.858, 0.431)!)
    def fb_row(pts7: list[tuple[float, float, float]]) -> list[Vector]:
        return [Vector(p) for p in pts7]

    def _arch_fwd_x(z: float) -> float:
        dz = clamp(z - TIRE_RADIUS_M, -WHEEL_ARCH_R * 0.95, WHEEL_ARCH_R * 0.95)
        return FRONT_AXLE_X + math.sqrt(max(0.002, WHEEL_ARCH_R * WHEEL_ARCH_R - dz * dz))

    fb_pts = [
        # Row 0: Level upper nose pocket lip tucked cleanly right behind Hood leading edge (zero top trench!)
        fb_row([(2.180, 0.000, 0.720), (2.166, 0.175, 0.718), (2.130, 0.335, 0.712), (2.078, 0.555, 0.674), (1.965, 0.785, 0.688), (1.848, 0.832, 0.562), (1.725, 0.858, 0.431)]),
        # Row 1: Recessed upper grille slot floor & lower headlight sill (integrates Grille_Upper flush!)
        fb_row([(2.252, 0.000, 0.680), (2.222, 0.178, 0.678), (2.176, 0.348, 0.672), (2.110, 0.578, 0.648), (1.995, 0.792, 0.630), (1.868, 0.836, 0.505), (_arch_fwd_x(0.390), 0.858, 0.390)]),
        # Row 2: Upper Bumper Horizontal Shelf Peak (X ~ 2.285 exact at center!)
        fb_row([(2.288, 0.000, 0.592), (2.268, 0.210, 0.588), (2.228, 0.425, 0.580), (2.152, 0.635, 0.575), (2.040, 0.802, 0.542), (1.894, 0.844, 0.435), (_arch_fwd_x(0.350), 0.858, 0.350)]),
        # Row 3: Mouth top lip & C-cheek pocket upper recess
        fb_row([(2.238, 0.000, 0.565), (2.225, 0.215, 0.565), (2.205, 0.425, 0.560), (2.154, 0.646, 0.515), (2.050, 0.806, 0.468), (1.906, 0.844, 0.378), (_arch_fwd_x(0.310), 0.856, 0.310)]),
        # Row 4: Mid Trapezoid Mouth Recess & Recessed C-pocket
        fb_row([(2.155, 0.000, 0.400), (2.148, 0.240, 0.400), (2.132, 0.490, 0.398), (2.145, 0.672, 0.405), (2.045, 0.806, 0.382), (1.912, 0.836, 0.322), (_arch_fwd_x(0.270), 0.850, 0.270)]),
        # Row 5: Lower Trapezoid Recess Base & C-pocket fog bay floor
        fb_row([(2.170, 0.000, 0.240), (2.162, 0.275, 0.240), (2.145, 0.555, 0.242), (2.132, 0.702, 0.258), (2.018, 0.804, 0.285), (1.910, 0.824, 0.252), (_arch_fwd_x(0.230), 0.842, 0.230)]),
        # Row 6: Lower Painted Front Bumper Chin Brow
        fb_row([(2.238, 0.000, 0.212), (2.222, 0.275, 0.212), (2.178, 0.565, 0.214), (2.125, 0.735, 0.218), (2.005, 0.802, 0.228), (1.908, 0.818, 0.200), (_arch_fwd_x(0.195), 0.834, 0.195)]),
        # Row 7: Lower Chin Bottom Edge
        fb_row([(2.248, 0.000, 0.172), (2.228, 0.275, 0.172), (2.176, 0.565, 0.172), (2.100, 0.742, 0.172), (1.965, 0.805, 0.172), (1.925, 0.812, 0.172), (_arch_fwd_x(0.170), 0.828, 0.170)]),
    ]
    def fb_mat_fn(i: int, j: int, c: Vector) -> int:
        if (i == 0 and j in (0, 1)) or (i in (3, 4) and j in (0, 1)):
            return 1  # integrated Black Piano upper grille slot + trapezoidal lower honeycomb mouth!
        return 0

    fb_nrm = _grid_normals(fb_pts, Vector((1.75, 0.0, 0.42)))
    bm_fb = build_hemmed_panel_from_pos_grid(
        fb_pts, fb_nrm, mirror_y0=True, hem_depth_m=0.005, soft_row_creases=[6], extra_face_mat_fn=fb_mat_fn
    )
    objs.append(finish_object(bm_fb, "Panel_Bumper_Front", col_body, root, panel_mats, subsurf=1, mirror=True))

    # 2g. Panel_Bumper_Rear (Curved forward column hugs concentric rear wheel arch opening with ZERO corner gap!)
    def rb_row(pts6: list[tuple[float, float, float]]) -> list[Vector]:
        return [Vector(p) for p in pts6]

    def _arch_aft_x(z: float) -> float:
        dz = clamp(z - TIRE_RADIUS_M, -WHEEL_ARCH_R * 0.95, WHEEL_ARCH_R * 0.95)
        return REAR_AXLE_X - math.sqrt(max(0.002, WHEEL_ARCH_R * WHEEL_ARCH_R - dz * dz))

    rb_pts = [
        rb_row([(-2.290, 0.000, 0.614), (-2.282, 0.240, 0.614), (-2.252, 0.485, 0.616), (-2.185, 0.735, 0.622), (-2.042, 0.826, 0.628), (_arch_aft_x(0.498), 0.865, 0.498)]),
        rb_row([(-2.346, 0.000, 0.542), (-2.340, 0.240, 0.542), (-2.302, 0.505, 0.538), (-2.208, 0.752, 0.532), (-2.075, 0.830, 0.475), (_arch_aft_x(0.420), 0.868, 0.420)]),
        rb_row([(-2.338, 0.000, 0.425), (-2.332, 0.250, 0.425), (-2.290, 0.520, 0.422), (-2.192, 0.765, 0.420), (-2.062, 0.830, 0.370), (_arch_aft_x(0.335), 0.868, 0.335)]),
        rb_row([(-2.328, 0.000, 0.308), (-2.320, 0.265, 0.308), (-2.275, 0.538, 0.302), (-2.168, 0.760, 0.305), (-2.038, 0.818, 0.290), (_arch_aft_x(0.260), 0.858, 0.260)]),
        rb_row([(-2.288, 0.000, 0.214), (-2.280, 0.265, 0.214), (-2.238, 0.548, 0.214), (-2.125, 0.755, 0.218), (-1.985, 0.804, 0.218), (_arch_aft_x(0.205), 0.848, 0.205)]),
    ]
    def rb_mat_fn(i: int, j: int, c: Vector) -> int:
        if i == 3 and j in (0, 1):
            return 1
        return 0

    rb_nrm = _grid_normals(rb_pts, Vector((-1.75, 0.0, 0.42)))
    bm_rb = build_hemmed_panel_from_pos_grid(
        rb_pts, rb_nrm, mirror_y0=True, hem_depth_m=0.005, soft_row_creases=[1, 3], extra_face_mat_fn=rb_mat_fn
    )
    objs.append(finish_object(bm_rb, "Panel_Bumper_Rear", col_body, root, panel_mats, subsurf=1, mirror=True))

    return objs


def build_wheels(col_wheels: bpy.types.Collection, root: bpy.types.Object, mats: dict[str, bpy.types.Material]) -> list[bpy.types.Object]:
    pivots = []
    for w_name, wx, wy, wz, side_sign in WHEEL_SPECS:
        piv = create_empty(w_name, (wx, wy, wz), col_wheels, root, display_type="ARROWS", display_size=0.22)
        build_tire_mesh(f"{w_name}_Tire", side_sign, col_wheels, piv, mats)
        build_rim_mesh(f"{w_name}_Rim", side_sign, col_wheels, piv, mats)
        pivots.append(piv)
    return pivots


def build_references(col_refs: bpy.types.Collection, mats: dict[str, bpy.types.Material]) -> list[bpy.types.Object]:
    created = []
    bm_cage = bmesh.new()
    x0, x1 = X_REAR_MIN, X_FRONT_MAX
    y0, y1 = -BODY_WIDTH_M * 0.5, BODY_WIDTH_M * 0.5
    z0, z1 = 0.0, HEIGHT_M
    pts = [
        (x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
        (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1),
    ]
    vs = [bm_cage.verts.new(p) for p in pts]
    for a, b in [(0,1),(1,2),(2,3),(3,0),(4,5),(5,6),(6,7),(7,4),(0,4),(1,5),(2,6),(3,7)]:
        bm_cage.edges.new((vs[a], vs[b]))
    mesh_c = bpy.data.meshes.new("Ref_Bounding_Cage")
    bm_cage.to_mesh(mesh_c)
    bm_cage.free()
    mesh_c.materials.append(mats["guide_cage"])
    obj_c = bpy.data.objects.new("Ref_Bounding_Cage", mesh_c)
    link_obj(obj_c, col_refs, None)
    obj_c.hide_render = True
    created.append(obj_c)

    bm_g = bmesh.new()
    for ax_x, trk_h in [(FRONT_AXLE_X, FRONT_TRACK_HALF), (REAR_AXLE_X, REAR_TRACK_HALF)]:
        v_l = bm_g.verts.new((ax_x, +trk_h, TIRE_RADIUS_M))
        v_r = bm_g.verts.new((ax_x, -trk_h, TIRE_RADIUS_M))
        bm_g.edges.new((v_l, v_r))
        bm_g.edges.new((bm_g.verts.new((ax_x, +trk_h, 0.0)), v_l))
        bm_g.edges.new((bm_g.verts.new((ax_x, -trk_h, 0.0)), v_r))
    bm_g.edges.new((bm_g.verts.new((REAR_AXLE_X, 0.0, TIRE_RADIUS_M)), bm_g.verts.new((FRONT_AXLE_X, 0.0, TIRE_RADIUS_M))))
    cl_vs = [
        bm_g.verts.new((-0.90, -0.70, GROUND_CLEARANCE_M)),
        bm_g.verts.new((+0.90, -0.70, GROUND_CLEARANCE_M)),
        bm_g.verts.new((+0.90, +0.70, GROUND_CLEARANCE_M)),
        bm_g.verts.new((-0.90, +0.70, GROUND_CLEARANCE_M)),
    ]
    for i in range(4):
        bm_g.edges.new((cl_vs[i], cl_vs[(i + 1) % 4]))
    mesh_g = bpy.data.meshes.new("Ref_Wheelbase_Tracks_Guides")
    bm_g.to_mesh(mesh_g)
    bm_g.free()
    mesh_g.materials.append(mats["guide_axle"])
    obj_g = bpy.data.objects.new("Ref_Wheelbase_Tracks_Guides", mesh_g)
    link_obj(obj_g, col_refs, None)
    obj_g.hide_render = True
    created.append(obj_g)
    return created


def build_studio(scene: bpy.types.Scene, col_studio: bpy.types.Collection) -> None:
    bm_fl = bmesh.new()
    bmesh.ops.create_grid(bm_fl, x_segments=8, y_segments=8, size=14.0)
    mat_fl = _make_pbr_mat("MAT_Studio_Floor", (0.42, 0.44, 0.47, 1.0), metallic=0.0, roughness=0.88, specular_ior=0.35)
    finish_object(bm_fl, "Studio_Floor", col_studio, None, [mat_fl], subsurf=0, mirror=False, smooth=False)

    world = bpy.data.worlds.new("Studio_World")
    scene.world = world
    if world.node_tree is None:
        world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (0.68, 0.71, 0.75, 1.0)
    bg.inputs["Strength"].default_value = 0.62

    def add_area(name: str, loc: tuple[float, float, float], target: tuple[float, float, float], energy: float, size: float) -> bpy.types.Object:
        ldata = bpy.data.lights.new(name, type="AREA")
        ldata.energy = energy
        ldata.size = size
        ldata.color = (1.0, 1.0, 1.0)
        lobj = bpy.data.objects.new(name, ldata)
        lobj.location = Vector(loc)
        lobj.rotation_mode = "QUATERNION"
        lobj.rotation_quaternion = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y")
        link_obj(lobj, col_studio, None)
        return lobj

    add_area("Studio_Key_Light",      (5.8, -5.2, 4.8), (0.0, 0.0, 0.65), energy=260.0, size=5.5)
    add_area("Studio_Fill_Light",     (-4.8, 5.8, 3.8), (0.0, 0.0, 0.65), energy=150.0, size=6.5)
    add_area("Studio_Overhead_Light", (0.0,  0.0, 6.2), (0.0, 0.0, 0.50), energy=240.0, size=8.0)
    add_area("Studio_Rim_Light",      (-5.8,-3.5, 3.2), (0.0, 0.0, 0.70), energy=140.0, size=4.2)

    cam_data = bpy.data.cameras.new("Camera_Main")
    cam_data.lens = 52.0
    cam_obj = bpy.data.objects.new("Camera_Main", cam_data)
    cam_obj.location = Vector((5.6, -4.6, 2.15))
    cam_obj.rotation_mode = "QUATERNION"
    cam_obj.rotation_quaternion = (Vector((0.0, 0.0, 0.68)) - cam_obj.location).to_track_quat("-Z", "Y")
    link_obj(cam_obj, col_studio, None)
    scene.camera = cam_obj


def build_all() -> None:
    scene = reset_clean_scene()
    cols = setup_collections(scene)
    mats = create_materials()

    root = create_empty("Vehicle_Root", (0.0, 0.0, 0.0), cols["BODY"], None, display_type="PLAIN_AXES", display_size=0.40)

    build_vehicle_body(cols["BODY"], root, mats)
    build_exterior_panels(cols["BODY"], root, mats)
    build_glazing(cols["GLASS"], root, mats)
    build_lights(cols["LIGHTS"], root, mats)
    build_front_grilles(cols["TRIM"], root, mats)
    build_window_trim_and_cowl(cols["TRIM"], root, mats)
    build_mirrors_and_handles(cols["BODY"], cols["TRIM"], root, mats)
    build_rear_identity_and_badges(cols["TRIM"], root, mats)
    build_fixed_brake_calipers(cols["TRIM"], root, mats)
    build_interior(cols["INTERIOR"], root, mats)
    build_wheels(cols["WHEELS"], root, mats)
    build_references(cols["REFERENCES"], mats)
    build_studio(scene, cols["STUDIO"])

    bpy.context.view_layer.update()
    ASSET_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_PATH))
    print(f"SAVED: {BLEND_PATH}")


if __name__ == "__main__":
    build_all()
