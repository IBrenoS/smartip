"""SmartTrip VE-06-COR-B: Corolla XEi 2025 — Optics, Trim, Glazing, Emblems & 15-Spoke Wheels.

Synchronized surface-detail builders aligned cleanly with Corolla E210 reference surfaces:
  - Noise-free dark tinted safety Glazing + slim flush matte-black seals/pillars (no chrome beltline)
  - Door-mounted Side Mirrors with slim horizontal LED repeater + lower black bowl + mirror face
  - Recessed Door Handles strictly inside 1.780 m body envelope with Smart Entry front indent
  - Unobstructed Angular XEi Headlights (outer clear glazing + twin inner LEDs + amber signal + main reflector + L-DRL)
  - Front Upper/Lower Black Piano Honeycomb Grille + flush Toyota emblem pod + satin C-frames + LED fogs
  - Split Wraparound Taillights + Rear Chrome Garnish + Toyota/COROLLA/XEi 3D badges + Plates + Reflectors/Valance
  - Uniform Bright Silver 17" 15-Spoke Beveled Alloy Wheels + Center Cap Toyota Logo + Fixed Calipers
"""

from __future__ import annotations

import math

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

from corolla_surface_math import (
    FRONT_AXLE_X,
    FRONT_TRACK_HALF,
    REAR_AXLE_X,
    REAR_TRACK_HALF,
    RIM_BEAD_R,
    RIM_OUTER_FLANGE_R,
    TIRE_RADIUS_M,
    TIRE_WIDTH_M,
    bridge_loops,
    eval_side_flank,
    grid_to_faces,
    lerp,
    make_box_prism,
)


def _link_obj(obj: bpy.types.Object, col: bpy.types.Collection, parent: bpy.types.Object | None) -> bpy.types.Object:
    col.objects.link(obj)
    if parent is not None:
        obj.parent = parent
        obj.matrix_parent_inverse = Matrix.Identity(4)
    obj.rotation_mode = "QUATERNION"
    return obj


def _finish_bm(
    bm: bmesh.types.BMesh,
    name: str,
    col: bpy.types.Collection,
    parent: bpy.types.Object | None,
    materials: list[bpy.types.Material],
    smooth: bool = True,
    recalc_normals: bool = True,
    merge_dist: float = 1e-5,
) -> bpy.types.Object:
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=merge_dist)
    bm.normal_update()
    if recalc_normals and len(bm.faces) > 0:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = smooth
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for m in materials:
        mesh.materials.append(m)
    obj = bpy.data.objects.new(name, mesh)
    return _link_obj(obj, col, parent)


def _add_mods(obj: bpy.types.Object, subsurf: int = 1, mirror: bool = True, merge: float = 0.0005) -> None:
    if mirror:
        m = obj.modifiers.new("Mirror_Y", "MIRROR")
        m.use_axis = (False, True, False)
        m.use_clip = True
        m.merge_threshold = merge
    if subsurf > 0:
        s = obj.modifiers.new("Subsurf", "SUBSURF")
        s.levels = subsurf
        s.render_levels = subsurf
        s.boundary_smooth = "PRESERVE_CORNERS"


def _add_tube_along_pts(
    bm: bmesh.types.BMesh,
    pts: list[Vector],
    half_w: float,
    half_h: float,
    mat_index: int = 0,
    close_ends: bool = True,
    out_hint: Vector | None = None,
    close_start: bool | None = None,
    close_end: bool | None = None,
) -> None:
    """Sweeps a crisp 4-sided rectangular bead along 3D center points."""
    out_ref = out_hint.normalized() if out_hint is not None else Vector((0.0, 0.85, 0.52)).normalized()
    rings = []
    for i, p in enumerate(pts):
        if i == 0:
            tan = (pts[1] - pts[0]).normalized()
        elif i == len(pts) - 1:
            tan = (pts[-1] - pts[-2]).normalized()
        else:
            tan = (pts[i + 1] - pts[i - 1]).normalized()
        side_v = tan.cross(out_ref)
        if side_v.length < 1e-5:
            side_v = tan.cross(Vector((0.0, 0.0, 1.0)))
        if side_v.length < 1e-5:
            side_v = Vector((0.0, 1.0, 0.0))
        side_v.normalize()
        up_v = side_v.cross(tan).normalized()  # true outward normal perpendicular to both tan and side_v
        r = [
            bm.verts.new(p - up_v * half_w - side_v * half_h),
            bm.verts.new(p + up_v * half_w - side_v * half_h),
            bm.verts.new(p + up_v * half_w + side_v * half_h),
            bm.verts.new(p - up_v * half_w + side_v * half_h),
        ]
        rings.append(r)

    if close_ends if close_start is None else close_start:
        bm.faces.new(list(reversed(rings[0]))).material_index = mat_index
    if close_ends if close_end is None else close_end:
        bm.faces.new(rings[-1]).material_index = mat_index
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for k in range(4):
            kn = (k + 1) % 4
            bm.faces.new([r0[k], r0[kn], r1[kn], r1[k]]).material_index = mat_index


def _create_text_mesh_bmesh(
    text_str: str,
    size: float,
    extrude: float,
    bevel: float,
    mat_index: int = 0,
    xform: Matrix | None = None,
) -> bmesh.types.BMesh:
    """Generates clean low-poly 3D text mesh via font curve evaluation."""
    curve = bpy.data.curves.new("_tmp_txt", type="FONT")
    curve.body = text_str
    curve.size = size
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    curve.resolution_u = 2
    curve.extrude = extrude
    curve.bevel_depth = bevel
    curve.bevel_resolution = 0
    obj = bpy.data.objects.new("_tmp_txt_obj", curve)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    eo = obj.evaluated_get(deps)
    mesh = bpy.data.meshes.new_from_object(eo, preserve_all_data_layers=False, depsgraph=deps)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.meshes.remove(mesh)
    bpy.data.curves.remove(curve)
    if xform is not None:
        bmesh.ops.transform(bm, matrix=xform, verts=bm.verts)
    for f in bm.faces:
        f.material_index = mat_index
    return bm


def _append_bm(dst: bmesh.types.BMesh, src: bmesh.types.BMesh) -> None:
    src.verts.ensure_lookup_table()
    vmap = {v.index: dst.verts.new(v.co) for v in src.verts}
    for f in src.faces:
        try:
            nf = dst.faces.new([vmap[v.index] for v in f.verts])
            nf.material_index = f.material_index
            nf.smooth = f.smooth
        except ValueError:
            pass
    src.free()


def _add_toyota_oval_emblem(
    bm: bmesh.types.BMesh,
    center: Vector,
    rot_euler: Euler,
    scale_x: float,
    scale_y: float,
    scale_z: float,
    mat_chrome: int,
    mat_backing: int,
    with_backing: bool = True,
) -> None:
    """Adds a clean 3D three-loop Toyota emblem (outer oval + vertical/horizontal T loops)."""
    xf_base = Matrix.Translation(center) @ rot_euler.to_matrix().to_4x4()

    if with_backing:
        res_bg = bmesh.ops.create_cone(
            bm, cap_ends=True, cap_tris=False, segments=24, radius1=1.0, radius2=0.96, depth=0.30
        )
        xf_bg = xf_base @ Matrix.Diagonal((scale_x * 0.50, scale_y * 1.02, scale_z * 1.02, 1.0)) @ Matrix.Rotation(math.radians(90.0), 4, "Y")
        for v in res_bg["verts"]:
            v.co = xf_bg @ v.co
            for f in v.link_faces:
                f.material_index = mat_backing

    def add_oval_ring(rx: float, rz: float, tube_r: float, off_x: float, off_z: float) -> None:
        n_u = 20
        n_v = 6
        rings = []
        for i in range(n_u):
            th = 2.0 * math.pi * i / n_u
            cx_l, cz_l = rx * math.cos(th), rz * math.sin(th)
            nrm = Vector((0.0, math.cos(th), math.sin(th))).normalized()
            xax = Vector((1.0, 0.0, 0.0))
            ring = []
            for j in range(n_v):
                ph = 2.0 * math.pi * j / n_v
                p_local = Vector((off_x, cx_l, cz_l)) + nrm * (tube_r * math.cos(ph)) + xax * (tube_r * math.sin(ph))
                ring.append(bm.verts.new(xf_base @ p_local))
            rings.append(ring)
        for i in range(n_u):
            r0, r1 = rings[i], rings[(i + 1) % n_u]
            for j in range(n_v):
                jn = (j + 1) % n_v
                bm.faces.new([r0[j], r0[jn], r1[jn], r1[j]]).material_index = mat_chrome

    add_oval_ring(scale_y * 0.94, scale_z * 0.92, tube_r=scale_z * 0.135, off_x=scale_x * 0.28, off_z=0.0)
    add_oval_ring(scale_y * 0.56, scale_z * 0.25, tube_r=scale_z * 0.105, off_x=scale_x * 0.36, off_z=scale_z * 0.40)
    add_oval_ring(scale_y * 0.24, scale_z * 0.80, tube_r=scale_z * 0.105, off_x=scale_x * 0.36, off_z=0.0)


