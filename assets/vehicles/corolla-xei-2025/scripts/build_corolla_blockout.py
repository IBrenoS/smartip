"""SmartTrip VE-06-COR-A: Toyota Corolla XEi 2.0 Flex MY2025 (Brasil) — Blockout Builder.

Constructs an editable, dimensionally verified 3-box sedan blockout in an isolated
Blender 5.3 scene strictly following SmartTrip coordinate and modeling standards:
  - Metric units, scale_length = 1.0
  - +X forward, +Z up, +Y left, -Y right, ground plane Z = 0
  - Horizontal origin midway between front (+1.350 m) and rear (-1.350 m) axles
  - Single Vehicle_Root, 4 independent wheel pivots (Wheel_FL/FR/RL/RR)
  - Organized collections: BODY, GLASS, LIGHTS, TRIM, INTERIOR, WHEELS, REFERENCES, STUDIO
  - Editable quad-oriented control cages with preserved Mirror_Y and Subsurf modifiers
  - Neutral clay-gray inspection materials (no metallic paint or emissive hides)

Usage:
  blender --background --python build_corolla_blockout.py
"""

from __future__ import annotations

import math
from pathlib import Path
from typing import Iterable

import bmesh
import bpy
from mathutils import Matrix, Vector

SCRIPT_DIR = Path(__file__).resolve().parent
ASSET_DIR = SCRIPT_DIR.parent
BLEND_PATH = ASSET_DIR / "vehicle.blend"

SCENE_NAME = "Corolla_XEi_2025"

# ---------------------------------------------------------------------------
# Dimensional Targets (meters)
# ---------------------------------------------------------------------------
LENGTH_M = 4.630
BODY_WIDTH_M = 1.780
HEIGHT_M = 1.455
WHEELBASE_M = 2.700
FRONT_AXLE_X = +1.350
REAR_AXLE_X = -1.350

FRONT_OVERHANG_M = 0.935   # documented approximation (~48.4% of 1.930 m total overhang)
REAR_OVERHANG_M = 0.995    # documented approximation (~51.6% of 1.930 m total overhang)
X_FRONT_MAX = FRONT_AXLE_X + FRONT_OVERHANG_M   # +2.285 m
X_REAR_MIN = REAR_AXLE_X - REAR_OVERHANG_M      # -2.345 m

FRONT_TRACK_M = 1.531      # provisional secondary target
REAR_TRACK_M = 1.544       # provisional secondary target
FRONT_TRACK_HALF = FRONT_TRACK_M * 0.5   # 0.7655 m
REAR_TRACK_HALF = REAR_TRACK_M * 0.5     # 0.7720 m

TIRE_WIDTH_M = 0.215
RIM_BEAD_DIAMETER_M = 17.0 * 0.0254              # 0.43180 m
TIRE_SIDEWALL_M = TIRE_WIDTH_M * 0.50            # 0.10750 m
TIRE_RADIUS_M = (RIM_BEAD_DIAMETER_M * 0.5) + TIRE_SIDEWALL_M  # 0.32340 m
TIRE_DIAMETER_M = TIRE_RADIUS_M * 2.0            # 0.64680 m
RIM_BEAD_R = RIM_BEAD_DIAMETER_M * 0.5           # 0.21590 m
RIM_OUTER_FLANGE_R = RIM_BEAD_R + 0.0115         # 0.22740 m

GROUND_CLEARANCE_M = 0.148
WHEEL_ARCH_R = 0.390       # smooth concentric arch radius (~66.6 mm clearance)

WHEEL_SPECS = [
    ("Wheel_FL", FRONT_AXLE_X, +FRONT_TRACK_HALF, TIRE_RADIUS_M, +1.0),
    ("Wheel_FR", FRONT_AXLE_X, -FRONT_TRACK_HALF, TIRE_RADIUS_M, -1.0),
    ("Wheel_RL", REAR_AXLE_X,  +REAR_TRACK_HALF,  TIRE_RADIUS_M, +1.0),
    ("Wheel_RR", REAR_AXLE_X,  -REAR_TRACK_HALF,  TIRE_RADIUS_M, -1.0),
]

COLLECTIONS = [
    "BODY",
    "GLASS",
    "LIGHTS",
    "TRIM",
    "INTERIOR",
    "WHEELS",
    "REFERENCES",
    "STUDIO",
]


# ---------------------------------------------------------------------------
# Scene & Material Helpers
# ---------------------------------------------------------------------------
def reset_clean_scene() -> bpy.types.Scene:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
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


def link_obj(
    obj: bpy.types.Object,
    col: bpy.types.Collection,
    parent: bpy.types.Object | None = None,
) -> bpy.types.Object:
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


def make_clay_material(name: str, rgba: tuple[float, float, float, float], roughness: float) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    if mat.node_tree is None:
        mat.use_nodes = True
    mat.diffuse_color = rgba
    nodes = mat.node_tree.nodes
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.42
    return mat


def create_materials() -> dict[str, bpy.types.Material]:
    return {
        "body": make_clay_material("MAT_Inspection_Clay_Body", (0.31, 0.32, 0.34, 1.0), 0.46),
        "glass": make_clay_material("MAT_Inspection_Clay_Glass", (0.10, 0.12, 0.15, 1.0), 0.20),
        "trim": make_clay_material("MAT_Inspection_Clay_Trim", (0.055, 0.058, 0.062, 1.0), 0.64),
        "optics": make_clay_material("MAT_Inspection_Clay_Optics", (0.62, 0.65, 0.69, 1.0), 0.18),
        "accent": make_clay_material("MAT_Inspection_Clay_Accent", (0.48, 0.50, 0.52, 1.0), 0.30),
        "tire": make_clay_material("MAT_Inspection_Clay_Tire", (0.048, 0.050, 0.054, 1.0), 0.85),
        "rim": make_clay_material("MAT_Inspection_Clay_Rim", (0.56, 0.57, 0.59, 1.0), 0.32),
        "interior": make_clay_material("MAT_Inspection_Clay_Interior", (0.09, 0.095, 0.105, 1.0), 0.78),
        "guide_cage": make_clay_material("MAT_Guide_Cage", (0.08, 0.55, 0.82, 1.0), 0.40),
        "guide_axle": make_clay_material("MAT_Guide_Axle", (0.88, 0.40, 0.08, 1.0), 0.40),
        "guide_clear": make_clay_material("MAT_Guide_Clearance", (0.14, 0.72, 0.34, 1.0), 0.40),
    }


def add_mirror_subsurf(
    obj: bpy.types.Object,
    subsurf_levels: int = 2,
    use_mirror: bool = True,
    merge_thresh: float = 0.0005,
) -> None:
    if use_mirror:
        m = obj.modifiers.new("Mirror_Y", "MIRROR")
        m.use_axis = (False, True, False)
        m.use_clip = True
        m.merge_threshold = merge_thresh
    if subsurf_levels > 0:
        s = obj.modifiers.new("Subsurf", "SUBSURF")
        s.levels = subsurf_levels
        s.render_levels = subsurf_levels
        s.boundary_smooth = "PRESERVE_CORNERS"


def finish_bmesh_to_object(
    bm: bmesh.types.BMesh,
    name: str,
    col: bpy.types.Collection,
    parent: bpy.types.Object | None,
    materials: list[bpy.types.Material],
    smooth: bool = True,
    recalc_normals: bool = True,
) -> bpy.types.Object:
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.normal_update()
    if recalc_normals and len(bm.faces) > 0:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if smooth:
        for f in bm.faces:
            f.smooth = True
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for mat in materials:
        mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    return link_obj(obj, col, parent)


def bridge_loops(
    bm: bmesh.types.BMesh,
    loop_a: list[bmesh.types.BMVert],
    loop_b: list[bmesh.types.BMVert],
    mat_index: int = 0,
    flip: bool = False,
) -> list[bmesh.types.BMFace]:
    assert len(loop_a) == len(loop_b), f"Loop len mismatch {len(loop_a)} != {len(loop_b)}"
    faces = []
    for i in range(len(loop_a) - 1):
        verts = (
            [loop_a[i], loop_b[i], loop_b[i + 1], loop_a[i + 1]]
            if flip
            else [loop_a[i], loop_a[i + 1], loop_b[i + 1], loop_b[i]]
        )
        uniq = []
        for v in verts:
            if v not in uniq:
                uniq.append(v)
        if len(uniq) >= 3:
            try:
                f = bm.faces.new(uniq)
                f.material_index = mat_index
                faces.append(f)
            except ValueError:
                pass
    return faces


def grid_to_faces(
    bm: bmesh.types.BMesh,
    grid: list[list[bmesh.types.BMVert]],
    mat_index: int = 0,
    flip: bool = False,
) -> list[bmesh.types.BMFace]:
    faces = []
    for i in range(len(grid) - 1):
        faces.extend(bridge_loops(bm, grid[i], grid[i + 1], mat_index=mat_index, flip=flip))
    return faces


def apply_crease_pairs(
    bm: bmesh.types.BMesh,
    hard_pairs: Iterable[tuple[bmesh.types.BMVert, bmesh.types.BMVert]],
    soft_pairs: Iterable[tuple[bmesh.types.BMVert, bmesh.types.BMVert]],
) -> None:
    crease_layer = bm.edges.layers.float.get("crease_edge")
    if crease_layer is None:
        crease_layer = bm.edges.layers.float.new("crease_edge")
    bm.verts.ensure_lookup_table()
    hard_set = {(min(a.index, b.index), max(a.index, b.index)) for a, b in hard_pairs if a != b}
    soft_set = {(min(a.index, b.index), max(a.index, b.index)) for a, b in soft_pairs if a != b}
    for e in bm.edges:
        k = (min(e.verts[0].index, e.verts[1].index), max(e.verts[0].index, e.verts[1].index))
        if k in hard_set:
            e[crease_layer] = max(e[crease_layer], 0.85)
        elif k in soft_set:
            e[crease_layer] = max(e[crease_layer], 0.45)


def make_box_prism(
    bm: bmesh.types.BMesh,
    x0: float,
    x1: float,
    y0: float,
    y1: float,
    z0: float,
    z1: float,
    mat_index: int = 0,
    skip_y0_cap: bool = False,
) -> None:
    """Builds a closed quad box (or half-box open at Y=0 when used with Mirror_Y)."""
    v000 = bm.verts.new((x0, y0, z0))
    v100 = bm.verts.new((x1, y0, z0))
    v110 = bm.verts.new((x1, y1, z0))
    v010 = bm.verts.new((x0, y1, z0))
    v001 = bm.verts.new((x0, y0, z1))
    v101 = bm.verts.new((x1, y0, z1))
    v111 = bm.verts.new((x1, y1, z1))
    v011 = bm.verts.new((x0, y1, z1))
    quads = [
        (v000, v010, v110, v100),  # bottom
        (v001, v101, v111, v011),  # top
        (v100, v110, v111, v101),  # +X front
        (v110, v010, v011, v111),  # +Y outer
        (v010, v000, v001, v011),  # -X rear
    ]
    if not skip_y0_cap:
        quads.append((v000, v100, v101, v001))  # y0 face
    for quad in quads:
        f = bm.faces.new(quad)
        f.material_index = mat_index


