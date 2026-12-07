"""Rebuild the deliberately approximate Dolphin and Hilux exterior assets.

Blender 5.3: blender --background --python assets/vehicles/generate-approximations.py
All geometry and materials are authored here; no external mesh or texture is used.
"""
from pathlib import Path
import math
import bpy

ROOT = Path(__file__).resolve().parents[2]


def material(name, color, metallic=0.0, roughness=0.42):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


def cube(name, center, size, mat, root, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=center)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new("Soft edge", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        obj.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
    obj.parent = root
    return obj


def prism(name, x0, x1, z0, z1, halfwidth_bottom, halfwidth_top, mat, root):
    # Four longitudinal sections, a roof narrower than the belt line.
    vertices = [
        (x0, -halfwidth_bottom, z0), (x1, -halfwidth_bottom, z0),
        (x1, halfwidth_bottom, z0), (x0, halfwidth_bottom, z0),
        (x0 + 0.18, -halfwidth_top, z1), (x1 - 0.18, -halfwidth_top, z1),
        (x1 - 0.18, halfwidth_top, z1), (x0 + 0.18, halfwidth_top, z1),
    ]
    faces = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5),
             (2, 3, 7, 6), (3, 0, 4, 7)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    obj.parent = root
    bevel = obj.modifiers.new("Cabin edges", "BEVEL")
    bevel.width = 0.035
    bevel.segments = 2
    obj.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
    return obj


def wheels(root, half_wheelbase, half_track, radius, tire_width, rubber, alloy):
    for axle, x in (("F", half_wheelbase), ("R", -half_wheelbase)):
        for side, sign in (("L", 1), ("R", -1)):
            name = f"Wheel_{axle}{side}"
            pivot = bpy.data.objects.new(name, None)
            bpy.context.collection.objects.link(pivot)
            pivot.parent = root
            pivot.location = (x, sign * half_track, radius)
            bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=radius, depth=tire_width, location=(0, 0, 0))
            tire = bpy.context.object
            tire.name = f"{name}_Tire"
            tire.rotation_euler[0] = math.pi / 2
            bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
            tire.data.materials.append(rubber)
            tire.parent = pivot
            tire.location = (0, 0, 0)
            bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=radius * 0.66, depth=tire_width + 0.006, location=(0, 0, 0))
            rim = bpy.context.object
            rim.name = f"{name}_Rim"
            rim.rotation_euler[0] = math.pi / 2
            bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
            rim.data.materials.append(alloy)
            rim.parent = pivot
            rim.location = (0, 0, 0)