# ---------------------------------------------------------------------------
# 1. GLAZING (Windshield, Rear_Window, Side_Windows — Flush + Ceramic Frit)
# ---------------------------------------------------------------------------
def build_glazing(
    col_glass: bpy.types.Collection,
    root: bpy.types.Object,
    mats: dict[str, bpy.types.Material],
) -> list[bpy.types.Object]:
    objs = []

    def _eval_ws(tu: float, tv: float) -> Vector:
        # Smooth continuous windshield surface seated cleanly -2 mm inside painted A-pillar & header rebate
        rows = [
            [(0.744, 0.000, 0.952), (0.747, 0.250, 0.950), (0.750, 0.495, 0.946), (0.753, 0.724, 0.938)],
            [(0.525, 0.000, 1.112), (0.528, 0.240, 1.108), (0.531, 0.475, 1.100), (0.536, 0.678, 1.090)],
            [(0.308, 0.000, 1.264), (0.310, 0.228, 1.260), (0.312, 0.450, 1.250), (0.316, 0.624, 1.240)],
            [(0.088, 0.000, 1.384), (0.088, 0.215, 1.380), (0.088, 0.420, 1.368), (0.088, 0.552, 1.354)],
        ]
        def interp_row(r, t):
            f = t * (len(r) - 1)
            k = min(len(r) - 2, int(f))
            a = f - k
            return Vector(r[k]).lerp(Vector(r[k + 1]), a)
        f = tu * (len(rows) - 1)
        k = min(len(rows) - 2, int(f))
        a = f - k
        return interp_row(rows[k], tv).lerp(interp_row(rows[k + 1], tv), a)

    bm_ws = bmesh.new()
    nu_w, nv_w = 8, 8
    ws_u = [0.0, 0.055, 0.28, 0.52, 0.76, 0.945, 1.0]
    ws_v = [0.0, 0.28, 0.56, 0.80, 0.935, 1.0]
    ws_grid = [[bm_ws.verts.new(_eval_ws(u, v)) for v in ws_v] for u in ws_u]
    for i in range(len(ws_u) - 1):
        for j in range(len(ws_v) - 1):
            is_frit = (i == 0 or i == len(ws_u) - 2 or j == len(ws_v) - 2)
            bm_ws.faces.new([ws_grid[i][j], ws_grid[i][j+1], ws_grid[i+1][j+1], ws_grid[i+1][j]]).material_index = 1 if is_frit else 0
    ws_obj = _finish_bm(bm_ws, "Windshield", col_glass, root, [mats["glass"], mats["trim_matte"]], smooth=True, recalc_normals=False)
    _add_mods(ws_obj, subsurf=1, mirror=True)
    objs.append(ws_obj)

    def _eval_rw(tu: float, tv: float) -> Vector:
        # Smooth continuous rear fastback window seated cleanly inside painted C-pillar & roof header rebate
        rows = [
            [(-1.086, 0.000, 1.372), (-1.086, 0.215, 1.368), (-1.086, 0.420, 1.358), (-1.086, 0.556, 1.344)],
            [(-1.320, 0.000, 1.276), (-1.320, 0.222, 1.272), (-1.320, 0.435, 1.262), (-1.320, 0.620, 1.250)],
            [(-1.555, 0.000, 1.164), (-1.555, 0.232, 1.160), (-1.555, 0.460, 1.152), (-1.555, 0.666, 1.142)],
            [(-1.792, 0.000, 1.036), (-1.790, 0.242, 1.036), (-1.786, 0.482, 1.036), (-1.784, 0.696, 1.032)],
        ]
        def interp_row(r, t):
            f = t * (len(r) - 1)
            k = min(len(r) - 2, int(f))
            a = f - k
            return Vector(r[k]).lerp(Vector(r[k + 1]), a)
        f = tu * (len(rows) - 1)
        k = min(len(rows) - 2, int(f))
        a = f - k
        return interp_row(rows[k], tv).lerp(interp_row(rows[k + 1], tv), a)

    bm_rw = bmesh.new()
    rw_u = [0.0, 0.06, 0.30, 0.55, 0.78, 0.94, 1.0]
    rw_v = [0.0, 0.28, 0.56, 0.80, 0.93, 1.0]
    rw_grid = [[bm_rw.verts.new(_eval_rw(u, v)) for v in rw_v] for u in rw_u]
    for i in range(len(rw_u) - 1):
        for j in range(len(rw_v) - 1):
            is_frit = (i == 0 or i == len(rw_u) - 2 or j == len(rw_v) - 2)
            bm_rw.faces.new([rw_grid[i][j], rw_grid[i][j+1], rw_grid[i+1][j+1], rw_grid[i+1][j]]).material_index = 1 if is_frit else 0
    rw_obj = _finish_bm(bm_rw, "Rear_Window", col_glass, root, [mats["glass"], mats["trim_matte"]], smooth=True, recalc_normals=False)
    _add_mods(rw_obj, subsurf=1, mirror=True)
    objs.append(rw_obj)

    # Dense 12-station Side_Windows shared seamlessly with painted A-pillar, cantrail & C-pillar!
    # Includes integrated coplanar ceramic frit perimeter & rear quarter triangular black finish!
    bm_sw = bmesh.new()
    sw_stations = [
        # (belt_x, belt_y, belt_z,  top_x, top_y, top_z)
        (+0.728, 0.784, 0.940,  +0.728, 0.780, 0.946),  # front mirror/A-pillar pinch tip
        (+0.578, 0.788, 0.941,  +0.428, 0.678, 1.164),  # A-pillar quarter glass
        (+0.380, 0.794, 0.944,  +0.254, 0.628, 1.272),
        (+0.180, 0.798, 0.948,  +0.080, 0.568, 1.356),  # roof front corner
        (-0.040, 0.802, 0.953,  -0.040, 0.573, 1.378),
        (-0.220, 0.804, 0.958,  -0.220, 0.576, 1.392),  # B-pillar station
        (-0.460, 0.804, 0.966,  -0.460, 0.576, 1.400),
        (-0.720, 0.803, 0.976,  -0.720, 0.575, 1.388),
        (-0.980, 0.800, 0.986,  -0.980, 0.568, 1.356),
        (-1.170, 0.795, 0.996,  -1.150, 0.592, 1.312),  # Rear door quarter bar
        (-1.380, 0.786, 1.012,  -1.360, 0.665, 1.224),  # Rear quarter C-sail glass
        (-1.565, 0.768, 1.032,  -1.525, 0.732, 1.132),  # Quarter glass aft corner (Hoffmeister wedge)
    ]
    sw_ts = [0.0, 0.50, 0.91, 1.0]  # bottom glass, mid tumblehome bulge, upper frit boundary, top arch!
    sw_grid = []
    for (bx, by, bz, tx, ty, tz) in sw_stations:
        col_v = []
        for s in sw_ts:
            px = lerp(bx, tx, s)
            pz = lerp(bz, tz, s)
            # Subtle convex automotive side-window tumblehome crown (+11 mm at s=0.5)
            py = lerp(by, ty, s) + 0.011 * math.sin(math.pi * s)
            col_v.append(bm_sw.verts.new((px, py, pz)))
        sw_grid.append(col_v)

    for i in range(len(sw_stations) - 1):
        for j in range(len(sw_ts) - 1):
            # Matte-black ceramic frit along upper arch (j==2), A-pillar tip (i==0), and rear quarter C-wedge (i==10)
            is_frit = (j == 2) or (i == 0) or (i == len(sw_stations) - 2)
            bm_sw.faces.new([sw_grid[i][j], sw_grid[i+1][j], sw_grid[i+1][j+1], sw_grid[i][j+1]]).material_index = 1 if is_frit else 0

    sw_obj = _finish_bm(bm_sw, "Side_Windows", col_glass, root, [mats["glass"], mats["trim_matte"]], smooth=True, recalc_normals=False)
    _add_mods(sw_obj, subsurf=1, mirror=True)
    objs.append(sw_obj)

    return objs


