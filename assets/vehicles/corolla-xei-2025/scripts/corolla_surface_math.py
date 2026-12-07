"""Analytical Class-A Corolla E210 Surface & Hemmed Panel Generator Helpers.

Provides unified parametric surface evaluation across hood, fenders, doors, rear quarter,
bumpers, trunk deck, and fuel filler flap so separate physical body panels share
G2-continuous highlight transitions across sharp 3 mm physical shutlines.
"""

from __future__ import annotations

import math
from typing import Callable

import bmesh
import bpy
from mathutils import Matrix, Vector

# ---------------------------------------------------------------------------
# Dimensional Targets (Official MY2025 BR Toyota Corolla XEi 2.0)
# ---------------------------------------------------------------------------
LENGTH_M = 4.630
BODY_WIDTH_M = 1.780
HEIGHT_M = 1.455
WHEELBASE_M = 2.700
FRONT_AXLE_X = +1.350
REAR_AXLE_X = -1.350

FRONT_OVERHANG_M = 0.935
REAR_OVERHANG_M = 0.995
X_FRONT_MAX = FRONT_AXLE_X + FRONT_OVERHANG_M   # +2.285 m
X_REAR_MIN = REAR_AXLE_X - REAR_OVERHANG_M      # -2.345 m

FRONT_TRACK_M = 1.531      # provisional secondary target
REAR_TRACK_M = 1.544       # provisional secondary target
FRONT_TRACK_HALF = FRONT_TRACK_M * 0.5          # 0.7655 m
REAR_TRACK_HALF = REAR_TRACK_M * 0.5            # 0.7720 m

TIRE_WIDTH_M = 0.215
RIM_BEAD_DIAMETER_M = 17.0 * 0.0254             # 0.43180 m
TIRE_SIDEWALL_M = TIRE_WIDTH_M * 0.50           # 0.10750 m
TIRE_RADIUS_M = (RIM_BEAD_DIAMETER_M * 0.5) + TIRE_SIDEWALL_M  # 0.32340 m
TIRE_DIAMETER_M = TIRE_RADIUS_M * 2.0           # 0.64680 m
RIM_BEAD_R = RIM_BEAD_DIAMETER_M * 0.5          # 0.21590 m
RIM_OUTER_FLANGE_R = RIM_BEAD_R + 0.0115        # 0.22740 m

GROUND_CLEARANCE_M = 0.148
WHEEL_ARCH_R = 0.390       # wheel opening radius (maintains >= 18 mm BVH tire clearance)
R_REAR_DOOR_ARC = 0.428    # rear door aft cutline radius concentric with rear arch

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


def clamp(v: float, lo: float, hi: float) -> float:
    return lo if v < lo else (hi if v > hi else v)


def smoothstep(t: float) -> float:
    t = clamp(t, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def smootherstep(t: float) -> float:
    t = clamp(t, 0.0, 1.0)
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0)


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def eval_pw_linear(pts: list[tuple[float, float]], x: float) -> float:
    """Smooth Hermite-blended piecewise interpolation along monotonic X descending or ascending."""
    if pts[0][0] > pts[-1][0]:
        pts = list(reversed(pts))
    if x <= pts[0][0]:
        return pts[0][1]
    if x >= pts[-1][0]:
        return pts[-1][1]
    # Catmull-Rom 1D over sorted X samples for G1 smoothness
    n = len(pts)
    for i in range(n - 1):
        x0, y0 = pts[i]
        x1, y1 = pts[i + 1]
        if x0 <= x <= x1:
            t = (x - x0) / max(1e-9, x1 - x0)
            xm1, ym1 = pts[max(0, i - 1)]
            x2, y2 = pts[min(n - 1, i + 2)]
            m0 = (y1 - ym1) / max(1e-9, x1 - xm1) * (x1 - x0)
            m1 = (y2 - y0) / max(1e-9, x2 - x0) * (x1 - x0)
            t2 = t * t
            t3 = t2 * t
            h00 = 2.0 * t3 - 3.0 * t2 + 1.0
            h10 = t3 - 2.0 * t2 + t
            h01 = -2.0 * t3 + 3.0 * t2
            h11 = t3 - t2
            return h00 * y0 + h10 * m0 + h01 * y1 + h11 * m1
    return pts[-1][1]