def strip_y0_mirror_faces(bm: bmesh.types.BMesh) -> None:
    """Clips geometry at Y=0 and removes any internal faces lying on Y=0 before Mirror_Y."""
    to_del = [f for f in bm.faces if all(abs(v.co.y) < 1e-5 for v in f.verts)]
    if to_del:
        bmesh.ops.delete(bm, geom=to_del, context="FACES")


# ---------------------------------------------------------------------------
# 1. VEHICLE BODY (Watertight Half-Shell, Smooth Circular Arches, 3-Box Sedan)
# ---------------------------------------------------------------------------
def build_vehicle_body(
    col_body: bpy.types.Collection,
    root: bpy.types.Object,
    mats: dict[str, bpy.types.Material],
) -> bpy.types.Object:
    """Builds the main Corolla XEi 2025 sedan half-shell (Y >= 0).

    Manifold half-shell (boundary edges strictly on Y = 0 mirror plane -> 0 boundary
    and 0 non-manifold edges after Mirror_Y!).
    """
    bm = bmesh.new()
    hard_pairs: list[tuple[bmesh.types.BMVert, bmesh.types.BMVert]] = []
    soft_pairs: list[tuple[bmesh.types.BMVert, bmesh.types.BMVert]] = []

    def add_crease(loop: list[bmesh.types.BMVert], hard: bool = True) -> None:
        target = hard_pairs if hard else soft_pairs
        for a, b in zip(loop, loop[1:]):
            target.append((a, b))

    def arch_pt(cx: float, cz: float, rad: float, deg: float) -> tuple[float, float]:
        a = math.radians(deg)
        return cx + rad * math.cos(a), cz + rad * math.sin(a)

    def arch_y(deg: float, peak_y: float) -> float:
        w = max(0.0, math.sin(math.radians(max(0.0, min(180.0, deg)))))
        return peak_y - 0.020 * (1.0 - w)

    # ------------------------------------------------------------------
    # A. Smooth 16-Segment Wheel Arches & Sealed Inner Wheel Wells
    # ------------------------------------------------------------------
    # 17 vertices (16 smooth arc segments) from rear-bottom to front-bottom!
    front_degs = [198.0 - k * (212.0 / 16.0) for k in range(17)]  # 198 -> -14 deg
    rear_degs  = [194.0 - k * (210.0 / 16.0) for k in range(17)]  # 194 -> -16 deg

    f_arch_out, f_arch_flange, f_arch_tub = [], [], []
    for deg in front_degs:
        ax, az = arch_pt(FRONT_AXLE_X, TIRE_RADIUS_M, WHEEL_ARCH_R, deg)
        ay = arch_y(deg, 0.889)
        if deg > 180.0:
            az = max(az, 0.160)
        if deg < 0.0:
            az = max(az, 0.172)
        f_arch_out.append(bm.verts.new((ax, ay, az)))
        f_arch_flange.append(bm.verts.new((ax, ay - 0.024, max(0.154, az - 0.008))))
        tx, tz = arch_pt(FRONT_AXLE_X, TIRE_RADIUS_M, WHEEL_ARCH_R - 0.024, deg)
        f_arch_tub.append(bm.verts.new((tx, 0.525, max(0.155, tz))))

    r_arch_out, r_arch_flange, r_arch_tub = [], [], []
    for deg in rear_degs:
        ax, az = arch_pt(REAR_AXLE_X, TIRE_RADIUS_M, WHEEL_ARCH_R, deg)
        ay = arch_y(deg, 0.890)
        if deg > 180.0:
            az = max(az, 0.206)
        if deg < 0.0:
            az = max(az, 0.158)
        r_arch_out.append(bm.verts.new((ax, ay, az)))
        r_arch_flange.append(bm.verts.new((ax, ay - 0.024, max(0.152, az - 0.008))))
        tx, tz = arch_pt(REAR_AXLE_X, TIRE_RADIUS_M, WHEEL_ARCH_R - 0.024, deg)
        r_arch_tub.append(bm.verts.new((tx, 0.525, max(0.155, tz))))

    add_crease(f_arch_out, hard=False)
    add_crease(r_arch_out, hard=False)

    bridge_loops(bm, f_arch_out, f_arch_flange, mat_index=1)
    bridge_loops(bm, f_arch_flange, f_arch_tub, mat_index=1)
    bridge_loops(bm, r_arch_out, r_arch_flange, mat_index=1)
    bridge_loops(bm, r_arch_flange, r_arch_tub, mat_index=1)

    # Seal inner wheel tub backplanes cleanly (using exact floorpan hub at Z = 0.148 m!)
    f_hub = bm.verts.new((FRONT_AXLE_X, 0.525, GROUND_CLEARANCE_M))
    r_hub = bm.verts.new((REAR_AXLE_X,  0.525, GROUND_CLEARANCE_M))
    for i in range(len(f_arch_tub) - 1):
        bm.faces.new([f_arch_tub[i], f_arch_tub[i + 1], f_hub]).material_index = 1
        bm.faces.new([r_arch_tub[i], r_arch_tub[i + 1], r_hub]).material_index = 1

    # Smooth 17-vertex outer surround loops matching arch_out 1-to-1!
    # Key landmarks at indices:
    #   0: bottom rear of front arch (rocker join)
    #   2..3: front fender door seam lower / mid
    #   5..6: front fender upper shoulder
    #   8: crest directly over axle (90 deg)
    #   11: front fender headlamp brow
    #   13: front fender headlamp tip
    #   15: front bumper cheek side
    #   16: front bumper lower corner
    def interp_ring(anchors: list[tuple[int, tuple[float, float, float]]]) -> list[bmesh.types.BMVert]:
        pts: list[tuple[float, float, float] | None] = [None] * 17
        for idx, pt in anchors:
            pts[idx] = pt
        for a, b in zip(anchors, anchors[1:]):
            i0, p0 = a
            i1, p1 = b
            for k in range(i0 + 1, i1):
                t = (k - i0) / (i1 - i0)
                pts[k] = (
                    p0[0] + t * (p1[0] - p0[0]),
                    p0[1] + t * (p1[1] - p0[1]),
                    p0[2] + t * (p1[2] - p0[2]),
                )
        return [bm.verts.new(p) for p in pts]  # type: ignore[arg-type]

    f_surr = interp_ring([
        (0,  (0.915, 0.855, 0.156)),   # rocker join
        (2,  (0.840, 0.866, 0.305)),   # front fender lower crease
        (4,  (0.790, 0.889, 0.550)),   # front fender mid bulge
        (6,  (0.870, 0.858, 0.862)),   # front fender shoulder rear
        (8,  (1.350, 0.850, 0.848)),   # front fender crest over axle
        (10, (1.680, 0.822, 0.808)),   # front fender headlamp brow
        (13, (1.965, 0.785, 0.692)),   # front fender headlamp outer tip
        (15, (2.045, 0.805, 0.450)),   # front bumper cheek outer wrap
        (16, (1.930, 0.812, 0.172)),   # front bumper lower arch lip
    ])
    r_surr = interp_ring([
        (0,  (-1.985, 0.802, 0.218)),  # rear bumper lower valance corner
        (2,  (-2.075, 0.828, 0.455)),  # rear bumper side corner mid
        (4,  (-2.035, 0.818, 0.775)),  # rear quarter taillight outer wing
        (6,  (-1.785, 0.834, 0.962)),  # rear quarter shoulder rear
        (8,  (-1.350, 0.860, 0.932)),  # rear quarter crest over axle
        (10, (-1.015, 0.866, 0.912)),  # rear door / quarter upper seam
        (12, (-0.880, 0.889, 0.550)),  # rear door mid bulge
        (14, (-0.890, 0.844, 0.305)),  # rear door lower undercut crease
        (16, (-0.925, 0.855, 0.155)),  # rocker rear corner
    ])
    bridge_loops(bm, f_surr, f_arch_out, mat_index=0)
    bridge_loops(bm, r_surr, r_arch_out, mat_index=0)

    # ------------------------------------------------------------------
    # B. Side Door Zone + Underbody Floorpan (X = +0.76 -> -0.92)
    # ------------------------------------------------------------------
    f_belt_out = bm.verts.new((0.760, 0.818, 0.948))
    f_belt_in  = bm.verts.new((0.760, 0.785, 0.948))
    f_rock_in  = bm.verts.new((0.915, 0.720, 0.148))

    r_belt_out = bm.verts.new((-1.020, 0.822, 0.996))
    r_belt_in  = bm.verts.new((-1.020, 0.788, 0.996))
    r_rock_in  = bm.verts.new((-0.925, 0.720, 0.148))

    # Note f_surr indices 0, 2, 4, 6 join side doors! We skip 1, 3, 5 cleanly or keep 5 vertical door rows:
    # Let's bridge f_surr[0..6] directly via exact matching 5-point door columns!
    # Wait: f_surr[0..6] has 7 points (0,1,2,3,4,5,6) and r_surr[16..10] has 7 points (16,15,14,13,12,11,10)!
    # Using all 7 points per side column keeps 100% quad continuity with ZERO T-junctions!
    def side_col_7(x_sill: float, x_mid: float, x_belt: float, z_sh: float, z_belt: float, y_bulge: float) -> list[bmesh.types.BMVert]:
        p0 = (x_sill, 0.720, 0.148)
        p1 = (x_sill, 0.855, 0.155)
        p2 = (x_mid,  0.840, 0.305)
        p3 = (x_mid,  y_bulge, 0.550)
        p4 = (x_mid,  0.864, z_sh)
        p5 = (x_belt, 0.820, z_belt)
        p6 = (x_belt, 0.786, z_belt)
        # Insert mid-interpolated verts between p1-p2, p2-p3, p3-p4 to match 7 arch points!
        def mid(a, b):
            return ((a[0]+b[0])*0.5, (a[1]+b[1])*0.5, (a[2]+b[2])*0.5)
        return [
            bm.verts.new(p0),
            bm.verts.new(p1),
            bm.verts.new(mid(p1, p2)),
            bm.verts.new(p2),
            bm.verts.new(mid(p2, p3)),
            bm.verts.new(p3),
            bm.verts.new(mid(p3, p4)),
            bm.verts.new(p4),
            bm.verts.new(p5),
            bm.verts.new(p6),
        ]

    col_f_seam = [f_rock_in, f_surr[0], f_surr[1], f_surr[2], f_surr[3], f_surr[4], f_surr[5], f_surr[6], f_belt_out, f_belt_in]
    col_f_mid  = side_col_7(+0.34, +0.32, +0.30, 0.880, 0.950, 0.890)
    col_b_pil  = side_col_7(-0.26, -0.26, -0.26, 0.895, 0.964, 0.890)
    col_r_mid  = side_col_7(-0.62, -0.62, -0.64, 0.908, 0.982, 0.890)
    col_r_seam = [r_rock_in, r_surr[16], r_surr[15], r_surr[14], r_surr[13], r_surr[12], r_surr[11], r_surr[10], r_belt_out, r_belt_in]

    side_cols = [col_f_seam, col_f_mid, col_b_pil, col_r_mid, col_r_seam]
    for k in range(len(side_cols) - 1):
        bridge_loops(bm, side_cols[k], side_cols[k + 1], mat_index=0)

    add_crease([c[1] for c in side_cols], hard=False)
    add_crease([c[3] for c in side_cols], hard=False)
    add_crease([c[7] for c in side_cols], hard=False)
    add_crease([c[8] for c in side_cols], hard=True)
    add_crease([c[9] for c in side_cols], hard=True)

    # Underbody center spine between axles (Z = 0.148 m exact representative clearance)
    floor_center_cols = [bm.verts.new((c[0].co.x, 0.000, GROUND_CLEARANCE_M)) for c in side_cols]
    for k in range(len(side_cols) - 1):
        bm.faces.new([floor_center_cols[k], floor_center_cols[k + 1], side_cols[k + 1][0], side_cols[k][0]]).material_index = 1

    # Seal rocker-to-wheel-arch bottom transitions cleanly (zero boundary holes!)
    bm.faces.new([col_f_seam[0], f_surr[0], f_arch_out[0], f_arch_flange[0]]).material_index = 1
    bm.faces.new([col_f_seam[0], f_arch_flange[0], f_arch_tub[0], f_hub]).material_index = 1
    bm.faces.new([col_r_seam[0], r_hub, r_arch_tub[-1], r_arch_flange[-1]]).material_index = 1
    bm.faces.new([col_r_seam[0], r_arch_flange[-1], r_arch_out[-1], r_surr[16]]).material_index = 1

    # ------------------------------------------------------------------
    # C. Upper Front Fender, Sleek Hood & Front Fascia
    # ------------------------------------------------------------------
    # Bridge f_surr[6..10] -> [f_belt_out, f_belt_ax, f_belt_hl] cleanly using 5 pts (indices 6,7,8,9,10)
    f_belt_7  = bm.verts.new((1.110, 0.815, 0.922))
    f_belt_ax = bm.verts.new((FRONT_AXLE_X, 0.812, 0.892))
    f_belt_9  = bm.verts.new((1.515, 0.798, 0.868))
    f_belt_hl = bm.verts.new((1.685, 0.778, 0.842))

    f_belt_7_in  = bm.verts.new((1.110, 0.768, 0.924))
    f_belt_ax_in = bm.verts.new((FRONT_AXLE_X, 0.752, 0.896))
    f_belt_9_in  = bm.verts.new((1.515, 0.725, 0.872))
    f_belt_hl_in = bm.verts.new((1.685, 0.690, 0.846))

    f_belt_outer_loop = [f_belt_out, f_belt_7, f_belt_ax, f_belt_9, f_belt_hl]
    f_belt_inner_loop = [f_belt_in,  f_belt_7_in, f_belt_ax_in, f_belt_9_in, f_belt_hl_in]
    bridge_loops(bm, [f_surr[6], f_surr[7], f_surr[8], f_surr[9], f_surr[10]], f_belt_outer_loop, mat_index=0)
    bridge_loops(bm, f_belt_outer_loop, f_belt_inner_loop, mat_index=0)
    add_crease(f_belt_outer_loop, hard=True)

    # Hood: 6 rows x 5 cols matching f_belt_inner_loop!
    # Sleeker, lower Corolla hood profile (Z_cowl = 0.962 -> Z_axle = 0.892 -> Z_nose = 0.735)
    hood_r0 = [bm.verts.new((0.745, 0.000, 0.962)), bm.verts.new((0.750, 0.240, 0.960)), bm.verts.new((0.755, 0.480, 0.956)), bm.verts.new((0.760, 0.675, 0.952)), f_belt_in]
    hood_r1 = [bm.verts.new((1.110, 0.000, 0.928)), bm.verts.new((1.110, 0.235, 0.926)), bm.verts.new((1.110, 0.465, 0.920)), bm.verts.new((1.110, 0.665, 0.920)), f_belt_7_in]
    hood_r2 = [bm.verts.new((1.350, 0.000, 0.896)), bm.verts.new((1.350, 0.225, 0.894)), bm.verts.new((1.350, 0.450, 0.888)), bm.verts.new((1.350, 0.645, 0.888)), f_belt_ax_in]
    hood_r3 = [bm.verts.new((1.525, 0.000, 0.870)), bm.verts.new((1.522, 0.215, 0.868)), bm.verts.new((1.520, 0.430, 0.862)), bm.verts.new((1.518, 0.618, 0.864)), f_belt_9_in]
    hood_r4 = [bm.verts.new((1.720, 0.000, 0.838)), bm.verts.new((1.715, 0.200, 0.835)), bm.verts.new((1.705, 0.405, 0.830)), bm.verts.new((1.695, 0.585, 0.836)), f_belt_hl_in]
    hood_r5 = [bm.verts.new((2.222, 0.000, 0.735)), bm.verts.new((2.202, 0.165, 0.735)), bm.verts.new((2.155, 0.340, 0.732)), bm.verts.new((2.075, 0.545, 0.732)), bm.verts.new((1.950, 0.715, 0.736))]

    hood_grid = [hood_r0, hood_r1, hood_r2, hood_r3, hood_r4, hood_r5]
    grid_to_faces(bm, hood_grid, mat_index=0)
    add_crease([r[3] for r in hood_grid], hard=False)
    add_crease([r[1] for r in hood_grid], hard=False)
    add_crease(hood_r5, hard=True)

    # Connect outer hood nose corner hood_r5[4] cleanly to f_surr[10..13] (headlight upper fender edge)
    bm.faces.new([f_belt_hl, f_surr[10], f_surr[11], hood_r5[4]]).material_index = 0
    bm.faces.new([f_surr[11], f_surr[12], f_surr[13], hood_r5[4]]).material_index = 0
    bm.faces.new([f_belt_hl, hood_r5[4], f_belt_hl_in]).material_index = 0

    # Front Fascia: Recessed Upper Grille & Recessed Headlight Socket (cols 0..4)
    pocket_top = [
        bm.verts.new((2.195, 0.000, 0.712)),
        bm.verts.new((2.175, 0.165, 0.712)),
        bm.verts.new((2.125, 0.340, 0.708)),
        bm.verts.new((2.035, 0.555, 0.710)),
        bm.verts.new((1.940, 0.742, 0.710)),
    ]
    hb = [
        bm.verts.new((2.262, 0.000, 0.658)),
        bm.verts.new((2.218, 0.175, 0.662)),
        bm.verts.new((2.175, 0.345, 0.652)),
        bm.verts.new((2.092, 0.575, 0.665)),
        f_surr[13],
    ]
    # Bridge hood_r5 -> pocket_top -> hb (outer corner connects cleanly to f_surr[13]!)
    bridge_loops(bm, hood_r5, pocket_top, mat_index=1)
    bridge_loops(bm, pocket_top, hb, mat_index=1)
    bm.faces.new([hood_r5[4], f_surr[13], pocket_top[4]]).material_index = 1
    add_crease(hb, hard=True)

    # Upper Bumper Bridge (X_max ~ +2.285 after Subsurf!)
    bm_top = [
        bm.verts.new((2.288, 0.000, 0.592)),
        bm.verts.new((2.268, 0.210, 0.588)),
        bm.verts.new((2.225, 0.435, 0.580)),
        bm.verts.new((2.148, 0.642, 0.576)),
        f_surr[14],
    ]
    bridge_loops(bm, hb, bm_top, mat_index=0)
    add_crease(bm_top[:4], hard=True)

    # Recessed Lower Trapezoidal Grille & Sculpted C-Cheeks (deeper pocket -> zero plate clipping!)
    bm_mid = [
        bm.verts.new((2.148, 0.000, 0.400)),
        bm.verts.new((2.142, 0.235, 0.400)),
        bm.verts.new((2.128, 0.495, 0.398)),
        bm.verts.new((2.178, 0.682, 0.420)),
        f_surr[15],
    ]
    for j in range(4):
        m_idx = 1 if j < 2 else 0
        bm.faces.new([bm_top[j], bm_top[j + 1], bm_mid[j + 1], bm_mid[j]]).material_index = m_idx

    bm_bot = [
        bm.verts.new((2.212, 0.000, 0.228)),
        bm.verts.new((2.198, 0.270, 0.228)),
        bm.verts.new((2.155, 0.562, 0.232)),
        bm.verts.new((2.125, 0.728, 0.245)),
        bm.verts.new((1.995, 0.808, 0.310)),
    ]
    for j in range(4):
        m_idx = 1 if j < 2 else 0
        bm.faces.new([bm_mid[j], bm_mid[j + 1], bm_bot[j + 1], bm_bot[j]]).material_index = m_idx
    add_crease(bm_bot, hard=True)

    chin = [
        bm.verts.new((2.248, 0.000, 0.172)),
        bm.verts.new((2.228, 0.272, 0.172)),
        bm.verts.new((2.175, 0.565, 0.172)),
        bm.verts.new((2.100, 0.742, 0.172)),
        f_surr[16],
    ]
    bridge_loops(bm, bm_bot, chin, mat_index=0)
    bm.faces.new([f_surr[15], f_surr[16], bm_bot[4]]).material_index = 0

    front_tray_back = [
        bm.verts.new((FRONT_AXLE_X, 0.000, GROUND_CLEARANCE_M)),
        bm.verts.new((FRONT_AXLE_X, 0.265, GROUND_CLEARANCE_M)),
        f_hub,
    ]
    bm.faces.new([chin[0], front_tray_back[0], front_tray_back[1], chin[1]]).material_index = 1
    bm.faces.new([chin[1], front_tray_back[1], front_tray_back[2], chin[2]]).material_index = 1
    bm.faces.new([chin[2], front_tray_back[2], f_arch_tub[-1], chin[3]]).material_index = 1
    bm.faces.new([chin[3], f_arch_tub[-1], f_arch_flange[-1], f_arch_out[-1]]).material_index = 1
    bm.faces.new([chin[3], f_arch_out[-1], chin[4]]).material_index = 1
    bm.faces.new([floor_center_cols[0], front_tray_back[0], front_tray_back[1], col_f_seam[0]]).material_index = 1
    bm.faces.new([col_f_seam[0], front_tray_back[1], front_tray_back[2]]).material_index = 1

    # ------------------------------------------------------------------
    # D. Rear Quarter, 3-Box Trunk Deck, Taillight Pockets & Rear Bumper
    # ------------------------------------------------------------------
    r_belt_9     = bm.verts.new((-1.180, 0.818, 1.006))
    r_belt_ax    = bm.verts.new((REAR_AXLE_X, 0.818, 1.016))
    r_belt_7     = bm.verts.new((-1.560, 0.805, 1.028))
    r_belt_cp    = bm.verts.new((-1.785, 0.780, 1.040))

    r_belt_9_in  = bm.verts.new((-1.180, 0.778, 1.008))
    r_belt_ax_in = bm.verts.new((REAR_AXLE_X, 0.772, 1.018))
    r_belt_7_in  = bm.verts.new((-1.560, 0.742, 1.032))
    r_belt_cp_in = bm.verts.new((-1.785, 0.705, 1.042))

    r_belt_outer_loop = [r_belt_out, r_belt_9, r_belt_ax, r_belt_7, r_belt_cp]
    r_belt_inner_loop = [r_belt_in,  r_belt_9_in, r_belt_ax_in, r_belt_7_in, r_belt_cp_in]
    bridge_loops(bm, [r_surr[10], r_surr[9], r_surr[8], r_surr[7], r_surr[6]], r_belt_outer_loop, mat_index=0)
    bridge_loops(bm, r_belt_outer_loop, r_belt_inner_loop, mat_index=0)
    add_crease(r_belt_outer_loop, hard=True)

    # Distinct 3-Box Trunk Decklid (X = -1.785 to -2.288, Z ~ 1.042 -> 1.034 -> 1.040)
    trunk_r0 = [
        bm.verts.new((-1.800, 0.000, 1.042)),
        bm.verts.new((-1.796, 0.245, 1.042)),
        bm.verts.new((-1.790, 0.490, 1.042)),
        r_belt_cp_in,
    ]
    trunk_r1 = [
        bm.verts.new((-2.045, 0.000, 1.036)),
        bm.verts.new((-2.040, 0.240, 1.035)),
        bm.verts.new((-2.028, 0.480, 1.030)),
        bm.verts.new((-2.010, 0.715, 1.018)),
    ]
    trunk_r2 = [
        bm.verts.new((-2.288, 0.000, 1.040)),
        bm.verts.new((-2.280, 0.235, 1.038)),
        bm.verts.new((-2.260, 0.465, 1.028)),
        bm.verts.new((-2.208, 0.692, 1.005)),
    ]
    grid_to_faces(bm, [trunk_r0, trunk_r1, trunk_r2], mat_index=0)
    add_crease(trunk_r2, hard=True)

    bm.faces.new([r_belt_cp, trunk_r0[3], trunk_r1[3], r_surr[6]]).material_index = 0
    bm.faces.new([r_surr[6], trunk_r1[3], trunk_r2[3], r_surr[5]]).material_index = 0
    bm.faces.new([r_surr[5], trunk_r2[3], r_surr[4]]).material_index = 0

    # Trunk Vertical Face & Tightly Contoured Recessed Taillight Pockets (cols 0..2 match Taillights!)
    tl_top = [
        bm.verts.new((-2.298, 0.000, 0.960)),
        bm.verts.new((-2.292, 0.250, 0.958)),
        bm.verts.new((-2.255, 0.460, 0.952)),   # recessed +25 mm forward for taillight socket!
        bm.verts.new((-2.175, 0.700, 0.938)),
    ]
    bridge_loops(bm, trunk_r2, tl_top, mat_index=0)
    bm.faces.new([trunk_r2[3], tl_top[3], r_surr[4]]).material_index = 0
    add_crease(tl_top, hard=True)

    tl_bot = [
        bm.verts.new((-2.296, 0.000, 0.858)),
        bm.verts.new((-2.290, 0.258, 0.858)),
        bm.verts.new((-2.248, 0.472, 0.854)),
        bm.verts.new((-2.162, 0.720, 0.848)),
    ]
    for j in range(3):
        m_idx = 1 if j >= 1 else 0  # body color center trunk, dark trim inside taillight sockets only!
        bm.faces.new([tl_top[j], tl_top[j + 1], tl_bot[j + 1], tl_bot[j]]).material_index = m_idx
    bm.faces.new([tl_top[3], tl_bot[3], r_surr[4]]).material_index = 1
    add_crease(tl_bot, hard=True)

    # Trunk Lower Body & Subtle Plate Pocket (ALL body-colored mat_index = 0!)
    plate_bot = [
        bm.verts.new((-2.275, 0.000, 0.652)),
        bm.verts.new((-2.272, 0.215, 0.652)),
        bm.verts.new((-2.278, 0.485, 0.654)),
        bm.verts.new((-2.192, 0.742, 0.658)),
    ]
    bridge_loops(bm, tl_bot, plate_bot, mat_index=0)
    bm.faces.new([tl_bot[3], plate_bot[3], r_surr[3], r_surr[4]]).material_index = 0
    add_crease(plate_bot, hard=True)

    # Rear Bumper Peak (calibrated so evaluated X_min = -2.345 m!)
    rb_peak = [
        bm.verts.new((-2.347, 0.000, 0.542)),
        bm.verts.new((-2.340, 0.240, 0.542)),
        bm.verts.new((-2.302, 0.505, 0.538)),
        bm.verts.new((-2.205, 0.752, 0.532)),
    ]
    bridge_loops(bm, plate_bot, rb_peak, mat_index=0)
    bm.faces.new([plate_bot[3], rb_peak[3], r_surr[2], r_surr[3]]).material_index = 0
    add_crease(rb_peak, hard=False)

    rb_val_top = [
        bm.verts.new((-2.328, 0.000, 0.312)),
        bm.verts.new((-2.320, 0.260, 0.312)),
        bm.verts.new((-2.280, 0.530, 0.310)),
        bm.verts.new((-2.172, 0.765, 0.314)),
    ]
    bridge_loops(bm, rb_peak, rb_val_top, mat_index=0)
    bm.faces.new([rb_peak[3], rb_val_top[3], r_surr[1], r_surr[2]]).material_index = 0
    add_crease(rb_val_top, hard=True)

    rb_bot = [
        bm.verts.new((-2.286, 0.000, 0.214)),
        bm.verts.new((-2.278, 0.265, 0.214)),
        bm.verts.new((-2.238, 0.538, 0.214)),
        bm.verts.new((-2.125, 0.758, 0.218)),
    ]
    bridge_loops(bm, rb_val_top, rb_bot, mat_index=1)
    bm.faces.new([rb_val_top[3], rb_bot[3], r_surr[0], r_surr[1]]).material_index = 1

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

    # ------------------------------------------------------------------
    # E. GREENHOUSE (Graceful 5-Station Roof, Clean 3D-Tubular Pillars -> 0 NM Edges!)
    # ------------------------------------------------------------------
    # Key rule for 100% manifold skin: A-pillar, roof rail, and C-pillar form a true
    # continuous outer/inner ridge (no edge ever shared by 3 faces!).
    # At the front cowl & rear deck, outer beltline stays continuous across X, while
    # the A-pillar and C-pillar rise from dedicated door-side sill vertices (a_base_r / c_base_f)
    # and inner cowl/deck corners (cowl_step[3] / rw_bot_step[3]).
    roof_stations = [
        (+0.080, 1.406, 1.402, 1.392, 1.378, 0.556),
        (-0.200, 1.448, 1.443, 1.430, 1.412, 0.560),
        (-0.460, 1.456, 1.450, 1.436, 1.416, 0.560),
        (-0.780, 1.438, 1.432, 1.418, 1.398, 0.560),
        (-1.080, 1.394, 1.388, 1.376, 1.356, 0.556),
    ]
    roof_grid = [
        [
            bm.verts.new((rx, 0.000, z0)),
            bm.verts.new((rx, 0.210, z1)),
            bm.verts.new((rx, 0.420, z2)),
            bm.verts.new((rx, yr,    z3)),
        ]
        for (rx, z0, z1, z2, z3, yr) in roof_stations
    ]
    grid_to_faces(bm, roof_grid, mat_index=0)
    add_crease([r[3] for r in roof_grid], hard=False)

    # Windshield recessed backing (hood_r0 -> cowl_step -> ws_mid_back -> ws_top_back -> roof_grid[0]):
    cowl_step = [
        bm.verts.new((0.715, 0.000, 0.946)),
        bm.verts.new((0.720, 0.235, 0.944)),
        bm.verts.new((0.730, 0.460, 0.940)),
        bm.verts.new((0.742, 0.672, 0.936)),
    ]
    bridge_loops(bm, hood_r0[:4], cowl_step, mat_index=1)
    # Connect outer hood edge (hood_r0[3], hood_r0[4]=f_belt_in) cleanly into cowl_step[3] & A-pillar front!
    a_mid_side  = bm.verts.new((0.405, 0.662, 1.186))
    ws_mid_back = [
        bm.verts.new((0.390, 0.000, 1.186)),
        bm.verts.new((0.395, 0.220, 1.182)),
        bm.verts.new((0.405, 0.435, 1.174)),
        bm.verts.new((0.415, 0.635, 1.174)),
    ]
    ws_top_back = [
        bm.verts.new((0.085, 0.000, 1.382)),
        bm.verts.new((0.085, 0.210, 1.378)),
        bm.verts.new((0.085, 0.415, 1.368)),
        bm.verts.new((0.085, 0.530, 1.356)),
    ]
    grid_to_faces(bm, [cowl_step, ws_mid_back, ws_top_back], mat_index=1)
    bridge_loops(bm, ws_top_back, roof_grid[0], mat_index=0)

    # Rear Window recessed backing:
    rw_top_back = [
        bm.verts.new((-1.085, 0.000, 1.370)),
        bm.verts.new((-1.085, 0.210, 1.366)),
        bm.verts.new((-1.085, 0.415, 1.354)),
        bm.verts.new((-1.085, 0.525, 1.338)),
    ]
    rw_mid_back = [
        bm.verts.new((-1.460, 0.000, 1.202)),
        bm.verts.new((-1.460, 0.220, 1.198)),
        bm.verts.new((-1.460, 0.440, 1.188)),
        bm.verts.new((-1.460, 0.618, 1.184)),
    ]
    rw_bot_step = [
        bm.verts.new((-1.775, 0.000, 1.028)),
        bm.verts.new((-1.772, 0.240, 1.028)),
        bm.verts.new((-1.768, 0.485, 1.028)),
        bm.verts.new((-1.765, 0.680, 1.028)),
    ]
    bridge_loops(bm, roof_grid[-1], rw_top_back, mat_index=0)
    grid_to_faces(bm, [rw_top_back, rw_mid_back, rw_bot_step], mat_index=1)
    bridge_loops(bm, rw_bot_step[:3], trunk_r0[:3], mat_index=1)

    sw_rail = [
        bm.verts.new((0.080,  0.544, 1.362)),
        bm.verts.new((-0.200, 0.546, 1.394)),
        bm.verts.new((-0.460, 0.546, 1.398)),
        bm.verts.new((-0.780, 0.546, 1.380)),
        bm.verts.new((-1.080, 0.544, 1.340)),
    ]
    c_mid_side = bm.verts.new((-1.460, 0.638, 1.198))

    # 1) Roof rail bevel connecting roof_grid[*][3] to sw_rail (edges roof_grid[*][3] currently have 1 face!)
    for i in range(len(roof_grid) - 1):
        bm.faces.new([roof_grid[i][3], roof_grid[i + 1][3], sw_rail[i + 1], sw_rail[i]]).material_index = 0
    # Corner transitions at windshield top & rear window top (edges roof_grid[0][3]..ws_top_back[3] and roof_grid[-1][3]..rw_top_back[3] currently have 1 face!)
    bm.faces.new([roof_grid[0][3], sw_rail[0], ws_top_back[3]]).material_index = 0
    bm.faces.new([roof_grid[-1][3], rw_top_back[3], sw_rail[-1]]).material_index = 0

    # 2) A-pillar strip bridging windshield outer edge (cowl_step[3], ws_mid_back[3], ws_top_back[3]) to side-window front edge:
    # Notice (hood_r0[3], f_belt_in) has 1 face, (hood_r0[3], cowl_step[3]) has 1 face,
    # (cowl_step[3], ws_mid_back[3]) has 1 face, (ws_mid_back[3], ws_top_back[3]) has 1 face!
    bm.faces.new([hood_r0[3], f_belt_in, a_mid_side, cowl_step[3]]).material_index = 1
    bm.faces.new([cowl_step[3], a_mid_side, ws_mid_back[3]]).material_index = 1
    bm.faces.new([a_mid_side, sw_rail[0], ws_top_back[3], ws_mid_back[3]]).material_index = 0

    # 3) Side window dark backing connecting beltline inner loop (1 face each!) to (a_mid_side, sw_rail[0..4], c_mid_side):
    bm.faces.new([f_belt_in, col_f_mid[9], sw_rail[0], a_mid_side]).material_index = 1
    bm.faces.new([col_f_mid[9], col_b_pil[9], sw_rail[2], sw_rail[1]]).material_index = 1
    bm.faces.new([col_f_mid[9], sw_rail[1], sw_rail[0]]).material_index = 1
    bm.faces.new([col_b_pil[9], col_r_mid[9], sw_rail[3], sw_rail[2]]).material_index = 1
    bm.faces.new([col_r_mid[9], r_belt_in, sw_rail[4], sw_rail[3]]).material_index = 1
    bm.faces.new([r_belt_in, r_belt_9_in, r_belt_ax_in, sw_rail[4]]).material_index = 1
    bm.faces.new([sw_rail[4], r_belt_ax_in, c_mid_side, rw_top_back[3]]).material_index = 1
    bm.faces.new([r_belt_ax_in, r_belt_7_in, r_belt_cp_in, c_mid_side]).material_index = 1

    # 4) C-pillar strip closing (rw_top_back[3], rw_mid_back[3], rw_bot_step[3]) cleanly to (c_mid_side, r_belt_cp_in, trunk_r0[2]):
    bm.faces.new([rw_top_back[3], c_mid_side, rw_mid_back[3]]).material_index = 0
    bm.faces.new([c_mid_side, r_belt_cp_in, rw_bot_step[3], rw_mid_back[3]]).material_index = 1
    bm.faces.new([rw_bot_step[2], rw_bot_step[3], r_belt_cp_in, trunk_r0[2]]).material_index = 1

    apply_crease_pairs(bm, hard_pairs, soft_pairs)
    obj = finish_bmesh_to_object(bm, "Vehicle_Body", col_body, root, [mats["body"], mats["trim"]], smooth=True)
    add_mirror_subsurf(obj, subsurf_levels=2, use_mirror=True)
    return obj