# ---------------------------------------------------------------------------
# 2. WINDOW TRIM, FLUSH PILLARS & WIPER COWL (Zero Protruding Rods!)
# ---------------------------------------------------------------------------
def build_window_trim_and_cowl(
    col_trim: bpy.types.Collection,
    root: bpy.types.Object,
    mats: dict[str, bpy.types.Material],
) -> list[bpy.types.Object]:
    objs = []
    bm = bmesh.new()

    def _sw_pt(bx: float, by: float, bz: float, tx: float, ty: float, tz: float, s: float, off_y: float = 0.0) -> Vector:
        px = lerp(bx, tx, s)
        pz = lerp(bz, tz, s)
        py = lerp(by, ty, s) + 0.011 * math.sin(math.pi * s) + off_y
        return Vector((px, py, pz))

    def add_curved_pillar_sheet(b_x0: float, b_x1: float, by: float, bz: float, t_x0: float, t_x1: float, ty: float, tz: float) -> None:
        # 5-station flush curved pillar ribbon hugging Side_Windows exact surface (+1.8 mm proud!)
        ss = [0.0, 0.25, 0.50, 0.75, 1.0]
        f_out = [bm.verts.new(_sw_pt(b_x0, by, bz, t_x0, ty, tz, s, off_y=+0.0022)) for s in ss]
        r_out = [bm.verts.new(_sw_pt(b_x1, by, bz, t_x1, ty, tz, s, off_y=+0.0022)) for s in ss]
        f_in = [bm.verts.new(v.co + Vector((0.0, -0.006, 0.0))) for v in f_out]
        r_in = [bm.verts.new(v.co + Vector((0.0, -0.006, 0.0))) for v in r_out]
        bridge_loops(bm, f_out, r_out, mat_index=0)
        bridge_loops(bm, r_in, f_in, mat_index=0)
        bridge_loops(bm, f_in, f_out, mat_index=0)
        bridge_loops(bm, r_out, r_in, mat_index=0)
        bm.faces.new([f_out[0], f_in[0], r_in[0], r_out[0]]).material_index = 0
        bm.faces.new([f_out[-1], r_out[-1], r_in[-1], f_in[-1]]).material_index = 0

    # Flush matte-black B-pillar applique (+0.002 m proud on glass curve -> seamless!)
    add_curved_pillar_sheet(-0.175, -0.268, 0.804, 0.956, -0.192, -0.282, 0.576, 1.392)
    # Slim rear-door fixed quarter divider bar
    add_curved_pillar_sheet(-1.168, -1.202, 0.795, 0.996, -1.148, -1.182, 0.592, 1.312)
    # Slim front quarter triangle divider bar beside side mirror
    add_curved_pillar_sheet(+0.578, +0.556, 0.788, 0.941, +0.436, +0.416, 0.678, 1.164)

    # Smooth 12-station low-profile lower beltline scraper seal (no bulbous ends!)
    belt_stations = [
        (+0.728, 0.786, 0.941),
        (+0.520, 0.792, 0.943),
        (+0.220, 0.801, 0.949),
        (-0.220, 0.806, 0.959),
        (-0.620, 0.806, 0.973),
        (-0.980, 0.802, 0.987),
        (-1.220, 0.796, 1.001),
        (-1.440, 0.784, 1.019),
        (-1.620, 0.768, 1.036),
        (-1.460, 0.706, 1.174),
        (-1.260, 0.642, 1.262),
        (-1.080, 0.570, 1.344),
    ]
    _add_tube_along_pts(bm, [Vector(p) for p in belt_stations], half_w=0.0042, half_h=0.0042, mat_index=0)

    # Upper door arch weatherstrip seated strictly INSIDE the painted cantrail rebate groove (zero roof double-sticks!)
    arch_stations = [
        (+0.728, 0.770, 0.942),
        (+0.580, 0.716, 1.048),
        (+0.422, 0.660, 1.154),
        (+0.252, 0.606, 1.256),
        (+0.080, 0.558, 1.352),
        (-0.080, 0.574, 1.380),
        (-0.240, 0.576, 1.392),
        (-0.460, 0.576, 1.400),
        (-0.700, 0.575, 1.390),
        (-0.900, 0.572, 1.368),
        (-1.080, 0.568, 1.344),
    ]
    _add_tube_along_pts(bm, [Vector(p) for p in arch_stations], half_w=0.0038, half_h=0.0042, mat_index=0)

    # Flush recessed cowl tray seal at windshield base (bridging hood rear gap cleanly!)
    cowl_bar = [
        Vector((0.750, 0.000, 0.948)),
        Vector((0.752, 0.250, 0.946)),
        Vector((0.755, 0.500, 0.942)),
        Vector((0.758, 0.730, 0.938)),
    ]
    _add_tube_along_pts(bm, cowl_bar, half_w=0.006, half_h=0.005, mat_index=0, close_start=False, out_hint=Vector((0.5, 0.0, 0.85)))

    obj = _finish_bm(bm, "Window_Trim_Pillars", col_trim, root, [mats["trim_matte"]], smooth=True)
    _add_mods(obj, subsurf=0, mirror=True)
    objs.append(obj)

    # Windshield wiper arms parked neatly inside cowl recess
    bm_wp = bmesh.new()
    for p0, p1 in [
        (Vector((0.760, +0.06, 0.950)), Vector((0.720, +0.58, 0.955))),
        (Vector((0.756, -0.52, 0.948)), Vector((0.716, +0.02, 0.960))),
    ]:
        _add_tube_along_pts(bm_wp, [p0, (p0 + p1) * 0.5 + Vector((0.0, 0.0, 0.004)), p1], half_w=0.0045, half_h=0.0038, mat_index=0, out_hint=Vector((0.5, 0.0, 0.85)))
    wp_obj = _finish_bm(bm_wp, "Wipers_Cowl", col_trim, root, [mats["trim_matte"]], smooth=True)
    _add_mods(wp_obj, subsurf=0, mirror=False)
    objs.append(wp_obj)

    return objs


# ---------------------------------------------------------------------------
# 3. SIDE MIRRORS & RECESSED DOOR HANDLES (Strictly <= 1.780 m Body Envelope!)
# ---------------------------------------------------------------------------
def build_mirrors_and_handles(
    col_body: bpy.types.Collection,
    col_trim: bpy.types.Collection,
    root: bpy.types.Object,
    mats: dict[str, bpy.types.Material],
) -> list[bpy.types.Object]:
    objs = []

    # Side Mirrors (door stalk, Prata Supernova upper cap, matte black base, SLIM clear-amber LED turn bar, mirror glass)
    bm_sm = bmesh.new()
    base_pts = [Vector((0.635, 0.794, 0.920)), Vector((0.525, 0.794, 0.916)), Vector((0.520, 0.794, 0.942)), Vector((0.605, 0.794, 0.948))]
    stalk_pts = [Vector((0.605, 0.856, 0.962)), Vector((0.525, 0.856, 0.960)), Vector((0.525, 0.856, 0.988)), Vector((0.595, 0.856, 0.990))]
    b_v = [bm_sm.verts.new(p) for p in base_pts]
    s_v = [bm_sm.verts.new(p) for p in stalk_pts]
    for k in range(4):
        kn = (k + 1) % 4
        bm_sm.faces.new([b_v[k], b_v[kn], s_v[kn], s_v[k]]).material_index = 1
    bm_sm.faces.new(list(reversed(b_v))).material_index = 1
    bm_sm.faces.new(s_v).material_index = 1

    # Mirror head body (Prata Supernova upper cap + matte black lower half)
    h_stations = [
        (0.842, 0.618, 0.455, 0.966, 1.058),
        (0.900, 0.608, 0.440, 0.962, 1.072),
        (0.968, 0.578, 0.425, 0.968, 1.072),
        (1.034, 0.532, 0.420, 0.986, 1.052),
    ]
    h_rings = []
    for (py, xf, xr, zb, zt) in h_stations:
        zm = (zb + zt) * 0.5
        xm_f = xf + 0.010
        ring = [
            bm_sm.verts.new((xf, py, zb + 0.010)),     # 0: front-bot
            bm_sm.verts.new((xm_f, py, zm - 0.002)),   # 1: mid-front
            bm_sm.verts.new((xm_f, py, zm + 0.014)),   # 2: upper-front
            bm_sm.verts.new((xf - 0.018, py, zt)),     # 3: top crown
            bm_sm.verts.new((xr, py, zt - 0.006)),     # 4: top rear
            bm_sm.verts.new((xr, py, zb + 0.008)),     # 5: bottom rear
        ]
        h_rings.append(ring)

    for i in range(len(h_rings) - 1):
        r0, r1 = h_rings[i], h_rings[i + 1]
        for k in range(6):
            kn = (k + 1) % 6
            m_idx = 1 if k in (0, 5) else 0  # matte lower cup, Prata Supernova upper shell!
            bm_sm.faces.new([r0[k], r0[kn], r1[kn], r1[k]]).material_index = m_idx

    bm_sm.faces.new(list(reversed(h_rings[0]))).material_index = 1
    bm_sm.faces.new(h_rings[-1]).material_index = 0

    # Slim integrated clear-white/amber turn-signal strip tucked neatly across front outer brow of cap!
    led_pts = [
        Vector((0.614, 0.875, 1.012)),
        Vector((0.606, 0.925, 1.014)),
        Vector((0.576, 0.980, 1.016)),
        Vector((0.536, 1.026, 1.018)),
    ]
    _add_tube_along_pts(bm_sm, led_pts, half_w=0.004, half_h=0.0032, mat_index=2, out_hint=Vector((0.85, 0.5, 0.1)))

    # Closed solid tinted mirror glass & matte bezel seated neatly in housing cup
    m_in = [
        bm_sm.verts.new((0.436, 0.860, 0.978)),
        bm_sm.verts.new((0.428, 1.006, 0.990)),
        bm_sm.verts.new((0.428, 1.006, 1.044)),
        bm_sm.verts.new((0.436, 0.860, 1.050)),
    ]
    m_back = [bm_sm.verts.new((v.co.x + 0.015, v.co.y, v.co.z)) for v in m_in]
    bm_sm.faces.new(m_in).material_index = 3
    bm_sm.faces.new(list(reversed(m_back))).material_index = 1
    for k in range(4):
        kn = (k + 1) % 4
        bm_sm.faces.new([m_in[k], m_back[k], m_back[kn], m_in[kn]]).material_index = 1

    sm_obj = _finish_bm(bm_sm, "Side_Mirrors", col_body, root, [mats["body"], mats["trim_matte"], mats["amber"], mats["satin_metal"]], smooth=True)
    _add_mods(sm_obj, subsurf=1, mirror=True, merge=0.0001)
    objs.append(sm_obj)

    # Door Handles seated neatly at upper door shoulder (Y <= 0.885 m so nomir_dims.y stays 1.780 m!)
    bm_dh = bmesh.new()
    for (x_center, is_front) in [(-0.075, True), (-0.910, False)]:
        p_mid = eval_side_flank(x_center, 0.85)  # upper character crease Y ~ 0.862 m!
        zc = p_mid.z
        yc = min(p_mid.y, 0.865)
        # Matte-black recessed pocket shadow cushion flush on door skin
        make_box_prism(bm_dh, x_center - 0.084, x_center + 0.084, yc - 0.008, yc + 0.002, zc - 0.013, zc + 0.013, mat_index=1)
        # Sleek sculpted Prata Supernova grip handle (max outer Y ~ 0.884 m < 0.890!)
        bar_pts = [
            Vector((x_center - 0.078, yc + 0.002, zc)),
            Vector((x_center - 0.042, yc + 0.014, zc)),
            Vector((x_center + 0.042, yc + 0.014, zc)),
            Vector((x_center + 0.078, yc + 0.002, zc)),
        ]
        _add_tube_along_pts(bm_dh, bar_pts, half_w=0.0055, half_h=0.010, mat_index=0, out_hint=Vector((0.0, 1.0, 0.0)))
        if is_front:
            make_box_prism(bm_dh, x_center - 0.072, x_center - 0.060, yc + 0.011, yc + 0.017, zc - 0.006, zc + 0.006, mat_index=1)

    dh_obj = _finish_bm(bm_dh, "Door_Handles", col_trim, root, [mats["body"], mats["trim_matte"]], smooth=True)
    _add_mods(dh_obj, subsurf=1, mirror=True)
    objs.append(dh_obj)

    return objs


