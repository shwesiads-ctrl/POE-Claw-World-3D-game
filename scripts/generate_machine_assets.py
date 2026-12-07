"""
Generate realistic, multi-node, PBR-textured GLB models for POE Claw World 3D v0.6.0.
Outputs:
  assets/models/machines/machine-body.glb
  assets/models/machines/glass-cabinet.glb
  assets/models/machines/prize-door.glb
  assets/models/claws/rail-system.glb
  assets/models/claws/motor-carriage.glb
  assets/models/claws/claw-assembly.glb
  assets/models/controllers/joystick.glb
  assets/models/controllers/grab-button.glb
  assets/models/controllers/coin-acceptor.glb
  assets/environment/arcade-environment.glb
"""

import os
import math
import numpy as np
import trimesh
from PIL import Image, ImageDraw, ImageFont

from mesh_builder import (
    make_pbr_material,
    apply_material,
    rounded_box,
    extrude_rounded_panel,
    extrude_beveled_polygon,
    lathe_profile,
    swept_tube,
    add_scene_node,
    translate_matrix,
    rotation_matrix,
    compact_scene_by_material,
)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS_DIR = os.path.join(ROOT, "assets")


def ensure_dirs():
    for sub in [
        "models/machines",
        "models/claws",
        "models/controllers",
        "environment",
    ]:
        os.makedirs(os.path.join(ASSETS_DIR, sub), exist_ok=True)


def export_glb(scene: trimesh.Scene, rel_path: str):
    out_path = os.path.join(ASSETS_DIR, rel_path)
    data = scene.export(file_type="glb")
    with open(out_path, "wb") as f:
        f.write(data)
    kb = len(data) / 1024.0
    print(f"  -> Exported {rel_path} ({kb:.1f} KB, nodes={len(scene.graph.nodes)})")


def make_materials():
    """Shared realistic PBR material library for machine parts."""
    return {
        "skin_shell": make_pbr_material(
            "skin_primary",
            base_color=(232, 92, 152, 255),
            metallic=0.08,
            roughness=0.28,
            normal_tex="cabinet_coat_normal.png",
            roughness_tex="cabinet_coat_roughness.png",
        ),
        "skin_accent": make_pbr_material(
            "skin_accent_neon",
            base_color=(255, 160, 210, 255),
            metallic=0.0,
            roughness=0.2,
            emissive_factor=[0.95, 0.32, 0.62],
        ),
        "white_fascia": make_pbr_material(
            "white_fascia",
            base_color=(244, 241, 238, 255),
            metallic=0.04,
            roughness=0.34,
            normal_tex="cabinet_coat_normal.png",
        ),
        "chrome": make_pbr_material(
            "brushed_chrome",
            base_color=(232, 236, 240, 255),
            metallic=0.92,
            roughness=0.18,
            albedo_tex="brushed_metal_albedo.png",
            normal_tex="brushed_metal_normal.png",
            roughness_tex="brushed_metal_roughness.png",
        ),
        "dark_metal": make_pbr_material(
            "anodized_dark_metal",
            base_color=(36, 38, 46, 255),
            metallic=0.72,
            roughness=0.42,
            normal_tex="brushed_metal_normal.png",
        ),
        "rubber": make_pbr_material(
            "matte_rubber",
            base_color=(26, 27, 30, 255),
            metallic=0.0,
            roughness=0.88,
        ),
        "white_led": make_pbr_material(
            "white_led_diffuser",
            base_color=(255, 252, 248, 255),
            metallic=0.0,
            roughness=0.15,
            emissive_factor=[1.0, 0.98, 0.94],
        ),
        "cyan_led": make_pbr_material(
            "cyan_led",
            base_color=(90, 232, 255, 255),
            metallic=0.0,
            roughness=0.15,
            emissive_factor=[0.22, 0.88, 1.0],
        ),
        "yellow_led": make_pbr_material(
            "yellow_led",
            base_color=(255, 224, 92, 255),
            metallic=0.0,
            roughness=0.15,
            emissive_factor=[1.0, 0.85, 0.25],
        ),
        "marquee_sign": make_pbr_material(
            "marquee_neon_sign",
            base_color=(255, 255, 255, 255),
            metallic=0.05,
            roughness=0.22,
            albedo_tex="marquee_neon_sign.png",
            emissive_tex="marquee_neon_sign.png",
            emissive_factor=[1.0, 1.0, 1.0],
        ),
        "sill_badge": make_pbr_material(
            "sill_badge",
            base_color=(255, 255, 255, 255),
            metallic=0.05,
            roughness=0.25,
            albedo_tex="sill_badge.png",
            emissive_tex="sill_badge.png",
            emissive_factor=[0.65, 0.65, 0.65],
        ),
        "service_door": make_pbr_material(
            "service_door_panel",
            base_color=(255, 255, 255, 255),
            metallic=0.08,
            roughness=0.35,
            albedo_tex="service_door_albedo.png",
            normal_tex="cabinet_coat_normal.png",
        ),
        "pod_led_screen": make_pbr_material(
            "pod_led_screen",
            base_color=(255, 255, 255, 255),
            metallic=0.05,
            roughness=0.18,
            albedo_tex="pod_led_display.png",
            emissive_tex="pod_led_display.png",
            emissive_factor=[0.9, 0.9, 0.9],
        ),
        "bill_acceptor": make_pbr_material(
            "bill_acceptor_face",
            base_color=(255, 255, 255, 255),
            metallic=0.1,
            roughness=0.38,
            albedo_tex="bill_acceptor_albedo.png",
            emissive_tex="bill_acceptor_albedo.png",
            emissive_factor=[0.35, 0.35, 0.35],
        ),
        "glass": make_pbr_material(
            "tempered_glass",
            base_color=(222, 240, 255, 36),
            metallic=0.05,
            roughness=0.05,
            alpha_mode="BLEND",
            double_sided=True,
        ),
        "acrylic_clear": make_pbr_material(
            "clear_acrylic",
            base_color=(232, 244, 255, 76),
            metallic=0.02,
            roughness=0.10,
            alpha_mode="BLEND",
            double_sided=True,
        ),
        "prize_flap": make_pbr_material(
            "prize_out_flap",
            base_color=(255, 255, 255, 230),
            metallic=0.05,
            roughness=0.18,
            albedo_tex="prize_out_flap.png",
            emissive_tex="prize_out_flap.png",
            emissive_factor=[0.35, 0.35, 0.35],
            alpha_mode="BLEND",
            double_sided=True,
        ),
        "mascot_face": make_pbr_material(
            "mascot_face",
            base_color=(255, 255, 255, 255),
            metallic=0.02,
            roughness=0.30,
            albedo_tex="mascot_face_albedo.png",
            emissive_tex="mascot_face_albedo.png",
            emissive_factor=[0.28, 0.28, 0.28],
        ),
        "joystick_crystal": make_pbr_material(
            "joystick_crystal",
            base_color=(255, 168, 222, 215),
            metallic=0.08,
            roughness=0.12,
            emissive_factor=[0.85, 0.28, 0.58],
            alpha_mode="BLEND",
        ),
        "grab_dome": make_pbr_material(
            "grab_button_dome",
            base_color=(255, 212, 234, 235),
            metallic=0.05,
            roughness=0.14,
            emissive_factor=[0.95, 0.35, 0.65],
        ),
        "claw_grip_tip": make_pbr_material(
            "claw_grip_silicone",
            base_color=(228, 56, 108, 255),
            metallic=0.02,
            roughness=0.72,
        ),
        "floor_tile": make_pbr_material(
            "arcade_floor_tile",
            base_color=(255, 255, 255, 255),
            metallic=0.04,
            roughness=0.35,
            albedo_tex="floor_tile_albedo.png",
            normal_tex="floor_tile_normal.png",
            roughness_tex="floor_tile_roughness.png",
        ),
    }


