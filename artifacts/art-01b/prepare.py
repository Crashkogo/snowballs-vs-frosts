"""Только техническая подготовка настоящих ImageGen PNG; персонажи здесь не рисуются."""
import hashlib
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
MANIFEST = json.loads((ROOT / "generation.json").read_text(encoding="utf-8"))
LIGHT, DARK = "#EFF7FC", "#263853"
INK = "#20365C"
FONT = Path("C:/Windows/Fonts/arial.ttf")
if not FONT.is_file():
    raise RuntimeError("Для сравнительных подписей нужен шрифт с кириллицей: задайте FONT")


def font(size):
    return ImageFont.truetype(str(FONT), size)


def alpha_info(image):
    alpha = image.getchannel("A")
    hist = alpha.histogram()
    return {
        "size": list(image.size), "mode": image.mode,
        "alpha_range": list(alpha.getextrema()), "alpha_bbox": alpha.getbbox(),
        "transparent_pixels": hist[0], "opaque_pixels": hist[255],
        "partial_alpha_pixels": sum(hist[1:255]),
    }


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def fit_content(image, height, max_width=None):
    """Единый коэффициент масштаба по двум осям, с округлением размера до пикселя."""
    crop = image.crop(image.getchannel("A").getbbox())
    scale = height / crop.height
    if max_width:
        scale = min(scale, max_width / crop.width)
    dims = (max(1, round(crop.width * scale)), max(1, round(crop.height * scale)))
    # Premultiplied alpha предотвращает примесь RGB прозрачных пикселей на краю.
    return crop.convert("RGBa").resize(dims, Image.Resampling.LANCZOS).convert("RGBA"), scale


def foot_center(image):
    """Середина двух ботинок по нижним 10% силуэта, а не по шапке/рукавам."""
    band_top = round(image.height * 0.9)
    band = image.getchannel("A").crop((0, band_top, image.width, image.height))
    bbox = band.point(lambda value: 255 if value >= 16 else 0).getbbox()
    if not bbox:
        raise RuntimeError("Не найден видимый нижний участок ботинок")
    return (bbox[0] + bbox[2]) / 2


def place_at_feet(canvas, image, x, baseline, height, max_width=None):
    sprite, _ = fit_content(image, height, max_width)
    canvas.alpha_composite(sprite, (round(x - foot_center(sprite)), round(baseline - sprite.height)))


images, masters, records = {}, {}, []
for variant in MANIFEST["variants"]:
    source = ROOT / variant["original"]
    original_hash = sha(source)
    with Image.open(source) as source_image:
        if source_image.format != "PNG" or "A" not in source_image.getbands():
            raise RuntimeError(f"Нет настоящего PNG alpha: {source.name}")
        original = source_image.convert("RGBA")
    info = alpha_info(original)
    if info["alpha_range"] != [0, 255] or not info["transparent_pixels"]:
        raise RuntimeError(f"Непрозрачный фон: {source.name}")
    visible = original.getchannel("A").point(lambda a: 255 if a >= 16 else 0).getbbox()
    if not visible:
        raise RuntimeError(f"Пустое изображение: {source.name}")
    edge_pixels = sum(
        original.getchannel("A").crop(box).point(lambda a: 255 if a >= 16 else 0).histogram()[255]
        for box in [(0, 0, original.width, 1), (0, original.height - 1, original.width, original.height),
                    (0, 0, 1, original.height), (original.width - 1, 0, original.width, original.height)]
    )
    if edge_pixels:
        raise RuntimeError(f"Видимый силуэт касается края оригинала: {source.name}")
    box = (max(0, visible[0] - 3), max(0, visible[1] - 3),
           min(original.width, visible[2] + 3), min(original.height, visible[3] + 3))
    cleaned = original.crop(box)
    a = cleaned.getchannel("A")
    removed_faint = sum(a.histogram()[1:8])
    cleaned.putalpha(a.point(lambda value: 0 if value < 8 else value))
    size = variant["size"]
    sprite, scale = fit_content(cleaned, round(size * 0.75), round(size * 0.82))
    sprite.putalpha(sprite.getchannel("A").point(lambda value: 0 if value < 4 else value))
    sprite = sprite.crop(sprite.getchannel("A").getbbox())
    candidate = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ax, ay = variant["anchor"]
    feet_x = foot_center(sprite)
    offset = (round(ax - feet_x), ay - sprite.height)
    candidate.alpha_composite(sprite, offset)
    bbox = candidate.getchannel("A").getbbox()
    assert bbox[3] == ay and abs(offset[0] + feet_x - ax) <= 0.5
    assert 0 < bbox[0] < bbox[2] < size and 0 < bbox[1] < bbox[3] < size
    assert all(candidate.getpixel(point)[3] == 0 for point in [(0, 0), (size - 1, 0), (0, size - 1), (size - 1, size - 1)])
    target = ROOT / variant["candidate"]
    target.parent.mkdir(parents=True, exist_ok=True)
    candidate.save(target, optimize=True)
    assert sha(source) == original_hash, "Оригинал не должен меняться"
    with Image.open(target) as verify:
        assert verify.format == "PNG" and verify.mode == "RGBA" and verify.size == (size, size)
        assert verify.getchannel("A").getextrema() == (0, 255)
    images[variant["id"]] = candidate
    masters[variant["id"]] = cleaned
    records.append({
        "id": variant["id"], "original": info, "original_sha256": original_hash,
        "visible_bbox_alpha16": visible, "visible_edge_pixels": edge_pixels,
        "crop_box": box, "faint_pixels_removed_inside_crop": removed_faint,
        "uniform_scale": scale, "anchor": variant["anchor"], "paste_offset": offset,
        "foot_center_x": offset[0] + feet_x, "foot_center_rounding_error": offset[0] + feet_x - ax,
        "candidate": alpha_info(candidate), "candidate_sha256": sha(target),
    })


