"""
Generate 22 distinct, sculpted, PBR-textured plush toy GLB models for POE Claw World 3D v0.6.0.
Each toy uses organic sculpted geometry (NO overlapping sphere clusters),
woven minky-fleece normal/roughness maps, and embroidered face/belly textures.
"""

import os
import json
import math
import numpy as np
import trimesh

from mesh_builder import (
    make_pbr_material,
    apply_material,
    build_organic_plush_shell,
    swept_tube,
    extrude_beveled_polygon,
    add_scene_node,
    translate_matrix,
    rotation_matrix,
    compact_scene_by_material,
)
from pbr_textures import generate_toy_texture

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOY_DIR = os.path.join(ROOT, "assets", "models", "toys")
LIC_DIR = os.path.join(ROOT, "assets", "licenses")


TOY_SPECS = [
    {"id": "teddy_bear", "name": "Honey Teddy Bear", "primary": (208, 152, 102), "secondary": (244, 224, 198), "accent": (162, 108, 68), "ear": "round", "tail": "pom", "snout": 0.015, "pattern": "solid", "rarity": "common", "mass": 0.18, "friction": 0.78, "softness": 0.65},
    {"id": "rabbit", "name": "Blossom Bunny", "primary": (246, 178, 202), "secondary": (254, 242, 246), "accent": (222, 130, 165), "ear": "bunny", "tail": "pom", "snout": 0.012, "pattern": "solid", "rarity": "common", "mass": 0.16, "friction": 0.74, "softness": 0.72},
    {"id": "panda", "name": "Bamboo Panda", "primary": (246, 246, 248), "secondary": (252, 252, 254), "accent": (36, 38, 44), "ear": "round_dark", "tail": "pom", "snout": 0.013, "pattern": "panda", "rarity": "uncommon", "mass": 0.21, "friction": 0.76, "softness": 0.62},
    {"id": "cat", "name": "Mochi Kitty", "primary": (202, 186, 232), "secondary": (248, 242, 254), "accent": (152, 132, 196), "ear": "pointed", "tail": "curled", "snout": 0.010, "pattern": "solid", "rarity": "common", "mass": 0.15, "friction": 0.72, "softness": 0.68},
    {"id": "dog", "name": "Caramel Puppy", "primary": (224, 174, 118), "secondary": (250, 234, 208), "accent": (176, 118, 68), "ear": "floppy", "tail": "curled", "snout": 0.022, "pattern": "solid", "rarity": "common", "mass": 0.19, "friction": 0.75, "softness": 0.64},
    {"id": "duck", "name": "Sunny Duckling", "primary": (250, 222, 98), "secondary": (254, 244, 184), "accent": (244, 146, 48), "ear": "tuft", "tail": "duck", "snout": 0.018, "beak": True, "pattern": "solid", "rarity": "common", "mass": 0.14, "friction": 0.70, "softness": 0.70},
    {"id": "penguin", "name": "Frost Penguin", "primary": (118, 168, 218), "secondary": (248, 250, 254), "accent": (246, 162, 54), "ear": "none", "tail": "stub", "snout": 0.012, "beak": True, "wings": "flippers", "pattern": "solid", "rarity": "uncommon", "mass": 0.20, "friction": 0.66, "softness": 0.58},
    {"id": "dinosaur", "name": "Emerald Dino", "primary": (124, 204, 152), "secondary": (224, 246, 218), "accent": (72, 156, 108), "ear": "spikes", "tail": "thick", "snout": 0.024, "pattern": "solid", "rarity": "rare", "mass": 0.24, "friction": 0.80, "softness": 0.55},
    {"id": "elephant", "name": "Sky Elephant", "primary": (152, 196, 232), "secondary": (232, 244, 254), "accent": (108, 156, 202), "ear": "fan", "tail": "curled", "trunk": True, "snout": 0.016, "pattern": "solid", "rarity": "uncommon", "mass": 0.23, "friction": 0.79, "softness": 0.60},
    {"id": "fox", "name": "Autumn Fox", "primary": (236, 128, 68), "secondary": (252, 242, 228), "accent": (164, 72, 36), "ear": "tall_pointed", "tail": "bushy", "snout": 0.024, "pattern": "fox", "rarity": "uncommon", "mass": 0.17, "friction": 0.74, "softness": 0.65},
    {"id": "lion", "name": "Golden Lion Cub", "primary": (240, 188, 92), "secondary": (252, 238, 198), "accent": (196, 118, 44), "ear": "round", "tail": "curled", "mane": True, "snout": 0.016, "pattern": "solid", "rarity": "rare", "mass": 0.22, "friction": 0.82, "softness": 0.62},
    {"id": "monkey", "name": "Cocoa Monkey", "primary": (166, 114, 78), "secondary": (244, 218, 186), "accent": (118, 76, 48), "ear": "wide_round", "tail": "long_curled", "snout": 0.016, "pattern": "solid", "rarity": "common", "mass": 0.17, "friction": 0.77, "softness": 0.66},
    {"id": "koala", "name": "Eucalyptus Koala", "primary": (168, 176, 188), "secondary": (242, 244, 248), "accent": (102, 108, 122), "ear": "fluffy_koala", "tail": "stub", "snout": 0.014, "pattern": "solid", "rarity": "uncommon", "mass": 0.19, "friction": 0.81, "softness": 0.68},
    {"id": "turtle", "name": "Coral Sea Turtle", "primary": (132, 212, 168), "secondary": (232, 248, 224), "accent": (68, 148, 114), "ear": "none", "tail": "stub", "shell": True, "snout": 0.014, "pattern": "solid", "rarity": "rare", "mass": 0.26, "friction": 0.73, "softness": 0.50},
    {"id": "unicorn", "name": "Starlight Unicorn", "primary": (250, 240, 252), "secondary": (255, 222, 242), "accent": (182, 138, 242), "ear": "pointed", "tail": "bushy", "horn": True, "wings": "angel", "snout": 0.020, "pattern": "unicorn", "rarity": "epic", "mass": 0.20, "friction": 0.75, "softness": 0.70},
    {"id": "frog", "name": "Ribbit Frog", "primary": (138, 216, 118), "secondary": (236, 250, 214), "accent": (84, 168, 72), "ear": "frog_eyes", "tail": "none", "snout": 0.012, "pattern": "solid", "rarity": "common", "mass": 0.16, "friction": 0.74, "softness": 0.68},
    {"id": "sheep", "name": "Cloud Lamb", "primary": (250, 246, 238), "secondary": (244, 224, 206), "accent": (214, 196, 182), "ear": "floppy", "tail": "pom", "wool": True, "snout": 0.014, "pattern": "solid", "rarity": "uncommon", "mass": 0.18, "friction": 0.85, "softness": 0.76},
    {"id": "tiger", "name": "Amber Tiger Cub", "primary": (242, 156, 68), "secondary": (252, 240, 214), "accent": (46, 38, 34), "ear": "round", "tail": "curled", "snout": 0.016, "pattern": "tiger", "rarity": "rare", "mass": 0.22, "friction": 0.79, "softness": 0.60},
    {"id": "hamster", "name": "Mochi Hamster", "primary": (246, 198, 148), "secondary": (254, 246, 234), "accent": (212, 152, 98), "ear": "tiny_round", "tail": "pom", "cheek": 0.016, "snout": 0.010, "pattern": "solid", "rarity": "common", "mass": 0.14, "friction": 0.76, "softness": 0.74},
    {"id": "dragon", "name": "Nebula Dragon", "primary": (138, 132, 232), "secondary": (222, 232, 254), "accent": (244, 114, 182), "ear": "twin_horns", "tail": "thick", "wings": "dragon", "snout": 0.022, "pattern": "solid", "rarity": "legendary", "mass": 0.25, "friction": 0.80, "softness": 0.56},
    {"id": "alpaca", "name": "Fluffy Alpaca", "primary": (252, 234, 218), "secondary": (255, 248, 240), "accent": (224, 178, 152), "ear": "tall_pointed", "tail": "pom", "wool": True, "snout": 0.015, "pattern": "solid", "rarity": "epic", "mass": 0.20, "friction": 0.84, "softness": 0.75},
    {"id": "shiba", "name": "Shiba Inu", "primary": (232, 162, 82), "secondary": (254, 246, 230), "accent": (176, 108, 48), "ear": "pointed", "tail": "donut", "snout": 0.020, "pattern": "fox", "rarity": "rare", "mass": 0.18, "friction": 0.76, "softness": 0.64},
]