def planar_uv(mesh: trimesh.Trimesh, w: float, h: float) -> np.ndarray:
    """Front-facing planar XY UV mapping normalized to [0..1]."""
    v = mesh.vertices
    u = np.clip(v[:, 0] / w + 0.5, 0.0, 1.0)
    vv = np.clip(v[:, 1] / h + 0.5, 0.0, 1.0)
    return np.column_stack([u, vv]).astype(np.float32)


def make_3d_text_letters(text: str, total_w: float, height: float, depth: float, mat_front, mat_side) -> list[tuple[str, trimesh.Trimesh, np.ndarray]]:
    """
    Create crisp extruded 3D block letters using polygon contours for 'POE-CLAW'.
    Each letter has beveled front luminous face and dark metallic side return.
    """
    # Clean vector polygon strokes for uppercase arcade block letters
    glyphs = {
        "P": [
            [(-0.4, -0.5), (-0.4, 0.5), (0.35, 0.5), (0.45, 0.35), (0.45, 0.05), (0.35, -0.05), (-0.18, -0.05), (-0.18, -0.5)],
        ],
        "O": [
            [(-0.42, -0.4), (-0.42, 0.4), (-0.3, 0.5), (0.3, 0.5), (0.42, 0.4), (0.42, -0.4), (0.3, -0.5), (-0.3, -0.5)],
        ],
        "E": [
            [(-0.4, -0.5), (-0.4, 0.5), (0.4, 0.5), (0.4, 0.3), (-0.16, 0.3), (-0.16, 0.1), (0.3, 0.1), (0.3, -0.1), (-0.16, -0.1), (-0.16, -0.3), (0.4, -0.3), (0.4, -0.5)],
        ],
        "-": [
            [(-0.28, -0.1), (-0.28, 0.1), (0.28, 0.1), (0.28, -0.1)],
        ],
        "C": [
            [(-0.4, -0.4), (-0.4, 0.4), (-0.28, 0.5), (0.38, 0.5), (0.38, 0.28), (-0.16, 0.28), (-0.16, -0.28), (0.38, -0.28), (0.38, -0.5), (-0.28, -0.5)],
        ],
        "L": [
            [(-0.38, -0.5), (-0.38, 0.5), (-0.14, 0.5), (-0.14, -0.28), (0.38, -0.28), (0.38, -0.5)],
        ],
        "A": [
            [(-0.42, -0.5), (-0.12, 0.5), (0.12, 0.5), (0.42, -0.5), (0.18, -0.5), (0.10, -0.22), (-0.10, -0.22), (-0.18, -0.5)],
        ],
        "W": [
            [(-0.46, 0.5), (-0.24, 0.5), (-0.14, -0.1), (0.0, 0.32), (0.14, -0.1), (0.24, 0.5), (0.46, 0.5), (0.26, -0.5), (0.06, -0.5), (0.0, -0.12), (-0.06, -0.5), (-0.26, -0.5)],
        ],
    }
    n = len(text)
    step = total_w / max(1, n)
    results = []
    for idx, ch in enumerate(text):
        polys = glyphs.get(ch, glyphs["-"])
        cx = -total_w * 0.5 + (idx + 0.5) * step
        for p_idx, poly in enumerate(polys):
            pts = np.array(poly, dtype=np.float64)
            pts[:, 0] *= step * 0.85
            pts[:, 1] *= height
            # Dark side housing
            back_m = extrude_beveled_polygon(pts, depth=depth, bevel=0.002)
            apply_material(back_m, mat_side)
            results.append((f"sign_letter_body_{idx}_{p_idx}", back_m, translate_matrix(cx, 0, 0)))

            # Glowing front face (slightly scaled/forward)
            front_m = extrude_beveled_polygon(pts * 0.90, depth=0.007, bevel=0.0015)
            mat = mat_front[idx % len(mat_front)]
            apply_material(front_m, mat)
            results.append((f"sign_letter_face_{idx}_{p_idx}", front_m, translate_matrix(cx, 0, depth * 0.5 + 0.002)))
    return results


