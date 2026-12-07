"""SmartTrip VE-06-COR-B: Toyota Corolla XEi 2.0 Flex MY2025 — Evidence Renderer.

Renders high-resolution orthographic, perspective, wireframe control-mesh, Outliner snapshot,
pivot/dimensional-guide, raking-light (both Prata Supernova paint & neutral clay override),
and close-up optical/glazing/wheel/rear evidence images in:
  docs/vehicle-engineering/evidence/corolla-xei-2025/surface/
(Never touching blockout/ evidence!)
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Vector

SCRIPT_DIR = Path(__file__).resolve().parent
ASSET_DIR = SCRIPT_DIR.parent
REPO_ROOT = ASSET_DIR.parent.parent.parent
BLEND_PATH = ASSET_DIR / "vehicle.blend"

STAGE = "surface"
if "--stage" in sys.argv:
    idx = sys.argv.index("--stage")
    if idx + 1 < len(sys.argv):
        STAGE = sys.argv[idx + 1]

OUT_DIR = REPO_ROOT / "docs" / "vehicle-engineering" / "evidence" / "corolla-xei-2025" / STAGE
OUTLINER_JSON = OUT_DIR / "outliner-snapshot.json"

RES_X = 1280
RES_Y = 720


def ensure_render_engine(scene: bpy.types.Scene) -> str:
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
    scene.view_settings.view_transform = (
        "AgX"
        if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items]
        else "Standard"
    )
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


def render_to(scene: bpy.types.Scene, out_dir: Path, filename: str) -> Path:
    p = out_dir / filename
    scene.render.filepath = str(p)
    bpy.ops.render.render(write_still=True)
    return p


def set_references_visibility(visible: bool) -> None:
    col = bpy.data.collections.get("REFERENCES")
    if col:
        for o in col.objects:
            o.hide_render = not visible
            o.hide_viewport = not visible


def build_temp_wireframe_overlay(scene: bpy.types.Scene, ghost_only_body: bool = False) -> list[bpy.types.Object]:
    temp_objs: list[bpy.types.Object] = []
    col_studio = bpy.data.collections["STUDIO"]

    mat_w = bpy.data.materials.new("_MAT_Temp_Wireframe")
    mat_w.diffuse_color = (0.04, 0.14, 0.28, 1.0)
    bsdf = next(n for n in mat_w.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (0.04, 0.14, 0.28, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.8

    target_names = [
        "Vehicle_Body",
        "Panel_Hood",
        "Panel_Fenders_Front",
        "Panel_Doors_Front",
        "Panel_Doors_Rear",
        "Panel_Trunk_Lid",
        "Panel_Bumper_Front",
        "Panel_Bumper_Rear",
        "Side_Mirrors",
        "Windshield",
        "Rear_Window",
        "Side_Windows",
    ]
    if not ghost_only_body:
        target_names.extend(["Headlights", "Taillights", "Grille_Upper", "Window_Trim_Pillars"])

    for name in target_names:
        src = bpy.data.objects.get(name)
        if src is None or src.type != "MESH":
            continue
        bm = bmesh.new()
        bm.from_mesh(src.data)
        if any(m.type == "MIRROR" for m in src.modifiers):
            geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
            bmesh.ops.mirror(bm, geom=geom, axis="Y", merge_dist=0.0005)
        bmesh.ops.transform(bm, matrix=src.matrix_world, verts=bm.verts)

        curve_data = bpy.data.curves.new(f"_wire_{name}", type="CURVE")
        curve_data.dimensions = "3D"
        curve_data.bevel_depth = 0.0014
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
    m_x = make_mat("_m_axis_x", (0.88, 0.12, 0.12, 1.0))
    m_y = make_mat("_m_axis_y", (0.12, 0.75, 0.18, 1.0))
    m_z = make_mat("_m_axis_z", (0.12, 0.32, 0.90, 1.0))
    m_clr = make_mat("_m_clr", (0.92, 0.48, 0.06, 1.0))

    def add_segments(name: str, segs, mat, radius=0.005):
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

    x0, x1 = -2.345, 2.285
    y0, y1 = -0.890, 0.890
    z0, z1 = 0.000, 1.455
    corners = [
        (x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
        (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1),
    ]
    edges = [(0,1),(1,2),(2,3),(3,0),(4,5),(5,6),(6,7),(7,4),(0,4),(1,5),(2,6),(3,7)]
    add_segments("_guide_cage_tubes", [(corners[a], corners[b]) for a, b in edges], m_cage, radius=0.0055)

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

    triads_x, triads_y, triads_z = [((0,0,0), (0.45,0,0))], [((0,0,0), (0,0.45,0))], [((0,0,0), (0,0,0.45))]
    for w in ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"]:
        piv = bpy.data.objects[w]
        p = piv.matrix_world.translation
        sign = 1.0 if p.y > 0 else -1.0
        triads_x.append(((p.x, p.y, p.z), (p.x + 0.38, p.y, p.z)))
        triads_y.append(((p.x, p.y, p.z), (p.x, p.y + 0.42 * sign, p.z)))
        triads_z.append(((p.x, p.y, p.z), (p.x, p.y, p.z + 0.38)))
        po = Vector((p.x, p.y + sign * 0.16, p.z))
        triads_x.append(((po.x, po.y, po.z), (po.x + 0.25, po.y, po.z)))
        triads_y.append(((po.x, po.y, po.z), (po.x, po.y + 0.25, po.z)))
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


def render_all(open_blend: bool = True, stage: str = STAGE) -> None:
    if open_blend:
        bpy.ops.wm.open_mainfile(filepath=str(BLEND_PATH))
    scene = bpy.context.scene
    out_dir = REPO_ROOT / "docs" / "vehicle-engineering" / "evidence" / "corolla-xei-2025" / stage
    out_dir.mkdir(parents=True, exist_ok=True)
    eng = ensure_render_engine(scene)
    print("Render engine:", eng, "->", out_dir)

    cam = scene.camera
    set_references_visibility(False)

    # 1..5 Orthographic Views
    set_camera(cam, (6.0, 0.0, 0.72), (0.0, 0.0, 0.72), ortho=True, ortho_scale=2.55)
    render_to(scene, out_dir, "01-front-ortho.png")

    set_camera(cam, (-6.0, 0.0, 0.72), (0.0, 0.0, 0.72), ortho=True, ortho_scale=2.55)
    render_to(scene, out_dir, "02-rear-ortho.png")

    set_camera(cam, (-0.03, 7.0, 0.72), (-0.03, 0.0, 0.72), ortho=True, ortho_scale=5.40)
    render_to(scene, out_dir, "03-left-ortho.png")

    set_camera(cam, (-0.03, -7.0, 0.72), (-0.03, 0.0, 0.72), ortho=True, ortho_scale=5.40)
    render_to(scene, out_dir, "04-right-ortho.png")

    set_camera(cam, (-0.03, 0.0, 8.0), (-0.03, 0.0, 0.0), ortho=True, ortho_scale=5.40)
    cam.rotation_mode = "XYZ"
    cam.rotation_euler = Euler((0.0, 0.0, 0.0), "XYZ")
    render_to(scene, out_dir, "05-top-ortho.png")

    # 6 & 7 Three-quarter Perspectives
    set_camera(cam, (5.55, -4.35, 1.85), (0.05, 0.0, 0.62), ortho=False, lens=50.0)
    render_to(scene, out_dir, "06-front-three-quarter.png")

    set_camera(cam, (-5.65, 4.35, 1.90), (-0.10, 0.0, 0.64), ortho=False, lens=50.0)
    render_to(scene, out_dir, "07-rear-three-quarter.png")

    # 8. Wireframe Control Mesh
    wire_temps = build_temp_wireframe_overlay(scene, ghost_only_body=False)
    set_camera(cam, (5.20, -4.10, 2.05), (0.00, 0.0, 0.65), ortho=False, lens=48.0)
    render_to(scene, out_dir, "08-wireframe-control-mesh.png")
    cleanup_temp(wire_temps)

    # 9. Outliner live snapshot JSON
    dump_outliner_snapshot(out_dir / "outliner-snapshot.json")

    # 10. Pivots + guides (body & panels ghosted so all 4 wheel pivots & fixed calipers stay crisp!)
    piv_temps = build_temp_pivot_and_guide_geometry()
    hidden_for_piv = []
    for oname in [
        "Vehicle_Body", "Panel_Hood", "Panel_Fenders_Front", "Panel_Doors_Front", "Panel_Doors_Rear",
        "Panel_Fuel_Flap", "Panel_Trunk_Lid", "Panel_Bumper_Front", "Panel_Bumper_Rear",
        "Side_Mirrors", "Windshield", "Rear_Window", "Side_Windows", "Cabin_Interior_Blockout",
    ]:
        ob = bpy.data.objects.get(oname)
        if ob:
            ob.hide_render = True
            hidden_for_piv.append(ob)
    piv_temps.extend(build_temp_wireframe_overlay(scene, ghost_only_body=True))
    set_camera(cam, (4.85, -4.45, 2.75), (0.00, 0.0, 0.48), ortho=False, lens=42.0)
    render_to(scene, out_dir, "10-pivots-and-guides.png")
    for ob in hidden_for_piv:
        ob.hide_render = False
    cleanup_temp(piv_temps)

    # 12 & 19 Raking-light inspections (Prata Supernova paint + neutral matte clay check!)
    orig_energies = {}
    for o in bpy.data.collections["STUDIO"].objects:
        if o.type == "LIGHT":
            orig_energies[o.name] = o.data.energy
            o.data.energy *= 0.12
    world_bg = next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND")
    orig_world_str = world_bg.inputs["Strength"].default_value
    world_bg.inputs["Strength"].default_value = 0.15

    rake_data = bpy.data.lights.new("_Rake_Light", type="AREA")
    rake_data.energy = 440.0
    rake_data.size = 1.0
    rake_obj = bpy.data.objects.new("_Rake_Light", rake_data)
    rake_obj.location = Vector((3.8, -4.6, 0.95))
    rake_obj.rotation_mode = "QUATERNION"
    rake_obj.rotation_quaternion = (Vector((0.0, 0.0, 0.72)) - rake_obj.location).to_track_quat("-Z", "Y")
    bpy.data.collections["STUDIO"].objects.link(rake_obj)

    set_camera(cam, (4.85, -3.65, 1.55), (0.05, 0.0, 0.65), ortho=False, lens=52.0)
    render_to(scene, out_dir, "12-raking-light-inspection.png")

    # Neutral Clay Override check under identical raking light (zero metallic hide!)
    clay_mat = bpy.data.materials.new("_Temp_Raking_Clay")
    bsdf_c = next(n for n in clay_mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf_c.inputs["Base Color"].default_value = (0.34, 0.35, 0.37, 1.0)
    bsdf_c.inputs["Metallic"].default_value = 0.0
    bsdf_c.inputs["Roughness"].default_value = 0.42
    saved_mats = []
    for o in bpy.data.collections["BODY"].objects:
        if o.type == "MESH":
            saved_mats.append((o, [ms.material for ms in o.material_slots]))
            for ms in o.material_slots:
                ms.material = clay_mat
    render_to(scene, out_dir, "19-raking-light-clay-override.png")
    for o, mlist in saved_mats:
        for ms, orig_m in zip(o.material_slots, mlist):
            ms.material = orig_m
    bpy.data.materials.remove(clay_mat)

    # 22: Second raking-light angle from rear-left scanning C-pillar, quarter panel, doors & trunk transitions
    rake_obj.location = Vector((-3.6, 4.4, 1.15))
    rake_obj.rotation_quaternion = (Vector((-0.25, 0.0, 0.78)) - rake_obj.location).to_track_quat("-Z", "Y")
    set_camera(cam, (-4.35, 3.85, 1.48), (-0.25, 0.0, 0.78), ortho=False, lens=52.0)
    render_to(scene, out_dir, "22-raking-light-rear-cabin.png")

    bpy.data.objects.remove(rake_obj, do_unlink=True)
    bpy.data.lights.remove(rake_data)
    for lname, en in orig_energies.items():
        bpy.data.objects[lname].data.energy = en
    world_bg.inputs["Strength"].default_value = orig_world_str

    # 13..18 Surface, Optical, Glazing, Wheel & Rear Close-ups
    set_camera(cam, (3.85, -1.95, 0.90), (1.78, 0.0, 0.56), ortho=False, lens=55.0)
    render_to(scene, out_dir, "13-detail-front-fascia.png")

    set_camera(cam, (-3.65, -2.45, 1.38), (-1.45, 0.0, 0.88), ortho=False, lens=55.0)
    render_to(scene, out_dir, "14-detail-cabin-trunk-transition.png")

    set_camera(cam, (3.10, -1.30, 0.72), (1.98, -0.32, 0.54), ortho=False, lens=65.0)
    render_to(scene, out_dir, "15-detail-headlight-grille.png")

    set_camera(cam, (1.85, -2.75, 1.32), (-0.30, -0.58, 1.05), ortho=False, lens=62.0)
    render_to(scene, out_dir, "16-detail-glazing-pillars-mirrors.png")

    set_camera(cam, (1.58, 1.72, 0.36), (1.35, 0.7655, 0.3234), ortho=False, lens=72.0)
    render_to(scene, out_dir, "17-detail-wheel-15spoke-caliper.png")

    set_camera(cam, (-3.65, -0.75, 0.94), (-2.15, 0.0, 0.78), ortho=False, lens=62.0)
    render_to(scene, out_dir, "18-detail-rear-identity.png")

    set_camera(cam, (2.15, -1.75, 1.48), (0.35, -0.45, 1.12), ortho=False, lens=62.0)
    render_to(scene, out_dir, "23-detail-windshield-a-pillar.png")

    print("RENDERED SURFACE EVIDENCE TO:", out_dir)


if __name__ == "__main__":
    render_all(open_blend=True, stage=STAGE)
