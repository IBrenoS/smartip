"""SmartTrip VE-06-COR-A: Outliner & Side Reference Comparison Plate Composer.

Reads live Blender outliner-snapshot.json, validation-results.json, and 04-right-ortho.png
using Pillow (system Python) to generate:
  - 09-outliner-hierarchy.png
  - 11-side-reference-comparison.png
"""

from __future__ import annotations

import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

SCRIPT_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parent.parent.parent.parent
OUT_DIR = REPO_ROOT / "docs" / "vehicle-engineering" / "evidence" / "corolla-xei-2025" / "blockout"
OUTLINER_JSON = OUT_DIR / "outliner-snapshot.json"
VAL_JSON = OUT_DIR / "validation-results.json"


def load_font(name: str, size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    try:
        return ImageFont.truetype(name, size)
    except Exception:
        return ImageFont.load_default()


def render_outliner_plate() -> None:
    data = json.loads(OUTLINER_JSON.read_text(encoding="utf-8"))
    img = Image.new("RGB", (1340, 1000), (30, 32, 37))
    draw = ImageDraw.Draw(img)
    font_title = load_font("consola.ttf", 19)
    font = load_font("consola.ttf", 15)
    font_sm = load_font("consola.ttf", 13)

    draw.rectangle([(0, 0), (1340, 48)], fill=(45, 49, 56))
    draw.text((20, 14), f"Blender {data['blender_version']} — Outliner & Scene Hierarchy ({data['scene_name']})", fill=(238, 242, 248), font=font_title)

    col_colors = {
        "BODY": (120, 195, 255),
        "GLASS": (130, 225, 210),
        "LIGHTS": (255, 210, 110),
        "TRIM": (195, 198, 208),
        "INTERIOR": (185, 155, 235),
        "WHEELS": (135, 225, 140),
        "REFERENCES": (245, 165, 95),
        "STUDIO": (175, 180, 188),
    }

    y = 66
    draw.text((24, y), "VIEW LAYER COLLECTIONS (Live bpy.context.scene)", fill=(180, 190, 205), font=font)
    y += 28
    for col in data["collections"]:
        c_col = col_colors.get(col["name"], (220, 220, 220))
        draw.rectangle([(24, y + 2), (38, y + 16)], fill=c_col)
        draw.text((46, y), f"[Collection] {col['name']}  ({len(col['objects'])} objects)", fill=c_col, font=font)
        y += 22
        for obj in col["objects"]:
            mods = ", ".join(obj["modifiers"]) if obj["modifiers"] else "-"
            par = f"parent={obj['parent']}" if obj["parent"] else "unparented"
            line = f"  ├─ {obj['name']:<25} [{obj['type']:<6}] {par:<20} mods=[{mods}]"
            if obj["name"].startswith("Wheel_") and obj["type"] == "EMPTY":
                line += f" loc={tuple(obj['location'])}"
            draw.text((48, y), line, fill=(222, 226, 232), font=font_sm)
            y += 19
        y += 6

    rx = 760
    ry = 66
    draw.text((rx, ry), "VEHICLE RIG TREE (Vehicle_Root)", fill=(180, 190, 205), font=font)
    ry += 28

    def draw_node(node: dict, depth: int) -> None:
        nonlocal ry
        indent = "  " * depth + ("└─ " if depth > 0 else "")
        c = col_colors.get(node.get("collection") or "", (225, 225, 225))
        draw.text((rx, ry), f"{indent}{node['name']} ({node['type']}) [{node['collection']}]", fill=c, font=font_sm)
        ry += 19
        if node["type"] == "EMPTY" and node["name"].startswith("Wheel_"):
            draw.text((rx + 26, ry), f"loc={tuple(node['location'])} scale={tuple(node['scale'])}", fill=(165, 175, 185), font=font_sm)
            ry += 18
        for ch in node.get("children", []):
            draw_node(ch, depth + 1)

    if data.get("vehicle_root_tree"):
        draw_node(data["vehicle_root_tree"], 0)

    img.save(OUT_DIR / "09-outliner-hierarchy.png")


def render_side_comparison_plate() -> None:
    val_data = json.loads(VAL_JSON.read_text(encoding="utf-8"))
    im_render = Image.open(OUT_DIR / "04-right-ortho.png").convert("RGB")

    canvas = Image.new("RGB", (1400, 900), (242, 244, 247))
    draw = ImageDraw.Draw(canvas)
    font_h = load_font("arial.ttf", 21)
    font_b = load_font("arial.ttf", 15)
    font_m = load_font("consola.ttf", 14)

    draw.rectangle([(0, 0), (1400, 62)], fill=(28, 34, 42))
    draw.text((28, 19), "VE-06-COR-A | Comparação Lateral com Referências Permitidas — Toyota Corolla XEi 2.0 MY2025", fill=(245, 247, 250), font=font_h)

    # Render aspect is 1280x720 (16:9). Scale proportionally to 1260x709? No, crop vertical margins cleanly to 1260x540 keeping exact square pixel ratio!
    # Wait: 1280x720 with ortho_scale=5.40 -> m_per_px = 5.40 / 1280 = 0.00421875 m/px!
    # Center of 1280x720 is (640, 360) = (-0.03, 0.72) in (X, Z).
    # Crop vertically around Z=0.72: from Z=-0.35 to Z=+1.85 -> height ~ 521 px at native 1280 px!
    crop_box = (10, 90, 1270, 610)  # 1260 x 520 preserving 1:1 orthographic pixel scale!
    cropped = im_render.crop(crop_box)
    rx0, ry0 = 70, 78
    canvas.paste(cropped, (rx0, ry0))
    draw.rectangle([(rx0, ry0), (rx0 + 1260, ry0 + 520)], outline=(180, 186, 195), width=2)

    px_per_m = 1280.0 / 5.40
    # Center in original 1280x720 was (640, 360); shifted by crop_box (-10, -90) + paste (+rx0, +ry0)
    cx = rx0 + (640.0 - crop_box[0])
    cz = ry0 + (360.0 - crop_box[1])
    x_target = -0.03
    z_target = 0.72

    def to_px(x_m: float, z_m: float) -> tuple[float, float]:
        return cx + (x_m - x_target) * px_per_m, cz - (z_m - z_target) * px_per_m

    for z_val, label, col, x_lbl, dy_lbl in [
        (0.000, "Solo Z = 0,000 m", (20, 130, 60), -2.53, -18),
        (0.148, "Vão livre alvo = 0,148 m", (225, 110, 10), -0.42, -19),
        (1.455, "Altura catálogo = 1,455 m", (20, 105, 190), -2.53, -18),
    ]:
        p0, p1 = to_px(-2.55, z_val), to_px(+2.50, z_val)
        draw.line([p0, p1], fill=col, width=2)
        pl = to_px(x_lbl, z_val)
        if z_val == 0.148:
            draw.rectangle([(pl[0] - 4, pl[1] + dy_lbl - 2), (pl[0] + 216, pl[1] + dy_lbl + 16)], fill=(242, 244, 247))
        draw.text((pl[0], pl[1] + dy_lbl), label, fill=col, font=font_m)

    for x_val, label, col, dx_lbl, dy_lbl in [
        (-2.345, "-2,345 m (bal. tras. ~0,995 m)", (165, 40, 40), 4, -20),
        (-1.350, "Eixo tras. -1,350 m", (205, 105, 15), 4, -36),
        (0.000,  "Origem X=0", (105, 110, 120), 4, -20),
        (+1.350, "Eixo diant. +1,350 m", (205, 105, 15), 4, -36),
        (+2.285, "+2,285 m (bal. diant. ~0,935 m)", (165, 40, 40), -252, -20),
    ]:
        p0 = to_px(x_val, -0.08)
        p1 = to_px(x_val, 1.56)
        draw.line([p0, p1], fill=col, width=2)
        draw.text((p0[0] + dx_lbl, p1[1] + dy_lbl), label, fill=col, font=font_m)

    ty = 618
    draw.text((70, ty), "Confronto com Referências Permitidas (Catálogo Toyota MY2025 R1 + Visualizador Oficial XEi R4 + E210 R8):", fill=(25, 32, 40), font=font_b)
    ty += 28
    bnds = val_data["bounds_world_m"]
    ovh = val_data["overhangs_measured_m"]
    lines = [
        f"• Comprimento total medido: {bnds['vehicle_no_mirrors_dims'][0]:.4f} m  |  Alvo oficial R1: 4,630 m  |  Entre-eixos medido: {ovh['wheelbase_right']:.4f} m (R1: 2,700 m)",
        f"• Altura medida: {bnds['vehicle_no_mirrors_dims'][2]:.4f} m  |  Alvo oficial R1: 1,455 m  |  Vão livre medido: {bnds['underbody_clearance_z_m']:.4f} m (R1: 0,148 m)",
        f"• Distribuição de balanços (aprox. visual R4 ~48,6% / 51,4%): Dianteiro = {ovh['front_overhang']:.4f} m (alvo ~0,935 m) | Traseiro = {ovh['rear_overhang']:.4f} m (alvo ~0,995 m)",
        f"• Pneus 215/50 R17: Raio medido = {val_data['wheels']['Wheel_FR']['tire_radius_z_m']:.5f} m (nominal 0,32340 m) | Contato Z_min = {val_data['wheels']['Wheel_FR']['tire_z_min_m']:.5f} m",
        "• Silhueta 3 volumes (R3/R4): Capô alongado, para-brisa inclinado, coluna C com recorte triangular ascendente e porta-malas destacado (sem perfil hatchback).",
        "• Nota de uso: Nenhuma fotografia de terceiros foi embutida/redistribuída nesta prancha; comparação feita sobre métricas e marcos extraídos de R1/R4/R8.",
    ]
    for ln in lines:
        draw.text((78, ty), ln, fill=(45, 52, 62), font=font_m)
        ty += 24

    canvas.save(OUT_DIR / "11-side-reference-comparison.png")


if __name__ == "__main__":
    render_outliner_plate()
    render_side_comparison_plate()
    print("COMPOSED PLATES 09 & 11")