def build_machine_body(mats: dict):
    """Build machine-body.glb with all structural, decorative, LED, shelf, and chute nodes."""
    scene = trimesh.Scene()

    # 1. Swivel Caster Wheels (4 corners, y = 0 .. 0.068)
    wheel_prof = [
        (0.001, -0.015), (0.025, -0.015), (0.027, -0.011),
        (0.027, 0.011), (0.025, 0.015), (0.001, 0.015)
    ]
    for ci, (cx, cz) in enumerate([(-0.42, -0.35), (0.42, -0.35), (-0.42, 0.35), (0.42, 0.35)]):
        plate = apply_material(rounded_box(0.068, 0.01, 0.068, 0.004), mats["chrome"])
        add_scene_node(scene, f"caster_plate_{ci}", plate, translate_matrix(cx, 0.065, cz))

        fork = apply_material(rounded_box(0.044, 0.042, 0.048, 0.005), mats["chrome"])
        add_scene_node(scene, f"caster_fork_{ci}", fork, translate_matrix(cx, 0.042, cz))

        wheel = apply_material(lathe_profile(wheel_prof, 24), mats["rubber"])
        rot = rotation_matrix(math.pi * 0.5, [0, 0, 1])
        add_scene_node(scene, f"caster_wheel_{ci}", wheel, translate_matrix(cx, 0.027, cz) @ rot)

    # 2. Bottom Base & Underglow LED Strip (y = 0.068 .. 0.115)
    base_skirt = apply_material(rounded_box(1.01, 0.045, 0.89, 0.015), mats["dark_metal"])
    add_scene_node(scene, "cabinet_base_skirt", base_skirt, translate_matrix(0, 0.088, 0))

    underglow = apply_material(rounded_box(0.98, 0.014, 0.88, 0.006), mats["skin_accent"])
    add_scene_node(scene, "underglow_led", underglow, translate_matrix(0, 0.072, 0.01))

    # 3. Lower Cabinet Main Shell (y = 0.10 .. 0.96, X in [-0.52, +0.52], Z in [-0.46, +0.46])
    # Outer skin-colored side walls & lower front frame + white recessed front face
    left_cheek = apply_material(rounded_box(0.045, 0.86, 0.92, 0.018), mats["skin_shell"])
    add_scene_node(scene, "cabinet_shell_left", left_cheek, translate_matrix(-0.497, 0.53, 0))

    right_cheek = apply_material(rounded_box(0.045, 0.86, 0.92, 0.018), mats["skin_shell"])
    add_scene_node(scene, "cabinet_shell_right", right_cheek, translate_matrix(0.497, 0.53, 0))

    back_lower = apply_material(rounded_box(0.98, 0.86, 0.045, 0.012), mats["skin_shell"])
    add_scene_node(scene, "cabinet_shell_back", back_lower, translate_matrix(0, 0.53, -0.437))

    bottom_trim = apply_material(rounded_box(1.03, 0.045, 0.915, 0.014), mats["skin_shell"])
    add_scene_node(scene, "cabinet_shell_bottom_trim", bottom_trim, translate_matrix(0, 0.122, 0))

    # White satin front lower panel (matching real GIR-BEAR photos!)
    front_white = apply_material(rounded_box(0.96, 0.80, 0.04, 0.01), mats["white_fascia"])
    add_scene_node(scene, "cabinet_white_fascia", front_white, translate_matrix(0, 0.54, 0.435))

    # Internal lower floor (seals lower bay)
    lower_floor = apply_material(rounded_box(0.96, 0.03, 0.84, 0.008), mats["dark_metal"])
    add_scene_node(scene, "cabinet_lower_floor", lower_floor, translate_matrix(0, 0.12, 0))

    # 4. Cantilevered Control Pod (left side protruding stadium console, z = +0.42 .. +0.675, y = 0.78 .. 0.935)
    # Build stadium / pill 2D profile in X-Z then rotate/extrude vertically
    pod_w, pod_d, pod_h = 0.56, 0.25, 0.14
    pod_core = apply_material(
        extrude_rounded_panel(pod_w, pod_d, pod_h, radius=pod_d * 0.48, bevel=0.008, arc_pts=14),
        mats["white_fascia"],
    )
    rot_x90 = rotation_matrix(-math.pi * 0.5, [1, 0, 0])
    pod_pos = translate_matrix(-0.23, 0.865, 0.545)
    add_scene_node(scene, "control_pod_body", pod_core, pod_pos @ rot_x90)

    # Colored upper trim collar on control pod
    pod_trim = apply_material(
        extrude_rounded_panel(pod_w + 0.012, pod_d + 0.012, 0.026, radius=pod_d * 0.49, bevel=0.005, arc_pts=14),
        mats["skin_shell"],
    )
    add_scene_node(scene, "control_pod_trim", pod_trim, translate_matrix(-0.23, 0.928, 0.545) @ rot_x90)

    # White flat top deck insert on control pod
    pod_deck = apply_material(
        extrude_rounded_panel(pod_w - 0.04, pod_d - 0.04, 0.012, radius=(pod_d - 0.04) * 0.46, bevel=0.003, arc_pts=12),
        mats["white_fascia"],
    )
    add_scene_node(scene, "control_pod_deck", pod_deck, translate_matrix(-0.23, 0.940, 0.545) @ rot_x90)

    # Digital LED credit/timer display window on control pod top
    pod_lcd = apply_material(rounded_box(0.085, 0.008, 0.044, 0.003), mats["pod_led_screen"])
    add_scene_node(scene, "control_pod_lcd", pod_lcd, translate_matrix(-0.23, 0.944, 0.565))

    # Glowing LED band inside control pod front face + real 3D diamond-lattice grille!
    pod_glow_band = apply_material(
        extrude_rounded_panel(pod_w - 0.006, pod_d - 0.004, 0.080, radius=(pod_d - 0.004) * 0.48, bevel=0.004, arc_pts=14),
        mats["skin_accent"],
    )
    add_scene_node(scene, "control_pod_led_diffuser", pod_glow_band, translate_matrix(-0.23, 0.858, 0.550) @ rot_x90)

    # Real 3D diamond-lattice crisscross bars across front of control pod!
    lattice_meshes = []
    # Curve follows front perimeter of stadium pod: straight center + curved side arcs
    for idx in range(-9, 10):
        px = -0.23 + idx * 0.026
        dx_local = px - (-0.23)
        half_flat = (pod_w - pod_d) * 0.5
        if abs(dx_local) <= half_flat:
            pz = 0.548 + pod_d * 0.5 - 0.002
            ang_y = 0.0
        else:
            r_end = pod_d * 0.5 - 0.002
            sx = abs(dx_local) - half_flat
            if sx >= r_end:
                continue
            pz = 0.548 + math.sqrt(max(0.0, r_end * r_end - sx * sx))
            ang_y = math.copysign(math.asin(sx / r_end), dx_local)
        for tilt in [0.68, -0.68]:
            bar = rounded_box(0.007, 0.078, 0.009, 0.002)
            t_mat = translate_matrix(px, 0.858, pz) @ rotation_matrix(ang_y, [0, 1, 0]) @ rotation_matrix(tilt, [0, 0, 1])
            bar.apply_transform(t_mat)
            lattice_meshes.append(bar)
    lattice_combined = apply_material(trimesh.util.concatenate(lattice_meshes), mats["white_fascia"])
    add_scene_node(scene, "control_pod_lattice", lattice_combined)

    # 5. Right-Side Maintenance / Service Door (x = +0.24, y = 0.48, z = +0.46)
    door_w, door_h = 0.42, 0.72
    door_frame = apply_material(
        extrude_rounded_panel(door_w + 0.026, door_h + 0.026, 0.024, radius=0.026, bevel=0.005, arc_pts=8),
        mats["skin_accent"],
    )
    add_scene_node(scene, "door_neon_strip", door_frame, translate_matrix(0.24, 0.48, 0.456))

    door_panel = apply_material(
        extrude_rounded_panel(door_w, door_h, 0.024, radius=0.022, bevel=0.004, arc_pts=8),
        mats["service_door"],
    )
    door_uv = planar_uv(door_panel, door_w, door_h)
    apply_material(door_panel, mats["service_door"], uv=door_uv)
    add_scene_node(scene, "maintenance_door", door_panel, translate_matrix(0.24, 0.48, 0.462))

    # 6. Middle Sill / Glass Frame Bar (y = 0.975)
    sill_bar = apply_material(rounded_box(1.045, 0.06, 0.935, 0.012), mats["chrome"])
    add_scene_node(scene, "cabinet_middle_sill", sill_bar, translate_matrix(0, 0.975, 0))

    sill_plaque = apply_material(rounded_box(0.56, 0.044, 0.012, 0.004), mats["sill_badge"])
    sill_uv = planar_uv(sill_plaque, 0.56, 0.044)
    apply_material(sill_plaque, mats["sill_badge"], uv=sill_uv)
    add_scene_node(scene, "sill_brand_badge", sill_plaque, translate_matrix(0, 0.975, 0.466))

    # Flanking sill status LEDs
    for sx, mat_k in [(-0.39, "cyan_led"), (-0.34, "skin_accent"), (0.34, "skin_accent"), (0.39, "cyan_led")]:
        led_dot = apply_material(rounded_box(0.028, 0.022, 0.012, 0.004), mats[mat_k])
        add_scene_node(scene, f"sill_led_{sx:.2f}", led_dot, translate_matrix(sx, 0.975, 0.466))

    # 7. Interior Play Deck with REAL Prize Chute Cutout (y = 1.005)
    # Chute opening is at x in [-0.43, -0.09], z in [+0.06, +0.39]
    deck_right = apply_material(rounded_box(0.58, 0.025, 0.85, 0.006), mats["white_fascia"])
    add_scene_node(scene, "cabinet_deck_right", deck_right, translate_matrix(0.20, 1.005, 0.0))

    deck_back_left = apply_material(rounded_box(0.39, 0.025, 0.49, 0.006), mats["white_fascia"])
    add_scene_node(scene, "cabinet_deck_back_left", deck_back_left, translate_matrix(-0.285, 1.005, -0.18))

    deck_front_strip = apply_material(rounded_box(0.39, 0.025, 0.06, 0.004), mats["white_fascia"])
    add_scene_node(scene, "cabinet_deck_front_strip", deck_front_strip, translate_matrix(-0.285, 1.005, 0.405))

    # Transparent Acrylic Prize Chute Collar (prevents toys from passively spilling into chute)
    collar_back = apply_material(rounded_box(0.35, 0.115, 0.012, 0.003), mats["acrylic_clear"])
    add_scene_node(scene, "chute_collar_back", collar_back, translate_matrix(-0.26, 1.068, 0.06))
    collar_right = apply_material(rounded_box(0.012, 0.115, 0.34, 0.003), mats["acrylic_clear"])
    add_scene_node(scene, "chute_collar_right", collar_right, translate_matrix(-0.088, 1.068, 0.225))
    collar_left = apply_material(rounded_box(0.012, 0.115, 0.34, 0.003), mats["acrylic_clear"])
    add_scene_node(scene, "chute_collar_left", collar_left, translate_matrix(-0.432, 1.068, 0.225))
    collar_front = apply_material(rounded_box(0.35, 0.115, 0.012, 0.003), mats["acrylic_clear"])
    add_scene_node(scene, "chute_collar_front", collar_front, translate_matrix(-0.26, 1.068, 0.388))

    # Internal Angled Prize Chute Slide (leads from y=1.00, z=0.22 down to y=0.40, z=0.38)
    chute_slide = apply_material(rounded_box(0.32, 0.02, 0.62, 0.005), mats["dark_metal"])
    slide_tf = translate_matrix(-0.26, 0.68, 0.24) @ rotation_matrix(1.18, [1, 0, 0])
    add_scene_node(scene, "chute_slide_ramp", chute_slide, slide_tf)

    # 8. Upper Showcase Corner Aluminum Extrusions + Brackets (y = 1.005 .. 2.00)
    for cx in [-0.495, 0.495]:
        for cz in [-0.435, 0.435]:
            post = apply_material(rounded_box(0.048, 0.995, 0.048, 0.008), mats["chrome"])
            add_scene_node(scene, f"corner_post_{cx:.2f}_{cz:.2f}", post, translate_matrix(cx, 1.502, cz))
            # Corner gusset brackets & hex bolts top & bottom
            for by in [1.03, 1.97]:
                bracket = apply_material(rounded_box(0.056, 0.04, 0.056, 0.005), mats["chrome"])
                add_scene_node(scene, f"corner_bracket_{cx:.2f}_{cz:.2f}_{by:.2f}", bracket, translate_matrix(cx, by, cz))

    # Horizontal top aluminum beams
    for sx in [-0.495, 0.495]:
        top_side_bar = apply_material(rounded_box(0.048, 0.05, 0.90, 0.006), mats["chrome"])
        add_scene_node(scene, f"top_side_beam_{sx:.2f}", top_side_bar, translate_matrix(sx, 1.98, 0))
    top_front_bar = apply_material(rounded_box(1.03, 0.052, 0.052, 0.008), mats["chrome"])
    add_scene_node(scene, "top_front_beam", top_front_bar, translate_matrix(0, 1.98, 0.435))

    # 9. Rear Decorative Panel + Display Shelves (z = -0.43)
    rear_wall = apply_material(rounded_box(0.98, 1.00, 0.036, 0.008), mats["skin_shell"])
    add_scene_node(scene, "cabinet_back_panel", rear_wall, translate_matrix(0, 1.50, -0.435))

    # Rear white center accent stripe & 2 horizontal clear acrylic showcase racks (matching photos!)
    rear_stripe = apply_material(rounded_box(0.84, 0.88, 0.01, 0.006), mats["white_fascia"])
    add_scene_node(scene, "cabinet_back_accent", rear_stripe, translate_matrix(0, 1.48, -0.415))

    for idx, sy in enumerate([1.54, 1.75]):
        shelf = apply_material(rounded_box(0.86, 0.012, 0.14, 0.004), mats["acrylic_clear"])
        add_scene_node(scene, f"display_shelf_{idx}", shelf, translate_matrix(0, sy, -0.345))
        for bx in [-0.38, 0.0, 0.38]:
            peg = apply_material(rounded_box(0.022, 0.018, 0.13, 0.003), mats["chrome"])
            add_scene_node(scene, f"display_shelf_peg_{idx}_{bx:.2f}", peg, translate_matrix(bx, sy - 0.012, -0.35))

    # 10. Interior Upper Neon Sign Box ("POE CLAW WORLD", y = 1.88, z = +0.36)
    sign_box = apply_material(
        extrude_rounded_panel(0.84, 0.145, 0.042, radius=0.02, bevel=0.005, arc_pts=8),
        mats["dark_metal"],
    )
    add_scene_node(scene, "marquee_sign_housing", sign_box, translate_matrix(0, 1.885, 0.36))

    sign_face = apply_material(rounded_box(0.81, 0.128, 0.008, 0.004), mats["marquee_sign"])
    sign_uv = planar_uv(sign_face, 0.81, 0.128)
    apply_material(sign_face, mats["marquee_sign"], uv=sign_uv)
    add_scene_node(scene, "marquee_neon_sign", sign_face, translate_matrix(0, 1.885, 0.382))

    # 11. Interior Ceiling & White LED Strips (y = 1.99)
    ceiling = apply_material(rounded_box(0.96, 0.025, 0.85, 0.006), mats["white_fascia"])
    add_scene_node(scene, "cabinet_ceiling", ceiling, translate_matrix(0, 1.995, 0))

    for lx in [-0.41, 0.41]:
        led_strip = apply_material(rounded_box(0.026, 0.014, 0.78, 0.004), mats["white_led"])
        add_scene_node(scene, f"ceiling_led_side_{lx:.2f}", led_strip, translate_matrix(lx, 1.978, 0))
    led_front = apply_material(rounded_box(0.82, 0.014, 0.026, 0.004), mats["white_led"])
    add_scene_node(scene, "ceiling_led_front", led_front, translate_matrix(0, 1.978, 0.39))

    # Vertical interior corner LED tubes (left & right front posts)
    for lx in [-0.462, 0.462]:
        v_led = apply_material(rounded_box(0.014, 0.94, 0.014, 0.004), mats["white_led"])
        add_scene_node(scene, f"vertical_led_{lx:.2f}", v_led, translate_matrix(lx, 1.50, 0.415))

    # 12. Upper Marquee Canopy (y = 2.00 .. 2.13)
    canopy = apply_material(rounded_box(1.05, 0.125, 0.94, 0.022), mats["skin_shell"])
    add_scene_node(scene, "marquee_top_canopy", canopy, translate_matrix(0, 2.065, 0))

    # Brushed chrome wraparound canopy accent bands
    for cy in [2.035, 2.098]:
        band = apply_material(rounded_box(1.06, 0.014, 0.95, 0.005), mats["chrome"])
        add_scene_node(scene, f"canopy_chrome_band_{cy:.3f}", band, translate_matrix(0, cy, 0))

    # Canopy front backlit nameplate
    canopy_badge = apply_material(rounded_box(0.42, 0.042, 0.012, 0.004), mats["sill_badge"])
    apply_material(canopy_badge, mats["sill_badge"], uv=planar_uv(canopy_badge, 0.42, 0.042))
    add_scene_node(scene, "canopy_badge", canopy_badge, translate_matrix(-0.22, 2.066, 0.470))

    # 13. Top 3D Illuminated Mascot Head + Extruded "POE-CLAW" Letters (y = 2.13 .. 2.46)
    # Left: Sculpted 3D Astronaut Bear Mascot (inspired by GIR-BEAR photo!)
    mascot_pos = translate_matrix(-0.27, 2.29, 0.34)
    helmet_rim = apply_material(
        extrude_rounded_panel(0.28, 0.25, 0.045, radius=0.11, bevel=0.008, arc_pts=14),
        mats["white_fascia"],
    )
    add_scene_node(scene, "mascot_helmet_rim", helmet_rim, mascot_pos)

    helmet_glow = apply_material(
        extrude_rounded_panel(0.30, 0.27, 0.022, radius=0.12, bevel=0.005, arc_pts=14),
        mats["yellow_led"],
    )
    add_scene_node(scene, "mascot_helmet_glow", helmet_glow, translate_matrix(-0.27, 2.29, 0.325))

    # Bear ears & headphone pods
    for side in [-1, 1]:
        ear = apply_material(
            extrude_rounded_panel(0.085, 0.085, 0.036, radius=0.04, bevel=0.006, arc_pts=10),
            mats["white_fascia"],
        )
        add_scene_node(scene, f"mascot_ear_{side}", ear, translate_matrix(-0.27 + side * 0.095, 2.41, 0.34))

        pod_ear = apply_material(rounded_box(0.045, 0.11, 0.055, 0.015), mats["dark_metal"])
        add_scene_node(scene, f"mascot_headphone_{side}", pod_ear, translate_matrix(-0.27 + side * 0.155, 2.29, 0.34))

    # Bear face medallion with custom painted face UV
    face_disc = apply_material(
        extrude_rounded_panel(0.21, 0.19, 0.022, radius=0.09, bevel=0.006, arc_pts=14),
        mats["mascot_face"],
    )
    face_uv = planar_uv(face_disc, 0.21, 0.19)
    apply_material(face_disc, mats["mascot_face"], uv=face_uv)
    add_scene_node(scene, "mascot_face_disc", face_disc, translate_matrix(-0.27, 2.285, 0.362))

    # Right: Extruded 3D "POE-CLAW" glowing channel letters!
    letter_mats = [mats["cyan_led"], mats["yellow_led"], mats["skin_accent"], mats["white_led"]]
    letters = make_3d_text_letters("POE-CLAW", total_w=0.60, height=0.145, depth=0.042, mat_front=letter_mats, mat_side=mats["dark_metal"])
    sign_base = translate_matrix(0.18, 2.22, 0.34)
    for lname, lmesh, ltf in letters:
        add_scene_node(scene, lname, lmesh, sign_base @ ltf)

    # Support plinth bar beneath the top letters
    sign_plinth = apply_material(rounded_box(0.62, 0.025, 0.055, 0.006), mats["dark_metal"])
    add_scene_node(scene, "top_sign_plinth", sign_plinth, translate_matrix(0.18, 2.138, 0.34))

    def _roof_group(node_name: str) -> str:
        roof_prefixes = (
            "marquee_top_canopy",
            "canopy_",
            "cabinet_ceiling",
            "ceiling_led_",
            "top_front_beam",
            "top_side_beam_",
            "mascot_",
            "sign_letter_",
            "top_sign_plinth",
        )
        return "roof_batch" if node_name.startswith(roof_prefixes) else "batch"

    compact = compact_scene_by_material(scene, group_prefix_fn=_roof_group)
    export_glb(compact, "models/machines/machine-body.glb")


