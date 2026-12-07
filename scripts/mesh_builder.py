"""
Clean 3D geometry & PBR material builder for POE Claw World 3D v0.6.0.
Produces watertight, UV-mapped, beveled CAD meshes and sculpted organic plush meshes,
exporting multi-node GLB files with named nodes and full PBR textures.
"""

import os
import math
import numpy as np
import trimesh
from PIL import Image

TEX_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "textures")


def _load_img(rel_path: str) -> Image.Image | None:
    full = os.path.join(TEX_DIR, rel_path)
    if os.path.exists(full):
        return Image.open(full)
    return None


def make_pbr_material(
    name: str,
    base_color=(255, 255, 255, 255),
    metallic: float = 0.0,
    roughness: float = 0.5,
    albedo_tex: str | None = None,
    normal_tex: str | None = None,
    roughness_tex: str | None = None,
    emissive_factor=None,
    emissive_tex: str | None = None,
    alpha_mode: str = "OPAQUE",
    double_sided: bool = False,
) -> trimesh.visual.material.PBRMaterial:
    kwargs = {
        "name": name,
        "baseColorFactor": list(base_color),
        "metallicFactor": float(metallic),
        "roughnessFactor": float(roughness),
        "alphaMode": alpha_mode,
        "doubleSided": double_sided,
    }
    if albedo_tex:
        img = _load_img(albedo_tex)
        if img is not None:
            kwargs["baseColorTexture"] = img.convert("RGBA")
    if normal_tex:
        img = _load_img(normal_tex)
        if img is not None:
            kwargs["normalTexture"] = img.convert("RGB")
    if roughness_tex:
        img = _load_img(roughness_tex)
        if img is not None:
            # glTF metallicRoughnessTexture stores metallic in B and roughness in G
            r_arr = np.asarray(img.convert("L"), dtype=np.uint8)
            m_val = int(np.clip(metallic * 255, 0, 255))
            mr_rgb = np.stack([
                np.full_like(r_arr, 255),
                r_arr,
                np.full_like(r_arr, m_val),
            ], axis=-1)
            kwargs["metallicRoughnessTexture"] = Image.fromarray(mr_rgb, mode="RGB")
            # When metallicRoughnessTexture is present, glTF multiplies by factors
            kwargs["roughnessFactor"] = 1.0
            kwargs["metallicFactor"] = 1.0 if metallic > 0.05 else 0.0
    if emissive_factor is not None:
        kwargs["emissiveFactor"] = list(emissive_factor)
    if emissive_tex:
        img = _load_img(emissive_tex)
        if img is not None:
            kwargs["emissiveTexture"] = img.convert("RGB")
            if emissive_factor is None:
                kwargs["emissiveFactor"] = [1.0, 1.0, 1.0]
    return trimesh.visual.material.PBRMaterial(**kwargs)


def box_uvs(vertices: np.ndarray, normals: np.ndarray, scale: float = 2.0) -> np.ndarray:
    """Compute tri-planar box UVs so textures tile cleanly without distortion."""
    uv = np.zeros((len(vertices), 2), dtype=np.float32)
    an = np.abs(normals)
    for i in range(len(vertices)):
        x, y, z = vertices[i]
        nx, ny, nz = an[i]
        if nx >= ny and nx >= nz:
            uv[i] = [z * scale + 0.5, y * scale + 0.5]
        elif ny >= nx and ny >= nz:
            uv[i] = [x * scale + 0.5, z * scale + 0.5]
        else:
            uv[i] = [x * scale + 0.5, y * scale + 0.5]
    return uv


def apply_material(mesh: trimesh.Trimesh, material, uv: np.ndarray | None = None, uv_scale: float = 2.0) -> trimesh.Trimesh:
    mesh.fix_normals()
    if uv is None:
        uv = box_uvs(mesh.vertices, mesh.vertex_normals, scale=uv_scale)
    mesh.visual = trimesh.visual.TextureVisuals(uv=uv, material=material)
    return mesh


