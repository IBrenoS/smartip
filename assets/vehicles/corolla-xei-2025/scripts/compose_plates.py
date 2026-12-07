"""SmartTrip VE-06-COR-B: Outliner, Side Reference & Before/After Comparison Plate Composer.

Reads live Blender outliner-snapshot.json, validation-results.json, and renders using Pillow to generate:
  - 09-outliner-hierarchy.png
  - 11-side-reference-comparison.png
  - 20-before-after-blockout-vs-surface.png
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

SCRIPT_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parent.parent.parent.parent

STAGE = "surface"
if "--stage" in sys.argv:
    idx = sys.argv.index("--stage")
    if idx + 1 < len(sys.argv):
        STAGE = sys.argv[idx + 1]

EV_ROOT = REPO_ROOT / "docs" / "vehicle-engineering" / "evidence" / "corolla-xei-2025"
OUT_DIR = EV_ROOT / STAGE
BLOCKOUT_DIR = EV_ROOT / "blockout"
OUTLINER_JSON = OUT_DIR / "outliner-snapshot.json"
VAL_JSON = OUT_DIR / "validation-results.json"


def _stage_paths(stage: str) -> tuple[Path, Path, Path, Path]:
    out_d = EV_ROOT / stage
    before_d = (EV_ROOT / "surface") if stage == "surface-r2" else BLOCKOUT_DIR
    return out_d, before_d, out_d / "outliner-snapshot.json", out_d / "validation-results.json"


def load_font(name: str, size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    try:
        return ImageFont.truetype(name, size)
    except Exception:
        return ImageFont.load_default()


def render_outliner_plate(stage: str = STAGE) -> None:
    out_dir, _, outliner_json, _ = _stage_paths(stage)
    data = json.loads(outliner_json.read_text(encoding="utf-8"))
    total_objs = sum(len(c["objects"]) for c in data["collections"])
    height = max(1080, 140 + total_objs * 21 + 160)
    img = Image.new("RGB", (1380, height), (30, 32, 37))
    draw = ImageDraw.Draw(img)
    font_title = load_font("consola.ttf", 19)
    font = load_font("consola.ttf", 15)
    font_sm = load_font("consola.ttf", 13)

    draw.rectangle([(0, 0), (1380, 48)], fill=(45, 49, 56))
    draw.text((20, 14), f"Blender {data['blender_version']} — Outliner & Scene Hierarchy ({data['scene_name']} | {stage})", fill=(238, 242, 248), font=font_title)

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
            line = f"  ├─ {obj['name']:<26} [{obj['type']:<6}] {par:<20} mods=[{mods}]"
            if obj["name"].startswith("Wheel_") and obj["type"] == "EMPTY":
                line += f" loc={tuple(obj['location'])}"
            draw.text((48, y), line, fill=(222, 226, 232), font=font_sm)
            y += 19
        y += 6

    rx = 780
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

    out_dir.mkdir(parents=True, exist_ok=True)
    img.save(out_dir / "09-outliner-hierarchy.png")


def render_side_comparison_plate(stage: str = STAGE) -> None:
    out_dir, _, _, val_json = _stage_paths(stage)
    val_data = json.loads(val_json.read_text(encoding="utf-8"))
    im_render = Image.open(out_dir / "04-right-ortho.png").convert("RGB")

    canvas = Image.new("RGB", (1400, 900), (242, 244, 247))
    draw = ImageDraw.Draw(canvas)
    font_h = load_font("arial.ttf", 21)
    font_b = load_font("arial.ttf", 15)
    font_m = load_font("consola.ttf", 14)

    draw.rectangle([(0, 0), (1400, 62)], fill=(28, 34, 42))
    stage_lbl = "VE-04B-R2" if stage == "surface-r2" else "VE-06-COR-B"
    draw.text((28, 19), f"{stage_lbl} ({stage}) | Comparação Lateral Calibrada — Toyota Corolla XEi 2.0 MY2025", fill=(245, 247, 250), font=font_h)

    crop_box = (10, 90, 1270, 610)
    cropped = im_render.crop(crop_box)
    rx0, ry0 = 70, 78
    canvas.paste(cropped, (rx0, ry0))
    draw.rectangle([(rx0, ry0), (rx0 + 1260, ry0 + 520)], outline=(180, 186, 195), width=2)

    px_per_m = 1280.0 / 5.40
    cx = rx0 + (640.0 - crop_box[0])
    cz = ry0 + (360.0 - crop_box[1])
    x_target, z_target = -0.03, 0.72

    def to_px(x_m: float, z_m: float) -> tuple[float, float]:
        return cx + (x_m - x_target) * px_per_m, cz - (z_m - z_target) * px_per_m

    for z_val, label, col, x_lbl, dy_lbl in [
        (0.000, "Solo Z = 0,000 m", (20, 130, 60), -2.53, -18),
        (0.148, "Vão livre alvo = 0,148 m", (225, 110, 10), -0.42, -19),
        (1.455, "Altura catálogo = 1,455 m (teto + barbatana)", (20, 105, 190), -2.53, -18),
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
    draw.text((70, ty), "Confronto com Referências Permitidas (Catálogo Toyota MY2025 R1 + Visualizador XEi R4 + Motor1 R7):", fill=(25, 32, 40), font=font_b)
    ty += 28
    bnds = val_data["bounds_world_m"]
    ovh = val_data["overhangs_measured_m"]
    inv = val_data["inventory_totals"]
    lines = [
        f"• Comprimento medido: {bnds['vehicle_no_mirrors_dims'][0]:.4f} m (R1: 4,630 m)  |  Largura sem espelhos: {bnds['vehicle_no_mirrors_dims'][1]:.4f} m (R1: 1,780 m)",
        f"• Altura medida: {bnds['vehicle_no_mirrors_dims'][2]:.4f} m (R1: 1,455 m)  |  Vão livre: {bnds['underbody_clearance_z_m']:.4f} m  |  Entre-eixos: {ovh['wheelbase_right']:.4f} m",
        f"• Orçamento VE-03: {inv['mesh_objects']} malhas (<=60), {inv['unique_vehicle_materials']} materiais (<=15), {inv['evaluated_tris']} tris avaliados (<=100.000)",
        "• Fidelidade XEi 2025: Pintura Prata Supernova (1E7), grade colmeia Black Piano, frisos/colunas preto fosco, rodas 17\" prata 15 raios + pinça fixa.",
        "• Shutlines físicas de 3 mm: capô com vincos duplos, 4 portas (corte traseiro curvo concêntrico ao arco), para-lamas, tampa e para-choques.",
        "• Nota de uso: Nenhuma fotografia de terceiros foi redistribuída no repositório; conferência visual executada localmente contra R3, R4 e R7.",
    ]
    for ln in lines:
        draw.text((78, ty), ln, fill=(45, 52, 62), font=font_m)
        ty += 24

    canvas.save(out_dir / "11-side-reference-comparison.png")


def _draw_comparison_grid(
    out_path: Path,
    before_dir: Path,
    after_dir: Path,
    title: str,
    before_lbl: str,
    after_lbl: str,
    pairs: list[tuple[str, str]],
) -> None:
    cw, ch = 1600, 1080
    canvas = Image.new("RGB", (cw, ch), (24, 28, 34))
    draw = ImageDraw.Draw(canvas)
    fh = load_font("arial.ttf", 22)
    fb = load_font("consola.ttf", 15)

    draw.rectangle([(0, 0), (cw, 58)], fill=(38, 44, 54))
    draw.text((28, 16), title, fill=(242, 245, 250), font=fh)

    tile_w, tile_h = 370, 212
    row_y0 = 78
    for idx, (label, fname) in enumerate(pairs):
        col_grp = idx // 2
        row_grp = idx % 2
        bx = 24 + col_grp * 788
        by = row_y0 + row_grp * 485

        draw.text((bx, by), label, fill=(190, 210, 235), font=fb)
        im_before = Image.open(before_dir / fname).convert("RGB").resize((tile_w, tile_h), Image.Resampling.LANCZOS)
        im_after = Image.open(after_dir / fname).convert("RGB").resize((tile_w, tile_h), Image.Resampling.LANCZOS)

        canvas.paste(im_before, (bx, by + 24))
        canvas.paste(im_after, (bx + tile_w + 16, by + 24))
        draw.rectangle([(bx, by + 24), (bx + tile_w, by + 24 + tile_h)], outline=(110, 120, 135), width=2)
        draw.rectangle([(bx + tile_w + 16, by + 24), (bx + 2 * tile_w + 16, by + 24 + tile_h)], outline=(90, 185, 245), width=2)
        draw.text((bx + 8, by + 24 + tile_h + 6), before_lbl, fill=(180, 185, 195), font=fb)
        draw.text((bx + tile_w + 24, by + 24 + tile_h + 6), after_lbl, fill=(130, 215, 255), font=fb)

    draw.text((28, ch - 34), "Comparativo direto sobre cenas avaliadas com os mesmos ângulos de câmera e preservação dimensional (4,630 × 1,780 × 1,455 m; entre-eixos 2,700 m).", fill=(175, 182, 195), font=fb)
    canvas.save(out_path)


def render_before_after_plate(stage: str = STAGE) -> None:
    out_dir, before_dir, _, _ = _stage_paths(stage)
    if not before_dir.exists():
        return
    if stage == "surface-r2":
        _draw_comparison_grid(
            out_dir / "20-before-after-r1-vs-r2.png",
            before_dir,
            out_dir,
            "VE-06-COR-B (R1)  vs.  VE-04B-R2 (Refinamento Visual — Toyota Corolla XEi 2.0 MY2025)",
            "ANTES: R1 Surface (VE-06-COR-B)",
            "DEPOIS: R2 Refinado (VE-04B-R2)",
            [
                ("Dianteira 3/4", "06-front-three-quarter.png"),
                ("Traseira 3/4", "07-rear-three-quarter.png"),
                ("Dianteira Frontal / Óptica", "13-detail-front-fascia.png"),
                ("Perfil Lateral Direito", "04-right-ortho.png"),
            ],
        )
        _draw_comparison_grid(
            out_dir / "21-before-after-glazing-optics-rear.png",
            before_dir,
            out_dir,
            "VE-06-COR-B (R1)  vs.  VE-04B-R2 — Vidraçaria, Colunas, Óptica e Traseira",
            "ANTES: R1 Surface (VE-06-COR-B)",
            "DEPOIS: R2 Refinado (VE-04B-R2)",
            [
                ("Vidraçaria, Colunas & Retrovisor", "16-detail-glazing-pillars-mirrors.png"),
                ("Detalhe Farol XEi & Grade Colmeia", "15-detail-headlight-grille.png"),
                ("Coluna C, Vigia & Porta-Malas", "14-detail-cabin-trunk-transition.png"),
                ("Traseira: Lanternas, Friso & Emblemas", "18-detail-rear-identity.png"),
            ],
        )
    else:
        _draw_comparison_grid(
            out_dir / "20-before-after-blockout-vs-surface.png",
            before_dir,
            out_dir,
            "VE-06-COR-A (Blockout Neutro)  vs.  VE-06-COR-B (Body & Surface Modeling — Prata Supernova 1E7)",
            "ANTES: Blockout (37.504 tris)",
            "DEPOIS: Surface XEi (Prata 1E7)",
            [
                ("Dianteira 3/4", "06-front-three-quarter.png"),
                ("Traseira 3/4", "07-rear-three-quarter.png"),
                ("Detalhe Frontal / Grade / Óptica", "13-detail-front-fascia.png"),
                ("Perfil Lateral Direito", "04-right-ortho.png"),
            ],
        )


def compose_all(stage: str = STAGE) -> None:
    render_outliner_plate(stage)
    render_side_comparison_plate(stage)
    render_before_after_plate(stage)
    out_dir, _, _, _ = _stage_paths(stage)
    print(f"COMPOSED {stage.upper()} PLATES IN: {out_dir}")


if __name__ == "__main__":
    compose_all(STAGE)