# ---------------------------------------------------------------------------
# 2. SIDE MIRRORS (Door-Mounted Corolla XEi Mirrors, Estimate ~2.056 m span)
# ---------------------------------------------------------------------------
def build_side_mirrors(
    col_body: bpy.types.Collection,
    root: bpy.types.Object,
    mats: dict[str, bpy.types.Material],
) -> bpy.types.Object:
    bm = bmesh.new()

    # Stalk seated on front door below A-pillar triangle (X ~ 0.56, Z ~ 0.93..0.99)
    s0 = [bm.verts.new(p) for p in [(0.61, 0.785, 0.925), (0.52, 0.785, 0.925), (0.52, 0.785, 0.962), (0.61, 0.785, 0.962)]]
    s1 = [bm.verts.new(p) for p in [(0.59, 0.855, 0.965), (0.50, 0.855, 0.965), (0.50, 0.855, 0.998), (0.59, 0.855, 0.998)]]
    for i in range(4):
        bm.faces.new([s0[i], s0[(i + 1) % 4], s1[(i + 1) % 4], s1[i]]).material_index = 1
    bm.faces.new(list(reversed(s0))).material_index = 1
    bm.faces.new(s1).material_index = 1

    # Aerodynamic mirror housing extending to Y ~ 1.028 m evaluated (~2.056 m total span)
    y_in, y_mid, y_out = 0.840, 0.945, 1.036
    z_bot, z_top = 0.965, 1.072
    ring_in = [
        bm.verts.new((0.600, y_in, z_bot + 0.01)),
        bm.verts.new((0.455, y_in, z_bot + 0.01)),
        bm.verts.new((0.455, y_in, z_top - 0.01)),
        bm.verts.new((0.600, y_in, z_top - 0.01)),
    ]
    ring_mid = [
        bm.verts.new((0.585, y_mid, z_bot)),
        bm.verts.new((0.440, y_mid, z_bot)),
        bm.verts.new((0.440, y_mid, z_top)),
        bm.verts.new((0.585, y_mid, z_top)),
    ]
    ring_out = [
        bm.verts.new((0.545, y_out, z_bot + 0.018)),
        bm.verts.new((0.425, y_out, z_bot + 0.018)),
        bm.verts.new((0.425, y_out, z_top - 0.018)),
        bm.verts.new((0.545, y_out, z_top - 0.018)),
    ]
    for i in range(4):
        j = (i + 1) % 4
        bm.faces.new([ring_in[i], ring_in[j], ring_mid[j], ring_mid[i]]).material_index = 0
        m_i = 1 if i == 1 else 0
        bm.faces.new([ring_mid[i], ring_mid[j], ring_out[j], ring_out[i]]).material_index = m_i
    bm.faces.new(list(reversed(ring_in))).material_index = 0
    bm.faces.new(ring_out).material_index = 0

    obj = finish_bmesh_to_object(bm, "Side_Mirrors", col_body, root, [mats["body"], mats["trim"]], smooth=True)
    add_mirror_subsurf(obj, subsurf_levels=2, use_mirror=True, merge_thresh=0.0001)
    return obj