# ---------------------------------------------------------------------------
# Unified Corolla E210 Reference Surface Functions (Right Half Y >= 0)
# ---------------------------------------------------------------------------
_BELTLINE_Z_CTRL = [
    (-1.820, 1.036),
    (-1.550, 1.022),
    (-1.350, 1.008),
    (-1.035, 0.985),
    (-0.620, 0.968),
    (-0.220, 0.955),
    (+0.300, 0.942),
    (+0.760, 0.935),
    (+1.100, 0.910),
    (+1.350, 0.878),
    (+1.680, 0.835),
    (+1.965, 0.692),
]

_BELTLINE_Y_CTRL = [
    (-2.035, 0.788),
    (-1.790, 0.785),
    (-1.350, 0.816),
    (-1.035, 0.822),
    (-0.220, 0.822),
    (+0.760, 0.816),
    (+1.350, 0.812),
    (+1.680, 0.780),
    (+1.965, 0.745),
]

_MAX_WIDTH_Y_CTRL = [
    (-2.150, 0.780),
    (-1.950, 0.835),
    (-1.680, 0.870),
    (-1.350, 0.888),
    (-0.900, 0.886),
    (-0.220, 0.884),
    (+0.450, 0.882),
    (+0.850, 0.884),
    (+1.350, 0.888),
    (+1.700, 0.864),
    (+1.960, 0.798),
    (+2.120, 0.735),
]


def z_beltline(x: float) -> float:
    return eval_pw_linear(_BELTLINE_Z_CTRL, x)


def y_beltline(x: float) -> float:
    return eval_pw_linear(_BELTLINE_Y_CTRL, x)


def y_flank_plan(x: float) -> float:
    return eval_pw_linear(_MAX_WIDTH_Y_CTRL, x)


def z_rocker_bottom(x: float) -> float:
    if x < -0.95:
        t = clamp((-0.95 - x) / 1.15, 0.0, 1.0)
        return lerp(0.154, 0.214, smootherstep(t))
    if x > 0.95:
        t = clamp((x - 0.95) / 1.15, 0.0, 1.0)
        return lerp(0.154, 0.172, smootherstep(t))
    return 0.152