def _uv_swatch(mesh: trimesh.Trimesh, mat, u_val: float, v_val: float) -> trimesh.Trimesh:
    uv = np.full((len(mesh.vertices), 2), [u_val, v_val], dtype=np.float32)
    return apply_material(mesh, mat, uv=uv)


def _make_plush_limb(pts: list[list[float]], rads: list[float], mat, u_swatch: float = 0.04, v_swatch: float = 0.96) -> trimesh.Trimesh:
    m = swept_tube(np.array(pts), np.array(rads), radial_segments=8)
    return _uv_swatch(m, mat, u_swatch, v_swatch)


def _make_sculpted_ear(kind: str, mat_body) -> list[tuple[str, trimesh.Trimesh, np.ndarray]]:
    """Return sculpted left/right ear or horn/spike appendages mapped to primary/accent UV swatches."""
    parts = []
    if kind in ("round", "round_dark", "tiny_round", "wide_round", "fluffy_koala"):
        s = 0.72 if kind == "tiny_round" else (1.28 if kind in ("wide_round", "fluffy_koala") else 1.0)
        theta = np.linspace(0, math.pi * 2, 14, endpoint=False)
        pts = np.column_stack([np.cos(theta) * 0.024 * s, np.sin(theta) * 0.022 * s])
        ear_m = extrude_beveled_polygon(pts, depth=0.014 * s, bevel=0.005 * s)
        u_sw = 0.96 if kind == "round_dark" else 0.04
        _uv_swatch(ear_m, mat_body, u_sw, 0.96)
        for side in [-1, 1]:
            tf = translate_matrix(side * 0.058 * (1.08 if s > 1.1 else 1.0), 0.215, 0.0) @ rotation_matrix(side * -0.42, [0, 0, 1]) @ rotation_matrix(side * 0.18, [0, 1, 0])
            parts.append((f"ear_{side}", ear_m.copy(), tf))
    elif kind in ("pointed", "tall_pointed"):
        h = 0.056 if kind == "tall_pointed" else 0.042
        pts = np.array([[-0.020, -0.008], [0.020, -0.008], [0.008, h * 0.65], [0.0, h], [-0.008, h * 0.65]])
        ear_m = extrude_beveled_polygon(pts, depth=0.013, bevel=0.004)
        _uv_swatch(ear_m, mat_body, 0.04, 0.96)
        for side in [-1, 1]:
            tf = translate_matrix(side * 0.046, 0.218, 0.006) @ rotation_matrix(side * -0.30, [0, 0, 1])
            parts.append((f"ear_{side}", ear_m.copy(), tf))
    elif kind == "bunny":
        for side in [-1, 1]:
            spine = [[0, 0, 0], [side * 0.012, 0.036, -0.004], [side * 0.022, 0.072, -0.010], [side * 0.024, 0.095, -0.002]]
            rads = [0.013, 0.017, 0.015, 0.009]
            ear_m = _make_plush_limb(spine, rads, mat_body, 0.04, 0.96)
            parts.append((f"ear_{side}", ear_m, translate_matrix(side * 0.036, 0.215, -0.004)))
    elif kind == "floppy":
        for side in [-1, 1]:
            spine = [[0, 0, 0], [side * 0.018, -0.016, 0.004], [side * 0.024, -0.046, 0.008], [side * 0.020, -0.068, 0.004]]
            rads = [0.012, 0.016, 0.018, 0.011]
            ear_m = _make_plush_limb(spine, rads, mat_body, 0.96, 0.96)
            parts.append((f"ear_{side}", ear_m, translate_matrix(side * 0.064, 0.195, 0.0)))
    elif kind == "fan":
        theta = np.linspace(0, math.pi * 2, 14, endpoint=False)
        pts = np.column_stack([np.cos(theta) * 0.042, np.sin(theta) * 0.048])
        ear_m = extrude_beveled_polygon(pts, depth=0.013, bevel=0.005)
        _uv_swatch(ear_m, mat_body, 0.04, 0.96)
        for side in [-1, 1]:
            tf = translate_matrix(side * 0.076, 0.175, -0.010) @ rotation_matrix(side * 0.35, [0, 1, 0])
            parts.append((f"ear_{side}", ear_m.copy(), tf))
    elif kind == "spikes":
        spike_pts = np.array([[-0.012, -0.008], [0.012, -0.008], [0.0, 0.024]])
        sp = _uv_swatch(extrude_beveled_polygon(spike_pts, depth=0.010, bevel=0.003), mat_body, 0.96, 0.96)
        for idx, (sy, sz, rot) in enumerate([(0.228, -0.015, 0.25), (0.195, -0.056, 0.85), (0.135, -0.062, 1.35), (0.082, -0.060, 1.48)]):
            tf = translate_matrix(0, sy, sz) @ rotation_matrix(rot, [1, 0, 0]) @ rotation_matrix(math.pi * 0.5, [0, 1, 0])
            parts.append((f"spike_{idx}", sp.copy(), tf))
    elif kind == "twin_horns":
        for side in [-1, 1]:
            spine = [[0, 0, 0], [side * 0.008, 0.022, -0.004], [side * 0.014, 0.044, -0.012]]
            horn = _make_plush_limb(spine, [0.012, 0.008, 0.003], mat_body, 0.96, 0.96)
            parts.append((f"horn_{side}", horn, translate_matrix(side * 0.036, 0.220, 0.004)))
    elif kind == "frog_eyes":
        for side in [-1, 1]:
            bump = _uv_swatch(trimesh.creation.icosphere(subdivisions=1, radius=0.020), mat_body, 0.04, 0.96)
            parts.append((f"eye_dome_{side}", bump, translate_matrix(side * 0.038, 0.222, 0.022)))
    return parts