def build_glass_cabinet(mats: dict):
    """Build glass-cabinet.glb with beveled transparent glass panes, hinges, and lock."""
    scene = trimesh.Scene()
    front_glass = apply_material(rounded_box(0.955, 0.945, 0.008, 0.002), mats["glass"])
    add_scene_node(scene, "front_glass", front_glass, translate_matrix(0, 1.50, 0.442))

    left_glass = apply_material(rounded_box(0.008, 0.945, 0.84, 0.002), mats["glass"])
    add_scene_node(scene, "left_glass", left_glass, translate_matrix(-0.492, 1.50, 0))

    right_glass = apply_material(rounded_box(0.008, 0.945, 0.84, 0.002), mats["glass"])
    add_scene_node(scene, "right_glass", right_glass, translate_matrix(0.492, 1.50, 0))

    # Front glass door hinges (left side) & cam lock (right side, matching photos!)
    for idx, hy in enumerate([1.15, 1.85]):
        hinge = apply_material(rounded_box(0.028, 0.042, 0.018, 0.004), mats["chrome"])
        add_scene_node(scene, f"glass_hinge_{idx}", hinge, translate_matrix(-0.47, hy, 0.448))

    lock_plate = apply_material(rounded_box(0.036, 0.052, 0.018, 0.005), mats["chrome"])
    add_scene_node(scene, "glass_door_lock_plate", lock_plate, translate_matrix(0.455, 1.48, 0.448))
    lock_cyl = apply_material(lathe_profile([(0.001, -0.01), (0.011, -0.01), (0.011, 0.01), (0.001, 0.01)], 18), mats["chrome"])
    add_scene_node(scene, "glass_door_lock", lock_cyl, translate_matrix(0.455, 1.48, 0.458) @ rotation_matrix(math.pi * 0.5, [1, 0, 0]))

    export_glb(compact_scene_by_material(scene), "models/machines/glass-cabinet.glb")