# ---------------------------------------------------------------------------
# 3. GLAZING (Windshield, Rear_Window, Side_Windows — Zero Backing Intersect!)
# ---------------------------------------------------------------------------
def build_glazing(
    col_glass: bpy.types.Collection,
    root: bpy.types.Object,
    mats: dict[str, bpy.types.Material],
) -> list[bpy.types.Object]:
    objs = []

    # Windshield (sits >= 16 mm proud of ws_*_back!)
    bm_ws = bmesh.new()
    ws_grid = [
        [
            bm_ws.verts.new((0.735, 0.000, 0.964)),
            bm_ws.verts.new((0.740, 0.240, 0.962)),
            bm_ws.verts.new((0.748, 0.470, 0.958)),
            bm_ws.verts.new((0.758, 0.720, 0.954)),
        ],
        [
            bm_ws.verts.new((0.415, 0.000, 1.198)),
            bm_ws.verts.new((0.418, 0.230, 1.194)),
            bm_ws.verts.new((0.425, 0.450, 1.186)),
            bm_ws.verts.new((0.432, 0.665, 1.186)),
        ],
        [
            bm_ws.verts.new((0.085, 0.000, 1.400)),
            bm_ws.verts.new((0.085, 0.215, 1.396)),
            bm_ws.verts.new((0.085, 0.425, 1.386)),
            bm_ws.verts.new((0.085, 0.545, 1.374)),
        ],
    ]
    grid_to_faces(bm_ws, ws_grid, mat_index=0)
    ws_obj = finish_bmesh_to_object(bm_ws, "Windshield", col_glass, root, [mats["glass"]], smooth=True, recalc_normals=False)
    add_mirror_subsurf(ws_obj, subsurf_levels=2, use_mirror=True)
    objs.append(ws_obj)

    # Rear_Window (sits >= 16 mm proud of rw_*_back!)
    bm_rw = bmesh.new()
    rw_grid = [
        [
            bm_rw.verts.new((-1.085, 0.000, 1.388)),
            bm_rw.verts.new((-1.085, 0.215, 1.383)),
            bm_rw.verts.new((-1.085, 0.425, 1.372)),
            bm_rw.verts.new((-1.085, 0.538, 1.354)),
        ],
        [
            bm_rw.verts.new((-1.455, 0.000, 1.222)),
            bm_rw.verts.new((-1.455, 0.225, 1.218)),
            bm_rw.verts.new((-1.455, 0.445, 1.208)),
            bm_rw.verts.new((-1.455, 0.652, 1.208)),
        ],
        [
            bm_rw.verts.new((-1.792, 0.000, 1.044)),
            bm_rw.verts.new((-1.790, 0.242, 1.044)),
            bm_rw.verts.new((-1.786, 0.488, 1.044)),
            bm_rw.verts.new((-1.782, 0.700, 1.044)),
        ],
    ]
    grid_to_faces(bm_rw, rw_grid, mat_index=0)
    rw_obj = finish_bmesh_to_object(bm_rw, "Rear_Window", col_glass, root, [mats["glass"]], smooth=True, recalc_normals=False)
    add_mirror_subsurf(rw_obj, subsurf_levels=2, use_mirror=True)
    objs.append(rw_obj)

    # Side_Windows (hugging the 5-station roof arch + rising Corolla wedge beltline + C-pillar kink!)
    bm_sw = bmesh.new()
    sw_bot = [
        bm_sw.verts.new((0.720,  0.778, 0.955)),
        bm_sw.verts.new((0.300,  0.788, 0.955)),
        bm_sw.verts.new((-0.260, 0.788, 0.968)),
        bm_sw.verts.new((-0.640, 0.788, 0.985)),
        bm_sw.verts.new((-1.020, 0.788, 1.000)),
        bm_sw.verts.new((-1.350, 0.778, 1.022)),
        bm_sw.verts.new((-1.615, 0.742, 1.052)),   # Corolla C-pillar upward glass kink!
    ]
    sw_mid = [
        bm_sw.verts.new((0.550,  0.722, 1.080)),
        bm_sw.verts.new((0.180,  0.688, 1.185)),
        bm_sw.verts.new((-0.260, 0.684, 1.202)),
        bm_sw.verts.new((-0.640, 0.686, 1.192)),
        bm_sw.verts.new((-1.020, 0.688, 1.170)),
        bm_sw.verts.new((-1.320, 0.702, 1.138)),
        bm_sw.verts.new((-1.500, 0.712, 1.106)),
    ]
    sw_top = [
        bm_sw.verts.new((0.430,  0.665, 1.190)),
        bm_sw.verts.new((0.080,  0.562, 1.368)),
        bm_sw.verts.new((-0.200, 0.560, 1.398)),
        bm_sw.verts.new((-0.460, 0.560, 1.402)),
        bm_sw.verts.new((-0.780, 0.560, 1.384)),
        bm_sw.verts.new((-1.080, 0.564, 1.345)),
        bm_sw.verts.new((-1.410, 0.665, 1.215)),
    ]
    grid_to_faces(bm_sw, [sw_bot, sw_mid, sw_top], mat_index=0)
    sw_obj = finish_bmesh_to_object(bm_sw, "Side_Windows", col_glass, root, [mats["glass"]], smooth=True, recalc_normals=False)
    add_mirror_subsurf(sw_obj, subsurf_levels=2, use_mirror=True)
    objs.append(sw_obj)

    return objs