def rounded_box(w: float, h: float, d: float, radius: float = 0.015, segments: int = 4) -> trimesh.Trimesh:
    """Create a beveled/rounded-edge 3D box using Minkowski-like grid sphere-clamping."""
    rx = min(radius, w * 0.45)
    ry = min(radius, h * 0.45)
    rz = min(radius, d * 0.45)
    r = min(rx, ry, rz)
    if r <= 1e-5:
        return trimesh.creation.box(extents=[w, h, d])
    # Subdivide a box then project corner offsets onto rounded shell
    sub = max(2, segments)
    m = trimesh.creation.box(extents=[w, h, d])
    for _ in range(2):
        m = m.subdivide()
    v = m.vertices.copy()
    hx, hy, hz = w * 0.5 - r, h * 0.5 - r, d * 0.5 - r
    inner = np.column_stack([
        np.clip(v[:, 0], -hx, hx),
        np.clip(v[:, 1], -hy, hy),
        np.clip(v[:, 2], -hz, hz),
    ])
    delta = v - inner
    dist = np.linalg.norm(delta, axis=1, keepdims=True)
    mask = (dist[:, 0] > 1e-6)
    v[mask] = inner[mask] + (delta[mask] / dist[mask]) * r
    m.vertices = v
    m.merge_vertices()
    m.fix_normals()
    return m


def rounded_rect_points(w: float, d: float, radius: float, arc_pts: int = 8) -> np.ndarray:
    """Return 2D CCW polygon points for a rounded rectangle centered at origin."""
    r = min(radius, w * 0.49, d * 0.49)
    hw, hd = w * 0.5 - r, d * 0.5 - r
    pts = []
    corners = [(hw, hd, 0.0), (-hw, hd, math.pi * 0.5), (-hw, -hd, math.pi), (hw, -hd, math.pi * 1.5)]
    for cx, cz, a0 in corners:
        for i in range(arc_pts + 1):
            a = a0 + (math.pi * 0.5) * (i / arc_pts)
            pts.append([cx + r * math.cos(a), cz + r * math.sin(a)])
    return np.array(pts, dtype=np.float64)


def extrude_rounded_panel(w: float, h: float, d: float, radius: float = 0.02, bevel: float = 0.004, arc_pts: int = 8) -> trimesh.Trimesh:
    """
    Create an extruded rounded-rectangle panel in X-Y (thickness along Z) or X-Z.
    Here width=X, height=Y, thickness=Z, with rounded X-Y corners and beveled Z edges.
    """
    pts = rounded_rect_points(w, h, radius, arc_pts=arc_pts)
    return extrude_beveled_polygon(pts, depth=d, bevel=bevel)


def extrude_beveled_polygon(pts_2d: np.ndarray, depth: float, bevel: float = 0.004) -> trimesh.Trimesh:
    """Extrude a 2D polygon along Z with optional front/back chamfered bevel."""
    import mapbox_earcut
    n = len(pts_2d)
    b = min(bevel, depth * 0.3)
    rings = np.array([n], dtype=np.uint32)
    tri_idx = mapbox_earcut.triangulate_float64(pts_2d, rings).reshape(-1, 3)

    # Create 4 slices along Z: front face (-b inset), front outer, back outer, back face (-b inset)
    # Compute inward 2D normals for bevel inset
    prev_pts = np.roll(pts_2d, 1, axis=0)
    next_pts = np.roll(pts_2d, -1, axis=0)
    e1 = pts_2d - prev_pts
    e2 = next_pts - pts_2d
    n1 = np.column_stack([e1[:, 1], -e1[:, 0]])
    n2 = np.column_stack([e2[:, 1], -e2[:, 0]])
    n1 /= (np.linalg.norm(n1, axis=1, keepdims=True) + 1e-9)
    n2 /= (np.linalg.norm(n2, axis=1, keepdims=True) + 1e-9)
    inward = -(n1 + n2)
    inward /= (np.linalg.norm(inward, axis=1, keepdims=True) + 1e-9)

    hz = depth * 0.5
    p_front_in = np.column_stack([pts_2d + inward * b, np.full(n, hz)])
    p_front_out = np.column_stack([pts_2d, np.full(n, hz - b)])
    p_back_out = np.column_stack([pts_2d, np.full(n, -hz + b)])
    p_back_in = np.column_stack([pts_2d + inward * b, np.full(n, -hz)])

    if b <= 1e-5:
        verts = np.vstack([
            np.column_stack([pts_2d, np.full(n, hz)]),
            np.column_stack([pts_2d, np.full(n, -hz)]),
        ])
        faces = []
        for a, c, d_i in tri_idx:
            faces.append([a, c, d_i])
            faces.append([n + a, n + d_i, n + c])
        for i in range(n):
            j = (i + 1) % n
            faces.append([i, n + i, n + j])
            faces.append([i, n + j, j])
        mesh = trimesh.Trimesh(vertices=verts, faces=np.array(faces), process=False)
        mesh.fix_normals()
        return mesh

    verts = np.vstack([p_front_in, p_front_out, p_back_out, p_back_in])
    faces = []
    # Front cap (ring 0)
    for a, c, d_i in tri_idx:
        faces.append([a, c, d_i])
    # Back cap (ring 3)
    for a, c, d_i in tri_idx:
        faces.append([3 * n + a, 3 * n + d_i, 3 * n + c])
    # Side strips between rings 0->1, 1->2, 2->3
    for r in range(3):
        o0, o1 = r * n, (r + 1) * n
        for i in range(n):
            j = (i + 1) % n
            faces.append([o0 + i, o1 + i, o1 + j])
            faces.append([o0 + i, o1 + j, o0 + j])

    mesh = trimesh.Trimesh(vertices=verts, faces=np.array(faces), process=False)
    mesh.fix_normals()
    return mesh