def build_toy_glb(spec: dict):
    tid = spec["id"]
    tex_name = f"{tid}.png"
    generate_toy_texture(
        tex_name,
        primary_rgb=spec["primary"],
        secondary_rgb=spec["secondary"],
        accent_rgb=spec["accent"],
        pattern=spec.get("pattern", "solid"),
    )

    mat_body = make_pbr_material(
        f"{tid}_plush",
        base_color=(255, 255, 255, 255),
        metallic=0.0,
        roughness=0.92,
        albedo_tex=f"toys/{tex_name}",
        normal_tex="plush_fabric_normal.png",
        roughness_tex="plush_fabric_roughness.png",
    )

    scene = trimesh.Scene()
    shell, shell_uv = build_organic_plush_shell(
        snout_len=spec.get("snout", 0.015),
        cheek_puff=spec.get("cheek", 0.008),
    )
    apply_material(shell, mat_body, uv=shell_uv)
    add_scene_node(scene, f"{tid}_torso_head", shell)

    # Sculpted curved plush arms & sitting legs mapped to primary swatch -> 1 single draw call per toy!
    for side in [-1, 1]:
        arm_spine = [
            [side * 0.044, 0.105, 0.004],
            [side * 0.068, 0.086, 0.016],
            [side * 0.072, 0.060, 0.026],
        ]
        arm = _make_plush_limb(arm_spine, [0.019, 0.018, 0.014], mat_body, 0.04, 0.96)
        add_scene_node(scene, f"{tid}_arm_{side}", arm)

        leg_spine = [
            [side * 0.034, 0.028, 0.016],
            [side * 0.040, 0.022, 0.044],
            [side * 0.042, 0.024, 0.066],
        ]
        leg = _make_plush_limb(leg_spine, [0.022, 0.021, 0.019], mat_body, 0.04, 0.96)
        add_scene_node(scene, f"{tid}_leg_{side}", leg)

    for pname, pmesh, ptf in _make_sculpted_ear(spec.get("ear", "round"), mat_body):
        add_scene_node(scene, f"{tid}_{pname}", pmesh, ptf)

    t_kind = spec.get("tail", "pom")
    if t_kind == "pom":
        tail = _uv_swatch(trimesh.creation.icosphere(subdivisions=1, radius=0.018), mat_body, 0.96, 0.96)
        add_scene_node(scene, f"{tid}_tail", tail, translate_matrix(0, 0.032, -0.062))
    elif t_kind in ("curled", "long_curled", "bushy", "thick", "donut"):
        scale = 1.45 if t_kind == "long_curled" else 1.0
        r0 = 0.019 if t_kind in ("bushy", "thick") else 0.012
        spine = [
            [0, 0.026, -0.052],
            [0, 0.038 * scale, -0.078 * scale],
            [0.008, 0.062 * scale, -0.088 * scale],
            [0.012, 0.082 * scale, -0.074 * scale],
        ]
        rads = [r0, r0 * 1.15, r0 * 0.95, r0 * 0.55]
        tail = _make_plush_limb(spine, rads, mat_body, 0.04 if t_kind == "bushy" else 0.96, 0.96)
        add_scene_node(scene, f"{tid}_tail", tail)

    if spec.get("beak"):
        beak_pts = np.array([[-0.018, -0.005], [0.018, -0.005], [0.012, 0.014], [-0.012, 0.014]])
        beak = _uv_swatch(extrude_beveled_polygon(beak_pts, depth=0.028, bevel=0.004), mat_body, 0.96, 0.96)
        add_scene_node(scene, f"{tid}_beak", beak, translate_matrix(0, 0.158, 0.074) @ rotation_matrix(math.pi * 0.5, [1, 0, 0]))
    if spec.get("trunk"):
        trunk = _make_plush_limb([[0, 0.162, 0.062], [0, 0.148, 0.086], [0, 0.132, 0.092], [0, 0.142, 0.098]], [0.015, 0.012, 0.010, 0.008], mat_body, 0.04, 0.96)
        add_scene_node(scene, f"{tid}_trunk", trunk)
    if spec.get("horn"):
        horn = _make_plush_limb([[0, 0.222, 0.032], [0, 0.246, 0.038], [0, 0.268, 0.044]], [0.011, 0.007, 0.002], mat_body, 0.96, 0.96)
        add_scene_node(scene, f"{tid}_horn", horn)
    if spec.get("shell"):
        shell_pts = np.array([[np.cos(a) * 0.056, np.sin(a) * 0.064] for a in np.linspace(0, math.pi * 2, 14, endpoint=False)])
        turtle_shell = _uv_swatch(extrude_beveled_polygon(shell_pts, depth=0.032, bevel=0.010), mat_body, 0.96, 0.96)
        add_scene_node(scene, f"{tid}_shell", turtle_shell, translate_matrix(0, 0.068, -0.052))
    if spec.get("mane"):
        mane = _uv_swatch(trimesh.creation.torus(major_radius=0.064, minor_radius=0.020, major_sections=16, minor_sections=8), mat_body, 0.96, 0.96)
        add_scene_node(scene, f"{tid}_mane", mane, translate_matrix(0, 0.172, 0.010))
    if spec.get("wings"):
        w_pts = np.array([[0, -0.02], [0.046, -0.01], [0.054, 0.026], [0.012, 0.022]])
        wing = _uv_swatch(extrude_beveled_polygon(w_pts, depth=0.010, bevel=0.003), mat_body, 0.96, 0.96)
        for side in [-1, 1]:
            tf = translate_matrix(side * 0.048, 0.088, -0.048) @ rotation_matrix(side * 0.45, [0, 1, 0])
            if side == -1:
                tf = tf @ rotation_matrix(math.pi, [0, 1, 0])
            add_scene_node(scene, f"{tid}_wing_{side}", wing.copy(), tf)

    os.makedirs(TOY_DIR, exist_ok=True)
    out_path = os.path.join(TOY_DIR, f"{tid}.glb")
    compact = compact_scene_by_material(scene)
    data = compact.export(file_type="glb")
    with open(out_path, "wb") as f:
        f.write(data)
    print(f"  -> Toy {tid}.glb ({len(data)/1024:.1f} KB)")


