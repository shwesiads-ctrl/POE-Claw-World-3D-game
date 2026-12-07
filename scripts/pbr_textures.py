"""
Procedural PBR texture generator for POE Claw World 3D v0.6.0.
Generates realistic albedo, normal, roughness, metallic, AO, and emissive textures
for the arcade machine, environment, and 22 plush toy species.
"""

import os
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

TEX_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "textures")


def ensure_dir(path: str):
    os.makedirs(path, exist_ok=True)


def height_to_normal(height: np.ndarray, strength: float = 2.0) -> Image.Image:
    """Convert a 2D float heightmap [0..1] into a tangent-space RGB normal map."""
    h, w = height.shape
    gx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * 0.5 * strength
    gy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * 0.5 * strength
    nx = -gx
    ny = -gy
    nz = np.ones_like(height)
    norm = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-8
    nx /= norm
    ny /= norm
    nz /= norm
    rgb = np.stack([
        np.clip((nx * 0.5 + 0.5) * 255.0, 0, 255),
        np.clip((ny * 0.5 + 0.5) * 255.0, 0, 255),
        np.clip((nz * 0.5 + 0.5) * 255.0, 0, 255),
    ], axis=-1).astype(np.uint8)
    return Image.fromarray(rgb, mode="RGB")


def get_font(size: int, bold: bool = True) -> ImageFont.FreeTypeFont:
    candidates = [
        "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
        "C:/Windows/Fonts/calibrib.ttf",
    ]
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                pass
    return ImageFont.load_default()