def lathe_profile(profile_rz: list[tuple[float, float]], radial_segments: int = 32) -> trimesh.Trimesh:
    """
    Revolve a list of (radius, y) points around the Y axis to create a smooth lathe mesh with clean UVs.
    """
    pts = np.asarray(profile_rz, dtype=np.float64)
    m_pts = len(pts)
    verts = []
    uvs = []
    for j in range(radial_segments + 1):
        u = j / radial_segments
        ang = u * math.pi * 2.0
        ca, sa = math.cos(ang), math.sin(ang)
        for i, (r, y) in enumerate(pts):
            v = i / max(1, m_pts - 1)
            verts.append([r * ca, y, r * sa])
            uvs.append([u, v])
    faces = []
    stride = m_pts
    for j in range(radial_segments):
        for i in range(m_pts - 1):
            a = j * stride + i
            b = (j + 1) * stride + i
            c = (j + 1) * stride + (i + 1)
            d = j * stride + (i + 1)
            faces.append([a, b, c])
            faces.append([a, c, d])
    mesh = trimesh.Trimesh(vertices=np.array(verts), faces=np.array(faces), process=False)
    mesh.fix_normals()
    mesh.visual = trimesh.visual.TextureVisuals(uv=np.array(uvs, dtype=np.float32))
    return mesh


def swept_tube(
    points: np.ndarray,
    radii: np.ndarray | float,
    radial_segments: int = 14,
    cap_start: bool = True,
    cap_end: bool = True,
) -> trimesh.Trimesh:
    """Sweep a smooth variable-radius circular cross-section along a 3D spine using parallel transport frames."""
    pts = np.asarray(points, dtype=np.float64)
    n_pts = len(pts)
    if np.isscalar(radii):
        rads = np.full(n_pts, float(radii))
    else:
        rads = np.asarray(radii, dtype=np.float64)

    tangents = np.zeros_like(pts)
    tangents[0] = pts[1] - pts[0]
    tangents[-1] = pts[-1] - pts[-2]
    for i in range(1, n_pts - 1):
        tangents[i] = pts[i + 1] - pts[i - 1]
    tangents /= (np.linalg.norm(tangents, axis=1, keepdims=True) + 1e-9)

    # Initial normal perpendicular to tangent[0]
    ref = np.array([1.0, 0.0, 0.0]) if abs(tangents[0][0]) < 0.85 else np.array([0.0, 0.0, 1.0])
    n0 = np.cross(tangents[0], ref)
    n0 /= (np.linalg.norm(n0) + 1e-9)
    b0 = np.cross(tangents[0], n0)

    normals = [n0]
    binormals = [b0]
    for i in range(1, n_pts):
        # Parallel transport frame rotation
        axis = np.cross(tangents[i - 1], tangents[i])
        axis_len = np.linalg.norm(axis)
        if axis_len > 1e-7:
            axis /= axis_len
            dot = np.clip(np.dot(tangents[i - 1], tangents[i]), -1.0, 1.0)
            ang = math.acos(dot)
            ca, sa = math.cos(ang), math.sin(ang)
            n_prev = normals[-1]
            n_new = n_prev * ca + np.cross(axis, n_prev) * sa + axis * np.dot(axis, n_prev) * (1.0 - ca)
        else:
            n_new = normals[-1]
        n_new -= tangents[i] * np.dot(n_new, tangents[i])
        n_new /= (np.linalg.norm(n_new) + 1e-9)
        b_new = np.cross(tangents[i], n_new)
        normals.append(n_new)
        binormals.append(b_new)

    verts = []
    uvs = []
    for i in range(n_pts):
        v = i / max(1, n_pts - 1)
        for j in range(radial_segments + 1):
            u = j / radial_segments
            ang = u * math.pi * 2.0
            offset = rads[i] * (math.cos(ang) * normals[i] + math.sin(ang) * binormals[i])
            verts.append(pts[i] + offset)
            uvs.append([u, v])

    stride = radial_segments + 1
    faces = []
    for i in range(n_pts - 1):
        for j in range(radial_segments):
            a = i * stride + j
            b = (i + 1) * stride + j
            c = (i + 1) * stride + (j + 1)
            d = i * stride + (j + 1)
            faces.append([a, b, c])
            faces.append([a, c, d])

    if cap_start:
        c_idx = len(verts)
        verts.append(pts[0])
        uvs.append([0.5, 0.0])
        for j in range(radial_segments):
            faces.append([c_idx, j, j + 1])
    if cap_end:
        c_idx = len(verts)
        verts.append(pts[-1])
        uvs.append([0.5, 1.0])
        base = (n_pts - 1) * stride
        for j in range(radial_segments):
            faces.append([c_idx, base + j + 1, base + j])

    mesh = trimesh.Trimesh(vertices=np.array(verts), faces=np.array(faces), process=False)
    mesh.fix_normals()
    mesh.visual = trimesh.visual.TextureVisuals(uv=np.array(uvs, dtype=np.float32))
    return mesh