# ---------------------------------------------------------------------------
# 4. HEADLIGHTS, TAILLIGHTS & FOG LIGHTS (Unobstructed Detailed Optics)
# ---------------------------------------------------------------------------
def build_lights(
    col_lights: bpy.types.Collection,
    root: bpy.types.Object,
    mats: dict[str, bpy.types.Material],
) -> list[bpy.types.Object]:
    objs = []

    # 4a. Headlights (Outer Clear Lens sitting PROUD in open bumper/fender aperture + Dark Housing + Twin LEDs + Amber + Main Bowl)
    bm_hl = bmesh.new()
    # Notice proud X coordinates matching hood front cutline (2.19..1.98) & bumper socket bottom edge (2.18..1.97)!
    # Headlight outer lens aligned smoothly to hood front/fender upper brow without stepping behind fender
    top_f = [
        Vector((2.185, 0.335, 0.716)),
        Vector((2.125, 0.495, 0.722)),
        Vector((2.018, 0.598, 0.716)),
        Vector((1.848, 0.770, 0.712)),
    ]
    mid_f = [
        Vector((2.212, 0.338, 0.692)),
        Vector((2.142, 0.525, 0.698)),
        Vector((2.024, 0.680, 0.700)),
        Vector((1.848, 0.778, 0.700)),
    ]
    bot_f = [
        Vector((2.216, 0.342, 0.662)),
        Vector((2.144, 0.555, 0.668)),
        Vector((2.018, 0.752, 0.692)),
        Vector((1.852, 0.782, 0.690)),
    ]
    top_b = [p + Vector((-0.070, -0.025, -0.012)) for p in top_f]
    bot_b = [p + Vector((-0.070, -0.025, +0.004)) for p in bot_f]

    tf_v = [bm_hl.verts.new(p) for p in top_f]
    mf_v = [bm_hl.verts.new(p) for p in mid_f]
    bf_v = [bm_hl.verts.new(p) for p in bot_f]
    tb_v = [bm_hl.verts.new(p) for p in top_b]
    bb_v = [bm_hl.verts.new(p) for p in bot_b]

    bridge_loops(bm_hl, tf_v, mf_v, mat_index=0)
    bridge_loops(bm_hl, mf_v, bf_v, mat_index=0)
    bridge_loops(bm_hl, bb_v, tb_v, mat_index=1)
    bridge_loops(bm_hl, tb_v, tf_v, mat_index=1)
    bridge_loops(bm_hl, bf_v, bb_v, mat_index=1)
    bm_hl.faces.new([tf_v[0], mf_v[0], bf_v[0], bb_v[0], tb_v[0]]).material_index = 1
    bm_hl.faces.new([tf_v[-1], tb_v[-1], bb_v[-1], bf_v[-1], mf_v[-1]]).material_index = 1

    # Internal XEi multi-reflector optical modules (projector shroud rings + clear lenses + amber turn signal + L-DRL blade!)
    # 1) Inner dual LED projector collars + emissive optic cores
    for (lx, ly, lz, rad) in [(2.164, 0.398, 0.690, 0.013), (2.142, 0.448, 0.691, 0.013)]:
        res_col = bmesh.ops.create_cone(
            bm_hl, cap_ends=True, cap_tris=False, segments=14,
            radius1=rad * 1.35, radius2=rad * 1.10, depth=0.014,
            matrix=Matrix.Translation((lx - 0.008, ly - 0.004, lz)) @ Matrix.Rotation(math.radians(-18.0), 4, "Z") @ Matrix.Rotation(math.radians(90.0), 4, "Y"),
        )
        for v in res_col["verts"]:
            for f in v.link_faces:
                f.material_index = 3
        res_pod = bmesh.ops.create_cone(
            bm_hl, cap_ends=True, cap_tris=False, segments=14,
            radius1=rad * 0.95, radius2=rad * 0.72, depth=0.022,
            matrix=Matrix.Translation((lx, ly, lz)) @ Matrix.Rotation(math.radians(-18.0), 4, "Z") @ Matrix.Rotation(math.radians(90.0), 4, "Y"),
        )
        for v in res_pod["verts"]:
            for f in v.link_faces:
                f.material_index = 2 if f.normal.x > 0.35 else 3

    # 2) Middle amber turn signal optic + dark-chrome shroud
    res_sig = bmesh.ops.create_cone(
        bm_hl, cap_ends=True, cap_tris=False, segments=14,
        radius1=0.013, radius2=0.009, depth=0.020,
        matrix=Matrix.Translation((2.094, 0.538, 0.694)) @ Matrix.Rotation(math.radians(-22.0), 4, "Z") @ Matrix.Rotation(math.radians(90.0), 4, "Y"),
    )
    for v in res_sig["verts"]:
        for f in v.link_faces:
            f.material_index = 4

    # 3) Outer main reflector barrel + chamfered chrome shroud + projector lens
    res_main = bmesh.ops.create_cone(
        bm_hl, cap_ends=True, cap_tris=False, segments=18,
        radius1=0.020, radius2=0.012, depth=0.026,
        matrix=Matrix.Translation((2.018, 0.640, 0.693)) @ Matrix.Rotation(math.radians(-30.0), 4, "Z") @ Matrix.Rotation(math.radians(90.0), 4, "Y"),
    )
    for v in res_main["verts"]:
        for f in v.link_faces:
            f.material_index = 3
    res_bulb = bmesh.ops.create_icosphere(
        bm_hl, subdivisions=2, radius=0.012,
        matrix=Matrix.Translation((2.026, 0.646, 0.693)),
    )
    for v in res_bulb["verts"]:
        for f in v.link_faces:
            f.material_index = 2

    # 4) Lower chrome & DRL L-guide blade (curved seamlessly inside lens enclosure)
    drl_pts = [
        Vector((2.192, 0.365, 0.672)),
        Vector((2.126, 0.535, 0.678)),
        Vector((2.018, 0.718, 0.696)),
        Vector((1.868, 0.774, 0.702)),
    ]
    _add_tube_along_pts(bm_hl, drl_pts, half_w=0.004, half_h=0.0042, mat_index=3, out_hint=Vector((0.8, 0.4, 0.2)))

    hl_obj = _finish_bm(bm_hl, "Headlights", col_lights, root, [mats["glass_lens"], mats["trim_matte"], mats["hl_optic"], mats["chrome"], mats["amber"]], smooth=True)
    _add_mods(hl_obj, subsurf=1, mirror=True)
    objs.append(hl_obj)

    # 4b. Taillights: Dense 5-station flush contoured Corolla XEi clusters + LED guide ribs & reverse bar!
    bm_tl = bmesh.new()
    def add_tl_wing(top_pts, mid_pts, bot_pts, x_shift: float = 0.044, is_inner_trunk: bool = False) -> None:
        tf = [bm_tl.verts.new(p) for p in top_pts]
        mf = [bm_tl.verts.new(p) for p in mid_pts]
        bf = [bm_tl.verts.new(p) for p in bot_pts]
        tb = [bm_tl.verts.new(p + Vector((x_shift, -0.020, 0.0))) for p in top_pts]
        bb = [bm_tl.verts.new(p + Vector((x_shift, -0.020, 0.0))) for p in bot_pts]
        bridge_loops(bm_tl, tf, mf, mat_index=0)
        bridge_loops(bm_tl, mf, bf, mat_index=2 if is_inner_trunk else 0)
        bridge_loops(bm_tl, bb, tb, mat_index=1)
        bridge_loops(bm_tl, tb, tf, mat_index=1)
        bridge_loops(bm_tl, bf, bb, mat_index=1)
        bm_tl.faces.new([tf[0], mf[0], bf[0], bb[0], tb[0]]).material_index = 1
        bm_tl.faces.new([tf[-1], tb[-1], bb[-1], bf[-1], mf[-1]]).material_index = 1

    # Inner Trunk Wing (5 stations hugging trunk curvature seamlessly under horizontal chrome bar)
    add_tl_wing(
        [Vector((-2.299, 0.215, 0.942)), Vector((-2.295, 0.285, 0.943)), Vector((-2.290, 0.350, 0.944)), Vector((-2.283, 0.408, 0.944)), Vector((-2.275, 0.456, 0.944))],
        [Vector((-2.301, 0.224, 0.896)), Vector((-2.297, 0.292, 0.896)), Vector((-2.292, 0.358, 0.896)), Vector((-2.285, 0.412, 0.896)), Vector((-2.278, 0.456, 0.896))],
        [Vector((-2.296, 0.240, 0.858)), Vector((-2.292, 0.304, 0.858)), Vector((-2.288, 0.365, 0.858)), Vector((-2.280, 0.414, 0.858)), Vector((-2.273, 0.456, 0.858))],
        is_inner_trunk=True,
    )
    # Outer Rear Quarter Wraparound Wing (5 stations flush along fender curvature!)
    add_tl_wing(
        [Vector((-2.274, 0.462, 0.944)), Vector((-2.248, 0.595, 0.940)), Vector((-2.212, 0.718, 0.932)), Vector((-2.126, 0.788, 0.884)), Vector((-2.028, 0.840, 0.830))],
        [Vector((-2.277, 0.462, 0.896)), Vector((-2.250, 0.602, 0.894)), Vector((-2.214, 0.726, 0.890)), Vector((-2.124, 0.794, 0.846)), Vector((-2.025, 0.844, 0.798))],
        [Vector((-2.272, 0.462, 0.858)), Vector((-2.244, 0.604, 0.856)), Vector((-2.204, 0.726, 0.854)), Vector((-2.120, 0.792, 0.816)), Vector((-2.022, 0.840, 0.774))],
        is_inner_trunk=False,
    )

    tl_obj = _finish_bm(bm_tl, "Taillights", col_lights, root, [mats["taillight_red"], mats["trim_matte"], mats["satin_metal"]], smooth=True)
    _add_mods(tl_obj, subsurf=1, mirror=True)
    objs.append(tl_obj)

    # 4c. Round LED Fog Lights (recessed cleanly inside dark housing bezel without blown white cutout!)
    bm_fg = bmesh.new()
    res_fg = bmesh.ops.create_cone(
        bm_fg, cap_ends=True, cap_tris=False, segments=22,
        radius1=0.029, radius2=0.022, depth=0.028,
        matrix=Matrix.Translation((2.164, 0.642, 0.280)) @ Matrix.Rotation(math.radians(-16.0), 4, "Z") @ Matrix.Rotation(math.radians(90.0), 4, "Y"),
    )
    for v in res_fg["verts"]:
        for f in v.link_faces:
            f.material_index = 0 if f.normal.x > 0.55 else 1
    fg_obj = _finish_bm(bm_fg, "Fog_Lights", col_lights, root, [mats["satin_metal"], mats["trim_matte"]], smooth=True)
    _add_mods(fg_obj, subsurf=0, mirror=True)
    objs.append(fg_obj)

    return objs