def build(kind):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.context.scene.unit_settings.system = "METRIC"
    root = bpy.data.objects.new("Vehicle_Root", None)
    bpy.context.collection.objects.link(root)
    glass = material("MAT_Glass_Charcoal", (0.035, 0.085, 0.11), roughness=0.2)
    rubber = material("MAT_Tire_Rubber", (0.025, 0.027, 0.03), roughness=0.85)
    alloy = material("MAT_Wheel_Satin", (0.55, 0.61, 0.65), metallic=0.7)
    trim = material("MAT_Trim_Dark", (0.028, 0.038, 0.047), roughness=0.55)
    lamp = material("MAT_Lamp_White", (0.8, 0.88, 0.9), roughness=0.22)
    red = material("MAT_Lamp_Red", (0.42, 0.018, 0.03), roughness=0.25)
    if kind == "dolphin":
        paint = material("MAT_Paint_Seafoam", (0.16, 0.49, 0.54), metallic=0.48)
        width, length, height = 1.77, 4.125, 1.57
        wheelbase, radius, tire_width, track = 2.7, 0.320, 0.195, 1.53
        cube("Body_Hatch", (0, 0, 0.56), (length, width, 0.72), paint, root, 0.16)
        prism("Cabin_Glass", -1.37, 1.22, 0.91, height - 0.06, 0.77, 0.60, glass, root)
        cube("Roof_Panel", (-0.08, 0, height - 0.045), (2.0, 1.25, 0.09), paint, root, 0.06)
        cube("Front_Closed_Fascia", (length / 2 - 0.015, 0, 0.68), (0.04, 1.35, 0.26), trim, root, 0.018)
        cube("Front_Light_Bar", (length / 2 + 0.008, 0, 0.95), (0.025, 1.52, 0.035), lamp, root)
        for side in (-1, 1):
            cube(f"Front_Lamp_{side}", (length / 2 + 0.016, side * 0.69, 0.91), (0.03, 0.23, 0.13), lamp, root, 0.018)
            cube(f"Rear_Lamp_{side}", (-length / 2 - 0.014, side * 0.66, 0.91), (0.025, 0.28, 0.12), red, root, 0.015)
            cube(f"Mirror_{side}", (0.98, side * 0.91, 1.02), (0.19, 0.13, 0.09), paint, root, 0.028)
            cube(f"Side_Sill_{side}", (0, side * 0.883, 0.30), (2.1, 0.018, 0.13), trim, root)
        cube("Rear_Light_Bar", (-length / 2 - 0.012, 0, 0.96), (0.024, 1.28, 0.026), red, root)
    else:
        paint = material("MAT_Paint_Graphite", (0.17, 0.21, 0.25), metallic=0.55)
        bed = material("MAT_Bed_Liner", (0.055, 0.065, 0.071), roughness=0.8)
        width, length, height = 1.855, 5.325, 1.815
        wheelbase, radius, tire_width, track = 3.085, 0.38, 0.265, 1.54
        cube("Frame_Double_Cab", (0, 0, 0.50), (length, width, 0.55), paint, root, 0.10)
        cube("Hood", (2.08, 0, 1.04), (1.13, width - 0.10, 0.18), paint, root, 0.065)
        prism("Cabin_Glass", -0.72, 1.63, 0.78, height - 0.06, 0.78, 0.68, glass, root)
        cube("Roof_Panel", (0.38, 0, height - 0.035), (1.74, 1.40, 0.07), paint, root, 0.03)
        cube("Bed_Floor", (-1.77, 0, 0.88), (1.67, width - 0.19, 0.045), bed, root)
        cube("Bed_Front_Wall", (-0.91, 0, 1.12), (0.07, width - 0.08, 0.47), paint, root)
        cube("Tailgate", (-length / 2 + 0.055, 0, 1.11), (0.11, width, 0.47), paint, root, 0.018)
        for side in (-1, 1):
            cube(f"Bed_Rail_{side}", (-1.78, side * 0.89, 1.11), (1.73, 0.075, 0.46), paint, root, 0.025)
            cube(f"Front_Lamp_{side}", (length / 2 + 0.005, side * 0.69, 0.94), (0.025, 0.34, 0.17), lamp, root, 0.018)
            cube(f"Rear_Lamp_{side}", (-length / 2 - 0.005, side * 0.78, 1.08), (0.025, 0.20, 0.34), red, root, 0.017)
            cube(f"Mirror_{side}", (1.25, side * 0.97, 1.13), (0.22, 0.14, 0.12), trim, root, 0.024)
        cube("Front_Grille", (length / 2 + 0.004, 0, 0.76), (0.025, 1.25, 0.35), trim, root, 0.024)
        cube("Front_Bumper", (length / 2 + 0.017, 0, 0.43), (0.065, width, 0.18), trim, root, 0.028)
    wheels(root, wheelbase / 2, track / 2, radius, tire_width, rubber, alloy)
    directory = ROOT / "assets" / "vehicles" / ("byd-dolphin-gs-2025" if kind == "dolphin" else "hilux-srx-2025")
    directory.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(directory / "vehicle.blend"))
    bpy.ops.object.select_all(action="DESELECT")
    root.select_set(True)
    for obj in bpy.data.objects:
        if obj.parent == root or (obj.parent and obj.parent.parent == root):
            obj.select_set(True)
    glb = ROOT / "public" / "vehicles" / (directory.name + ".glb")
    bpy.ops.export_scene.gltf(filepath=str(glb), export_format="GLB", export_yup=True,
                              use_selection=True, export_apply=True)
    print(f"EXPORTED {glb} {glb.stat().st_size} bytes")


for variant in ("dolphin", "hilux"):
    build(variant)