def eval_side_flank(x: float, t_v: float) -> Vector:
    """Smooth continuous Corolla XEi flank surface (Y >= 0).

    t_v in [0.0, 1.0] maps from bottom rocker outer edge (0.0) up to window beltline outer edge (1.0):
      0.00 : outer rocker lower turn-in
      0.16 : crisp lower sill crown / seam Z ~ 0.205-0.23
      0.34 : concave lower door scallop (catches sleek shadow line!)
      0.62 : full door barrel crown (Y_max)
      0.86 : crisp door-handle shoulder character crease
      1.00 : window scraper beltline ledge
    """
    z0 = z_rocker_bottom(x)
    z1 = z_beltline(x)
    z = lerp(z0, z1, t_v)

    y_plan = y_flank_plan(x)
    y_b = y_beltline(x)

    # Profile weights across vertical span t_v
    # Rocker lower turn-in -> sill ridge -> concave lower door scallop -> fuller barrel -> sharp shoulder shelf -> beltline
    # Express offset relative to y_plan:
    if t_v < 0.15:
        w = t_v / 0.15
        dy_prof = lerp(-0.042, -0.024, smoothstep(w))
    elif t_v < 0.35:
        w = (t_v - 0.15) / 0.20
        dy_prof = lerp(-0.024, -0.044, smoothstep(w))  # concave rocker scallop undercut!
    elif t_v < 0.62:
        w = (t_v - 0.35) / 0.27
        dy_prof = lerp(-0.044, 0.0, smoothstep(w))     # swells out to door barrel peak
    elif t_v < 0.87:
        w = (t_v - 0.62) / 0.25
        dy_prof = lerp(0.0, -0.022, smoothstep(w))     # taut shoulder plane up to character line
    else:
        w = (t_v - 0.87) / 0.13
        dy_prof = lerp(-0.022, y_b - y_plan, smoothstep(w))  # beveled roll-in to window sill

    # Subtle fade-out of lower door scallop near front & rear wheel arch zones
    scallop_fade = 1.0
    if t_v < 0.55:
        d_f = abs(x - FRONT_AXLE_X)
        d_r = abs(x - REAR_AXLE_X)
        if d_f < 0.56:
            scallop_fade *= clamp((d_f - 0.36) / 0.20, 0.0, 1.0)
        if d_r < 0.56:
            scallop_fade *= clamp((d_r - 0.36) / 0.20, 0.0, 1.0)
        if t_v > 0.15 and t_v < 0.55:
            flat_dy = lerp(-0.024, 0.0, smoothstep((t_v - 0.15) / 0.40))
            dy_prof = lerp(flat_dy, dy_prof, scallop_fade)

    y = y_plan + dy_prof

    # Concentric wheel-arch flare blister (+8 mm around R = 0.390..0.440, peaking over upper half of arch!)
    for ax_x in (FRONT_AXLE_X, REAR_AXLE_X):
        dx = x - ax_x
        dz = z - TIRE_RADIUS_M
        r = math.hypot(dx, dz)
        if 0.375 <= r <= 0.455 and dz > -0.10:
            # smooth blister peaking at r ~ 0.402 and tapering cleanly into fender by r=0.455
            if r < 0.402:
                bw = smoothstep((r - 0.375) / 0.027)
            else:
                bw = 1.0 - smoothstep((r - 0.402) / 0.053)
            ang_w = clamp((dz + 0.10) / 0.25, 0.0, 1.0)
            y += 0.0085 * bw * ang_w

    # Rear quarter muscular haunch swell above rear wheel arch (peaks near X=-1.38, t_v=0.80)
    if -1.85 <= x <= -0.88:
        hw_x = math.sin(math.pi * clamp((x - (-1.85)) / 0.97, 0.0, 1.0)) ** 1.4
        hw_z = math.sin(math.pi * clamp((t_v - 0.45) / 0.52, 0.0, 1.0)) ** 1.4 if 0.45 < t_v < 0.97 else 0.0
        y += 0.011 * hw_x * hw_z

    # Exact body width cap 0.890 m (1.780 m nominal width!)
    y = min(y, BODY_WIDTH_M * 0.5)
    return Vector((x, y, z))


# ---------------------------------------------------------------------------
# Hood Continuous Surface Evaluator (Corolla E210 Twin Power-Dome Creases)
# ---------------------------------------------------------------------------
_HOOD_CENTER_Z_CTRL = [
    (0.745, 0.960),   # cowl base
    (1.050, 0.935),
    (1.350, 0.895),   # over front axle
    (1.620, 0.852),
    (1.860, 0.808),
    (2.065, 0.766),
    (2.198, 0.734),   # curved hood front cutline above nose bridge
]

_HOOD_SIDE_Y_CTRL = [
    (0.745, 0.762),
    (1.050, 0.742),
    (1.350, 0.720),
    (1.620, 0.684),
    (1.860, 0.635),
    (2.035, 0.568),
    (2.198, 0.000),
]


def z_hood_center(x: float) -> float:
    return eval_pw_linear(_HOOD_CENTER_Z_CTRL, x)


def y_hood_edge(x: float) -> float:
    """Maximum outer Y of hood cutline along X (sweeping along headlight upper brow toward nose!)."""
    if x >= 2.198:
        return 0.0
    if x >= 2.035:
        # Clean convex rounded nose arc hugging top brow of headlights from (2.035, 0.568) to (2.198, 0.0)
        t = (2.198 - x) / (2.198 - 2.035)
        return 0.568 * math.sqrt(clamp(t, 0.0, 1.0)) * (0.76 + 0.24 * t)
    return eval_pw_linear(_HOOD_SIDE_Y_CTRL[:6], x)