# ---------------------------------------------------------------------------
# 4. LIGHTS (Swept Headlights, Wraparound Taillights, Round Fog Lights)
# ---------------------------------------------------------------------------
def build_lights(
    col_lights: bpy.types.Collection,
    root: bpy.types.Object,
    mats: dict[str, bpy.types.Material],
) -> list[bpy.types.Object]:
    objs = []

    # Headlights: bold expressive swept angular E210 housings seated in pockets
    bm_hl = bmesh.new()
    top_f = [
        bm_hl.verts.new((2.162, 0.340, 0.734)),
        bm_hl.verts.new((2.092, 0.545, 0.734)),
        bm_hl.verts.new((1.968, 0.725, 0.736)),
        bm_hl.verts.new((1.720, 0.818, 0.822)),
    ]
    bot_f = [
        bm_hl.verts.new((2.185, 0.338, 0.654)),
        bm_hl.verts.new((2.106, 0.568, 0.666)),
        bm_hl.verts.new((1.988, 0.788, 0.690)),
        bm_hl.verts.new((1.735, 0.828, 0.792)),
    ]
    top_b = [bm_hl.verts.new((v.co.x - 0.045, v.co.y - 0.025, v.co.z)) for v in top_f]
    bot_b = [bm_hl.verts.new((v.co.x - 0.045, v.co.y - 0.025, v.co.z)) for v in bot_f]
    bridge_loops(bm_hl, top_f, bot_f, mat_index=0)
    bridge_loops(bm_hl, bot_b, top_b, mat_index=1)
    bridge_loops(bm_hl, top_b, top_f, mat_index=1)
    bridge_loops(bm_hl, bot_f, bot_b, mat_index=1)
    bm_hl.faces.new([top_f[0], bot_f[0], bot_b[0], top_b[0]]).material_index = 1
    bm_hl.faces.new([top_f[-1], top_b[-1], bot_b[-1], bot_f[-1]]).material_index = 1

    hl_obj = finish_bmesh_to_object(bm_hl, "Headlights", col_lights, root, [mats["optics"], mats["trim"]], smooth=True)
    add_mirror_subsurf(hl_obj, subsurf_levels=1, use_mirror=True)
    objs.append(hl_obj)

    # Taillights: wraparound 2-piece horizontal Corolla XEi taillights (exact pocket match)
    bm_tl = bmesh.new()
    tl_top_f = [
        bm_tl.verts.new((-2.288, 0.258, 0.946)),
        bm_tl.verts.new((-2.275, 0.460, 0.944)),
        bm_tl.verts.new((-2.208, 0.715, 0.934)),
        bm_tl.verts.new((-2.025, 0.832, 0.830)),
    ]
    tl_mid_f = [
        bm_tl.verts.new((-2.292, 0.258, 0.900)),
        bm_tl.verts.new((-2.278, 0.462, 0.898)),
        bm_tl.verts.new((-2.208, 0.722, 0.888)),
        bm_tl.verts.new((-2.022, 0.834, 0.798)),
    ]
    tl_bot_f = [
        bm_tl.verts.new((-2.288, 0.270, 0.862)),
        bm_tl.verts.new((-2.272, 0.468, 0.860)),
        bm_tl.verts.new((-2.198, 0.728, 0.854)),
        bm_tl.verts.new((-2.020, 0.830, 0.774)),
    ]
    tl_top_b = [bm_tl.verts.new((v.co.x + 0.042, v.co.y - 0.020, v.co.z)) for v in tl_top_f]
    tl_bot_b = [bm_tl.verts.new((v.co.x + 0.042, v.co.y - 0.020, v.co.z)) for v in tl_bot_f]
    bridge_loops(bm_tl, tl_top_f, tl_mid_f, mat_index=0)
    bridge_loops(bm_tl, tl_mid_f, tl_bot_f, mat_index=2)   # distinct lower reverse/signal band!
    bridge_loops(bm_tl, tl_bot_b, tl_top_b, mat_index=1)
    bridge_loops(bm_tl, tl_top_b, tl_top_f, mat_index=1)
    bridge_loops(bm_tl, tl_bot_f, tl_bot_b, mat_index=1)
    bm_tl.faces.new([tl_top_f[0], tl_mid_f[0], tl_bot_f[0], tl_bot_b[0], tl_top_b[0]]).material_index = 1
    bm_tl.faces.new([tl_top_f[-1], tl_top_b[-1], tl_bot_b[-1], tl_bot_f[-1], tl_mid_f[-1]]).material_index = 1

    tl_obj = finish_bmesh_to_object(bm_tl, "Taillights", col_lights, root, [mats["optics"], mats["trim"], mats["accent"]], smooth=True)
    add_mirror_subsurf(tl_obj, subsurf_levels=1, use_mirror=True)
    objs.append(tl_obj)

    # Fog_Lights: round LED fog lamp pods seated cleanly on outer C-cheek corner (no burying!)
    bm_fg = bmesh.new()
    bmesh.ops.create_cone(
        bm_fg,
        cap_ends=True,
        cap_tris=False,
        segments=18,
        radius1=0.032,
        radius2=0.026,
        depth=0.042,
        matrix=Matrix.Translation((2.145, 0.678, 0.275)) @ Matrix.Rotation(math.radians(90.0), 4, "Y") @ Matrix.Rotation(math.radians(16.0), 4, "X"),
    )
    for f in bm_fg.faces:
        f.material_index = 0 if f.normal.x > 0.45 else 1
    fg_obj = finish_bmesh_to_object(bm_fg, "Fog_Lights", col_lights, root, [mats["optics"], mats["trim"]], smooth=True)
    add_mirror_subsurf(fg_obj, subsurf_levels=0, use_mirror=True)
    objs.append(fg_obj)

    return objs