# ---------------------------------------------------------------------------
# 5. FRONT GRILLES, HONEYCOMB, C-FRAMES & PLINTH
# ---------------------------------------------------------------------------
def build_front_grilles(
    col_trim: bpy.types.Collection,
    root: bpy.types.Object,
    mats: dict[str, bpy.types.Material],
) -> list[bpy.types.Object]:
    objs = []

    # 5a. Grille_Upper: flush tapered chrome blades embedded directly inside bumper slot + central Black Piano pod & 3D Toyota emblem!
    bm_gu = bmesh.new()
    for side in (+1.0, -1.0):
        slot_pts = [
            Vector((2.238, side * 0.068, 0.698)),
            Vector((2.212, side * 0.205, 0.698)),
            Vector((2.172, side * 0.340, 0.700)),
            Vector((2.126, side * 0.488, 0.702)),
        ]
        # Clean slender integrated chrome wing bar flush inside Black Piano bumper nose pocket (zero floating sticks!)
        wing_t = [bm_gu.verts.new((p.x + 0.002, p.y, p.z + 0.004)) for p in slot_pts]
        wing_b = [bm_gu.verts.new((p.x + 0.005, p.y, p.z - 0.003)) for p in slot_pts]
        wing_tb = [bm_gu.verts.new((p.x - 0.022, p.y, p.z + 0.004)) for p in slot_pts]
        wing_bb = [bm_gu.verts.new((p.x - 0.022, p.y, p.z - 0.006)) for p in slot_pts]
        if side > 0:
            bridge_loops(bm_gu, wing_t, wing_b, mat_index=1)
            bridge_loops(bm_gu, wing_tb, wing_t, mat_index=0)
            bridge_loops(bm_gu, wing_b, wing_bb, mat_index=0)
            bridge_loops(bm_gu, wing_bb, wing_tb, mat_index=0)
            bm_gu.faces.new([wing_t[-1], wing_tb[-1], wing_bb[-1], wing_b[-1]]).material_index = 0
            bm_gu.faces.new([wing_t[0], wing_b[0], wing_bb[0], wing_tb[0]]).material_index = 0
        else:
            bridge_loops(bm_gu, wing_b, wing_t, mat_index=1)
            bridge_loops(bm_gu, wing_t, wing_tb, mat_index=0)
            bridge_loops(bm_gu, wing_bb, wing_b, mat_index=0)
            bridge_loops(bm_gu, wing_tb, wing_bb, mat_index=0)
            bm_gu.faces.new([wing_t[-1], wing_b[-1], wing_bb[-1], wing_tb[-1]]).material_index = 0
            bm_gu.faces.new([wing_t[0], wing_tb[0], wing_bb[0], wing_b[0]]).material_index = 0

    _add_toyota_oval_emblem(
        bm_gu,
        center=Vector((2.248, 0.000, 0.696)),
        rot_euler=Euler((0.0, math.radians(10.0), 0.0), "XYZ"),
        scale_x=0.020,
        scale_y=0.068,
        scale_z=0.046,
        mat_chrome=1,
        mat_backing=0,
        with_backing=True,
    )
    gu_obj = _finish_bm(bm_gu, "Grille_Upper", col_trim, root, [mats["black_piano"], mats["chrome"]], smooth=True)
    _add_mods(gu_obj, subsurf=0, mirror=False)
    objs.append(gu_obj)

    # 5b. Grille_Lower: Curved Black Piano Upper/Lower Mouth Frame + Clean Faceted Honeycomb + Outer Aero Fins + Satin C-Frames
    bm_gl = bmesh.new()

    def gx_mouth(y_val: float, t_v: float) -> float:
        return 2.212 - 0.115 * (y_val / 0.54) ** 2 + 0.015 * t_v

    # 1) Deep Matte-Black Radiator Screen Backing
    rad_grid = []
    for k in range(5):
        t = k / 4.0
        z_r = lerp(0.228, 0.578, t)
        yw = lerp(0.552, 0.420, t)
        row = [
            bm_gl.verts.new((gx_mouth(0.0, t) - 0.025, 0.000, z_r)),
            bm_gl.verts.new((gx_mouth(yw * 0.55, t) - 0.025, yw * 0.55, z_r)),
            bm_gl.verts.new((gx_mouth(yw, t) - 0.025, yw, z_r)),
        ]
        rad_grid.append(row)
    grid_to_faces(bm_gl, rad_grid, mat_index=2)
    rad_back = [[bm_gl.verts.new((v.co.x - 0.012, v.co.y, v.co.z)) for v in row] for row in rad_grid]
    grid_to_faces(bm_gl, rad_back, mat_index=2, flip=True)
    bridge_loops(bm_gl, rad_grid[0], rad_back[0], mat_index=2)
    bridge_loops(bm_gl, rad_back[-1], rad_grid[-1], mat_index=2)
    bridge_loops(bm_gl, [r[-1] for r in rad_grid], [r[-1] for r in rad_back], mat_index=2, flip=True)

    # 2) Curved Upper & Lower Black Piano Gloss Mouth Frame Bars (hugging bumper lip smoothly!)
    top_bar = [Vector((gx_mouth(y, 1.0) + 0.008, y, 0.562)) for y in (0.0, 0.14, 0.28, 0.415)]
    _add_tube_along_pts(bm_gl, top_bar, half_w=0.014, half_h=0.012, mat_index=0, out_hint=Vector((0.95, 0.2, 0.0)))
    bot_bar = [Vector((gx_mouth(y, 0.0) + 0.014, y, 0.228)) for y in (0.0, 0.18, 0.36, 0.550)]
    _add_tube_along_pts(bm_gl, bot_bar, half_w=0.014, half_h=0.011, mat_index=0, out_hint=Vector((0.95, 0.2, 0.0)))

    # 3) Clean Faceted Honeycomb Lattice spanning smoothly across Y=0 without center overlaps!
    n_rows = 8
    z_bot_h, z_top_h = 0.246, 0.546
    dz_h = (z_top_h - z_bot_h) / n_rows
    for r_i in range(n_rows):
        zc = z_bot_h + (r_i + 0.5) * dz_h
        t_v = (zc - z_bot_h) / (z_top_h - z_bot_h)
        y_outer = lerp(0.538, 0.412, t_v)
        y_fin_in = min(0.315, y_outer - 0.038)

        # Lateral Black Piano horizontal aero louver blades (step_55.png)
        lat_pts = [
            Vector((gx_mouth(y_fin_in, t_v) - 0.002, y_fin_in, zc)),
            Vector((gx_mouth((y_fin_in + y_outer) * 0.5, t_v) - 0.002, (y_fin_in + y_outer) * 0.5, zc)),
            Vector((gx_mouth(y_outer, t_v) - 0.004, y_outer, zc)),
        ]
        _add_tube_along_pts(bm_gl, lat_pts, half_w=0.010, half_h=0.0045, mat_index=0, out_hint=Vector((1.0, 0.0, 0.0)))

        # Center faceted hex honeycomb cells (strictly staggered half-grid inside Y>=0 -> zero overlap on Mirror_Y!)
        cell_w = 0.072
        y_start = 0.0 if (r_i % 2 == 0) else (cell_w * 0.5)
        # If odd row, bridge clean half-diamond from Y=0.002 out to y_start so centerline stays crisp!
        if r_i % 2 == 1:
            xm_c, xm_e = gx_mouth(0.002, t_v), gx_mouth(y_start, t_v)
            _add_tube_along_pts(
                bm_gl,
                [Vector((xm_c, 0.002, zc + dz_h * 0.36)), Vector((xm_e, y_start, zc))],
                half_w=0.006, half_h=0.004, mat_index=0, out_hint=Vector((1.0, 0.0, 0.0)),
            )
            _add_tube_along_pts(
                bm_gl,
                [Vector((xm_c, 0.002, zc - dz_h * 0.36)), Vector((xm_e, y_start, zc))],
                half_w=0.006, half_h=0.004, mat_index=0, out_hint=Vector((1.0, 0.0, 0.0)),
            )
        for c_j in range(5):
            y0 = y_start + c_j * cell_w
            y1 = min(y_fin_in, y0 + cell_w)
            if y0 >= y_fin_in - 0.012 or (y1 - y0) < 0.022:
                continue
            y_m = (y0 + y1) * 0.5
            xm0, xmm, xm1 = gx_mouth(max(0.002, y0), t_v), gx_mouth(y_m, t_v), gx_mouth(y1, t_v)
            _add_tube_along_pts(
                bm_gl,
                [Vector((xm0, max(0.002, y0), zc)), Vector((xmm, y_m, zc + dz_h * 0.40)), Vector((xm1, y1, zc))],
                half_w=0.006, half_h=0.004, mat_index=0, out_hint=Vector((1.0, 0.0, 0.0)),
            )
            _add_tube_along_pts(
                bm_gl,
                [Vector((xm0, max(0.002, y0), zc)), Vector((xmm, y_m, zc - dz_h * 0.40)), Vector((xm1, y1, zc))],
                half_w=0.006, half_h=0.004, mat_index=0, out_hint=Vector((1.0, 0.0, 0.0)),
            )

    # 4) Outer Vertical Satin-Chrome C-Frame Boomerangs (seated flush into bumper cheek pocket!)
    c_path = [
        Vector((2.178, 0.562, 0.556)),
        Vector((2.180, 0.635, 0.506)),
        Vector((2.174, 0.680, 0.404)),
        Vector((2.164, 0.698, 0.280)),
        Vector((2.178, 0.638, 0.244)),
        Vector((2.194, 0.564, 0.240)),
    ]
    _add_tube_along_pts(bm_gl, c_path, half_w=0.007, half_h=0.0065, mat_index=1, out_hint=Vector((0.88, 0.48, 0.0)))
    fog_f0 = [bm_gl.verts.new((p.x - 0.008, p.y - 0.006, p.z)) for p in c_path[:5]]
    fog_f1 = [bm_gl.verts.new((p.x - 0.012, p.y - 0.068, p.z)) for p in c_path[:5]]
    fog_b0 = [bm_gl.verts.new((p.x - 0.022, p.y - 0.006, p.z)) for p in c_path[:5]]
    fog_b1 = [bm_gl.verts.new((p.x - 0.026, p.y - 0.068, p.z)) for p in c_path[:5]]
    bridge_loops(bm_gl, fog_f0, fog_f1, mat_index=2)
    bridge_loops(bm_gl, fog_b1, fog_b0, mat_index=2)
    bridge_loops(bm_gl, fog_b0, fog_f0, mat_index=2)
    bridge_loops(bm_gl, fog_f1, fog_b1, mat_index=2)
    bm_gl.faces.new([fog_f0[0], fog_b0[0], fog_b1[0], fog_f1[0]]).material_index = 2
    bm_gl.faces.new([fog_f0[-1], fog_f1[-1], fog_b1[-1], fog_b0[-1]]).material_index = 2

    # 5) Clean Front Plate Plinth & Mercosul Plate Card (0.5 mm Z gap between white & blue stripe -> 0 non-manifold edges!)
    make_box_prism(bm_gl, 2.215, 2.230, 0.000, 0.205, 0.340, 0.468, mat_index=2, skip_y0_cap=True)
    make_box_prism(bm_gl, 2.231, 2.236, 0.000, 0.195, 0.348, 0.4375, mat_index=3, skip_y0_cap=True)
    make_box_prism(bm_gl, 2.231, 2.236, 0.000, 0.195, 0.4385, 0.460, mat_index=4, skip_y0_cap=True)

    gl_obj = _finish_bm(
        bm_gl,
        "Grille_Lower",
        col_trim,
        root,
        [mats["black_piano"], mats["satin_metal"], mats["trim_matte"], mats["plate_white"], mats["plate_blue"]],
        smooth=False,
    )
    _add_mods(gl_obj, subsurf=0, mirror=True)
    objs.append(gl_obj)

    return objs