def build_prize_door(mats: dict):
    """Build prize-door.glb centered at (-0.26, 0.42, 0.46) with animated prize_flap node."""
    scene = trimesh.Scene()
    cx, cy, cz = -0.26, 0.42, 0.46

    # Outer glowing neon halo ring
    tor_outer = trimesh.creation.torus(major_radius=0.168, minor_radius=0.010, major_sections=48, minor_sections=12)
    apply_material(tor_outer, mats["skin_accent"])
    add_scene_node(scene, "prize_ring_neon", tor_outer, translate_matrix(cx, cy, cz + 0.014))

    # Brushed chrome circular bezel ring
    tor_chrome = trimesh.creation.torus(major_radius=0.150, minor_radius=0.016, major_sections=48, minor_sections=14)
    apply_material(tor_chrome, mats["chrome"])
    add_scene_node(scene, "prize_ring_outer", tor_chrome, translate_matrix(cx, cy, cz + 0.010))

    # Inner dark circular tunnel collar
    tunnel_prof = [
        (0.125, -0.10), (0.145, -0.10), (0.145, 0.01), (0.125, 0.01), (0.125, -0.10)
    ]
    tunnel = apply_material(lathe_profile(tunnel_prof, 36), mats["dark_metal"])
    add_scene_node(scene, "prize_tunnel", tunnel, translate_matrix(cx, cy, cz) @ rotation_matrix(math.pi * 0.5, [1, 0, 0]))

    # Hinged circular acrylic PRIZE OUT flap (pivoted at top of opening so it swings inward!)
    hinge_tf = translate_matrix(cx, cy + 0.115, cz + 0.002)
    add_scene_node(scene, "prize_flap_pivot", trimesh.Trimesh(), hinge_tf)

    flap = apply_material(
        lathe_profile([(0.001, -0.004), (0.122, -0.004), (0.122, 0.004), (0.001, 0.004)], 36),
        mats["prize_flap"],
    )
    # Planar UVs on flap face (rotated +90 deg X so local +Z maps down to -Y in world)
    fv = flap.vertices
    f_uv = np.column_stack([fv[:, 0] / 0.244 + 0.5, 1.0 - (fv[:, 2] / 0.244 + 0.5)]).astype(np.float32)
    apply_material(flap, mats["prize_flap"], uv=f_uv)
    flap_local = translate_matrix(0, -0.115, 0) @ rotation_matrix(math.pi * 0.5, [1, 0, 0])
    add_scene_node(scene, "prize_flap", flap, flap_local, parent_node="prize_flap_pivot")

    export_glb(scene, "models/machines/prize-door.glb")