def eval_hood_surface(x: float, y: float) -> Vector:
    """Evaluates continuous sculpted hood height at (x, y) for Y >= 0.

    Includes Corolla E210 central gentle crown, twin sharp inner creases running from
    A-pillar/cowl forward toward the upper grille corners, and outer fender bevel drop.
    """
    zc = z_hood_center(x)
    # Longitudinal progression t_x from 0 (cowl 0.745) to 1 (front tip 2.195)
    t_x = clamp((x - 0.745) / (2.195 - 0.745), 0.0, 1.0)
    y_max = max(0.06, eval_pw_linear(_HOOD_SIDE_Y_CTRL[:6], min(x, 2.04)))
    s = clamp(y / y_max, 0.0, 1.12)

    # Outer lateral crown drop (~12-18 mm across hood width toward fender seam)
    lat_drop = -0.018 * (s ** 2.1)

    # Twin E210 hood power creases at normalized lateral coordinate s_crease(t_x):
    # At cowl (t_x=0): s ~ 0.38 (Y ~ 0.29 m); at nose (t_x=1): s ~ 0.34 (Y ~ 0.16 m above upper grille edge)
    s_crease = lerp(0.38, 0.34, t_x)
    # Sharp raised ridge centered slightly inboard/at s_crease, fading neatly near cowl & very front tip
    ridge_env = math.sin(math.pi * clamp(t_x, 0.04, 0.96)) ** 0.55
    if s < s_crease:
        # slightly sculpted center dish -> rising cleanly up onto inner twin ridge!
        d_in = s / s_crease
        dz_crease = (0.004 * smoothstep(d_in) ** 2 - 0.002 * math.sin(math.pi * d_in)) * ridge_env
    else:
        # Crisp downward step outboard of the twin crease, plus soft secondary outer shoulder swell at s~0.75
        d_out = (s - s_crease) / max(0.05, 1.0 - s_crease)
        dz_crease = (0.004 * (1.0 - smoothstep(clamp(d_out * 2.2, 0.0, 1.0))) + 0.0025 * math.sin(math.pi * clamp((d_out - 0.25) / 0.75, 0.0, 1.0))) * ridge_env

    # Subtle front nose roll-down in final 12 cm so hood edge meets painted nose bridge flush
    nose_roll = -0.009 * (smoothstep(clamp((x - 2.04) / 0.155, 0.0, 1.0)))

    return Vector((x, y, zc + lat_drop + dz_crease + nose_roll))


# ---------------------------------------------------------------------------
# Roof + Windshield + Rear Window Continuous Profile (C-pillar fastback flow!)
# ---------------------------------------------------------------------------
_ROOF_CENTER_CTRL = [
    (+0.080, 1.396),
    (-0.200, 1.436),
    (-0.460, 1.445),
    (-0.780, 1.428),
    (-1.080, 1.384),
]

_ROOF_RAIL_Z_CTRL = [
    (+0.080, 1.368),
    (-0.200, 1.404),
    (-0.460, 1.412),
    (-0.780, 1.395),
    (-1.080, 1.352),
]

_ROOF_RAIL_Y_CTRL = [
    (+0.080, 0.576),
    (-0.200, 0.584),
    (-0.460, 0.584),
    (-0.780, 0.582),
    (-1.080, 0.572),
]


# ---------------------------------------------------------------------------
# Mesh Utility Builders (Manifold Quads, Creases, Hemmed Panels)
# ---------------------------------------------------------------------------
def ensure_crease_layer(bm: bmesh.types.BMesh):
    layer = bm.edges.layers.float.get("crease_edge")
    if layer is None:
        layer = bm.edges.layers.float.new("crease_edge")
    return layer