# ---------------------------------------------------------------------------
# 6. REAR EMBLEMS, CHROME GARNISH, PLATES, VALANCE, REFLECTORS & SENSORS
# ---------------------------------------------------------------------------
def build_rear_identity_and_badges(
    col_trim: bpy.types.Collection,
    root: bpy.types.Object,
    mats: dict[str, bpy.types.Material],
) -> list[bpy.types.Object]:
    objs = []

    bm_bd = bmesh.new()
    # Continuous chrome trunk garnish bar beneath Toyota emblem linking inner taillight upper-inner brows cleanly!
    strip_bg = [
        Vector((-2.275, -0.454, 0.943)),
        Vector((-2.294, -0.255, 0.946)),
        Vector((-2.304,  0.000, 0.947)),
        Vector((-2.294, +0.255, 0.946)),
        Vector((-2.275, +0.454, 0.943)),
    ]
    _add_tube_along_pts(bm_bd, strip_bg, half_w=0.005, half_h=0.0085, mat_index=1, out_hint=Vector((-1.0, 0.0, 0.0)))
    strip_pts = [p + Vector((-0.006, 0.0, 0.0)) for p in strip_bg]
    _add_tube_along_pts(bm_bd, strip_pts, half_w=0.006, half_h=0.0065, mat_index=0, out_hint=Vector((-1.0, 0.0, 0.0)))

    # Central 3D Chrome Toyota Oval Emblem centered on trunk above chrome strip
    _add_toyota_oval_emblem(
        bm_bd,
        center=Vector((-2.306, 0.000, 0.990)),
        rot_euler=Euler((0.0, math.radians(-8.0), math.radians(180.0)), "XYZ"),
        scale_x=0.018,
        scale_y=0.062,
        scale_z=0.042,
        mat_chrome=0,
        mat_backing=1,
        with_backing=True,
    )

    # 3D Chrome COROLLA lettering badge on trunk lower-left (+Y)
    rot_rear = Euler((math.radians(90.0), 0.0, math.radians(-90.0)), "XYZ")
    bm_cor = _create_text_mesh_bmesh(
        "COROLLA",
        size=0.023,
        extrude=0.003,
        bevel=0.0002,
        mat_index=0,
        xform=Matrix.Translation((-2.270, +0.348, 0.715)) @ Euler((math.radians(90.0), 0.0, math.radians(-95.0)), "XYZ").to_matrix().to_4x4(),
    )
    _append_bm(bm_bd, bm_cor)

    # 3D XEi badge flush against trunk skin (-2.256) instead of thick boxy block
    make_box_prism(bm_bd, -2.266, -2.255, -0.382, -0.304, 0.703, 0.728, mat_index=1)
    bm_xei = _create_text_mesh_bmesh(
        "XEi",
        size=0.021,
        extrude=0.003,
        bevel=0.0002,
        mat_index=0,
        xform=Matrix.Translation((-2.269, -0.343, 0.715)) @ Euler((math.radians(90.0), 0.0, math.radians(-87.0)), "XYZ").to_matrix().to_4x4(),
    )
    _append_bm(bm_bd, bm_xei)

    # Rear Mercosul Demo Plate STP 0003 flush inside sculpted trapezoidal pocket (trunk pocket floor ~ -2.256)
    make_box_prism(bm_bd, -2.262, -2.250, -0.195, +0.195, 0.678, 0.806, mat_index=2)
    make_box_prism(bm_bd, -2.264, -2.260, -0.195, +0.195, 0.784, 0.806, mat_index=3)
    bm_pr = _create_text_mesh_bmesh(
        "STP 0003",
        size=0.056,
        extrude=0.002,
        bevel=0.0005,
        mat_index=4,
        xform=Matrix.Translation((-2.265, 0.000, 0.730)) @ rot_rear.to_matrix().to_4x4(),
    )
    _append_bm(bm_bd, bm_pr)

    # Front plate letters STP 0003
    bm_pf = _create_text_mesh_bmesh(
        "STP 0003",
        size=0.056,
        extrude=0.002,
        bevel=0.0005,
        mat_index=4,
        xform=Matrix.Translation((2.238, 0.000, 0.392)) @ Euler((math.radians(90.0), 0.0, math.radians(90.0)), "XYZ").to_matrix().to_4x4(),
    )
    _append_bm(bm_bd, bm_pf)

    bd_obj = _finish_bm(bm_bd, "Badges_Emblems", col_trim, root, [mats["chrome"], mats["black_piano"], mats["plate_white"], mats["plate_blue"], mats["trim_matte"]], smooth=True)
    _add_mods(bd_obj, subsurf=0, mirror=False)
    objs.append(bd_obj)

    # 6b. Rear Valance, Red Reflectors & Parking Sensors (X_min kept >= -2.344 m so Length = 4.630 m exact!)
    bm_rv = bmesh.new()
    val_top = [
        bm_rv.verts.new((-2.330, 0.000, 0.304)),
        bm_rv.verts.new((-2.320, 0.310, 0.304)),
        bm_rv.verts.new((-2.272, 0.535, 0.295)),
        bm_rv.verts.new((-2.215, 0.640, 0.258)),
    ]
    val_bot = [
        bm_rv.verts.new((-2.294, 0.000, 0.212)),
        bm_rv.verts.new((-2.284, 0.315, 0.212)),
        bm_rv.verts.new((-2.236, 0.560, 0.214)),
        bm_rv.verts.new((-2.174, 0.675, 0.218)),
    ]
    val_in_t = [bm_rv.verts.new((v.co.x + 0.025, v.co.y, v.co.z)) for v in val_top]
    val_in_b = [bm_rv.verts.new((v.co.x + 0.025, v.co.y, v.co.z)) for v in val_bot]
    bridge_loops(bm_rv, val_top, val_bot, mat_index=0)
    bridge_loops(bm_rv, val_in_t, val_top, mat_index=0)
    bridge_loops(bm_rv, val_bot, val_in_b, mat_index=0)
    bridge_loops(bm_rv, val_in_b, val_in_t, mat_index=0)
    bm_rv.faces.new([val_top[-1], val_in_t[-1], val_in_b[-1], val_bot[-1]]).material_index = 0

    # Wide slim horizontal red reflectors seated cleanly on lower bumper outer pockets
    rf_f = [
        bm_rv.verts.new((-2.278, 0.495, 0.252)),
        bm_rv.verts.new((-2.216, 0.678, 0.256)),
        bm_rv.verts.new((-2.214, 0.684, 0.276)),
        bm_rv.verts.new((-2.275, 0.502, 0.274)),
    ]
    rf_b = [bm_rv.verts.new((v.co.x + 0.022, v.co.y * 0.96, v.co.z)) for v in rf_f]
    bm_rv.faces.new(rf_f).material_index = 1
    bm_rv.faces.new(list(reversed(rf_b))).material_index = 1
    for k in range(4):
        kn = (k + 1) % 4
        bm_rv.faces.new([rf_f[k], rf_b[k], rf_b[kn], rf_f[kn]]).material_index = 1

    # Flush subtle parking sensor collars (recessed cleanly within [-2.342, +2.222])
    for (sx, sy, sz, rot_y_deg) in [
        (-2.337, 0.245, 0.495, -90.0),
        (-2.278, 0.565, 0.495, -90.0),
        (2.215,  0.545, 0.485, +90.0),
    ]:
        res_sn = bmesh.ops.create_cone(
            bm_rv, cap_ends=True, cap_tris=False, segments=10,
            radius1=0.008, radius2=0.008, depth=0.008,
            matrix=Matrix.Translation((sx, sy, sz)) @ Matrix.Rotation(math.radians(rot_y_deg), 4, "Y"),
        )
        for v in res_sn["verts"]:
            for f in v.link_faces:
                f.material_index = 0

    rv_obj = _finish_bm(bm_rv, "Rear_Reflectors_Valance", col_trim, root, [mats["trim_matte"], mats["taillight_red"]], smooth=True)
    _add_mods(rv_obj, subsurf=0, mirror=True)
    objs.append(rv_obj)

    return objs