def build_controllers(mats: dict):
    """Build joystick.glb, grab-button.glb, and coin-acceptor.glb."""
    # 1. Joystick (at control pod left: x=-0.39, y=0.945, z=0.55)
    j_scene = trimesh.Scene()
    jx, jy, jz = -0.39, 0.946, 0.555
    add_scene_node(j_scene, "joystick_root", trimesh.Trimesh(), translate_matrix(jx, jy, jz))

    base_plate = apply_material(
        lathe_profile([(0.001, 0), (0.036, 0), (0.036, 0.005), (0.030, 0.008), (0.001, 0.008)], 28),
        mats["chrome"],
    )
    add_scene_node(j_scene, "joystick_base_plate", base_plate, parent_node="joystick_root")

    washer = apply_material(
        lathe_profile([(0.008, 0.008), (0.026, 0.008), (0.026, 0.011), (0.008, 0.011)], 24),
        mats["dark_metal"],
    )
    add_scene_node(j_scene, "joystick_dust_washer", washer, parent_node="joystick_root")

    # Pivot node for real-time tilt animation
    add_scene_node(j_scene, "joystick_pivot", trimesh.Trimesh(), translate_matrix(0, 0.010, 0), parent_node="joystick_root")

    shaft = apply_material(
        lathe_profile([(0.001, 0), (0.0055, 0), (0.0055, 0.052), (0.001, 0.052)], 18),
        mats["chrome"],
    )
    add_scene_node(j_scene, "joystick_shaft", shaft, parent_node="joystick_pivot")

    # Translucent faceted crystal ball top
    ball = trimesh.creation.icosphere(subdivisions=2, radius=0.024)
    apply_material(ball, mats["joystick_crystal"])
    add_scene_node(j_scene, "joystick_ball_top", ball, translate_matrix(0, 0.068, 0), parent_node="joystick_pivot")
    export_glb(j_scene, "models/controllers/joystick.glb")

    # 2. Grab Button (at control pod right: x=-0.08, y=0.946, z=0.555)
    b_scene = trimesh.Scene()
    bx, by, bz = -0.08, 0.946, 0.555
    add_scene_node(b_scene, "grab_button_root", trimesh.Trimesh(), translate_matrix(bx, by, bz))

    bezel = apply_material(
        lathe_profile([(0.032, 0), (0.044, 0), (0.044, 0.008), (0.036, 0.014), (0.030, 0.014), (0.030, 0)], 32),
        mats["chrome"],
    )
    add_scene_node(b_scene, "button_bezel", bezel, parent_node="grab_button_root")

    cap = apply_material(
        lathe_profile([(0.001, 0.022), (0.016, 0.021), (0.028, 0.016), (0.031, 0.006), (0.001, 0.006)], 32),
        mats["grab_dome"],
    )
    add_scene_node(b_scene, "button_cap", cap, parent_node="grab_button_root")
    export_glb(b_scene, "models/controllers/grab-button.glb")

    # 3. Coin & Bill Acceptor + Lock & Screws (mounted on maintenance door)
    c_scene = trimesh.Scene()
    # Bill acceptor (left upper of door)
    bill_box = apply_material(rounded_box(0.095, 0.115, 0.026, 0.006), mats["bill_acceptor"])
    apply_material(bill_box, mats["bill_acceptor"], uv=planar_uv(bill_box, 0.095, 0.115))
    add_scene_node(c_scene, "bill_acceptor", bill_box, translate_matrix(0.145, 0.66, 0.478))

    # Coin acceptor stainless plate (right upper of door)
    coin_plate = apply_material(rounded_box(0.088, 0.135, 0.020, 0.005), mats["chrome"])
    add_scene_node(c_scene, "coin_plate", coin_plate, translate_matrix(0.325, 0.66, 0.476))

    coin_slot = apply_material(rounded_box(0.012, 0.044, 0.016, 0.002), mats["dark_metal"])
    add_scene_node(c_scene, "coin_slot", coin_slot, translate_matrix(0.342, 0.688, 0.486))

    reject_btn = apply_material(rounded_box(0.024, 0.024, 0.016, 0.004), mats["skin_accent"])
    add_scene_node(c_scene, "coin_reject_button", reject_btn, translate_matrix(0.305, 0.682, 0.486))

    return_cup = apply_material(rounded_box(0.056, 0.044, 0.018, 0.004), mats["dark_metal"])
    add_scene_node(c_scene, "coin_return_flap", return_cup, translate_matrix(0.325, 0.622, 0.484))

    # Door Cam Lock & Perimeter Machine Screws
    cam_lock = apply_material(lathe_profile([(0.001, -0.01), (0.014, -0.01), (0.014, 0.012), (0.001, 0.012)], 20), mats["chrome"])
    add_scene_node(c_scene, "door_cam_lock", cam_lock, translate_matrix(0.405, 0.48, 0.478) @ rotation_matrix(math.pi * 0.5, [1, 0, 0]))

    screw_mesh = apply_material(lathe_profile([(0.001, -0.004), (0.006, -0.004), (0.006, 0.004), (0.001, 0.004)], 12), mats["chrome"])
    for idx, (sx, sy) in enumerate([(0.06, 0.80), (0.42, 0.80), (0.06, 0.16), (0.42, 0.16)]):
        add_scene_node(c_scene, f"door_screw_{idx}", screw_mesh.copy(), translate_matrix(sx, sy, 0.476) @ rotation_matrix(math.pi * 0.5, [1, 0, 0]))

    export_glb(compact_scene_by_material(c_scene, preserve_nodes={"coin_plate"}), "models/controllers/coin-acceptor.glb")