def build_organic_plush_shell(
    head_rx: float = 0.072,
    head_ry: float = 0.064,
    head_rz: float = 0.066,
    body_rx: float = 0.064,
    body_ry: float = 0.068,
    body_rz: float = 0.056,
    neck_pinch: float = 0.62,
    snout_len: float = 0.016,
    snout_width: float = 0.24,
    cheek_puff: float = 0.008,
    belly_puff: float = 0.012,
    u_seg: int = 20,
    v_seg: int = 18,
) -> tuple[trimesh.Trimesh, np.ndarray]:
    """
    Build a smooth, watertight, sculpted, unified Head+Torso plush shell with direct UV coordinates
    aligned to generate_toy_texture() (v in [0..0.5] head, v in [0.5..1.0] torso, front face at u=0.5).
    Uses a single C0-continuous profile curve so there is zero gap at the neck or poles.
    """
    verts = []
    uvs = []
    total_h = 0.228
    neck_v = 0.48

    # Precompute continuous radius & Y profile for each v slice
    for iv in range(v_seg + 1):
        v = iv / v_seg
        # Smooth continuous vertical position from crown (total_h) down to flat sitting bottom (0.0)
        if iv == 0:
            y = total_h
            rx = 0.0
            rz = 0.0
        elif iv == v_seg:
            y = 0.004
            rx = 0.0
            rz = 0.0
        elif v <= neck_v:
            # Head: v in (0 .. 0.48], smooth half-oval narrowing smoothly into neck radius
            t_h = v / neck_v  # 0 -> 1
            th = t_h * (math.pi * 0.80)
            sin_t = math.sin(th)
            # Ensure radius at t_h=1 matches neck_r exactly
            neck_rx = body_rx * neck_pinch
            neck_rz = body_rz * neck_pinch
            base_rx = head_rx * sin_t
            base_rz = head_rz * sin_t
            w_neck = t_h ** 3
            rx = base_rx * (1.0 - w_neck) + neck_rx * w_neck
            rz = base_rz * (1.0 - w_neck) + neck_rz * w_neck
            neck_y = 0.118
            y = neck_y + (total_h - neck_y) * math.cos(t_h * math.pi * 0.5)
        else:
            # Torso: v in (0.48 .. 1.0), starts at exact neck_y & neck_r, swells into pear belly, closes at bottom
            t_b = (v - neck_v) / (1.0 - neck_v)  # 0 -> 1
            neck_rx = body_rx * neck_pinch
            neck_rz = body_rz * neck_pinch
            # Smooth arch from neck_r -> plump belly -> 0 at bottom
            swell = math.sin(t_b * math.pi * 0.88 + 0.12 * math.pi) / math.sin(0.12 * math.pi)
            pear_rx = body_rx * math.sin(t_b * math.pi * 0.85 + 0.15 * math.pi) * (1.0 + 0.12 * math.sin(t_b * math.pi))
            pear_rz = body_rz * math.sin(t_b * math.pi * 0.85 + 0.15 * math.pi) * (1.0 + 0.10 * math.sin(t_b * math.pi))
            w_start = max(0.0, 1.0 - t_b * 4.5)
            w_end = max(0.0, (t_b - 0.82) / 0.18)
            rx = (neck_rx * w_start + pear_rx * (1.0 - w_start)) * (1.0 - w_end * w_end)
            rz = (neck_rz * w_start + pear_rz * (1.0 - w_start)) * (1.0 - w_end * w_end)
            neck_y = 0.118
            y = 0.004 + (neck_y - 0.004) * math.cos(t_b * math.pi * 0.5)

        for iu in range(u_seg + 1):
            u = iu / u_seg
            phi = (u - 0.5) * math.pi * 2.0
            sx = math.sin(phi)
            cz = math.cos(phi)

            x = rx * sx
            z = rz * cz

            if 0 < iv < v_seg:
                if v < 0.45 and cz > 0:
                    du = abs(u - 0.5) / snout_width
                    dv = abs(v - 0.30) / 0.11
                    snout_w = math.exp(-(du * du + dv * dv) * 1.4)
                    z += snout_len * snout_w

                    for uc in [0.37, 0.63]:
                        dcu = (u - uc) / 0.08
                        dcv = (v - 0.29) / 0.09
                        cw = math.exp(-(dcu * dcu + dcv * dcv) * 1.5)
                        x += math.copysign(cheek_puff * cw, u - 0.5)
                        z += cheek_puff * 0.55 * cw

                    for ue in [0.40, 0.60]:
                        deu = (u - ue) / 0.045
                        dev = (v - 0.22) / 0.045
                        ew = math.exp(-(deu * deu + dev * dev) * 1.8)
                        z -= 0.003 * ew

                if v > 0.52 and cz > 0:
                    du = (u - 0.5) / 0.22
                    dv = (v - 0.72) / 0.16
                    bw = math.exp(-(du * du + dv * dv) * 1.3)
                    z += belly_puff * bw

                back_seam = math.exp(-((min(u, 1.0 - u)) / 0.025) ** 2)
                neck_seam = math.exp(-((v - neck_v) / 0.025) ** 2)
                seam_indent = 1.0 - 0.02 * back_seam - 0.035 * neck_seam
                x *= seam_indent
                z *= seam_indent

            verts.append([x, y, z])
            uvs.append([u, 1.0 - v])

    stride = u_seg + 1
    faces = []
    for iv in range(v_seg):
        for iu in range(u_seg):
            a = iv * stride + iu
            b = (iv + 1) * stride + iu
            c = (iv + 1) * stride + (iu + 1)
            d = iv * stride + (iu + 1)
            faces.append([a, b, c])
            faces.append([a, c, d])

    mesh = trimesh.Trimesh(vertices=np.array(verts), faces=np.array(faces), process=False)
    mesh.fix_normals()
    uv_arr = np.array(uvs, dtype=np.float32)
    mesh.visual = trimesh.visual.TextureVisuals(uv=uv_arr)
    return mesh, uv_arr