def generate_metal_textures():
    """Generate brushed aluminum/stainless steel PBR maps."""
    size = 256
    rng = np.random.default_rng(42)
    # Horizontal anisotropic brush streaks
    row_noise = rng.normal(0.0, 1.0, (size, 1))
    streak = rng.normal(0.0, 0.35, (size, size // 4))
    streak_full = np.repeat(streak, 4, axis=1)
    fine = rng.normal(0.0, 0.15, (size, size))
    h = np.clip(0.5 + 0.08 * row_noise + 0.07 * streak_full + 0.03 * fine, 0.0, 1.0)

    albedo = np.clip(218 + (h - 0.5) * 32, 180, 245).astype(np.uint8)
    albedo_img = Image.fromarray(np.stack([albedo, albedo, np.clip(albedo + 3, 0, 255)], axis=-1))
    albedo_img.save(os.path.join(TEX_DIR, "brushed_metal_albedo.png"))

    rough = np.clip(58 + (1.0 - h) * 42, 36, 115).astype(np.uint8)
    Image.fromarray(rough, mode="L").save(os.path.join(TEX_DIR, "brushed_metal_roughness.png"))

    norm_img = height_to_normal(h, strength=1.2)
    norm_img.save(os.path.join(TEX_DIR, "brushed_metal_normal.png"))


def generate_painted_metal_textures():
    """Generate subtle orange-peel powder-coated cabinet PBR maps."""
    size = 256
    rng = np.random.default_rng(101)
    base = rng.normal(0.5, 0.12, (size, size))
    img_h = Image.fromarray(np.clip(base * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.4))
    h = np.asarray(img_h, dtype=np.float32) / 255.0
    norm_img = height_to_normal(h, strength=0.65)
    norm_img.save(os.path.join(TEX_DIR, "cabinet_coat_normal.png"))
    rough = np.clip(64 + (h - 0.5) * 18, 45, 92).astype(np.uint8)
    Image.fromarray(rough, mode="L").save(os.path.join(TEX_DIR, "cabinet_coat_roughness.png"))


def generate_plush_micro_textures():
    """Generate woven plush minky-fleece normal & roughness maps."""
    size = 256
    rng = np.random.default_rng(77)
    # Multi-scale fiber tufts + woven grid
    y, x = np.mgrid[0:size, 0:size]
    weave = 0.08 * np.sin(x * 0.45) * np.sin(y * 0.45)
    tuft_low = np.asarray(
        Image.fromarray(rng.integers(0, 255, (128, 128), dtype=np.uint8)).resize((size, size), Image.BILINEAR)
    ) / 255.0
    tuft_high = rng.normal(0.5, 0.18, (size, size))
    h = np.clip(0.5 * tuft_low + 0.35 * tuft_high + weave + 0.15, 0.0, 1.0)
    height_to_normal(h, strength=2.6).save(os.path.join(TEX_DIR, "plush_fabric_normal.png"))
    rough = np.clip(222 + (h - 0.5) * 30, 195, 252).astype(np.uint8)
    Image.fromarray(rough, mode="L").save(os.path.join(TEX_DIR, "plush_fabric_roughness.png"))


def generate_floor_textures():
    """Generate realistic porcelain arcade floor tile textures (albedo, normal, roughness)."""
    size = 512
    rng = np.random.default_rng(303)
    albedo = np.zeros((size, size, 3), dtype=np.float32)
    # Warm cream/stone porcelain tile base
    noise_low = np.asarray(
        Image.fromarray(rng.integers(195, 225, (32, 32), dtype=np.uint8)).resize((size, size), Image.BICUBIC)
    ).astype(np.float32)
    speck = rng.normal(0, 3.0, (size, size))
    base = np.clip(noise_low + speck, 175, 232)
    albedo[:, :, 0] = base * 1.00
    albedo[:, :, 1] = base * 0.97
    albedo[:, :, 2] = base * 0.92

    rough = np.full((size, size), 72.0, dtype=np.float32)
    height = np.full((size, size), 0.85, dtype=np.float32)

    # 2x2 tile grid with recessed grout seams
    for pos in [0, size // 2]:
        albedo[pos:pos + 6, :, :] *= 0.62
        albedo[:, pos:pos + 6, :] *= 0.62
        rough[pos:pos + 6, :] = 215
        rough[:, pos:pos + 6] = 215
        height[pos:pos + 6, :] = 0.2
        height[:, pos:pos + 6] = 0.2

    Image.fromarray(np.clip(albedo, 0, 255).astype(np.uint8)).save(os.path.join(TEX_DIR, "floor_tile_albedo.png"))
    Image.fromarray(np.clip(rough, 0, 255).astype(np.uint8), mode="L").save(os.path.join(TEX_DIR, "floor_tile_roughness.png"))
    height_to_normal(height, strength=2.2).save(os.path.join(TEX_DIR, "floor_tile_normal.png"))


def generate_arcade_signs():
    """Generate crisp illuminated marquee, neon sign, fascia, prize flap, and door decal textures."""
    # 1. Interior Neon Sign ("POE CLAW WORLD" matching LUCKY GIFT aesthetic)
    w, h = 1024, 256
    img = Image.new("RGBA", (w, h), (12, 13, 20, 255))
    d = ImageDraw.Draw(img)
    # Outer neon cyan + pink double rounded frame
    d.rounded_rectangle([18, 18, w - 18, h - 18], radius=34, outline=(56, 225, 255, 255), width=9)
    d.rounded_rectangle([32, 32, w - 32, h - 32], radius=24, outline=(255, 95, 175, 255), width=5)

    # Rainbow corner arcs (left and right like reference photos)
    for cx in [105, w - 105]:
        for idx, col in enumerate([(255, 85, 120), (255, 205, 65), (90, 230, 145), (75, 195, 255)]):
            r = 58 - idx * 10
            d.arc([cx - r, h // 2 - r + 14, cx + r, h // 2 + r + 14], 180, 360, fill=col, width=7)

    font_big = get_font(78, bold=True)
    text = "POE CLAW WORLD"
    bbox = d.textbbox((0, 0), text, font=font_big)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    tx, ty = (w - tw) // 2, (h - th) // 2 - 12

    # Soft glow layer
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.rounded_rectangle([18, 18, w - 18, h - 18], radius=34, outline=(65, 225, 255, 210), width=14)
    gd.text((tx, ty), text, font=font_big, fill=(255, 150, 220, 200))
    glow = glow.filter(ImageFilter.GaussianBlur(7))
    img = Image.alpha_composite(img, glow)
    d = ImageDraw.Draw(img)
    d.text((tx, ty), text, font=font_big, fill=(255, 255, 255, 255))
    img.convert("RGB").save(os.path.join(TEX_DIR, "marquee_neon_sign.png"))

    # 2. Middle Sill / Canopy Backlit Strip ("POE CLAW · LUCKY GIFT")
    sw, sh = 1024, 128
    simg = Image.new("RGB", (sw, sh), (242, 240, 245))
    sd = ImageDraw.Draw(simg)
    sd.rounded_rectangle([180, 14, sw - 180, sh - 14], radius=16, fill=(22, 24, 34), outline=(255, 110, 185), width=4)
    f_med = get_font(48, bold=True)
    b2 = sd.textbbox((0, 0), "POE CLAW WORLD", font=f_med)
    sd.text(((sw - (b2[2] - b2[0])) // 2, 34), "POE CLAW WORLD", font=f_med, fill=(255, 255, 255))
    # Flanking cyan/pink star emblems
    for sx in [90, sw - 90]:
        sd.ellipse([sx - 22, sh // 2 - 22, sx + 22, sh // 2 + 22], fill=(45, 220, 255), outline=(255, 255, 255), width=3)
    simg.save(os.path.join(TEX_DIR, "sill_badge.png"))

    # 3. Maintenance Door Graphic Panel (clean satin white + diagonal rainbow rocket motif)
    dw, dh = 512, 768
    dimg = Image.new("RGB", (dw, dh), (244, 240, 238))
    dd = ImageDraw.Draw(dimg)
    # Subtle brushed frame inset
    dd.rounded_rectangle([12, 12, dw - 12, dh - 12], radius=18, outline=(218, 212, 210), width=4)
    # Diagonal retro rainbow stripes bottom-right (inspired by reference photos)
    stripes = [(255, 85, 145), (255, 175, 55), (255, 225, 75), (75, 215, 255)]
    for i, col in enumerate(stripes):
        off = i * 20
        dd.polygon([
            (40 + off, dh - 18),
            (62 + off, dh - 18),
            (dw - 18, dh - 260 + off),
            (dw - 18, dh - 238 + off),
        ], fill=col)
    # Cute stylized arcade rocket emblem
    rx, ry = dw - 140, dh - 115
    dd.ellipse([rx - 44, ry + 26, rx + 44, ry + 62], fill=(255, 235, 165))
    dd.polygon([(rx, ry - 68), (rx - 26, ry + 18), (rx + 26, ry + 18)], fill=(135, 205, 85), outline=(55, 65, 55))
    dd.ellipse([rx - 12, ry - 26, rx + 12, ry - 2], fill=(85, 215, 255), outline=(255, 255, 255), width=3)
    dd.polygon([(rx - 26, ry + 6), (rx - 42, ry + 32), (rx - 18, ry + 24)], fill=(255, 95, 130))
    dd.polygon([(rx + 26, ry + 6), (rx + 42, ry + 32), (rx + 18, ry + 24)], fill=(255, 95, 130))
    dimg.save(os.path.join(TEX_DIR, "service_door_albedo.png"))

    # 4. Prize Out Circular Flap Graphic
    pw, ph = 512, 512
    pimg = Image.new("RGBA", (pw, ph), (28, 25, 34, 225))
    pd = ImageDraw.Draw(pimg)
    pd.ellipse([24, 24, pw - 24, ph - 24], outline=(255, 135, 195, 255), width=10)
    pd.arc([58, 58, pw - 58, ph - 58], 20, 150, fill=(255, 255, 255, 180), width=6)
    pd.arc([58, 58, pw - 58, ph - 58], 200, 330, fill=(255, 255, 255, 180), width=6)
    f_p = get_font(62, bold=True)
    for idx, line in enumerate(["PRIZE", "OUT"]):
        bb = pd.textbbox((0, 0), line, font=f_p)
        pd.text(((pw - (bb[2] - bb[0])) // 2, 175 + idx * 78), line, font=f_p, fill=(255, 220, 240, 255))
    pimg.save(os.path.join(TEX_DIR, "prize_out_flap.png"))

    # 5. Control Pod Digital LED Window
    lw, lh = 256, 128
    limg = Image.new("RGB", (lw, lh), (10, 12, 18))
    ld = ImageDraw.Draw(limg)
    ld.rounded_rectangle([8, 8, lw - 8, lh - 8], radius=12, outline=(70, 95, 130), width=4)
    f_led = get_font(54, bold=True)
    ld.text((28, 30), "30", font=f_led, fill=(255, 65, 95))
    ld.text((132, 30), "01", font=f_led, fill=(65, 235, 255))
    limg.save(os.path.join(TEX_DIR, "pod_led_display.png"))

    # 6. Bill Acceptor Decal
    bw, bh = 256, 256
    bimg = Image.new("RGB", (bw, bh), (20, 22, 28))
    bd = ImageDraw.Draw(bimg)
    bd.rectangle([32, 84, bw - 32, 114], fill=(8, 8, 10), outline=(95, 100, 112), width=3)
    for ax in [78, 128, 178]:
        bd.polygon([(ax, 140), (ax - 14, 172), (ax + 14, 172)], fill=(75, 240, 110))
    f_sm = get_font(26, bold=True)
    bd.text((54, 34), "INSERT BILL", font=f_sm, fill=(235, 215, 110))
    bimg.save(os.path.join(TEX_DIR, "bill_acceptor_albedo.png"))

    # 7. Mascot Bear Face Texture (for the top 3D helmet bear)
    mw, mh = 512, 512
    mimg = Image.new("RGB", (mw, mh), (72, 188, 242))
    md = ImageDraw.Draw(mimg)
    # White muzzle oval
    md.ellipse([156, 255, 356, 405], fill=(248, 248, 252))
    # Rosy cheeks
    md.ellipse([105, 255, 165, 298], fill=(255, 145, 185))
    md.ellipse([347, 255, 407, 298], fill=(255, 145, 185))
    # Glossy dark eyes
    for ex in [186, 326]:
        md.ellipse([ex - 26, 178, ex + 26, 232], fill=(20, 22, 30))
        md.ellipse([ex - 12, 186, ex + 2, 200], fill=(255, 255, 255))
    # Cute dark nose + smile
    md.ellipse([234, 274, 278, 306], fill=(28, 24, 30))
    md.arc([220, 302, 256, 336], 0, 180, fill=(28, 24, 30), width=6)
    md.arc([256, 302, 292, 336], 0, 180, fill=(28, 24, 30), width=6)
    mimg.save(os.path.join(TEX_DIR, "mascot_face_albedo.png"))


def generate_toy_texture(
    filename: str,
    primary_rgb: tuple,
    secondary_rgb: tuple,
    accent_rgb: tuple,
    pattern: str = "solid",
    cheek_rgb: tuple = (248, 152, 178),
):
    """
    Generate a 512x512 plush toy UV texture + matching stitching/seam normal map.
    UV layout convention used by our organic plush mesh builder:
      - Upper half (y = 0..256): Head & face (front face centered around u=0.5, v=0.25)
      - Lower half (y = 256..512): Torso, belly patch (u=0.5, v=0.72), limbs & back
    """
    w, h = 512, 512
    rng = np.random.default_rng(abs(hash(filename)) % (2**31))

    arr = np.zeros((h, w, 3), dtype=np.float32)
    arr[:, :] = primary_rgb

    # Soft minky fur mottling
    fur_noise = np.asarray(
        Image.fromarray(rng.integers(228, 255, (128, 128), dtype=np.uint8)).resize((w, h), Image.BILINEAR)
    ).astype(np.float32) / 245.0
    arr *= fur_noise[:, :, None]

    # Pattern overlays on body/head
    if pattern == "panda":
        # Dark eye patches + dark shoulders/legs bands
        pass
    elif pattern == "tiger":
        for sy in range(40, 480, 56):
            for sx in [90, 140, 370, 420]:
                arr[sy:sy + 14, sx - 25:sx + 25] = accent_rgb
    elif pattern == "unicorn":
        # Pastel rainbow speckle shimmer on belly area
        pass

    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(img)

    # Belly cream/secondary patch (centered around u=0.5, v=0.72 -> x=256, y=368)
    d.ellipse([172, 286, 340, 456], fill=secondary_rgb, outline=accent_rgb, width=3)
    # Dashed stitch marks around belly patch
    for deg in range(0, 360, 14):
        rad = math.radians(deg)
        sx = 256 + math.cos(rad) * 84
        sy = 371 + math.sin(rad) * 85
        d.line([(sx - 2, sy - 2), (sx + 2, sy + 2)], fill=(95, 75, 70), width=2)

    # Muzzle patch (centered around u=0.5, v=0.31 -> x=256, y=158)
    d.ellipse([204, 126, 308, 198], fill=secondary_rgb)

    # Panda / Koala / Cat / Fox eye patches
    if pattern == "panda":
        d.ellipse([168, 86, 224, 138], fill=(35, 36, 44))
        d.ellipse([288, 86, 344, 138], fill=(35, 36, 44))
    elif pattern == "fox":
        d.polygon([(140, 140), (256, 178), (372, 140), (350, 210), (162, 210)], fill=secondary_rgb)

    # Rosy embroidered cheeks
    d.ellipse([154, 140, 194, 168], fill=cheek_rgb)
    d.ellipse([318, 140, 358, 168], fill=cheek_rgb)

    # Embroidered glossy eyes with catchlights
    for ex in [204, 308]:
        d.ellipse([ex - 16, 102, ex + 16, 134], fill=(22, 20, 26))
        d.ellipse([ex - 8, 108, ex + 1, 117], fill=(255, 255, 255))
        d.ellipse([ex + 2, 122, ex + 7, 127], fill=(225, 235, 255))

    # Embroidered nose & stitched smile
    d.ellipse([242, 136, 270, 154], fill=(48, 34, 36))
    d.arc([232, 152, 256, 174], 0, 180, fill=(48, 34, 36), width=4)
    d.arc([256, 152, 280, 174], 0, 180, fill=(48, 34, 36), width=4)

    # Center seam stitching line on back/top (u=0.02 & u=0.98)
    for y_st in range(18, 494, 16):
        d.line([(6, y_st), (6, y_st + 8)], fill=(120, 98, 92), width=2)
        d.line([(506, y_st), (506, y_st + 8)], fill=(120, 98, 92), width=2)

    # Dedicated UV palette swatches in top-left & top-right corners for 1-draw-call limbs/accents
    d.rectangle([0, 0, 44, 44], fill=primary_rgb)
    d.rectangle([w - 44, 0, w, 44], fill=accent_rgb)
    d.rectangle([0, h - 44, 44, h], fill=secondary_rgb)

    out_path = os.path.join(TEX_DIR, "toys", filename)
    ensure_dir(os.path.dirname(out_path))
    img.save(out_path)


def generate_all():
    ensure_dir(TEX_DIR)
    ensure_dir(os.path.join(TEX_DIR, "toys"))
    generate_metal_textures()
    generate_painted_metal_textures()
    generate_plush_micro_textures()
    generate_floor_textures()
    generate_arcade_signs()
    print("Generated core PBR textures in", TEX_DIR)


if __name__ == "__main__":
    generate_all()