# ---------------------------------------------------------------------------
# 5. TRIM (Upper Grille, Lower Trapezoidal Grille + Plate, Window Trim, Sills/Handles)
# ---------------------------------------------------------------------------
def build_trim(
    col_trim: bpy.types.Collection,
    root: bpy.types.Object,
    mats: dict[str, bpy.types.Material],
) -> list[bpy.types.Object]:
    objs = []

    # 5a. Grille_Upper: wing molding (Mirrored Y>=0, zero Y=0 cap) + separate full emblem boss!
    bm_gu = bmesh.new()
    for side in (+1.0, -1.0):
        wing_top = [
            bm_gu.verts.new((2.248, 0.000, 0.728)),
            bm_gu.verts.new((2.226, side * 0.170, 0.728)),
            bm_gu.verts.new((2.176, side * 0.340, 0.728)),
            bm_gu.verts.new((2.088, side * 0.560, 0.726)),
        ]
        wing_bot = [
            bm_gu.verts.new((2.256, 0.000, 0.708)),
            bm_gu.verts.new((2.232, side * 0.170, 0.710)),
            bm_gu.verts.new((2.182, side * 0.340, 0.712)),
            bm_gu.verts.new((2.092, side * 0.560, 0.714)),
        ]
        wing_back = [bm_gu.verts.new((v.co.x - 0.025, v.co.y, v.co.z)) for v in wing_top]
        wing_back_b = [bm_gu.verts.new((v.co.x - 0.025, v.co.y, v.co.z)) for v in wing_bot]
        if side > 0:
            bridge_loops(bm_gu, wing_top, wing_bot, mat_index=1)
            bridge_loops(bm_gu, wing_back, wing_top, mat_index=0)
            bridge_loops(bm_gu, wing_bot, wing_back_b, mat_index=0)
            bridge_loops(bm_gu, wing_back_b, wing_back, mat_index=0)
            bm_gu.faces.new([wing_top[-1], wing_back[-1], wing_back_b[-1], wing_bot[-1]]).material_index = 0
        else:
            bridge_loops(bm_gu, wing_bot, wing_top, mat_index=1)
            bridge_loops(bm_gu, wing_top, wing_back, mat_index=0)
            bridge_loops(bm_gu, wing_back_b, wing_bot, mat_index=0)
            bridge_loops(bm_gu, wing_back, wing_back_b, mat_index=0)
            bm_gu.faces.new([wing_top[-1], wing_bot[-1], wing_back_b[-1], wing_back[-1]]).material_index = 0

    bmesh.ops.create_icosphere(
        bm_gu,
        subdivisions=2,
        radius=0.044,
        matrix=Matrix.Translation((2.242, 0.000, 0.692)) @ Matrix.Diagonal((0.36, 1.36, 0.94, 1.0)),
    )
    gu_obj = finish_bmesh_to_object(bm_gu, "Grille_Upper", col_trim, root, [mats["trim"], mats["accent"]], smooth=True)
    add_mirror_subsurf(gu_obj, subsurf_levels=1, use_mirror=False)  # full-width manifold!
    objs.append(gu_obj)

    # 5b. Grille_Lower: recessed honeycomb-style slats + C-corner trim + flat vertical plate plinth!
    bm_gl = bmesh.new()
    for k in range(5):
        t = k / 4.0
        z_s = 0.255 + t * 0.272
        y_outer = 0.520 - t * 0.115
        x_front = 2.168 + t * 0.015
        make_box_prism(bm_gl, x_front - 0.028, x_front, 0.0, y_outer, z_s - 0.008, z_s + 0.008, mat_index=0, skip_y0_cap=True)

    for y_rib in [0.14, 0.28, 0.39]:
        make_box_prism(bm_gl, 2.142, 2.166, y_rib - 0.008, y_rib + 0.008, 0.242, 0.555, mat_index=0)

    # C-shaped metallic corner brackets hugging fog-light pockets flush on bumper cheek
    c_outer = [
        bm_gl.verts.new((2.155, 0.642, 0.562)),
        bm_gl.verts.new((2.184, 0.684, 0.425)),
        bm_gl.verts.new((2.150, 0.725, 0.256)),
        bm_gl.verts.new((2.184, 0.570, 0.240)),
    ]
    c_inner = [
        bm_gl.verts.new((2.160, 0.625, 0.552)),
        bm_gl.verts.new((2.189, 0.666, 0.425)),
        bm_gl.verts.new((2.155, 0.706, 0.268)),
        bm_gl.verts.new((2.188, 0.570, 0.254)),
    ]
    c_back = [bm_gl.verts.new((v.co.x - 0.018, v.co.y, v.co.z)) for v in c_outer]
    c_back_i = [bm_gl.verts.new((v.co.x - 0.018, v.co.y, v.co.z)) for v in c_inner]
    bridge_loops(bm_gl, c_outer, c_inner, mat_index=1)
    bridge_loops(bm_gl, c_back, c_outer, mat_index=0)
    bridge_loops(bm_gl, c_inner, c_back_i, mat_index=0)
    bridge_loops(bm_gl, c_back_i, c_back, mat_index=0)
    bm_gl.faces.new([c_outer[0], c_back[0], c_back_i[0], c_inner[0]]).material_index = 0
    bm_gl.faces.new([c_outer[-1], c_inner[-1], c_back_i[-1], c_back[-1]]).material_index = 0

    # Reserved Front License-Plate Plinth (0.40 x 0.125 m cleanly forward of recessed grille, zero bumper clip!)
    make_box_prism(bm_gl, 2.210, 2.228, 0.000, 0.200, 0.345, 0.470, mat_index=2, skip_y0_cap=True)

    gl_obj = finish_bmesh_to_object(
        bm_gl,
        "Grille_Lower",
        col_trim,
        root,
        [mats["trim"], mats["accent"], mats["optics"]],
        smooth=False,
    )
    add_mirror_subsurf(gl_obj, subsurf_levels=0, use_mirror=True)
    objs.append(gl_obj)

    # 5c. Window_Trim_Pillars: Sleek tilted B-pillar & quarter divider hugging tumblehome + trim + chrome bar + plate!
    bm_wt = bmesh.new()

    def add_tilted_pillar_bar(x0: float, x1: float, pts_yz: list[tuple[float, float]], thick_y: float = 0.014, mat_i: int = 0) -> None:
        """Builds a solid closed bar tilted identically along the side window tumblehome."""
        prev_ring = None
        for idx, (py, pz) in enumerate(pts_yz):
            # Front/back in X, outer/inner in Y
            ring = [
                bm_wt.verts.new((x0, py - thick_y, pz)),
                bm_wt.verts.new((x1, py - thick_y, pz)),
                bm_wt.verts.new((x1, py + 0.003,   pz)),
                bm_wt.verts.new((x0, py + 0.003,   pz)),
            ]
            if prev_ring is None:
                bm_wt.faces.new(list(reversed(ring))).material_index = mat_i
            else:
                for k in range(4):
                    kn = (k + 1) % 4
                    bm_wt.faces.new([prev_ring[k], prev_ring[kn], ring[kn], ring[k]]).material_index = mat_i
            if idx == len(pts_yz) - 1:
                bm_wt.faces.new(ring).material_index = mat_i
            prev_ring = ring

    # B-pillar blackout hugging exact Side_Windows tumblehome at X = -0.26
    add_tilted_pillar_bar(-0.305, -0.215, [(0.790, 0.968), (0.686, 1.202), (0.562, 1.402)], thick_y=0.016, mat_i=0)
    # Rear-door quarter glass divider bar hugging exact Side_Windows tumblehome at X = -1.19
    add_tilted_pillar_bar(-1.210, -1.175, [(0.784, 1.012), (0.695, 1.155), (0.618, 1.285)], thick_y=0.014, mat_i=0)

    # Perimeter window molding: lower beltline + full C-pillar corner kink up along roof arch!
    bt_pts = [
        (0.725,  0.796, 0.955),
        (0.300,  0.802, 0.955),
        (-0.260, 0.802, 0.968),
        (-0.640, 0.802, 0.985),
        (-1.020, 0.802, 1.000),
        (-1.350, 0.792, 1.022),
        (-1.618, 0.750, 1.052),
        (-1.410, 0.672, 1.215),
        (-1.080, 0.568, 1.345),
    ]
    ring_prev = None
    for idx, (x, y, z) in enumerate(bt_pts):
        ring_cur = [
            bm_wt.verts.new((x, y + 0.004, z - 0.007)),
            bm_wt.verts.new((x, y + 0.004, z + 0.007)),
            bm_wt.verts.new((x, y - 0.012, z + 0.007)),
            bm_wt.verts.new((x, y - 0.012, z - 0.007)),
        ]
        if ring_prev is None:
            bm_wt.faces.new(list(reversed(ring_cur))).material_index = 1
        else:
            for k in range(4):
                kn = (k + 1) % 4
                bm_wt.faces.new([ring_prev[k], ring_prev[kn], ring_cur[kn], ring_cur[k]]).material_index = 1
        if idx == len(bt_pts) - 1:
            bm_wt.faces.new(ring_cur).material_index = 1
        ring_prev = ring_cur

    # Rear trunk horizontal chrome-clay bar bridging top edge of taillights beneath emblem!
    make_box_prism(bm_wt, -2.308, -2.288, 0.000, 0.460, 0.944, 0.960, mat_index=1, skip_y0_cap=True)
    # Reserved Rear License-Plate Plinth (0.40 x 0.13 m sharp-edged rectangle inside trunk pocket!)
    make_box_prism(bm_wt, -2.295, -2.268, 0.000, 0.200, 0.680, 0.810, mat_index=2, skip_y0_cap=True)

    wt_obj = finish_bmesh_to_object(
        bm_wt,
        "Window_Trim_Pillars",
        col_trim,
        root,
        [mats["trim"], mats["accent"], mats["optics"]],
        smooth=False,
    )
    add_mirror_subsurf(wt_obj, subsurf_levels=0, use_mirror=True)
    objs.append(wt_obj)

    # 5d. Rear_Emblem + Door Handles + Flush Rear Reflectors (Side_Sills_Diffuser)
    bm_sd = bmesh.new()
    for s in (+1.0, -1.0):
        y0, y1 = min(s * 0.858, s * 0.892), max(s * 0.858, s * 0.892)
        for x0, x1, z_h in [(-0.15, 0.00, 0.838), (-0.96, -0.81, 0.865)]:
            make_box_prism(bm_sd, x0, x1, y0, y1, z_h - 0.015, z_h + 0.015, mat_index=0)
        # Rear bumper corner reflectors curving forward cleanly with bumper corner!
        rf_f0 = (-2.265, s * 0.530, 0.252)
        rf_f1 = (-2.212, s * 0.685, 0.254)
        rf_verts_f = [
            bm_sd.verts.new((rf_f0[0], rf_f0[1], 0.250)),
            bm_sd.verts.new((rf_f1[0], rf_f1[1], 0.252)),
            bm_sd.verts.new((rf_f1[0], rf_f1[1], 0.274)),
            bm_sd.verts.new((rf_f0[0], rf_f0[1], 0.274)),
        ]
        rf_verts_b = [bm_sd.verts.new((v.co.x + 0.025, v.co.y * 0.96, v.co.z)) for v in rf_verts_f]
        if s > 0:
            bm_sd.faces.new(rf_verts_f).material_index = 1
            bm_sd.faces.new(list(reversed(rf_verts_b))).material_index = 1
            for k in range(4):
                kn = (k + 1) % 4
                bm_sd.faces.new([rf_verts_f[k], rf_verts_b[k], rf_verts_b[kn], rf_verts_f[kn]]).material_index = 1
        else:
            bm_sd.faces.new(list(reversed(rf_verts_f))).material_index = 1
            bm_sd.faces.new(rf_verts_b).material_index = 1
            for k in range(4):
                kn = (k + 1) % 4
                bm_sd.faces.new([rf_verts_f[k], rf_verts_f[kn], rf_verts_b[kn], rf_verts_b[k]]).material_index = 1

    bmesh.ops.create_icosphere(
        bm_sd,
        subdivisions=2,
        radius=0.036,
        matrix=Matrix.Translation((-2.302, 0.000, 0.985)) @ Matrix.Diagonal((0.35, 1.32, 0.88, 1.0)),
    )

    sd_obj = finish_bmesh_to_object(bm_sd, "Side_Sills_Diffuser", col_trim, root, [mats["body"], mats["accent"]], smooth=True)
    add_mirror_subsurf(sd_obj, subsurf_levels=1, use_mirror=False)
    objs.append(sd_obj)

    return objs