def build_claw_system(mats: dict):
    """Build rail-system.glb, motor-carriage.glb, and claw-assembly.glb with named moving nodes."""
    # 1. Rail System (y = 1.88)
    r_scene = trimesh.Scene()
    for sx in [-0.425, 0.425]:
        y_rail = apply_material(rounded_box(0.028, 0.028, 0.74, 0.004), mats["chrome"])
        add_scene_node(r_scene, f"y_rail_{sx:.2f}", y_rail, translate_matrix(sx, 1.88, -0.01))
        for ez in [-0.37, 0.35]:
            blk = apply_material(rounded_box(0.044, 0.044, 0.032, 0.005), mats["dark_metal"])
            add_scene_node(r_scene, f"rail_end_block_{sx:.2f}_{ez:.2f}", blk, translate_matrix(sx, 1.88, ez))

    # Moving X-Bridge Rail (parent node at (0, 1.88, 0), translated along Z in game loop!)
    add_scene_node(r_scene, "x_bridge_rail", trimesh.Trimesh(), translate_matrix(0, 1.88, 0))
    bridge_bar = apply_material(rounded_box(0.84, 0.026, 0.030, 0.004), mats["chrome"])
    add_scene_node(r_scene, "x_bridge_beam", bridge_bar, parent_node="x_bridge_rail")
    for ex in [-0.41, 0.41]:
        slider = apply_material(rounded_box(0.046, 0.044, 0.066, 0.005), mats["dark_metal"])
        add_scene_node(r_scene, f"x_bridge_slider_{ex:.2f}", slider, translate_matrix(ex, 0, 0), parent_node="x_bridge_rail")
    export_glb(r_scene, "models/claws/rail-system.glb")

    # 2. Motor Carriage (centered at (0, 1.86, 0) — moves along X and Z)
    m_scene = trimesh.Scene()
    add_scene_node(m_scene, "motor_carriage_root", trimesh.Trimesh(), translate_matrix(0, 1.86, 0))
    chassis = apply_material(rounded_box(0.115, 0.056, 0.095, 0.008), mats["chrome"])
    add_scene_node(m_scene, "carriage_chassis", chassis, parent_node="motor_carriage_root")
    motor = apply_material(rounded_box(0.052, 0.046, 0.052, 0.006), mats["dark_metal"])
    add_scene_node(m_scene, "stepper_motor", motor, translate_matrix(0.032, 0.042, 0), parent_node="motor_carriage_root")
    spool = apply_material(lathe_profile([(0.001, -0.018), (0.022, -0.018), (0.022, 0.018), (0.001, 0.018)], 20), mats["chrome"])
    add_scene_node(m_scene, "cable_drum", spool, translate_matrix(-0.02, 0.035, 0) @ rotation_matrix(math.pi * 0.5, [1, 0, 0]), parent_node="motor_carriage_root")
    down_led = apply_material(rounded_box(0.032, 0.008, 0.032, 0.003), mats["white_led"])
    add_scene_node(m_scene, "carriage_led", down_led, translate_matrix(0, -0.028, 0.025), parent_node="motor_carriage_root")
    export_glb(m_scene, "models/claws/motor-carriage.glb")

    # 3. Articulated 3-Finger Mechanical Claw Assembly
    # Origin (0,0,0) of claw_head is the top swivel collar; fingers extend down to ~y = -0.205
    c_scene = trimesh.Scene()
    # Unit cable mesh extending from y=0 to y=+1 (scale.y controls cable length!)
    cable_geo = apply_material(
        lathe_profile([(0.001, 0.0), (0.0042, 0.0), (0.0042, 1.0), (0.001, 1.0)], 12),
        mats["chrome"],
    )
    add_scene_node(c_scene, "claw_cable", cable_geo)

    add_scene_node(c_scene, "claw_head", trimesh.Trimesh())
    swivel = apply_material(
        lathe_profile([(0.001, 0.0), (0.012, 0.0), (0.016, -0.016), (0.028, -0.022), (0.031, -0.072), (0.022, -0.082), (0.001, -0.082)], 28),
        mats["chrome"],
    )
    add_scene_node(c_scene, "claw_hub", swivel, parent_node="claw_head")

    # Coiled actuator spring collar
    spring_collar = apply_material(
        lathe_profile([(0.018, -0.018), (0.034, -0.022), (0.034, -0.032), (0.018, -0.036)], 24),
        mats["dark_metal"],
    )
    add_scene_node(c_scene, "claw_spring_collar", spring_collar, parent_node="claw_head")

    # Three articulated curved metal fingers spaced 120 deg apart around Y
    finger_pts = np.array([
        [0.0, 0.0, 0.0],
        [0.032, -0.018, 0.0],
        [0.056, -0.055, 0.0],
        [0.058, -0.095, 0.0],
        [0.034, -0.128, 0.0],
        [0.012, -0.142, 0.0],
    ])
    finger_rads = np.array([0.0075, 0.0072, 0.0068, 0.0064, 0.0056, 0.0048])
    finger_tine = apply_material(swept_tube(finger_pts, finger_rads, radial_segments=12), mats["chrome"])

    tip_pts = finger_pts[-2:]
    tip_sleeve = apply_material(swept_tube(tip_pts, np.array([0.0068, 0.0062]), radial_segments=12), mats["claw_grip_tip"])

    pin_mesh = apply_material(lathe_profile([(0.001, -0.011), (0.0055, -0.011), (0.0055, 0.011), (0.001, 0.011)], 12), mats["dark_metal"])

    for i in range(3):
        ang = i * (2.0 * math.pi / 3.0)
        mount_name = f"claw_finger_mount_{i}"
        mount_tf = rotation_matrix(ang, [0, 1, 0]) @ translate_matrix(0.028, -0.068, 0.0)
        add_scene_node(c_scene, mount_name, trimesh.Trimesh(), mount_tf, parent_node="claw_head")

        # Pivot node rotates around Z to open/close finger!
        pivot_name = f"claw_finger_{i}"
        add_scene_node(c_scene, pivot_name, trimesh.Trimesh(), parent_node=mount_name)
        add_scene_node(c_scene, f"claw_finger_tine_{i}", finger_tine.copy(), parent_node=pivot_name)
        add_scene_node(c_scene, f"claw_finger_tip_{i}", tip_sleeve.copy(), parent_node=pivot_name)
        add_scene_node(c_scene, f"claw_finger_pin_{i}", pin_mesh.copy(), rotation_matrix(math.pi * 0.5, [1, 0, 0]), parent_node=mount_name)

    export_glb(c_scene, "models/claws/claw-assembly.glb")