def lineup(ids, name, background):
    width = 48 + 300 * len(ids)
    sheet = Image.new("RGBA", (width, 610), background)
    draw = ImageDraw.Draw(sheet)
    color = INK if background == LIGHT else "#F3FAFF"
    draw.text((24, 20), "ART-01B · neutral · одинаковая высота силуэта 360 px", font=font(25), fill=color)
    draw.text((24, 58), "Сравнение рисунка и пропорций. Это не внедрение в игру.", font=font(17), fill=color)
    for i, key in enumerate(ids):
        x = 174 + i * 300
        place_at_feet(sheet, masters[key], x, 500, 360, 320)
        draw.text((x, 530), key, anchor="mt", font=font(23), fill=color)
    sheet.convert("RGB").save(ROOT / "preview" / name, optimize=True)


all_ids = list(images)
lineup(all_ids, "all-light.png", LIGHT)
lineup(all_ids, "all-dark.png", DARK)

for group, name in [("A01", "players.png"), ("A02", "red-frosts.png"), ("A03", "grand-frosts.png")]:
    ids = [key for key in images if key.startswith(group)]
    sheet = Image.new("RGBA", (len(ids) * 440, 1300), LIGHT)
    draw = ImageDraw.Draw(sheet)
    draw.rectangle((0, 650, sheet.width, 1300), fill=DARK)
    for row, color in [(0, INK), (1, "#F3FAFF")]:
        top = row * 650
        draw.text((20, top + 16), f"{group} · сравнение · высота силуэта 480 px", font=font(24), fill=color)
        for i, key in enumerate(ids):
            x = i * 440 + 220
            place_at_feet(sheet, masters[key], x, top + 565, 480, 408)
            draw.text((x, top + 592), key, anchor="mt", font=font(25), fill=color)
    sheet.convert("RGB").save(ROOT / "preview" / name, optimize=True)

mobile = Image.new("RGBA", (900, 810), LIGHT)
draw = ImageDraw.Draw(mobile)
draw.text((18, 12), "Мобильная читаемость · смотреть при масштабе 100%", font=font(23), fill=INK)
for section, background, color in [(0, LIGHT, INK), (1, DARK, "#F3FAFF")]:
    top = 60 + section * 350
    draw.rectangle((0, top, 900, top + 350), fill=background)
    draw.text((15, top + 8), "Снег" if section == 0 else "Зимний фон", font=font(16), fill=color)
    for col, key in enumerate(all_ids):
        draw.text((195 + col * 100, top + 12), key, anchor="mt", font=font(13), fill=color)
    for row, height in enumerate([30, 40, 50]):
        baseline = top + 115 + row * 105
        draw.text((18, baseline - 32), f"{height} px", font=font(19), fill=color)
        for col, key in enumerate(all_ids):
            place_at_feet(mobile, images[key], 195 + col * 100, baseline, height)
draw.text((18, 774), "30/40/50 px — видимая высота каждого силуэта; это не размер ячейки атласа.", font=font(16), fill=INK)
mobile.convert("RGB").save(ROOT / "preview" / "mobile.png", optimize=True)

recommended = ["A01-v3", "A02-v1", "A03-v2"]
sheet = Image.new("RGBA", (1200, 810), LIGHT)
draw = ImageDraw.Draw(sheet)
draw.text((24, 16), "Предварительная рекомендация · окончательный выбор за пользователем", font=font(25), fill=INK)
for i, key in enumerate(recommended):
    x = 200 + i * 400
    place_at_feet(sheet, masters[key], x, 440, 320, 350)
    draw.text((x, 462), key, anchor="mt", font=font(25), fill=INK)
draw.rectangle((0, 520, 1200, 810), fill=DARK)
draw.text((24, 540), "Условный игровой масштаб: игрок 40 px, Мороз 40 px, босс 90 px", font=font(23), fill="#F3FAFF")
for i, (key, height) in enumerate(zip(recommended, [40, 40, 90])):
    place_at_feet(sheet, images[key], 200 + i * 400, 730, height)
    draw.text((200 + i * 400, 750), f"{key} · {height}px", anchor="mt", font=font(19), fill="#F3FAFF")
sheet.convert("RGB").save(ROOT / "preview" / "recommended-set.png", optimize=True)

report = {
    "generator": MANIFEST["generator"], "variants": records,
    "processing": "Поля: bbox alpha>=16 +3px. Alpha<8 очищен; uniform premultiplied Lanczos; alpha<4 после уменьшения очищен. Персонажи не перерисовывались.",
    "anchor_definition": "X — середина объединённого bbox ботинок (нижние 10% силуэта, alpha>=16), округление до 0.5px; нижняя непустая строка заканчивается перед anchor Y. Между стопами может быть прозрачность.",
    "previews": [p.name for p in sorted((ROOT / "preview").glob("*.png"))],
    "provisional_recommendation": recommended,
    "approval": "Ожидает выбора пользователя, без интеграции в игру",
}
(ROOT / "technical-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
for record in records:
    print(record["id"], record["original"]["size"], "->", record["candidate"]["size"], "anchor", record["anchor"], "bbox", record["candidate"]["alpha_bbox"])
print("PNG/alpha/anchor checks passed for 7 originals + 7 candidates; previews:", len(report["previews"]))