# ---------------------------------------------------------------------------
# 6. INTERIOR BLOCKOUT (Simplified Cabin Silhouettes)
# ---------------------------------------------------------------------------
def build_interior_clean(
    col_int: bpy.types.Collection,
    root: bpy.types.Object,
    mats: dict[str, bpy.types.Material],
) -> bpy.types.Object:
    bm = bmesh.new()
    make_box_prism(bm, 0.28, 0.65, -0.62, 0.62, 0.66, 0.91, mat_index=0)
    make_box_prism(bm, -0.40, 0.35, -0.11, 0.11, 0.35, 0.66, mat_index=0)
    for s in (+1.0, -1.0):
        y0, y1 = min(s * 0.14, s * 0.48), max(s * 0.14, s * 0.48)
        yh0, yh1 = min(s * 0.22, s * 0.40), max(s * 0.22, s * 0.40)
        make_box_prism(bm, -0.26, -0.10, y0, y1, 0.42, 1.02, mat_index=0)
        make_box_prism(bm, -0.24, -0.14, yh0, yh1, 1.02, 1.21, mat_index=0)
    make_box_prism(bm, -1.16, -0.98, -0.52, 0.52, 0.44, 1.01, mat_index=0)
    for s in (+1.0, -1.0):
        yh0, yh1 = min(s * 0.22, s * 0.44), max(s * 0.22, s * 0.44)
        make_box_prism(bm, -1.14, -1.02, yh0, yh1, 1.01, 1.18, mat_index=0)
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        segments=20,
        radius1=0.17,
        radius2=0.17,
        depth=0.04,
        matrix=Matrix.Translation((0.20, 0.33, 0.86)) @ Matrix.Rotation(math.radians(66.0), 4, "Y"),
    )
    return finish_bmesh_to_object(bm, "Cabin_Interior_Blockout", col_int, root, [mats["interior"]], smooth=True)