# ---------------------------------------------------------------------------
# 7. REFINED INTERIOR SILHOUETTE
# ---------------------------------------------------------------------------
def build_interior(
    col_int: bpy.types.Collection,
    root: bpy.types.Object,
    mats: dict[str, bpy.types.Material],
) -> bpy.types.Object:
    bm = bmesh.new()
    make_box_prism(bm, 0.26, 0.65, -0.64, 0.64, 0.66, 0.90, mat_index=0)
    make_box_prism(bm, 0.22, 0.30, -0.09, 0.09, 0.89, 1.00, mat_index=0)
    make_box_prism(bm, -0.45, 0.35, -0.11, 0.11, 0.32, 0.66, mat_index=0)
    for s in (+1.0, -1.0):
        y0, y1 = min(s * 0.14, s * 0.48), max(s * 0.14, s * 0.48)
        yh0, yh1 = min(s * 0.22, s * 0.40), max(s * 0.22, s * 0.40)
        make_box_prism(bm, -0.26, -0.09, y0, y1, 0.42, 1.02, mat_index=0)
        make_box_prism(bm, -0.24, -0.14, yh0, yh1, 1.02, 1.21, mat_index=0)
    make_box_prism(bm, -1.18, -0.98, -0.54, 0.54, 0.44, 1.01, mat_index=0)
    for s in (+1.0, -1.0):
        yh0, yh1 = min(s * 0.22, s * 0.44), max(s * 0.22, s * 0.44)
        make_box_prism(bm, -1.14, -1.02, yh0, yh1, 1.01, 1.18, mat_index=0)
    bmesh.ops.create_cone(
        bm, cap_ends=True, segments=20, radius1=0.17, radius2=0.17, depth=0.036,
        matrix=Matrix.Translation((0.20, 0.33, 0.87)) @ Matrix.Rotation(math.radians(66.0), 4, "Y"),
    )
    return _finish_bm(bm, "Cabin_Interior_Blockout", col_int, root, [mats["interior"]], smooth=True)


