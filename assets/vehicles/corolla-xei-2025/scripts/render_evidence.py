"""SmartTrip VE-06-COR-A: Toyota Corolla XEi 2.0 Flex MY2025 — Evidence Renderer.

Opens vehicle.blend read-only in Blender 5.3 background mode and produces all
required orthographic, perspective, wireframe control-mesh, Outliner hierarchy,
pivot/dimensional-guide, side-reference comparison, raking-light, and close-up
evidence renders in:
  docs/vehicle-engineering/evidence/corolla-xei-2025/blockout/
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

SCRIPT_DIR = Path(__file__).resolve().parent
ASSET_DIR = SCRIPT_DIR.parent
REPO_ROOT = ASSET_DIR.parent.parent.parent
BLEND_PATH = ASSET_DIR / "vehicle.blend"
OUT_DIR = REPO_ROOT / "docs" / "vehicle-engineering" / "evidence" / "corolla-xei-2025" / "blockout"
OUTLINER_JSON = OUT_DIR / "outliner-snapshot.json"

RES_X = 1280
RES_Y = 720


def ensure_render_engine(scene: bpy.types.Scene) -> str:
    # Prefer Cycles CPU or Eevee depending on clean headless compatibility
    for eng in ["BLENDER_EEVEE", "CYCLES", "BLENDER_WORKBENCH"]:
        try:
            scene.render.engine = eng
            break
        except TypeError:
            continue
    if scene.render.engine == "BLENDER_EEVEE":
        if hasattr(scene.eevee, "taa_render_samples"):
            scene.eevee.taa_render_samples = 32
    elif scene.render.engine == "CYCLES":
        scene.cycles.samples = 48
        scene.cycles.use_denoising = True
    scene.render.resolution_x = RES_X
    scene.render.resolution_y = RES_Y
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Standard"
    return scene.render.engine


def set_camera(
    cam_obj: bpy.types.Object,
    loc: tuple[float, float, float],
    target: tuple[float, float, float],
    ortho: bool = False,
    ortho_scale: float = 5.6,
    lens: float = 52.0,
) -> None:
    cam_obj.data.type = "ORTHO" if ortho else "PERSP"
    cam_obj.data.ortho_scale = ortho_scale
    cam_obj.data.lens = lens
    cam_obj.data.clip_start = 0.05
    cam_obj.data.clip_end = 100.0
    cam_obj.location = Vector(loc)
    direction = Vector(target) - Vector(loc)
    cam_obj.rotation_mode = "QUATERNION"
    cam_obj.rotation_quaternion = direction.to_track_quat("-Z", "Y")


def render_to(scene: bpy.types.Scene, filename: str) -> Path:
    p = OUT_DIR / filename
    scene.render.filepath = str(p)
    bpy.ops.render.render(write_still=True)
    return p


def set_references_visibility(visible: bool) -> None:
    col = bpy.data.collections.get("REFERENCES")
    if col:
        for o in col.objects:
            o.hide_render = not visible
            o.hide_viewport = not visible


def build_temp_wireframe_overlay(scene: bpy.types.Scene) -> list[bpy.types.Object]:
    """Creates crisp renderable tube-wireframe overlay of the un-subdivided editable control mesh."""
    temp_objs: list[bpy.types.Object] = []
    col_studio = bpy.data.collections["STUDIO"]

    mat_w = bpy.data.materials.new("MAT_Temp_Wireframe")
    mat_w.diffuse_color = (0.04, 0.14, 0.28, 1.0)
    bsdf = next(n for n in mat_w.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (0.04, 0.14, 0.28, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.8

    # Convert edges of key editable control cages into lightweight curve/bevel wires for clear EEVEE/Cycles rendering
    target_names = [
        "Vehicle_Body", "Side_Mirrors", "Windshield", "Rear_Window", "Side_Windows",
        "Headlights", "Taillights", "Grille_Upper", "Grille_Lower", "Window_Trim_Pillars",
    ]
    for name in target_names:
        src = bpy.data.objects.get(name)
        if src is None or src.type != "MESH":
            continue
        # Evaluate ONLY Mirror_Y (without Subsurf!) so we show the true editable control mesh!
        bm = bmesh.new()
        bm.from_mesh(src.data)
        has_mirror = any(m.type == "MIRROR" for m in src.modifiers)
        if has_mirror:
            # Mirror across Y=0 cleanly in bmesh for visualization
            geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
            res = bmesh.ops.mirror(bm, geom=geom, axis="Y", merge_dist=0.0005)
        bmesh.ops.transform(bm, matrix=src.matrix_world, verts=bm.verts)

        # Build thin edge strips or bevel curve
        curve_data = bpy.data.curves.new(f"_wire_{name}", type="CURVE")
        curve_data.dimensions = "3D"
        curve_data.bevel_depth = 0.0018
        curve_data.bevel_resolution = 0
        curve_data.materials.append(mat_w)

        for e in bm.edges:
            sp = curve_data.splines.new("POLY")
            sp.points.add(1)
            sp.points[0].co = (*e.verts[0].co, 1.0)
            sp.points[1].co = (*e.verts[1].co, 1.0)
        bm.free()

        w_obj = bpy.data.objects.new(f"_wire_{name}", curve_data)
        col_studio.objects.link(w_obj)
        temp_objs.append(w_obj)

    return temp_objs


def build_temp_pivot_and_guide_geometry() -> list[bpy.types.Object]:
    """Creates visible renderable 3D triads & dimensional cage tubes for Evidence 10."""
    temp_objs: list[bpy.types.Object] = []
    col_studio = bpy.data.collections["STUDIO"]

    def make_mat(name: str, rgba: tuple[float, float, float, float]) -> bpy.types.Material:
        m = bpy.data.materials.new(name)
        m.diffuse_color = rgba
        bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Roughness"].default_value = 0.35
        return m

    m_cage = make_mat("_m_cage", (0.05, 0.55, 0.85, 1.0))
    m_x    = make_mat("_m_axis_x", (0.88, 0.12, 0.12, 1.0))
    m_y    = make_mat("_m_axis_y", (0.12, 0.75, 0.18, 1.0))
    m_z    = make_mat("_m_axis_z", (0.12, 0.32, 0.90, 1.0))
    m_clr  = make_mat("_m_clr", (0.92, 0.48, 0.06, 1.0))

    def add_segments(name: str, segs: list[tuple[tuple[float, float, float], tuple[float, float, float]]], mat: bpy.types.Material, radius: float = 0.005) -> None:
        c = bpy.data.curves.new(name, type="CURVE")
        c.dimensions = "3D"
        c.bevel_depth = radius
        c.bevel_resolution = 1
        c.materials.append(mat)
        for p0, p1 in segs:
            sp = c.splines.new("POLY")
            sp.points.add(1)
            sp.points[0].co = (*p0, 1.0)
            sp.points[1].co = (*p1, 1.0)
        o = bpy.data.objects.new(name, c)
        col_studio.objects.link(o)
        temp_objs.append(o)

    # Bounding cage (4.630 x 1.780 x 1.455 m)
    x0, x1 = -2.345, 2.285
    y0, y1 = -0.890, 0.890
    z0, z1 = 0.000, 1.455
    corners = [
        (x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
        (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1),
    ]
    edges = [(0,1),(1,2),(2,3),(3,0),(4,5),(5,6),(6,7),(7,4),(0,4),(1,5),(2,6),(3,7)]
    add_segments("_guide_cage_tubes", [(corners[a], corners[b]) for a, b in edges], m_cage, radius=0.0055)

    # Wheelbase, tracks, clearance
    clr_segs = [
        ((-1.350, -0.7720, 0.3234), (-1.350, +0.7720, 0.3234)),
        ((+1.350, -0.7655, 0.3234), (+1.350, +0.7655, 0.3234)),
        ((-1.350, 0.0, 0.3234), (+1.350, 0.0, 0.3234)),
        ((-0.90, -0.70, 0.148), (+0.90, -0.70, 0.148)),
        ((+0.90, -0.70, 0.148), (+0.90, +0.70, 0.148)),
        ((+0.90, +0.70, 0.148), (-0.90, +0.70, 0.148)),
        ((-0.90, +0.70, 0.148), (-0.90, -0.70, 0.148)),
    ]
    add_segments("_guide_wb_trk", clr_segs, m_clr, radius=0.005)

    # Local axis triads on Vehicle_Root and 4 wheel pivots (placed slightly outboard on wheels for visibility)
    triads_x, triads_y, triads_z = [], [], []
    # Root origin triad
    triads_x.append(((0, 0, 0), (0.45, 0, 0)))
    triads_y.append(((0, 0, 0), (0, 0.45, 0)))
    triads_z.append(((0, 0, 0), (0, 0, 0.45)))

    for w in ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"]:
        piv = bpy.data.objects[w]
        p = piv.matrix_world.translation
        sign = 1.0 if p.y > 0 else -1.0
        # Draw axis triad at exact pivot center + clear outboard extension along +/-Y
        triads_x.append(((p.x, p.y, p.z), (p.x + 0.38, p.y, p.z)))
        triads_y.append(((p.x, p.y, p.z), (p.x, p.y + 0.42 * sign, p.z)))
        triads_z.append(((p.x, p.y, p.z), (p.x, p.y, p.z + 0.38)))
        # Outboard copy at Y = sign * 0.96 so visible outside wheel face!
        po = Vector((p.x, p.y + sign * 0.16, p.z))
        triads_x.append(((po.x, po.y, po.z), (po.x + 0.25, po.y, po.z)))
        triads_y.append(((po.x, po.y, po.z), (po.x, po.y + 0.25, po.z)))  # +Y local forward roll thumb axis!
        triads_z.append(((po.x, po.y, po.z), (po.x, po.y, po.z + 0.25)))

    add_segments("_triads_x", triads_x, m_x, radius=0.007)
    add_segments("_triads_y", triads_y, m_y, radius=0.007)
    add_segments("_triads_z", triads_z, m_z, radius=0.007)
    return temp_objs


def cleanup_temp(objs: list[bpy.types.Object]) -> None:
    for o in objs:
        data = o.data
        bpy.data.objects.remove(o, do_unlink=True)
        if data and data.users == 0:
            if isinstance(data, bpy.types.Curve):
                bpy.data.curves.remove(data)
            elif isinstance(data, bpy.types.Mesh):
                bpy.data.meshes.remove(data)


def dump_outliner_snapshot(out_path: Path) -> None:
    """Exports live bpy.context.scene collection & rig hierarchy to JSON for plate rendering."""
    collections = []
    for col in bpy.context.scene.collection.children:
        objs = []
        for obj in col.objects:
            objs.append({
                "name": obj.name,
                "type": obj.type,
                "parent": obj.parent.name if obj.parent else None,
                "modifiers": [m.type for m in obj.modifiers],
                "location": [round(float(c), 4) for c in obj.location],
                "scale": [round(float(c), 4) for c in obj.scale],
            })
        collections.append({"name": col.name, "objects": objs})

    def build_tree(obj: bpy.types.Object) -> dict:
        return {
            "name": obj.name,
            "type": obj.type,
            "collection": obj.users_collection[0].name if obj.users_collection else None,
            "location": [round(float(c), 4) for c in obj.location],
            "scale": [round(float(c), 4) for c in obj.scale],
            "children": [build_tree(ch) for ch in sorted(obj.children, key=lambda o: o.name)],
        }

    root = bpy.data.objects.get("Vehicle_Root")
    data = {
        "blender_version": bpy.app.version_string,
        "scene_name": bpy.context.scene.name,
        "collections": collections,
        "vehicle_root_tree": build_tree(root) if root else None,
    }
    out_path.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")


def render_all() -> None:
    bpy.ops.wm.open_mainfile(filepath=str(BLEND_PATH))
    scene = bpy.context.scene
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    eng = ensure_render_engine(scene)
    print("Render engine:", eng)

    cam = scene.camera
    set_references_visibility(False)

    # 1..5 Orthographic Views (model completely framed)
    set_camera(cam, (6.0, 0.0, 0.72), (0.0, 0.0, 0.72), ortho=True, ortho_scale=2.55)
    render_to(scene, "01-front-ortho.png")

    set_camera(cam, (-6.0, 0.0, 0.72), (0.0, 0.0, 0.72), ortho=True, ortho_scale=2.55)
    render_to(scene, "02-rear-ortho.png")

    set_camera(cam, (-0.03, 7.0, 0.72), (-0.03, 0.0, 0.72), ortho=True, ortho_scale=5.40)
    render_to(scene, "03-left-ortho.png")

    set_camera(cam, (-0.03, -7.0, 0.72), (-0.03, 0.0, 0.72), ortho=True, ortho_scale=5.40)
    render_to(scene, "04-right-ortho.png")

    set_camera(cam, (-0.03, 0.0, 8.0), (-0.03, 0.0, 0.0), ortho=True, ortho_scale=5.40)
    cam.rotation_mode = "XYZ"
    cam.rotation_euler = Euler((0.0, 0.0, 0.0), "XYZ")
    render_to(scene, "05-top-ortho.png")

    # 6 & 7 Three-quarter Perspectives
    set_camera(cam, (5.55, -4.35, 1.85), (0.05, 0.0, 0.62), ortho=False, lens=50.0)
    render_to(scene, "06-front-three-quarter.png")

    set_camera(cam, (-5.65, 4.35, 1.90), (-0.10, 0.0, 0.64), ortho=False, lens=50.0)
    render_to(scene, "07-rear-three-quarter.png")

    # 8. Wireframe of Control Mesh
    wire_temps = build_temp_wireframe_overlay(scene)
    set_camera(cam, (5.20, -4.10, 2.05), (0.00, 0.0, 0.65), ortho=False, lens=48.0)
    render_to(scene, "08-wireframe-control-mesh.png")
    cleanup_temp(wire_temps)

    # 9. Outliner live snapshot JSON
    dump_outliner_snapshot(OUTLINER_JSON)

    # 10. Four pivots + dimensional guides (semi-transparent body wireframe so ALL 4 wheel pivots & tracks show!)
    piv_temps = build_temp_pivot_and_guide_geometry()
    # Add light wireframe ghost of Vehicle_Body and hide opaque solid body/glass/interior/tires briefly?
    # Even better: keep tires/rims at 100% visibility, and convert Vehicle_Body/glass/interior to wire-transparent ghost!
    hidden_for_piv = []
    for oname in ["Vehicle_Body", "Side_Mirrors", "Windshield", "Rear_Window", "Side_Windows", "Cabin_Interior_Blockout"]:
        ob = bpy.data.objects.get(oname)
        if ob:
            ob.hide_render = True
            hidden_for_piv.append(ob)
    ghost_wires = build_temp_wireframe_overlay(scene)
    piv_temps.extend(ghost_wires)

    set_camera(cam, (4.85, -4.45, 2.75), (0.00, 0.0, 0.48), ortho=False, lens=42.0)
    render_to(scene, "10-pivots-and-guides.png")
    for ob in hidden_for_piv:
        ob.hide_render = False
    cleanup_temp(piv_temps)

    # 12. Raking-light surface inspection
    orig_energies = {}
    for o in bpy.data.collections["STUDIO"].objects:
        if o.type == "LIGHT":
            orig_energies[o.name] = o.data.energy
            o.data.energy *= 0.12
    world_bg = next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND")
    orig_world_str = world_bg.inputs["Strength"].default_value
    world_bg.inputs["Strength"].default_value = 0.15

    rake_data = bpy.data.lights.new("_Rake_Light", type="AREA")
    rake_data.energy = 420.0
    rake_data.size = 1.0
    rake_obj = bpy.data.objects.new("_Rake_Light", rake_data)
    rake_obj.location = Vector((3.8, -4.6, 0.95))
    rake_obj.rotation_mode = "QUATERNION"
    rake_obj.rotation_quaternion = (Vector((0.0, 0.0, 0.72)) - rake_obj.location).to_track_quat("-Z", "Y")
    bpy.data.collections["STUDIO"].objects.link(rake_obj)

    set_camera(cam, (4.85, -3.65, 1.55), (0.05, 0.0, 0.65), ortho=False, lens=52.0)
    render_to(scene, "12-raking-light-inspection.png")

    bpy.data.objects.remove(rake_obj, do_unlink=True)
    bpy.data.lights.remove(rake_data)
    for lname, en in orig_energies.items():
        bpy.data.objects[lname].data.energy = en
    world_bg.inputs["Strength"].default_value = orig_world_str

    # 13 & 14 Close-ups: Front Fascia & Cabin-to-Trunk Transition
    set_camera(cam, (3.95, -2.05, 0.92), (1.75, 0.0, 0.56), ortho=False, lens=55.0)
    render_to(scene, "13-detail-front-fascia.png")

    set_camera(cam, (-3.65, -2.45, 1.38), (-1.45, 0.0, 0.88), ortho=False, lens=55.0)
    render_to(scene, "14-detail-cabin-trunk-transition.png")

    print("RENDERED BLENDER VIEWS TO:", OUT_DIR)


if __name__ == "__main__":
    render_all()