def build_arcade_environment(mats: dict):
    """
    Build realistic low-draw-call arcade venue GLB (arcade-environment.glb):
    - Porcelain tiled floor + walkway runner
    - Back architectural wall with wainscot & neon vertical pilasters
    - Arcade entrance archway & ceiling linear LED lighting troffers
    - 4 lightweight background companion claw cabinets (2 left, 2 right)
    All static geometry batched per material for low-end GPU performance!
    """
    scene = trimesh.Scene()

    # 1. Porcelain tiled arcade floor
    floor = trimesh.creation.box(extents=[14.0, 0.04, 12.0])
    fv = floor.vertices
    f_uv = np.column_stack([fv[:, 0] * 1.2 + 0.5, fv[:, 2] * 1.2 + 0.5]).astype(np.float32)
    apply_material(floor, mats["floor_tile"], uv=f_uv)
    add_scene_node(scene, "arcade_floor", floor, translate_matrix(0, -0.02, 0.5))

    # 2. Architectural walls & ceiling soffit
    wall_mat = make_pbr_material("arcade_wall", base_color=(214, 208, 204, 255), metallic=0.04, roughness=0.72)
    back_wall = apply_material(trimesh.creation.box(extents=[14.0, 4.2, 0.14]), wall_mat)
    add_scene_node(scene, "arcade_back_wall", back_wall, translate_matrix(0, 2.1, -1.05))

    ceiling_mat = make_pbr_material("arcade_ceiling", base_color=(36, 34, 46, 255), metallic=0.15, roughness=0.75)
    ceiling = apply_material(trimesh.creation.box(extents=[14.0, 0.08, 10.0]), ceiling_mat)
    add_scene_node(scene, "arcade_ceiling_deck", ceiling, translate_matrix(0, 4.15, 0.2))

    # Wainscoting trim + overhead entrance archway frame
    wainscot = apply_material(rounded_box(14.0, 0.05, 0.06, 0.008), mats["white_fascia"])
    add_scene_node(scene, "arcade_wall_trim", wainscot, translate_matrix(0, 1.05, -0.97))

    # Overhead linear LED ceiling troffers (warm white arcade lighting)
    for idx, cx in enumerate([-3.2, -1.1, 1.1, 3.2]):
        troffer = apply_material(rounded_box(0.14, 0.04, 3.2, 0.008), mats["white_led"])
        add_scene_node(scene, f"ceiling_troffer_{idx}", troffer, translate_matrix(cx, 4.08, 0.4))

    # Vertical neon wall accent pilasters & entrance sign
    for idx, px in enumerate([-4.2, -1.55, 1.55, 4.2]):
        pilaster = apply_material(rounded_box(0.06, 3.6, 0.06, 0.01), mats["dark_metal"])
        add_scene_node(scene, f"wall_pilaster_{idx}", pilaster, translate_matrix(px, 1.8, -0.96))
        neon_bar = apply_material(rounded_box(0.022, 3.3, 0.024, 0.006), mats["cyan_led"] if idx % 2 == 0 else mats["skin_accent"])
        add_scene_node(scene, f"wall_neon_{idx}", neon_bar, translate_matrix(px, 1.8, -0.92))

    # Overhead Arcade Signage Banner on back wall
    hall_sign = apply_material(rounded_box(2.4, 0.34, 0.05, 0.012), mats["marquee_sign"])
    apply_material(hall_sign, mats["marquee_sign"], uv=planar_uv(hall_sign, 2.4, 0.34))
    add_scene_node(scene, "arcade_hall_sign", hall_sign, translate_matrix(0, 3.25, -0.95))

    # 3. Lightweight detailed companion background claw cabinets (spaced outside side-camera orbit!)
    companion_colors = [
        ("bg_yellow", (242, 189, 36, 255), "yellow_led"),
        ("bg_blue", (47, 143, 232, 255), "cyan_led"),
        ("bg_purple", (142, 84, 233, 255), "skin_accent"),
        ("bg_pink", (232, 92, 152, 255), "skin_accent"),
    ]
    for idx, cx in enumerate([-3.25, -2.05, 2.05, 3.25]):
        ckey, rgba, led_k = companion_colors[idx % len(companion_colors)]
        cmat = make_pbr_material(ckey, base_color=rgba, metallic=0.08, roughness=0.35)
        # Lower base + side trim + dark recessed prize/coin accents
        c_base = apply_material(rounded_box(0.92, 0.92, 0.84, 0.02), mats["white_fascia"])
        add_scene_node(scene, f"bg_cab_base_{idx}", c_base, translate_matrix(cx, 0.46, -0.25))
        c_trim = apply_material(rounded_box(0.98, 0.94, 0.78, 0.02), cmat)
        add_scene_node(scene, f"bg_cab_trim_{idx}", c_trim, translate_matrix(cx, 0.47, -0.29))
        c_prize = apply_material(rounded_box(0.24, 0.24, 0.03, 0.08), mats["dark_metal"])
        add_scene_node(scene, f"bg_cab_prize_{idx}", c_prize, translate_matrix(cx - 0.22, 0.42, 0.17))
        c_door = apply_material(rounded_box(0.36, 0.62, 0.03, 0.02), mats[led_k])
        add_scene_node(scene, f"bg_cab_door_{idx}", c_door, translate_matrix(cx + 0.20, 0.46, 0.17))
        # Colored outer back & chrome corner posts
        c_back = apply_material(rounded_box(0.96, 2.06, 0.08, 0.02), cmat)
        add_scene_node(scene, f"bg_cab_back_{idx}", c_back, translate_matrix(cx, 1.03, -0.64))
        for px_off in [-0.46, 0.46]:
            c_post = apply_material(rounded_box(0.045, 1.0, 0.045, 0.008), mats["chrome"])
            add_scene_node(scene, f"bg_cab_post_{idx}_{px_off:.2f}", c_post, translate_matrix(cx + px_off, 1.46, 0.15))
        c_cap = apply_material(rounded_box(1.00, 0.13, 0.86, 0.02), cmat)
        add_scene_node(scene, f"bg_cab_cap_{idx}", c_cap, translate_matrix(cx, 2.03, -0.25))
        # Framed marquee sign
        c_marq = apply_material(rounded_box(0.80, 0.13, 0.03, 0.01), mats["marquee_sign"])
        apply_material(c_marq, mats["marquee_sign"], uv=planar_uv(c_marq, 0.80, 0.13))
        add_scene_node(scene, f"bg_cab_marq_{idx}", c_marq, translate_matrix(cx, 1.88, 0.14))
        c_glass = apply_material(rounded_box(0.88, 0.92, 0.72, 0.01), mats["glass"])
        add_scene_node(scene, f"bg_cab_glass_{idx}", c_glass, translate_matrix(cx, 1.46, -0.24))

    compact = compact_scene_by_material(scene)
    export_glb(compact, "environment/arcade-environment.glb")


def main():
    ensure_dirs()
    mats = make_materials()
    print("Building Phase 1 realistic machine GLBs...")
    build_machine_body(mats)
    build_glass_cabinet(mats)
    build_prize_door(mats)
    build_controllers(mats)
    build_claw_system(mats)
    build_arcade_environment(mats)
    print("All machine GLB assets generated successfully.")


if __name__ == "__main__":
    main()