# ---------------------------------------------------------------------------
# 7. WHEELS & INDEPENDENT PIVOTS (215/50 R17, XEi 15-Spoke Blockout Rim)
# ---------------------------------------------------------------------------
def build_tire_mesh(name: str, side_sign: float, col: bpy.types.Collection, pivot: bpy.types.Object, mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    bm = bmesh.new()
    n_seg = 64
    hw = TIRE_WIDTH_M * 0.5     # 0.10750 m
    r_out = TIRE_RADIUS_M       # 0.32340 m
    r_sh  = r_out - 0.012
    r_mid = (r_out + RIM_BEAD_R) * 0.5
    r_bead = RIM_BEAD_R         # 0.21590 m

    profile = [
        (r_bead, -hw * 0.82),
        (r_mid,  -hw),
        (r_sh,   -hw * 0.90),
        (r_out,  -hw * 0.68),
        (r_out,  +hw * 0.68),
        (r_sh,   +hw * 0.90),
        (r_mid,  +hw),
        (r_bead, +hw * 0.82),
        (r_bead - 0.010, +hw * 0.72),
        (r_bead - 0.010, -hw * 0.72),
    ]
    rings = []
    for i in range(n_seg):
        theta = 2.0 * math.pi * i / n_seg
        ct, st = math.cos(theta), math.sin(theta)
        rings.append([bm.verts.new((rad * ct, ly, rad * st)) for (rad, ly) in profile])
    m_prof = len(profile)
    for i in range(n_seg):
        r0, r1 = rings[i], rings[(i + 1) % n_seg]
        for j in range(m_prof):
            jn = (j + 1) % m_prof
            bm.faces.new([r0[j], r0[jn], r1[jn], r1[j]]).material_index = 0

    return finish_bmesh_to_object(bm, name, col, pivot, [mats["tire"]], smooth=True)


def build_rim_mesh(name: str, side_sign: float, col: bpy.types.Collection, pivot: bpy.types.Object, mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    bm = bmesh.new()
    n_seg = 60
    hw = TIRE_WIDTH_M * 0.5
    y_out = side_sign * (hw * 0.86)
    y_in  = -side_sign * (hw * 0.78)
    y_hub = side_sign * (hw * 0.58)

    r_flange = RIM_OUTER_FLANGE_R   # 0.22740 m
    r_barrel = RIM_BEAD_R - 0.014   # 0.20190 m
    r_hub    = 0.056

    barrel_prof = [
        (r_flange, y_out),
        (r_flange - 0.008, y_out - side_sign * 0.012),
        (r_barrel, y_out - side_sign * 0.020),
        (r_barrel, y_in + side_sign * 0.015),
        (r_flange - 0.004, y_in),
        (r_flange - 0.016, y_in),
        (r_barrel - 0.014, y_in + side_sign * 0.018),
        (r_barrel - 0.014, y_out - side_sign * 0.022),
    ]
    rings = []
    for i in range(n_seg):
        th = 2.0 * math.pi * i / n_seg
        ct, st = math.cos(th), math.sin(th)
        rings.append([bm.verts.new((rad * ct, ly, rad * st)) for (rad, ly) in barrel_prof])
    for i in range(n_seg):
        r0, r1 = rings[i], rings[(i + 1) % n_seg]
        for j in range(len(barrel_prof)):
            jn = (j + 1) % len(barrel_prof)
            bm.faces.new([r0[j], r0[jn], r1[jn], r1[j]]).material_index = 0

    # Sleek recessed center hub & 5 lug bosses
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        segments=24,
        radius1=r_hub,
        radius2=r_hub * 0.90,
        depth=0.036,
        matrix=Matrix.Translation((0.0, y_hub, 0.0)) @ Matrix.Rotation(math.radians(90.0), 4, "X"),
    )
    for k in range(5):
        ang = 2.0 * math.pi * k / 5.0
        bmesh.ops.create_cone(
            bm,
            cap_ends=True,
            segments=8,
            radius1=0.0075,
            radius2=0.006,
            depth=0.016,
            matrix=Matrix.Translation((0.038 * math.cos(ang), y_hub + side_sign * 0.014, 0.038 * math.sin(ang)))
            @ Matrix.Rotation(math.radians(90.0), 4, "X"),
        )

    # 15 XEi radial spokes
    spoke_len = (r_barrel - 0.010) - (r_hub * 0.85)
    spoke_rc = (r_hub * 0.85 + r_barrel - 0.010) * 0.5
    for k in range(15):
        ang = 2.0 * math.pi * k / 15.0
        rot_y = Matrix.Rotation(-ang, 4, "Y")
        loc = Matrix.Translation((spoke_rc * math.cos(ang), y_out - side_sign * 0.025, spoke_rc * math.sin(ang)))
        res = bmesh.ops.create_cube(bm, size=1.0)
        for v in res["verts"]:
            v.co.x *= spoke_len
            v.co.y *= 0.020
            v.co.z *= 0.015
            v.co = (loc @ rot_y) @ v.co

    # Brake rotor disc
    rotor_res = bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        segments=32,
        radius1=0.155,
        radius2=0.155,
        depth=0.018,
        matrix=Matrix.Translation((0.0, y_hub - side_sign * 0.052, 0.0)) @ Matrix.Rotation(math.radians(90.0), 4, "X"),
    )
    for v in rotor_res["verts"]:
        for f in v.link_faces:
            f.material_index = 1

    # Valve stem reference marker at +X
    valve_res = bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        segments=8,
        radius1=0.0045,
        radius2=0.0038,
        depth=0.020,
        matrix=Matrix.Translation((r_barrel - 0.015, y_out - side_sign * 0.008, 0.0)),
    )
    for v in valve_res["verts"]:
        for f in v.link_faces:
            f.material_index = 1

    return finish_bmesh_to_object(bm, name, col, pivot, [mats["rim"], mats["trim"]], smooth=True)


def build_wheels(
    col_wheels: bpy.types.Collection,
    root: bpy.types.Object,
    mats: dict[str, bpy.types.Material],
) -> list[bpy.types.Object]:
    pivots = []
    for w_name, wx, wy, wz, side_sign in WHEEL_SPECS:
        piv = create_empty(w_name, (wx, wy, wz), col_wheels, root, display_type="ARROWS", display_size=0.22)
        build_tire_mesh(f"{w_name}_Tire", side_sign, col_wheels, piv, mats)
        build_rim_mesh(f"{w_name}_Rim", side_sign, col_wheels, piv, mats)
        pivots.append(piv)
    return pivots


# ---------------------------------------------------------------------------
# 8. REFERENCES & STUDIO (Calibrated Neutral Exposure!)
# ---------------------------------------------------------------------------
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
    mat_fl = make_clay_material("MAT_Studio_Floor", (0.52, 0.53, 0.55, 1.0), 0.92)
    finish_bmesh_to_object(bm_fl, "Studio_Floor", col_studio, None, [mat_fl], smooth=False, recalc_normals=False)

    world = bpy.data.worlds.new("Studio_World")
    scene.world = world
    if world.node_tree is None:
        world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (0.72, 0.74, 0.77, 1.0)
    bg.inputs["Strength"].default_value = 0.55

    def add_area(name: str, loc: tuple[float, float, float], target: tuple[float, float, float], energy: float, size: float) -> bpy.types.Object:
        ldata = bpy.data.lights.new(name, type="AREA")
        ldata.energy = energy
        ldata.size = size
        ldata.color = (1.0, 1.0, 1.0)
        lobj = bpy.data.objects.new(name, ldata)
        lobj.location = Vector(loc)
        direction = Vector(target) - Vector(loc)
        lobj.rotation_mode = "QUATERNION"
        lobj.rotation_quaternion = direction.to_track_quat("-Z", "Y")
        link_obj(lobj, col_studio, None)
        return lobj

    add_area("Studio_Key_Light",      (5.5, -5.0, 5.2), (0.0, 0.0, 0.65), energy=220.0, size=5.0)
    add_area("Studio_Fill_Light",     (-4.5, 5.5, 3.8), (0.0, 0.0, 0.65), energy=130.0, size=6.0)
    add_area("Studio_Overhead_Light", (0.0,  0.0, 6.5), (0.0, 0.0, 0.50), energy=175.0, size=7.0)
    add_area("Studio_Rim_Light",      (-5.5,-3.5, 3.5), (0.0, 0.0, 0.70), energy=115.0, size=4.0)

    cam_data = bpy.data.cameras.new("Camera_Main")
    cam_data.lens = 50.0
    cam_obj = bpy.data.objects.new("Camera_Main", cam_data)
    cam_obj.location = Vector((5.6, -4.6, 2.25))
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
    build_side_mirrors(cols["BODY"], root, mats)
    build_glazing(cols["GLASS"], root, mats)
    build_lights(cols["LIGHTS"], root, mats)
    build_trim(cols["TRIM"], root, mats)
    build_interior_clean(cols["INTERIOR"], root, mats)
    build_wheels(cols["WHEELS"], root, mats)
    build_references(cols["REFERENCES"], mats)
    build_studio(scene, cols["STUDIO"])

    bpy.context.view_layer.update()
    ASSET_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_PATH))
    print(f"SAVED: {BLEND_PATH}")


if __name__ == "__main__":
    build_all()