def apply_crease_pairs(
    bm: bmesh.types.BMesh,
    hard_pairs: list[tuple[bmesh.types.BMVert, bmesh.types.BMVert]],
    soft_pairs: list[tuple[bmesh.types.BMVert, bmesh.types.BMVert]],
    hard_val: float = 0.85,
    soft_val: float = 0.45,
) -> None:
    crease_layer = ensure_crease_layer(bm)
    bm.verts.ensure_lookup_table()
    hard_set = {(min(a.index, b.index), max(a.index, b.index)) for a, b in hard_pairs if a != b}
    soft_set = {(min(a.index, b.index), max(a.index, b.index)) for a, b in soft_pairs if a != b}
    for e in bm.edges:
        k = (min(e.verts[0].index, e.verts[1].index), max(e.verts[0].index, e.verts[1].index))
        if k in hard_set:
            e[crease_layer] = max(e[crease_layer], hard_val)
        elif k in soft_set:
            e[crease_layer] = max(e[crease_layer], soft_val)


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


def build_hemmed_panel_from_pos_grid(
    pos_grid: list[list[Vector]],
    norm_grid: list[list[Vector]],
    mirror_y0: bool = True,
    hem_depth_m: float = 0.0052,
    hem_bevel_in_m: float = 0.0014,
    soft_row_creases: list[int] | None = None,
    soft_col_creases: list[int] | None = None,
    extra_face_mat_fn: Callable[[int, int, Vector], int] | None = None,
) -> bmesh.types.BMesh:
    """Converts a dense M x N outer surface grid into a 100%-manifold stamped sheet-metal panel.

    - Outer skin uses smooth grid vertices.
    - Every non-Y=0 perimeter edge rolls cleanly inward with a 1.4 mm bevel chamfer and 5.2 mm
      returned flange to form crisp shadow-catching automotive shutlines.
    - A matching recessed back skin closes the volume cleanly (`0` boundary edges after Mirror_Y,
      or `0` boundary edges outright if `mirror_y0=False`) so every panel is solid & distortion-free.
    - When `mirror_y0=True`, faces lying on `Y=0` are omitted so Blender's Mirror_Y(use_clip=True)
      merges cleanly along the car's symmetry plane without internal double faces or non-manifold edges!
    """
    m = len(pos_grid)
    n = len(pos_grid[0])
    bm = bmesh.new()

    front_v = [[bm.verts.new(pos_grid[i][j]) for j in range(n)] for i in range(m)]

    # Build smooth inward-offset inner grid (creating a clean closed sheet shell)
    back_pos = [
        [pos_grid[i][j] - norm_grid[i][j] * hem_depth_m for j in range(n)]
        for i in range(m)
    ]
    # Pinch perimeter slightly inward along tangent so back skin stays cleanly inside outer hem
    center_p = Vector((0.0, 0.0, 0.0))
    cnt = 0
    for i in range(m):
        for j in range(n):
            center_p += pos_grid[i][j]
            cnt += 1
    center_p /= max(1, cnt)

    # Identify ordered perimeter indices around the M x N quad patch!
    perim_ij: list[tuple[int, int]] = []
    for j in range(n):
        perim_ij.append((0, j))
    for i in range(1, m):
        perim_ij.append((i, n - 1))
    for j in range(n - 2, -1, -1):
        perim_ij.append((m - 1, j))
    for i in range(m - 2, 0, -1):
        perim_ij.append((i, 0))

    # Build inner bevel ring & back skin verts
    bevel_v_map: dict[tuple[int, int], bmesh.types.BMVert] = {}
    back_v_map: dict[tuple[int, int], bmesh.types.BMVert] = {}

    for i in range(m):
        for j in range(n):
            is_y0 = mirror_y0 and abs(pos_grid[i][j].y) < 1e-4
            if is_y0:
                bp = Vector((back_pos[i][j].x, 0.0, back_pos[i][j].z))
            else:
                bp = back_pos[i][j]
            back_v_map[(i, j)] = bm.verts.new(bp)

    for (i, j) in perim_ij:
        p = pos_grid[i][j]
        nrm = norm_grid[i][j]
        # Tangent pull toward interior center (only on non-Y=0 vertices!)
        in_dir = center_p - p
        in_dir -= nrm * in_dir.dot(nrm)
        if in_dir.length > 1e-6:
            in_dir.normalize()
        is_y0 = mirror_y0 and abs(p.y) < 1e-4
        if is_y0:
            bev = Vector((p.x, 0.0, p.z)) - Vector((nrm.x, 0.0, nrm.z)).normalized() * (hem_depth_m * 0.35)
        else:
            bev = p - nrm * (hem_depth_m * 0.35) + in_dir * hem_bevel_in_m
            # Clamp back_v_map perimeter vertex slightly inward too so hem doesn't self-intersect
            bv = back_v_map[(i, j)].co
            bv_new = bv + in_dir * (hem_bevel_in_m * 1.15)
            back_v_map[(i, j)].co = bv_new
        bevel_v_map[(i, j)] = bm.verts.new(bev)

    # Outer front faces
    for i in range(m - 1):
        for j in range(n - 1):
            c = (pos_grid[i][j] + pos_grid[i+1][j] + pos_grid[i+1][j+1] + pos_grid[i][j+1]) * 0.25
            mat_i = extra_face_mat_fn(i, j, c) if extra_face_mat_fn else 0
            bm.faces.new([front_v[i][j], front_v[i+1][j], front_v[i+1][j+1], front_v[i][j+1]]).material_index = mat_i

    # Inner back faces (reversed winding)
    for i in range(m - 1):
        for j in range(n - 1):
            bm.faces.new([back_v_map[(i, j)], back_v_map[(i, j+1)], back_v_map[(i+1, j+1)], back_v_map[(i+1, j)]]).material_index = 1

    # Perimeter hemmed bevel + flange walls (skipping any segment strictly lying on Y=0 when mirror_y0=True!)
    p_len = len(perim_ij)
    hard_pairs: list[tuple[bmesh.types.BMVert, bmesh.types.BMVert]] = []
    soft_pairs: list[tuple[bmesh.types.BMVert, bmesh.types.BMVert]] = []

    for k in range(p_len):
        ij0 = perim_ij[k]
        ij1 = perim_ij[(k + 1) % p_len]
        p0, p1 = pos_grid[ij0[0]][ij0[1]], pos_grid[ij1[0]][ij1[1]]
        if mirror_y0 and abs(p0.y) < 1e-4 and abs(p1.y) < 1e-4:
            # Symmetry plane edge -> stay open so Mirror_Y stitches cleanly!
            continue
        f0, f1 = front_v[ij0[0]][ij0[1]], front_v[ij1[0]][ij1[1]]
        b0, b1 = bevel_v_map[ij0], bevel_v_map[ij1]
        k0, k1 = back_v_map[ij0], back_v_map[ij1]
        bm.faces.new([f0, b0, b1, f1]).material_index = 0
        bm.faces.new([b0, k0, k1, b1]).material_index = 1
        soft_pairs.append((f0, f1))
        hard_pairs.append((b0, b1))

    if soft_row_creases:
        for r in soft_row_creases:
            if 0 <= r < m:
                for j in range(n - 1):
                    soft_pairs.append((front_v[r][j], front_v[r][j + 1]))
    if soft_col_creases:
        for c_idx in soft_col_creases:
            if 0 <= c_idx < n:
                for i in range(m - 1):
                    soft_pairs.append((front_v[i][c_idx], front_v[i + 1][c_idx]))

    apply_crease_pairs(bm, hard_pairs, soft_pairs, hard_val=0.80, soft_val=0.55)
    loose_verts = [v for v in bm.verts if not v.link_faces]
    if loose_verts:
        bmesh.ops.delete(bm, geom=loose_verts, context="VERTS")
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.normal_update()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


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
) -> list[bmesh.types.BMVert]:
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
        quads.append((v000, v100, v101, v001))
    for quad in quads:
        bm.faces.new(quad).material_index = mat_index
    return [v000, v100, v110, v010, v001, v101, v111, v011]