# ---------------------------------------------------------------------------
# 8. WHEELS & FIXED BRAKE CALIPERS (Authentic Full-Bevel 15-Spoke XEi Rim!)
# ---------------------------------------------------------------------------
def build_tire_mesh(
    name: str,
    side_sign: float,
    col: bpy.types.Collection,
    pivot: bpy.types.Object,
    mats: dict[str, bpy.types.Material],
) -> bpy.types.Object:
    bm = bmesh.new()
    n_seg = 48
    hw = TIRE_WIDTH_M * 0.5     # 0.10750 m
    r_out = TIRE_RADIUS_M       # 0.32340 m
    r_gr = r_out - 0.0035
    r_sh = r_out - 0.012
    r_mid = (r_out + RIM_BEAD_R) * 0.5
    r_bead = RIM_BEAD_R         # 0.21590 m

    profile = [
        (r_bead, -hw * 0.82),
        (r_mid, -hw),
        (r_sh, -hw * 0.90),
        (r_out, -hw * 0.68),
        (r_out, -hw * 0.48),
        (r_gr,  -hw * 0.45),
        (r_gr,  -hw * 0.37),
        (r_out, -hw * 0.34),
        (r_out, -hw * 0.14),
        (r_gr,  -hw * 0.11),
        (r_gr,  -hw * 0.03),
        (r_out,  0.00),
        (r_gr,  +hw * 0.03),
        (r_gr,  +hw * 0.11),
        (r_out, +hw * 0.14),
        (r_out, +hw * 0.34),
        (r_gr,  +hw * 0.37),
        (r_gr,  +hw * 0.45),
        (r_out, +hw * 0.48),
        (r_out, +hw * 0.68),
        (r_sh,  +hw * 0.90),
        (r_mid, +hw),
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

    return _finish_bm(bm, name, col, pivot, [mats["tire"]], smooth=True)


def build_rim_mesh(
    name: str,
    side_sign: float,
    col: bpy.types.Collection,
    pivot: bpy.types.Object,
    mats: dict[str, bpy.types.Material],
) -> bpy.types.Object:
    """17-inch 15-spoke Corolla XEi alloy rim (matched to step_18.png!)."""
    bm = bmesh.new()
    n_seg = 60
    hw = TIRE_WIDTH_M * 0.5
    y_out = side_sign * (hw * 0.88)
    y_in = -side_sign * (hw * 0.78)
    y_hub = side_sign * (hw * 0.54)

    r_flange = RIM_OUTER_FLANGE_R   # 0.22740 m
    r_step = RIM_BEAD_R - 0.008     # 0.20790 m
    r_barrel = RIM_BEAD_R - 0.022   # 0.19390 m
    r_hub = 0.072

    barrel_prof = [
        (r_flange, y_out),
        (r_step, y_out - side_sign * 0.009),
        (r_barrel, y_out - side_sign * 0.024),
        (r_barrel, y_in + side_sign * 0.014),
        (r_flange - 0.004, y_in),
        (r_flange - 0.016, y_in),
        (r_barrel - 0.012, y_in + side_sign * 0.018),
        (r_barrel - 0.012, y_out - side_sign * 0.028),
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

    # Central sculpted hub bell
    bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=30,
        radius1=r_hub, radius2=r_hub * 0.90, depth=0.036,
        matrix=Matrix.Translation((0.0, y_hub, 0.0)) @ Matrix.Rotation(math.radians(90.0), 4, "X"),
    )
    # Recessed dark center cap medallion + 3D miniature chrome Toyota oval emblem!
    res_cap = bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=20,
        radius1=0.031, radius2=0.029, depth=0.012,
        matrix=Matrix.Translation((0.0, y_hub + side_sign * 0.016, 0.0)) @ Matrix.Rotation(math.radians(90.0), 4, "X"),
    )
    for v in res_cap["verts"]:
        for f in v.link_faces:
            f.material_index = 1 if abs(f.normal.y) > 0.5 else 2

    # Tiny chrome Toyota emblem on center cap (facing outboard +side_sign Y!)
    cap_rot_z = math.radians(90.0) if side_sign > 0 else math.radians(-90.0)
    _add_toyota_oval_emblem(
        bm,
        center=Vector((0.0, y_hub + side_sign * 0.023, 0.0)),
        rot_euler=Euler((0.0, 0.0, cap_rot_z), "XYZ"),
        scale_x=0.004,
        scale_y=0.022,
        scale_z=0.015,
        mat_chrome=2,
        mat_backing=1,
        with_backing=False,
    )

    # 5 lug nuts seated cleanly in smooth counterbore pockets at r = 0.049 m
    for k in range(5):
        ang = 2.0 * math.pi * k / 5.0
        lug_x, lug_z = 0.049 * math.cos(ang), 0.049 * math.sin(ang)
        res_pocket = bmesh.ops.create_cone(
            bm, cap_ends=True, cap_tris=False, segments=18,
            radius1=0.0115, radius2=0.0092, depth=0.012,
            matrix=Matrix.Translation((lug_x, y_hub + side_sign * 0.013, lug_z)) @ Matrix.Rotation(math.radians(90.0), 4, "X"),
        )
        for v in res_pocket["verts"]:
            for f in v.link_faces:
                f.material_index = 1
        res_lug = bmesh.ops.create_cone(
            bm, cap_ends=True, cap_tris=False, segments=6,
            radius1=0.0072, radius2=0.0060, depth=0.016,
            matrix=Matrix.Translation((lug_x, y_hub + side_sign * 0.017, lug_z)) @ Matrix.Rotation(math.radians(90.0), 4, "X"),
        )
        for v in res_lug["verts"]:
            for f in v.link_faces:
                f.material_index = 2

    # 15 Chamfered Bright-Silver Spokes flowing smoothly into stepped outer rim flange!
    r0_sp = r_hub * 0.86
    r1_sp = r_step + 0.006
    y_sp_front = y_out - side_sign * 0.011
    y_sp_back = y_out - side_sign * 0.036

    for k in range(15):
        ang = 2.0 * math.pi * k / 15.0 + math.radians(12.0)
        rad_v = Vector((math.cos(ang), 0.0, math.sin(ang)))
        tan_v = Vector((-math.sin(ang), 0.0, math.cos(ang)))
        stations = [
            (r0_sp, 0.0062, 0.0110, y_hub + side_sign * 0.012),
            ((r0_sp + r1_sp) * 0.46, 0.0070, 0.0128, y_sp_front),
            (r1_sp - 0.018, 0.0076, 0.0144, y_sp_front - side_sign * 0.001),
            (r1_sp, 0.0098, 0.0195, y_sp_front - side_sign * 0.008),
        ]
        sp_rings = []
        for (rs, w_crown, w_base, yf) in stations:
            c = rad_v * rs
            yb = yf - side_sign * 0.013
            yk = y_sp_back
            ring_coords = [
                c + tan_v * w_crown + Vector((0.0, yf, 0.0)),
                c - tan_v * w_crown + Vector((0.0, yf, 0.0)),
                c - tan_v * w_base + Vector((0.0, yb, 0.0)),
                c - tan_v * (w_base * 0.72) + Vector((0.0, yk, 0.0)),
                c + tan_v * (w_base * 0.72) + Vector((0.0, yk, 0.0)),
                c + tan_v * w_base + Vector((0.0, yb, 0.0)),
            ]
            if side_sign < 0:
                ring_coords = list(reversed(ring_coords))
            sp_rings.append([bm.verts.new(p) for p in ring_coords])

        bm.faces.new(list(reversed(sp_rings[0]))).material_index = 0
        bm.faces.new(sp_rings[-1]).material_index = 0
        for s_i in range(len(sp_rings) - 1):
            ra, rb = sp_rings[s_i], sp_rings[s_i + 1]
            for j in range(6):
                jn = (j + 1) % 6
                bm.faces.new([ra[j], ra[jn], rb[jn], rb[j]]).material_index = 0

    # Brake rotor disc rotating with wheel
    y_rotor = y_hub - side_sign * 0.050
    res_rot = bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=36,
        radius1=0.148, radius2=0.148, depth=0.018,
        matrix=Matrix.Translation((0.0, y_rotor, 0.0)) @ Matrix.Rotation(math.radians(90.0), 4, "X"),
    )
    for v in res_rot["verts"]:
        for f in v.link_faces:
            f.material_index = 3
    res_hat = bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=24,
        radius1=0.088, radius2=0.082, depth=0.024,
        matrix=Matrix.Translation((0.0, y_rotor + side_sign * 0.004, 0.0)) @ Matrix.Rotation(math.radians(90.0), 4, "X"),
    )
    for v in res_hat["verts"]:
        for f in v.link_faces:
            f.material_index = 1

    # Valve stem
    res_val = bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=8,
        radius1=0.0045, radius2=0.0038, depth=0.020,
        matrix=Matrix.Translation((r_step - 0.012, y_out - side_sign * 0.008, 0.0)),
    )
    for v in res_val["verts"]:
        for f in v.link_faces:
            f.material_index = 1

    return _finish_bm(bm, name, col, pivot, [mats["rim"], mats["trim_matte"], mats["chrome"], mats["satin_metal"]], smooth=True)


def build_fixed_brake_calipers(
    col_trim: bpy.types.Collection,
    root: bpy.types.Object,
    mats: dict[str, bpy.types.Material],
) -> bpy.types.Object:
    """Builds 4 fixed cast-aluminum brake calipers parented to Vehicle_Root (stationary when wheels roll!)."""
    bm = bmesh.new()
    cal_specs = [
        (FRONT_AXLE_X, +FRONT_TRACK_HALF, +1.0, 22.0, 0.142, 0.052),
        (FRONT_AXLE_X, -FRONT_TRACK_HALF, -1.0, 22.0, 0.142, 0.052),
        (REAR_AXLE_X,  +REAR_TRACK_HALF,  +1.0, 155.0, 0.138, 0.042),
        (REAR_AXLE_X,  -REAR_TRACK_HALF,  -1.0, 155.0, 0.138, 0.042),
    ]
    for (ax_x, trk_y, side, ang_deg, r_mid, cal_half_len) in cal_specs:
        y_rot_c = trk_y + side * (TIRE_WIDTH_M * 0.5 * 0.54 - 0.050)
        rad = math.radians(ang_deg)
        xf = Matrix.Translation((ax_x + r_mid * math.cos(rad), y_rot_c, TIRE_RADIUS_M + r_mid * math.sin(rad))) @ Matrix.Rotation(-rad, 4, "Y")
        res = bmesh.ops.create_cube(bm, size=1.0)
        for v in res["verts"]:
            v.co.x *= 0.040
            v.co.y *= 0.036
            v.co.z *= (cal_half_len * 2.0)
            v.co = xf @ v.co
            for f in v.link_faces:
                f.material_index = 0
        res_rib = bmesh.ops.create_cube(bm, size=1.0)
        for v in res_rib["verts"]:
            v.co.x *= 0.030
            v.co.y *= 0.010
            v.co.z *= (cal_half_len * 1.40)
            v.co = xf @ Matrix.Translation((0.0, side * 0.019, 0.0)) @ v.co
            for f in v.link_faces:
                f.material_index = 1

    obj = _finish_bm(bm, "Brake_Calipers_Fixed", col_trim, root, [mats["satin_metal"], mats["trim_matte"]], smooth=True)
    _add_mods(obj, subsurf=1, mirror=False)
    return obj