def write_asset_manifest():
    os.makedirs(LIC_DIR, exist_ok=True)
    manifest = {
        "project": "POE Claw World 3D",
        "version": "0.6.0",
        "license": "CC0-1.0 / Original Procedural & Synthesized Game Assets",
        "machine_models": [
            "models/machines/machine-body.glb",
            "models/machines/glass-cabinet.glb",
            "models/machines/prize-door.glb",
            "models/claws/rail-system.glb",
            "models/claws/motor-carriage.glb",
            "models/claws/claw-assembly.glb",
            "models/controllers/joystick.glb",
            "models/controllers/grab-button.glb",
            "models/controllers/coin-acceptor.glb",
            "environment/arcade-environment.glb",
        ],
        "toys": [
            {
                "id": t["id"],
                "name": t["name"],
                "model": f"models/toys/{t['id']}.glb",
                "rarity": t["rarity"],
                "mass_kg": t["mass"],
                "friction": t["friction"],
                "softness": t["softness"],
                "license": "Original Procedural Asset (CC0-1.0)",
            }
            for t in TOY_SPECS
        ],
    }
    with open(os.path.join(LIC_DIR, "ASSET_MANIFEST.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)


def main():
    print(f"Generating {len(TOY_SPECS)} realistic plush toy GLBs...")
    for spec in TOY_SPECS:
        build_toy_glb(spec)
    write_asset_manifest()
    print("All plush toy GLBs and asset manifest written.")


if __name__ == "__main__":
    main()