def add_scene_node(scene: trimesh.Scene, name: str, mesh: trimesh.Trimesh, transform=None, parent_node: str | None = None):
    """Add a named geometry node to a trimesh Scene."""
    geom_name = f"{name}_geom"
    scene.add_geometry(mesh, node_name=name, geom_name=geom_name, transform=transform, parent_node_name=parent_node)


def translate_matrix(x: float, y: float, z: float) -> np.ndarray:
    m = np.eye(4)
    m[:3, 3] = [x, y, z]
    return m


def rotation_matrix(angle: float, axis: list[float], point=None) -> np.ndarray:
    return trimesh.transformations.rotation_matrix(angle, axis, point=point)


def compact_scene_by_material(
    scene: trimesh.Scene,
    preserve_nodes: set[str] | None = None,
    group_prefix_fn=None,
) -> trimesh.Scene:
    """
    Merge static meshes that share the exact same material (and optional group prefix)
    to slash WebGL draw calls, while preserving any named interactive/animated nodes intact.
    """
    preserve = preserve_nodes or set()
    out = trimesh.Scene()
    buckets: dict[str, list[trimesh.Trimesh]] = {}
    mat_lookup: dict[str, object] = {}

    for node_name in scene.graph.nodes_geometry:
        tf, geom_name = scene.graph[node_name]
        geom = scene.geometry[geom_name]
        if node_name in preserve:
            out.add_geometry(geom, node_name=node_name, geom_name=geom_name, transform=tf)
            continue
        m = geom.copy()
        m.apply_transform(tf)
        mat = getattr(m.visual, "material", None)
        mat_key = getattr(mat, "name", None) or f"mat_{id(mat)}"
        prefix = group_prefix_fn(node_name) if group_prefix_fn else "batch"
        bucket_key = f"{prefix}_{mat_key}"
        buckets.setdefault(bucket_key, []).append(m)
        mat_lookup[bucket_key] = mat

    for bucket_key, meshes in buckets.items():
        merged = trimesh.util.concatenate(meshes) if len(meshes) > 1 else meshes[0]
        if hasattr(merged.visual, "material"):
            merged.visual.material = mat_lookup[bucket_key]
        out.add_geometry(merged, node_name=bucket_key, geom_name=f"{bucket_key}_geom")

    return out
