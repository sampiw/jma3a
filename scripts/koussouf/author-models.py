"""
KOUSSOUF V2 — AAA 3D Character & Monster Sculpting Pipeline (Blender Python 5.1.2)

Authors 5 sculpted, skeletally rigged, PBR-textured, Draco-compressed .glb models
into public/koussouf/models/:
  1. tariq.glb    — Concept C "The Cursed Jinn-Blade" (~1.92m, 13 clips)
  2. stalker.glb  — Ramad Stalker Ash-Jinn Demon (~1.80m, 5 clips)
  3. sentinel.glb — Haris Al-Nhas Brass Colossus (~2.45m, 6 clips)
  4. weaver.glb   — Kahin Al-Zalam Eclipse Weaver (~2.05m, 5 clips)
  5. sultan.glb   — Sultan Al-Ghamam Sovereign Boss (~3.45m, 8 clips)

Usage:
  .\\build\\noura-blender\\Scripts\\python.exe scripts/koussouf/author-models.py
  .\\build\\noura-blender\\Scripts\\python.exe scripts/koussouf/author-models.py tariq sultan
"""

from __future__ import annotations

import json
import math
import os
import struct
import sys
import tempfile
import time
from math import atan2, cos, pi, sin, sqrt
from pathlib import Path
from typing import Callable, Dict, Iterable, List, Optional, Sequence, Tuple

import bpy
import numpy as np
from mathutils import Euler, Matrix, Quaternion, Vector

ROOT = Path(__file__).resolve().parents[2]
HUMAN_BLEND = next((ROOT / "build" / "human-base").glob("*/*.blend"))
NMOVES_DIR = ROOT / "build" / "n-moves"
OUT_DIR = ROOT / "public" / "koussouf" / "models"
OUT_DIR.mkdir(parents=True, exist_ok=True)


# =============================================================================
# 1. MATH & VECTOR HELPERS
# =============================================================================


def smooth(x: float, a: float, b: float) -> float:
    if abs(b - a) < 1e-9:
        return 1.0 if x >= b else 0.0
    f = min(max((x - a) / (b - a), 0.0), 1.0)
    return f * f * (3.0 - 2.0 * f)


def blend(x: float, a_name: str, b_name: str, center: float, half_width: float) -> Dict[str, float]:
    u = smooth(x, center - half_width, center + half_width)
    return {a_name: 1.0 - u, b_name: u}


def clamp(v: float, lo: float, hi: float) -> float:
    return lo if v < lo else (hi if v > hi else v)


# =============================================================================
# 2. PROCEDURAL BDO-QUALITY PBR TEXTURE SYNTHESIZER (PURE NUMPY -> PACKED)
# =============================================================================


def _hash2(ix: np.ndarray, iy: np.ndarray, seed: int) -> np.ndarray:
    n = (ix.astype(np.int64) * 374761393 + iy.astype(np.int64) * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    n = n ^ (n >> 16)
    return (n.astype(np.float32)) / 4294967295.0


def value_noise_2d(u: np.ndarray, v: np.ndarray, freq: int, seed: int = 1) -> np.ndarray:
    x = u * freq
    y = v * freq
    ix = np.floor(x).astype(np.int64)
    iy = np.floor(y).astype(np.int64)
    fx = x - ix
    fy = y - iy
    sx = fx * fx * (3.0 - 2.0 * fx)
    sy = fy * fy * (3.0 - 2.0 * fy)
    ix0 = ix % freq
    iy0 = iy % freq
    ix1 = (ix0 + 1) % freq
    iy1 = (iy0 + 1) % freq
    n00 = _hash2(ix0, iy0, seed)
    n10 = _hash2(ix1, iy0, seed)
    n01 = _hash2(ix0, iy1, seed)
    n11 = _hash2(ix1, iy1, seed)
    nx0 = n00 * (1.0 - sx) + n10 * sx
    nx1 = n01 * (1.0 - sx) + n11 * sx
    return nx0 * (1.0 - sy) + nx1 * sy


def fbm_2d(u: np.ndarray, v: np.ndarray, base_freq: int = 6, octaves: int = 4, seed: int = 1) -> np.ndarray:
    total = np.zeros_like(u, dtype=np.float32)
    amp = 0.5
    norm = 0.0
    freq = base_freq
    for o in range(octaves):
        total += amp * value_noise_2d(u, v, freq, seed + o * 31)
        norm += amp
        amp *= 0.5
        freq *= 2
    return total / max(norm, 1e-6)


def voronoi_edges_2d(u: np.ndarray, v: np.ndarray, cells_x: int, cells_y: int, seed: int = 7) -> Tuple[np.ndarray, np.ndarray]:
    """Tileable 2D Voronoi returning (d1, edge_dist = d2 - d1)."""
    px = u * cells_x
    py = v * cells_y
    ix = np.floor(px).astype(np.int64)
    iy = np.floor(py).astype(np.int64)
    d1 = np.full_like(u, 10.0, dtype=np.float32)
    d2 = np.full_like(u, 10.0, dtype=np.float32)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            cx = (ix + dx) % cells_x
            cy = (iy + dy) % cells_y
            rx = _hash2(cx, cy, seed)
            ry = _hash2(cx, cy, seed + 97)
            fx = (ix + dx) + 0.15 + 0.70 * rx
            fy = (iy + dy) + 0.15 + 0.70 * ry
            dist = np.sqrt((px - fx) ** 2 + (py - fy) ** 2)
            closer = dist < d1
            d2 = np.where(closer, d1, np.minimum(d2, dist))
            d1 = np.where(closer, dist, d1)
    return d1, d2 - d1


def height_to_normal_rgb(h: np.ndarray, strength: float = 2.4) -> np.ndarray:
    """Convert tiled scalar heightfield [0,1] to tangent-space normal RGB [0,1]."""
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * strength
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * strength
    nx = -dx
    ny = -dy
    nz = np.ones_like(h, dtype=np.float32)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    rgb = np.stack([nx * inv * 0.5 + 0.5, ny * inv * 0.5 + 0.5, nz * inv * 0.5 + 0.5], axis=-1)
    return np.clip(rgb, 0.0, 1.0)


def make_packed_image(name: str, rgb: np.ndarray, is_data: bool = False) -> bpy.types.Image:
    """Create a Blender packed image from float32 (H, W, 3) array via PNG round-trip so glTF exports pixels reliably."""
    h, w = rgb.shape[:2]
    if rgb.shape[2] == 3:
        rgba = np.concatenate([rgb, np.ones((h, w, 1), dtype=np.float32)], axis=-1)
    else:
        rgba = rgb
    rgba = np.ascontiguousarray(np.clip(rgba, 0.0, 1.0), dtype=np.float32)
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=False, float_buffer=False)
    img.pixels.foreach_set(rgba.ravel())
    img.update()
    # Save to temp PNG & reload/pack so Blender 5.1 glTF exporter always serializes full pixel data!
    tmp_png = Path(tempfile.gettempdir()) / f"koussouf_tex_{name}.png"
    img.filepath_raw = str(tmp_png)
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)
    packed = bpy.data.images.load(str(tmp_png), check_existing=False)
    packed.name = name
    packed.colorspace_settings.name = "Non-Color" if is_data else "sRGB"
    packed.pack()
    tmp_png.unlink(missing_ok=True)
    return packed


def make_uv_grid(w: int, h: int) -> Tuple[np.ndarray, np.ndarray]:
    u = np.linspace(0.0, 1.0, w, endpoint=False, dtype=np.float32)
    v = np.linspace(0.0, 1.0, h, endpoint=False, dtype=np.float32)
    return np.meshgrid(u, v)


def build_pbr_material(
    name: str,
    albedo_rgb: Optional[np.ndarray] = None,
    base_color: Tuple[float, float, float] = (0.2, 0.2, 0.2),
    metallic: float = 0.0,
    roughness: float = 0.55,
    roughness_map: Optional[np.ndarray] = None,
    metallic_map: Optional[np.ndarray] = None,
    normal_height: Optional[np.ndarray] = None,
    normal_strength: float = 1.0,
    emissive_rgb: Optional[np.ndarray] = None,
    emissive_color: Optional[Tuple[float, float, float]] = None,
    emissive_strength: float = 0.0,
    double_sided: bool = True,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = not double_sided
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness

    if albedo_rgb is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = make_packed_image(f"{name}_albedo", albedo_rgb, is_data=False)
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])

    if roughness_map is not None:
        r3 = np.repeat(roughness_map[..., None], 3, axis=-1)
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = make_packed_image(f"{name}_rough", r3, is_data=True)
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Roughness"])

    if metallic_map is not None:
        m3 = np.repeat(metallic_map[..., None], 3, axis=-1)
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = make_packed_image(f"{name}_metal", m3, is_data=True)
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Metallic"])

    if normal_height is not None:
        nrgb = height_to_normal_rgb(normal_height, strength=2.6)
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = make_packed_image(f"{name}_normal", nrgb, is_data=True)
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = normal_strength
        nt.links.new(tex.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    if emissive_rgb is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = make_packed_image(f"{name}_emissive", emissive_rgb, is_data=False)
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emissive_strength
    elif emissive_color is not None and emissive_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = (*emissive_color, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emissive_strength

    return mat


# --- Signature Procedural Texture Kits ---


def create_cursed_arm_material(name: str = "Cursed_Obsidian_Arm") -> bpy.types.Material:
    """Concept C signature: charred volcanic obsidian arm with incandescent molten-gold magma cracks."""
    U, V = make_uv_grid(384, 384)
    # Domain warp for organic lightning-like fracture veins running along arm (V = length shoulder->hand)
    wx = fbm_2d(U, V, base_freq=5, octaves=4, seed=11) * 0.14
    wy = fbm_2d(U, V, base_freq=5, octaves=4, seed=23) * 0.10
    uw = (U + wx) % 1.0
    vw = (V + wy) % 1.0

    # Primary deep magma fissures (stretched along V) + secondary fine web cracks
    _, e1 = voronoi_edges_2d(uw, vw, cells_x=7, cells_y=12, seed=31)
    _, e2 = voronoi_edges_2d((uw + 0.37) % 1.0, (vw + 0.19) % 1.0, cells_x=14, cells_y=22, seed=47)
    rock = fbm_2d(U, V, base_freq=10, octaves=4, seed=59)

    # Intensity ramps up along forearm/hand (V from 0 shoulder -> 1 hand)
    arm_boost = 0.55 + 0.75 * np.clip((V - 0.08) / 0.85, 0.0, 1.0)

    crack_core = np.clip(1.0 - e1 / (0.042 * arm_boost), 0.0, 1.0) ** 1.6
    crack_sub = np.clip(1.0 - e2 / (0.032 * arm_boost), 0.0, 1.0) ** 2.2 * 0.72
    crack_halo = np.clip(1.0 - e1 / (0.125 * arm_boost), 0.0, 1.0) ** 2.0
    crack = np.clip(np.maximum(crack_core, crack_sub), 0.0, 1.0)

    # Albedo: glossy charred basalt-obsidian with glowing orange seam rim
    base_r = 0.075 + 0.060 * rock + 0.58 * crack_halo * 0.55
    base_g = 0.068 + 0.048 * rock + 0.18 * crack_halo * 0.50
    base_b = 0.088 + 0.056 * rock + 0.03 * crack_halo * 0.35
    albedo = np.stack([base_r, base_g, base_b], axis=-1)
    albedo = albedo * (1.0 - 0.85 * crack[..., None]) + np.array([1.0, 0.55, 0.12], dtype=np.float32) * (0.85 * crack[..., None])

    # HDR Emissive: blazing incandescent white-gold core -> molten orange -> ember crimson halo
    hot = crack ** 2.2
    em_r = np.clip(1.0 * crack + 0.78 * crack_halo, 0.0, 1.0)
    em_g = np.clip(0.88 * hot + 0.40 * crack + 0.16 * crack_halo, 0.0, 1.0)
    em_b = np.clip(0.42 * (hot ** 1.6) + 0.06 * crack, 0.0, 1.0)
    emissive = np.stack([em_r, em_g, em_b], axis=-1)

    # Roughness & embossed obsidian crack height
    rough = np.clip(0.24 + 0.20 * rock + 0.36 * crack_halo, 0.16, 0.85)
    height = np.clip(0.65 + 0.25 * rock - 0.65 * crack - 0.18 * crack_halo, 0.0, 1.0)

    return build_pbr_material(
        name,
        albedo_rgb=albedo,
        metallic=0.18,
        roughness_map=rough,
        normal_height=height,
        normal_strength=0.95,
        emissive_rgb=emissive,
        emissive_strength=4.6,
        double_sided=False,
    )


def create_moroccan_armor_material(
    name: str,
    base_dark: Tuple[float, float, float] = (0.20, 0.23, 0.30),
    gold_tint: Tuple[float, float, float] = (0.92, 0.72, 0.32),
    filigree_density: float = 1.0,
    brass_dominant: bool = False,
) -> bpy.types.Material:
    """BDO-grade hammered gunmetal/brass armor with engraved Moroccan 8-point star filigree."""
    U, V = make_uv_grid(384, 384)
    hammer = fbm_2d(U, V, base_freq=14, octaves=4, seed=71)
    fine = fbm_2d(U, V, base_freq=32, octaves=3, seed=83)

    # Moroccan interlocking octagram & diamond lattice filigree
    rep = int(round(6 * filigree_density))
    tu = (U * rep) % 1.0 - 0.5
    tv = (V * rep) % 1.0 - 0.5
    d_sq = np.maximum(np.abs(tu), np.abs(tv))
    # Rotated 45 deg square -> 8-point Moroccan star!
    ru = (tu + tv) * 0.7071
    rv = (tu - tv) * 0.7071
    d_rot = np.maximum(np.abs(ru), np.abs(rv))
    star_ring = np.exp(-((np.minimum(d_sq, d_rot) - 0.27) / 0.032) ** 2)
    star_inner = np.exp(-((np.maximum(d_sq, d_rot) - 0.15) / 0.026) ** 2)
    scroll = np.exp(-((np.abs(np.sin(U * rep * pi * 2.0) * np.sin(V * rep * pi * 2.0)) - 0.52) / 0.08) ** 2) * 0.55

    # Decorative riveted gold border trim along V edges
    border = (
        np.exp(-((V - 0.07) / 0.025) ** 2)
        + np.exp(-((V - 0.93) / 0.025) ** 2)
        + np.exp(-((V - 0.14) / 0.012) ** 2) * 0.7
        + np.exp(-((V - 0.86) / 0.012) ** 2) * 0.7
    )
    rivets = np.exp(-(((U * 24.0) % 1.0 - 0.5) ** 2 + ((V - 0.07) * 24.0) ** 2) / 0.025)
    rivets += np.exp(-(((U * 24.0) % 1.0 - 0.5) ** 2 + ((V - 0.93) * 24.0) ** 2) / 0.025)

    filigree = np.clip(np.maximum(np.maximum(star_ring, star_inner), np.maximum(scroll, border + rivets * 0.7)), 0.0, 1.0)
    filigree = np.clip((filigree - 0.22) * 1.45, 0.0, 1.0)

    bd = np.array(base_dark, dtype=np.float32)
    gt = np.array(gold_tint, dtype=np.float32)
    if brass_dominant:
        # Antique hammered brass plates with dark recessed obsidian filigree channels
        plate = gt * (0.72 + 0.36 * hammer[..., None] + 0.12 * fine[..., None])
        inlay = bd * (0.65 + 0.35 * fine[..., None])
        albedo = plate * (1.0 - 0.62 * filigree[..., None]) + inlay * (0.62 * filigree[..., None])
        rough = np.clip(0.24 + 0.18 * hammer + 0.22 * filigree, 0.16, 0.62)
        metal = np.clip(0.90 - 0.32 * filigree, 0.45, 0.96)
        height = np.clip(0.65 + 0.15 * hammer - 0.40 * filigree + 0.25 * rivets, 0.0, 1.0)
    else:
        # Glossy dark gunmetal armor inlaid with raised brushed gold Moroccan filigree
        plate = bd * (0.78 + 0.42 * hammer[..., None] + 0.14 * fine[..., None])
        gold = gt * (0.82 + 0.28 * fine[..., None])
        albedo = plate * (1.0 - filigree[..., None]) + gold * filigree[..., None]
        rough = np.clip(0.32 + 0.16 * hammer - 0.14 * filigree, 0.16, 0.56)
        metal = np.clip(0.76 + 0.18 * filigree, 0.65, 0.96)
        height = np.clip(0.40 + 0.15 * hammer + 0.48 * filigree + 0.22 * rivets, 0.0, 1.0)

    return build_pbr_material(
        name,
        albedo_rgb=np.clip(albedo, 0.0, 1.0),
        metallic_map=metal,
        roughness_map=rough,
        normal_height=height,
        normal_strength=0.85,
        double_sided=True,
    )


def create_leather_material(
    name: str = "Dark_Shadow_Leather",
    tint: Tuple[float, float, float] = (0.22, 0.175, 0.15),
) -> bpy.types.Material:
    """Grained dark buckled warrior leather with stitched seams and worn highlights."""
    U, V = make_uv_grid(256, 256)
    grain = fbm_2d(U, V, base_freq=24, octaves=4, seed=101)
    crease = fbm_2d(U, V, base_freq=6, octaves=3, seed=113)
    # Stitched panel seams
    seam_h = np.exp(-(((V * 4.0) % 1.0 - 0.5) / 0.014) ** 2)
    stitch = np.exp(-(((U * 36.0) % 1.0 - 0.5) / 0.18) ** 2) * (
        np.exp(-(((V * 4.0) % 1.0 - 0.45) / 0.012) ** 2)
        + np.exp(-(((V * 4.0) % 1.0 - 0.55) / 0.012) ** 2)
    )
    t = np.array(tint, dtype=np.float32)
    albedo = t * (0.72 + 0.48 * grain[..., None] + 0.22 * crease[..., None])
    albedo *= 1.0 - 0.45 * seam_h[..., None]
    albedo += np.array([0.16, 0.12, 0.08], dtype=np.float32) * (stitch[..., None] * 0.65)
    rough = np.clip(0.44 + 0.22 * grain - 0.08 * crease, 0.30, 0.74)
    height = np.clip(0.55 + 0.24 * grain - 0.42 * seam_h + 0.20 * stitch, 0.0, 1.0)
    return build_pbr_material(
        name,
        albedo_rgb=np.clip(albedo, 0.0, 1.0),
        metallic=0.06,
        roughness_map=rough,
        normal_height=height,
        normal_strength=0.65,
        double_sided=True,
    )


def create_ash_cloth_material(
    name: str = "Tattered_Ash_Cloth",
    tint: Tuple[float, float, float] = (0.19, 0.195, 0.235),
    ember_hem: bool = True,
) -> bpy.types.Material:
    """Weathered woven shadow-ash desert cloth with optional scorched ember hem glow."""
    U, V = make_uv_grid(256, 256)
    weave = 0.5 + 0.25 * np.sin(U * 96.0 * pi) * np.sin(V * 96.0 * pi)
    wear = fbm_2d(U, V, base_freq=8, octaves=4, seed=137)
    t = np.array(tint, dtype=np.float32)
    albedo = t * (0.68 + 0.44 * wear[..., None] + 0.16 * weave[..., None])
    rough = np.clip(0.72 + 0.18 * wear, 0.55, 0.95)
    height = np.clip(0.45 + 0.22 * weave + 0.25 * wear, 0.0, 1.0)

    emissive = None
    em_str = 0.0
    if ember_hem:
        # Scorched glowing ember sparks near the ragged lower hem (V near 0)
        hem = np.clip(1.0 - V / 0.24, 0.0, 1.0) ** 2.2
        sparks = np.clip((fbm_2d(U, V, base_freq=14, octaves=3, seed=149) - 0.46) * 3.4, 0.0, 1.0)
        glow = hem * sparks
        emissive = np.stack([glow * 1.0, glow * 0.36, glow * 0.04], axis=-1)
        em_str = 3.2
        albedo = albedo * (1.0 - 0.5 * hem[..., None]) + np.array([0.07, 0.04, 0.03], dtype=np.float32) * (0.5 * hem[..., None])

    return build_pbr_material(
        name,
        albedo_rgb=np.clip(albedo, 0.0, 1.0),
        metallic=0.04,
        roughness_map=rough,
        normal_height=height,
        normal_strength=0.45,
        emissive_rgb=emissive,
        emissive_strength=em_str,
        double_sided=True,
    )


def create_jinn_blade_material(
    name: str = "Jinn_Saber_Blade",
    glow_color: Tuple[float, float, float] = (1.0, 0.52, 0.09),
) -> bpy.types.Material:
    """Obsidian Damascus blade spine with blazing jagged magma veins & incandescent cutting edge."""
    U, V = make_uv_grid(384, 192)  # U = blade length (0 hilt -> 1 tip), V = spine (0) -> cutting edge (1)
    warp = fbm_2d(U, V, base_freq=8, octaves=4, seed=173) * 0.14
    _, e = voronoi_edges_2d((U + warp) % 1.0, (V + warp * 0.7) % 1.0, cells_x=12, cells_y=5, seed=181)
    damascus = 0.5 + 0.5 * np.sin((U * 10.0 + warp * 18.0) * pi * 2.0)

    # Blazing cutting edge along V > 0.72 + volcanic veins running down the fuller
    edge_glow = np.clip((V - 0.66) / 0.34, 0.0, 1.0) ** 1.7
    vein_glow = np.clip(1.0 - e / 0.075, 0.0, 1.0) ** 1.8 * np.clip((V - 0.18) / 0.65, 0.0, 1.0)
    tip_boost = 0.65 + 0.55 * np.clip((U - 0.25) / 0.75, 0.0, 1.0)
    glow = np.clip(np.maximum(edge_glow, vein_glow * 0.92) * tip_boost, 0.0, 1.0)

    steel = np.array([0.11, 0.125, 0.16], dtype=np.float32) * (0.78 + 0.38 * damascus[..., None])
    gc = np.array(glow_color, dtype=np.float32)
    hot = np.array([1.0, 0.95, 0.68], dtype=np.float32)
    albedo = steel * (1.0 - glow[..., None]) + gc * glow[..., None]
    emissive = gc * (glow[..., None] * 0.85) + hot * ((glow ** 2.6)[..., None] * 0.95)
    rough = np.clip(0.18 + 0.14 * damascus + 0.25 * glow, 0.12, 0.55)
    metal = np.clip(0.94 - 0.65 * glow, 0.20, 0.96)
    height = np.clip(0.55 + 0.18 * damascus - 0.35 * vein_glow, 0.0, 1.0)

    return build_pbr_material(
        name,
        albedo_rgb=np.clip(albedo, 0.0, 1.0),
        metallic_map=metal,
        roughness_map=rough,
        normal_height=height,
        normal_strength=0.65,
        emissive_rgb=np.clip(emissive, 0.0, 1.0),
        emissive_strength=4.8,
        double_sided=True,
    )


def create_indigo_brocade_material(name: str = "Royal_Indigo_Brocade") -> bpy.types.Material:
    """Deep midnight-indigo silk brocade embroidered with metallic Moroccan gold stars."""
    U, V = make_uv_grid(256, 256)
    silk = fbm_2d(U, V, base_freq=10, octaves=3, seed=211)
    rep = 8
    tu = (U * rep) % 1.0 - 0.5
    tv = (V * rep) % 1.0 - 0.5
    d1 = np.maximum(np.abs(tu), np.abs(tv))
    d2 = np.maximum(np.abs((tu + tv) * 0.7071), np.abs((tu - tv) * 0.7071))
    star = np.exp(-((np.minimum(d1, d2) - 0.24) / 0.030) ** 2)
    hem_gold = np.exp(-((V - 0.08) / 0.028) ** 2) + np.exp(-((V - 0.16) / 0.012) ** 2) * 0.85
    gold_mask = np.clip(np.maximum(star * 0.85, hem_gold), 0.0, 1.0)

    indigo = np.array([0.11, 0.15, 0.32], dtype=np.float32) * (0.76 + 0.42 * silk[..., None])
    gold = np.array([0.88, 0.68, 0.28], dtype=np.float32)
    albedo = indigo * (1.0 - gold_mask[..., None]) + gold * gold_mask[..., None]
    metal = np.clip(0.08 + 0.78 * gold_mask, 0.05, 0.88)
    rough = np.clip(0.58 - 0.32 * gold_mask + 0.12 * silk, 0.22, 0.76)
    height = np.clip(0.45 + 0.15 * silk + 0.40 * gold_mask, 0.0, 1.0)

    return build_pbr_material(
        name,
        albedo_rgb=np.clip(albedo, 0.0, 1.0),
        metallic_map=metal,
        roughness_map=rough,
        normal_height=height,
        normal_strength=0.55,
        double_sided=True,
    )


def create_skull_mask_material(name: str = "Obsidian_Skull_Mask") -> bpy.types.Material:
    """Weathered obsidian-bone ritual mask with engraved golden runes."""
    U, V = make_uv_grid(256, 256)
    bone = fbm_2d(U, V, base_freq=10, octaves=4, seed=241)
    _, cr = voronoi_edges_2d(U, V, cells_x=9, cells_y=9, seed=251)
    crack = np.clip(1.0 - cr / 0.045, 0.0, 1.0) ** 2.0
    # Forehead gold chevron runes
    rune = np.exp(-((np.abs(U - 0.5) * 3.0 + (V - 0.65) * 2.0 - 0.25) / 0.04) ** 2) * (V > 0.45) * (V < 0.88)
    rune += np.exp(-((np.abs(U - 0.5) - 0.025) / 0.018) ** 2) * (V > 0.52) * (V < 0.86)
    rune = np.clip(rune, 0.0, 1.0)

    albedo = np.array([0.24, 0.21, 0.19], dtype=np.float32) * (0.72 + 0.48 * bone[..., None])
    albedo *= 1.0 - 0.65 * crack[..., None]
    albedo = albedo * (1.0 - rune[..., None]) + np.array([0.92, 0.66, 0.24], dtype=np.float32) * rune[..., None]
    emissive = np.array([1.0, 0.52, 0.08], dtype=np.float32) * (rune[..., None] * 0.75 + crack[..., None] * 0.35)
    rough = np.clip(0.46 + 0.24 * bone - 0.22 * rune, 0.20, 0.78)
    metal = np.clip(0.15 + 0.72 * rune, 0.10, 0.88)
    height = np.clip(0.55 + 0.25 * bone - 0.45 * crack + 0.28 * rune, 0.0, 1.0)

    return build_pbr_material(
        name,
        albedo_rgb=np.clip(albedo, 0.0, 1.0),
        metallic_map=metal,
        roughness_map=rough,
        normal_height=height,
        normal_strength=0.75,
        emissive_rgb=np.clip(emissive, 0.0, 1.0),
        emissive_strength=2.2,
        double_sided=True,
    )


def create_solid_pbr(
    name: str,
    color: Tuple[float, float, float],
    metallic: float = 0.0,
    roughness: float = 0.5,
    emissive: Optional[Tuple[float, float, float]] = None,
    emissive_strength: float = 0.0,
    double_sided: bool = True,
) -> bpy.types.Material:
    return build_pbr_material(
        name,
        base_color=color,
        metallic=metallic,
        roughness=roughness,
        emissive_color=emissive,
        emissive_strength=emissive_strength,
        double_sided=double_sided,
    )


# =============================================================================
# 3. KINEMIQ ARMATURE & MOTION CLIP IMPORTER (REUSES PROVEN NOURA PATTERN)
# =============================================================================


def _read_glb(path: Path) -> Tuple[dict, bytes]:
    raw = path.read_bytes()
    json_len = struct.unpack_from("<I", raw, 12)[0]
    return json.loads(raw[20 : 20 + json_len]), raw[28 + json_len :]


def import_kinemiq_motion(
    clip_filename: str,
    pin_forward: bool = True,
    pin_lateral: bool = False,
) -> Tuple[bpy.types.Object, bpy.types.Action]:
    """Bind a KinemIQ motion GLB to KinemIQ_Mannequin.glb and import as a Blender Action."""
    m, data = _read_glb(NMOVES_DIR / "KinemIQ_Mannequin.glb")
    j, buf = _read_glb(NMOVES_DIR / "GLB" / f"{clip_filename}.glb")
    anim = j["animations"][0]

    for ch in anim["channels"]:
        dest = ch["target"]
        node_name = j["nodes"][dest["node"]]["name"]
        dest["node"] = next(i for i, o in enumerate(m["nodes"]) if o["name"] == node_name)
        if node_name == "pelvis" and dest["path"] == "translation":
            ac = j["accessors"][anim["samplers"][ch["sampler"]]["output"]]
            start = j["bufferViews"][ac["bufferView"]].get("byteOffset", 0) + ac.get("byteOffset", 0)
            buf = bytearray(buf)
            cnt = ac["count"]
            if pin_forward:
                for t in range(cnt):
                    struct.pack_into("<f", buf, start + 12 * t + 4, 0.043)
                ac["min"][1] = ac["max"][1] = 0.043
            if pin_lateral and cnt > 1:
                x0 = struct.unpack_from("<f", buf, start)[0]
                x1 = struct.unpack_from("<f", buf, start + 12 * (cnt - 1))[0]
                xs = []
                for t in range(cnt):
                    u = t / (cnt - 1)
                    xv = struct.unpack_from("<f", buf, start + 12 * t)[0] - (x0 + (x1 - x0) * u)
                    struct.pack_into("<f", buf, start + 12 * t, xv)
                    xs.append(xv)
                ac["min"][0] = float(min(xs))
                ac["max"][0] = float(max(xs))

    for s in anim["samplers"]:
        for k in ("input", "output"):
            s[k] += len(m["accessors"])
    for x in j["accessors"]:
        x["bufferView"] += len(m["bufferViews"])
    for x in j["bufferViews"]:
        x["byteOffset"] = x.get("byteOffset", 0) + len(data)
    data = bytes(data) + bytes(buf)
    m["buffers"][0]["byteLength"] = len(data)
    m["accessors"] += j["accessors"]
    m["bufferViews"] += j["bufferViews"]
    m["animations"] = [anim]

    jb = json.dumps(m).encode("utf-8")
    jb += b" " * (-len(jb) % 4)
    glb_bytes = (
        struct.pack("<4sIII4s", b"glTF", 2, 28 + len(data) + len(jb), len(jb), b"JSON")
        + jb
        + struct.pack("<I4s", len(data), b"BIN\x00")
        + data
    )

    tmp = Path(tempfile.gettempdir()) / f"koussouf_motion_{clip_filename}.glb"
    tmp.write_bytes(glb_bytes)
    scene = bpy.context.scene
    before = set(scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(tmp), bone_heuristic="BLENDER")
    tmp.unlink(missing_ok=True)
    added = set(scene.objects) - before
    rig = next(x for x in added if x.type == "ARMATURE")
    action = rig.animation_data.action
    for obj in added:
        if obj != rig:
            bpy.data.objects.remove(obj, do_unlink=True)
    rig.animation_data_clear()
    return rig, action


def load_rig_and_clips(
    rig_name: str,
    clip_specs: List[Tuple[str, str, bool]],
) -> Tuple[bpy.types.Object, Dict[str, bpy.types.Action]]:
    """Load KinemIQ rig + named base motion clips. clip_specs: [(clipName, glbStem, pinLateral)]."""
    first_name, first_file, first_lat = clip_specs[0]
    rig, first_action = import_kinemiq_motion(first_file, pin_forward=True, pin_lateral=first_lat)
    actions: Dict[str, bpy.types.Action] = {first_name: first_action}
    for name, fname, pin_lat in clip_specs[1:]:
        extra_rig, act = import_kinemiq_motion(fname, pin_forward=True, pin_lateral=pin_lat)
        actions[name] = act
        bpy.data.objects.remove(extra_rig, do_unlink=True)
    for pb in rig.pose.bones:
        pb.matrix_basis.identity()
    rig.name = rig_name
    return rig, actions


def add_custom_bone(
    rig: bpy.types.Object,
    name: str,
    head: Tuple[float, float, float],
    tail: Tuple[float, float, float],
    parent_name: str,
) -> None:
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    eb = rig.data.edit_bones.new(name)
    eb.head = head
    eb.tail = tail
    eb.parent = rig.data.edit_bones[parent_name]
    bpy.ops.object.mode_set(mode="OBJECT")


# =============================================================================
# 4. SKINNING, BASE BODY FITTING & SCULPTING PRIMITIVES
# =============================================================================


def arm_weights(x_abs: float, lr: str) -> Dict[str, float]:
    if x_abs < 0.35:
        return blend(x_abs, "clavicle" + lr, "upperarm" + lr, 0.190, 0.075)
    if x_abs < 0.59:
        return blend(x_abs, "upperarm" + lr, "lowerarm" + lr, 0.463, 0.062)
    return blend(x_abs, "lowerarm" + lr, "hand" + lr, 0.704, 0.045)


def torso_weights(z: float) -> Dict[str, float]:
    if z > 1.565:
        return {"Head": 1.0}
    if z > 1.505:
        return blend(z, "neck_01", "Head", 1.545, 0.032)
    if z > 1.390:
        return blend(z, "spine_03", "neck_01", 1.475, 0.055)
    if z > 1.225:
        return blend(z, "spine_02", "spine_03", 1.295, 0.082)
    if z > 1.100:
        return blend(z, "spine_01", "spine_02", 1.168, 0.072)
    return blend(z, "pelvis", "spine_01", 1.045, 0.085)


def leg_weights(z: float, lr: str) -> Dict[str, float]:
    if z > 0.74:
        return blend(z, "thigh" + lr, "pelvis", 0.955, 0.095)
    if z > 0.29:
        return blend(z, "calf" + lr, "thigh" + lr, 0.542, 0.078)
    return blend(z, "foot" + lr, "calf" + lr, 0.092, 0.054)


def skin_object(obj: bpy.types.Object, rig: bpy.types.Object, weights: List[Dict[str, float]], smooth_shade: bool = True) -> None:
    obj.parent = rig
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = rig
    # Group vertex assignments by bone for fast batch add
    by_bone: Dict[str, List[Tuple[int, float]]] = {}
    for i, ws in enumerate(weights):
        total = sum(w for w in ws.values() if w > 1e-4)
        if total <= 1e-6:
            by_bone.setdefault("pelvis", []).append((i, 1.0))
            continue
        inv = 1.0 / total
        for bname, w in ws.items():
            if w > 1e-4:
                by_bone.setdefault(bname, []).append((i, w * inv))
    for bname, items in by_bone.items():
        vg = obj.vertex_groups.get(bname) or obj.vertex_groups.new(name=bname)
        for vi, w in items:
            vg.add([vi], w, "REPLACE")
    if smooth_shade:
        for p in obj.data.polygons:
            p.use_smooth = True


def create_piece(
    rig: bpy.types.Object,
    name: str,
    verts: Sequence[Sequence[float]],
    faces: Sequence[Sequence[int]],
    material: bpy.types.Material,
    weights: List[Dict[str, float]],
    uvs: Optional[Sequence[Tuple[float, float]]] = None,
    smooth_shade: bool = True,
) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    mesh.materials.append(material)
    if uvs is not None:
        uv_layer = mesh.uv_layers.new(name="UVMap")
        for loop in mesh.loops:
            uv_layer.data[loop.index].uv = uvs[loop.vertex_index]
    skin_object(obj, rig, weights, smooth_shade=smooth_shade)
    return obj


def make_loft_shell(
    rig: bpy.types.Object,
    name: str,
    rows: List[Tuple[float, float, float, float]],  # (z, rx, ry, y_center)
    material: bpy.types.Material,
    weight_fn: Callable[[float, float, float], Dict[str, float]],
    arc: Tuple[float, float] = (-pi, pi),
    segs: int = 24,
    fold_amp: float = 0.0,
    fold_freq: float = 10.0,
    x_offset: float = 0.0,
    uv_scale: Tuple[float, float] = (1.0, 1.0),
    tatter_amp: float = 0.0,
    tatter_freq: float = 9.0,
    cap_top: bool = False,
    cap_bottom: bool = False,
    thickness: float = 0.0,
) -> bpy.types.Object:
    """Create a sculpted lofted shell (armor cuirass, boot, robe, veil, helm, cape)."""
    pts: List[Tuple[float, float, float]] = []
    uvs: List[Tuple[float, float]] = []
    faces: List[Tuple[int, ...]] = []
    ws: List[Dict[str, float]] = []
    closed = abs((arc[1] - arc[0]) - 2.0 * pi) < 1e-3

    for i, (z, rx, ry, yc) in enumerate(rows):
        t = i / max(len(rows) - 1, 1)
        for j in range(segs + 1):
            u = j / segs
            a = arc[0] + (arc[1] - arc[0]) * u
            q = 1.0 + fold_amp * (1.0 - t) * sin(fold_freq * a + t * 1.7)
            zz = z
            if tatter_amp > 0.0 and i == 0:
                # Jagged torn cloth hem teeth!
                tooth = 0.5 + 0.5 * sin(tatter_freq * a + 0.7 * sin(tatter_freq * 2.3 * a))
                zz = z - tatter_amp * (tooth ** 1.4)
            px = x_offset + rx * q * sin(a)
            py = yc - ry * q * cos(a)
            pts.append((px, py, zz))
            uvs.append((u * uv_scale[0], t * uv_scale[1]))
            ws.append(weight_fn(px, py, zz))
            if i > 0 and j > 0:
                k = len(pts) - 1
                faces.append((k - segs - 2, k - segs - 1, k, k - 1))

    if cap_bottom and closed and len(rows) >= 2:
        z0, _, _, y0 = rows[0]
        ci = len(pts)
        pts.append((x_offset, y0, z0))
        uvs.append((0.5, 0.0))
        ws.append(weight_fn(x_offset, y0, z0))
        for j in range(segs):
            faces.append((ci, j + 1, j))

    if cap_top and closed and len(rows) >= 2:
        zt, _, _, yt = rows[-1]
        base = (len(rows) - 1) * (segs + 1)
        ci = len(pts)
        pts.append((x_offset, yt, zt))
        uvs.append((0.5, 1.0))
        ws.append(weight_fn(x_offset, yt, zt))
        for j in range(segs):
            faces.append((ci, base + j, base + j + 1))

    obj = create_piece(rig, name, pts, faces, material, ws, uvs)
    if thickness > 0.0:
        sol = obj.modifiers.new("Solidify", "SOLIDIFY")
        sol.thickness = thickness
        sol.offset = 1.0
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_move_to_index(modifier="Solidify", index=0)
        bpy.ops.object.modifier_apply(modifier="Solidify")
    return obj


def make_arm_sleeve_shell(
    rig: bpy.types.Object,
    name: str,
    side: int,  # +1 left, -1 right
    x_rings: List[Tuple[float, float, float]],  # (x_abs, ry, rz)
    material: bpy.types.Material,
    segs: int = 18,
    arc: Tuple[float, float] = (0.0, 2.0 * pi),
    y_center: float = 0.066,
    z_center: float = 1.456,
    thickness: float = 0.0,
) -> bpy.types.Object:
    lr = "_l" if side > 0 else "_r"
    pts, uvs, faces, ws = [], [], [], []
    for i, (xa, ry, rz) in enumerate(x_rings):
        t = i / max(len(x_rings) - 1, 1)
        for j in range(segs + 1):
            u = j / segs
            a = arc[0] + (arc[1] - arc[0]) * u
            px = side * xa
            py = y_center + ry * cos(a)
            pz = z_center + rz * sin(a)
            pts.append((px, py, pz))
            uvs.append((u, t))
            ws.append(arm_weights(xa, lr))
            if i > 0 and j > 0:
                k = len(pts) - 1
                quad = (k - segs - 2, k - segs - 1, k, k - 1)
                faces.append(quad if side > 0 else quad[::-1])
    obj = create_piece(rig, name, pts, faces, material, ws, uvs)
    if thickness > 0.0:
        sol = obj.modifiers.new("Solidify", "SOLIDIFY")
        sol.thickness = thickness
        sol.offset = 1.0
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_move_to_index(modifier="Solidify", index=0)
        bpy.ops.object.modifier_apply(modifier="Solidify")
    return obj


def make_tube_strand(
    rig: bpy.types.Object,
    name: str,
    path: Sequence[Tuple[float, float, float]],
    radius_fn: Callable[[float], float],
    material: bpy.types.Material,
    weight_fn: Callable[[float, Tuple[float, float, float]], Dict[str, float]],
    sides: int = 6,
    flatten_y: float = 1.0,
    cap_tip: bool = True,
) -> bpy.types.Object:
    verts, uvs, faces, ws = [], [], [], []
    n = len(path)
    for i, c in enumerate(path):
        u = i / max(n - 1, 1)
        p_prev = Vector(path[max(0, i - 1)])
        p_next = Vector(path[min(n - 1, i + 1)])
        along = (p_next - p_prev)
        if along.length < 1e-6:
            along = Vector((0, 0, 1))
        else:
            along.normalize()
        ref = Vector((1, 0, 0)) if abs(along.x) < 0.85 else Vector((0, 1, 0))
        b1 = along.cross(ref).normalized()
        b2 = along.cross(b1).normalized()
        r = radius_fn(u)
        w_row = weight_fn(u, c)
        for j in range(sides + 1):
            a = 2.0 * pi * j / sides
            vpos = Vector(c) + (cos(a) * b1 + sin(a) * flatten_y * b2) * r
            verts.append((vpos.x, vpos.y, vpos.z))
            uvs.append((j / sides, u))
            ws.append(w_row)
            if i > 0 and j > 0:
                k = len(verts) - 1
                faces.append((k - sides - 2, k - sides - 1, k, k - 1))
    if cap_tip and n >= 2:
        tip_i = len(verts)
        tip = path[-1]
        verts.append(tip)
        uvs.append((0.5, 1.0))
        ws.append(weight_fn(1.0, tip))
        base = (n - 1) * (sides + 1)
        for j in range(sides):
            faces.append((base + j, base + j + 1, tip_i))
    return create_piece(rig, name, verts, faces, material, ws, uvs)


def make_beveled_plate(
    rig: bpy.types.Object,
    name: str,
    corners: Sequence[Tuple[float, float, float]],  # 4 corners in CCW order (bl, br, tr, tl)
    thickness: float,
    material: bpy.types.Material,
    weight: Dict[str, float],
    curve_out: float = 0.0,
) -> bpy.types.Object:
    """Create a thick sculpted beveled armor plate (tasset, shield panel, buckle)."""
    v0, v1, v2, v3 = [Vector(c) for c in corners]
    normal = (v1 - v0).cross(v3 - v0)
    if normal.length < 1e-6:
        normal = Vector((0, -1, 0))
    else:
        normal.normalize()
    center = (v0 + v1 + v2 + v3) * 0.25 + normal * (thickness + curve_out)

    # 4 back corners, 4 raised front corners, 1 domed center
    b0, b1, b2, b3 = v0, v1, v2, v3
    f0 = v0 + normal * thickness
    f1 = v1 + normal * thickness
    f2 = v2 + normal * thickness
    f3 = v3 + normal * thickness
    verts = [b0, b1, b2, b3, f0, f1, f2, f3, center]
    uvs = [
        (0, 0), (1, 0), (1, 1), (0, 1),
        (0.08, 0.08), (0.92, 0.08), (0.92, 0.92), (0.08, 0.92),
        (0.5, 0.5),
    ]
    faces = [
        (0, 3, 2, 1),
        (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7),
        (4, 5, 8), (5, 6, 8), (6, 7, 8), (7, 4, 8),
    ]
    return create_piece(rig, name, verts, faces, material, [weight] * len(verts), uvs, smooth_shade=False)


def make_star_medallion(
    rig: bpy.types.Object,
    name: str,
    center: Tuple[float, float, float],
    normal_dir: Tuple[float, float, float],
    up_dir: Tuple[float, float, float],
    outer_r: float,
    inner_r: float,
    depth: float,
    material: bpy.types.Material,
    weight: Dict[str, float],
    points: int = 8,
) -> bpy.types.Object:
    """Create a crisp 3D Moroccan 8-point star relief emblem."""
    c = Vector(center)
    n = Vector(normal_dir).normalized()
    u = Vector(up_dir)
    u = (u - n * u.dot(n)).normalized()
    r = n.cross(u).normalized()

    verts = [c + n * depth, c - n * (depth * 0.2)]
    uvs = [(0.5, 0.5), (0.5, 0.5)]
    ring_n = points * 2
    for k in range(ring_n):
        ang = 2.0 * pi * k / ring_n
        rad = outer_r if k % 2 == 0 else inner_r
        p = c + (cos(ang) * r + sin(ang) * u) * rad
        verts.append(p)
        uvs.append((0.5 + 0.45 * cos(ang), 0.5 + 0.45 * sin(ang)))
    faces = []
    for k in range(ring_n):
        k2 = (k + 1) % ring_n
        faces.append((0, 2 + k, 2 + k2))
        faces.append((1, 2 + k2, 2 + k))
    return create_piece(rig, name, verts, faces, material, [weight] * len(verts), uvs, smooth_shade=False)


def make_torus_ring(
    rig: bpy.types.Object,
    name: str,
    center: Tuple[float, float, float],
    major_r: float,
    minor_r: float,
    rot_euler: Tuple[float, float, float],
    material: bpy.types.Material,
    weight: Dict[str, float],
    major_segs: int = 32,
    minor_segs: int = 8,
) -> bpy.types.Object:
    rot = Euler(rot_euler, "XYZ").to_matrix()
    c = Vector(center)
    verts, uvs, faces = [], [], []
    for i in range(major_segs + 1):
        u = i / major_segs
        phi = 2.0 * pi * u
        cp, sp = cos(phi), sin(phi)
        for j in range(minor_segs + 1):
            v = j / minor_segs
            th = 2.0 * pi * v
            r = major_r + minor_r * cos(th)
            local = Vector((r * cp, r * sp, minor_r * sin(th)))
            p = c + rot @ local
            verts.append((p.x, p.y, p.z))
            uvs.append((u * 4.0, v))
            if i > 0 and j > 0:
                k = len(verts) - 1
                faces.append((k - minor_segs - 2, k - minor_segs - 1, k, k - 1))
    return create_piece(rig, name, verts, faces, material, [weight] * len(verts), uvs)


def make_curved_jinn_saber(
    rig: bpy.types.Object,
    name: str,
    bone_name: str,
    hand_origin: Tuple[float, float, float],
    forward_dir: Tuple[float, float, float],
    edge_dir: Tuple[float, float, float],
    blade_mat: bpy.types.Material,
    brass_mat: bpy.types.Material,
    leather_mat: bpy.types.Material,
    length: float = 0.86,
) -> List[bpy.types.Object]:
    """Build Concept C's twin curved serrated obsidian-and-molten-gold Jinn Saber."""
    w = {bone_name: 1.0}
    orig = Vector(hand_origin)
    fwd = Vector(forward_dir).normalized()
    edge = Vector(edge_dir)
    edge = (edge - fwd * edge.dot(fwd)).normalized()
    side = fwd.cross(edge).normalized()

    objs: List[bpy.types.Object] = []

    # 1. Ribbed leather grip + brass pommel
    grip_path = [tuple(orig + fwd * (-0.17 + 0.21 * u)) for u in np.linspace(0.0, 1.0, 7)]
    objs.append(
        make_tube_strand(
            rig, f"{name}_Grip", grip_path,
            lambda u: 0.017 + 0.004 * sin(u * pi * 6.0),
            leather_mat, lambda u, c: w, sides=8,
        )
    )
    pom_path = [tuple(orig + fwd * (-0.23 + 0.07 * u)) for u in np.linspace(0.0, 1.0, 5)]
    objs.append(
        make_tube_strand(
            rig, f"{name}_Pommel", pom_path,
            lambda u: 0.025 * sin(u * pi) + 0.008,
            brass_mat, lambda u, c: w, sides=8,
        )
    )

    # 2. Ornate curved crescent Moroccan crossguard
    guard_path = []
    for u in np.linspace(-1.0, 1.0, 11):
        p = orig + fwd * (0.055 + 0.045 * (u * u)) + edge * (0.105 * u)
        guard_path.append(tuple(p))
    objs.append(
        make_tube_strand(
            rig, f"{name}_Guard", guard_path,
            lambda u: 0.018 * (1.0 - 0.55 * abs(2.0 * u - 1.0)),
            brass_mat, lambda u, c: w, sides=6,
        )
    )

    # 3. Curved serrated forged Jinn-blade with diamond cross-section & dorsal flame teeth!
    # Cross-section per station u in [0..1]: 4 profile verts: spine, side+, edge, side-
    n_seg = 18
    verts: List[Tuple[float, float, float]] = []
    uvs: List[Tuple[float, float]] = []
    faces: List[Tuple[int, ...]] = []
    for i in range(n_seg + 1):
        u = i / n_seg
        # Graceful Moroccan shamshir curve sweeping toward edge side near tip
        curve_e = 0.095 * (u ** 2.15) - 0.018 * u
        spine_w = 0.030 * (1.0 - 0.72 * (u ** 1.5)) + 0.016 * sin(u * pi)
        # Serrated dorsal teeth along the spine (0.12 < u < 0.78)
        tooth = 0.0
        if 0.10 < u < 0.78 and i % 2 == 1:
            tooth = 0.020 * (1.0 - 0.45 * u)
        thick = 0.011 * (1.0 - 0.75 * u)
        base_p = orig + fwd * (0.065 + length * u) + edge * curve_e
        if i == n_seg:
            # Razor tip
            tip_p = orig + fwd * (0.065 + length * 1.04) + edge * (curve_e + 0.025)
            p_sp = p_r = p_ed = p_l = tip_p
        else:
            p_sp = base_p - edge * (spine_w * 0.42 + tooth)
            p_r = base_p + side * thick + edge * (spine_w * 0.08)
            p_ed = base_p + edge * (spine_w * 0.85)
            p_l = base_p - side * thick + edge * (spine_w * 0.08)
        # UV: u = length, v = 0 at spine -> 1 at blazing cutting edge!
        ring = [(p_sp, (u, 0.02)), (p_r, (u, 0.46)), (p_ed, (u, 0.98)), (p_l, (u, 0.46))]
        for p, uv in ring:
            verts.append((p.x, p.y, p.z))
            uvs.append(uv)
        if i > 0:
            b = i * 4
            p0 = b - 4
            for k in range(4):
                k2 = (k + 1) % 4
                faces.append((p0 + k, p0 + k2, b + k2, b + k))

    objs.append(create_piece(rig, f"{name}_Blade", verts, faces, blade_mat, [w] * len(verts), uvs, smooth_shade=False))
    return objs


def load_and_fit_male_body(
    rig: bpy.types.Object,
    arm_left_mat: bpy.types.Material,
    arm_right_mat: bpy.types.Material,
    torso_mat: bpy.types.Material,
    legs_mat: bpy.types.Material,
    skin_mat: bpy.types.Material,
    eye_mat: Optional[bpy.types.Material] = None,
    width_scale: float = 1.0,
    depth_scale: float = 1.0,
    gaunt_factor: float = 0.0,
    left_arm_muscle: float = 1.0,
    decimate_ratio: float = 0.78,
    include_eyes: bool = False,
) -> bpy.types.Object:
    """Load GEO-body_male_realistic from human_base_meshes_bundle.blend and fit to KinemIQ T-pose."""
    names = ["GEO-body_male_realistic"]
    if include_eyes:
        names += ["GEO-body_male_realistic.eye.L", "GEO-body_male_realistic.eye.R"]
    with bpy.data.libraries.load(str(HUMAN_BLEND)) as (src, dst):
        dst.objects = names

    body = dst.objects[0]
    raw_body_loc = Vector(body.location)
    for o in dst.objects:
        bpy.context.collection.objects.link(o)
        o.modifiers.clear()
        o.location = (0, 0, 0)
        o.rotation_euler = (0, 0, 0)
        o.scale = (1, 1, 1)

    bpy.context.view_layer.update()
    P = np.array([v.co[:] for v in body.data.vertices], dtype=np.float64)

    weights: List[Dict[str, float]] = []
    is_arm: List[float] = []

    for i, (x, y, z) in enumerate(P):
        a = abs(x)
        sg = 1.0 if x >= 0.0 else -1.0
        lr = "_l" if sg > 0.0 else "_r"

        # Clean A-pose arm mask calibrated specifically to GEO-body_male_realistic!
        if z < 1.17:
            gap_x = 0.175 + max(0.0, 1.15 - z) * 0.28
            side = 1.0 if (z > 0.66 and a > gap_x) else 0.0
        else:
            side = smooth(a, 0.145, 0.225) * (1.0 - smooth(z, 1.36, 1.415))

        # Torso & leg proportional scaling to KinemIQ 1.81m rig
        w_s = width_scale * (1.0 - 0.18 * gaunt_factor)
        d_s = depth_scale * (1.0 - 0.15 * gaunt_factor)
        X = x * 1.04 * w_s
        Y = y * 1.05 * d_s + 0.038
        Z = z * 1.072 + 0.008

        # Head/neck alignment with KinemIQ Head bone (head=(0,0.017,1.60), tail=(0,0.011,1.81))
        if z > 1.38:
            hf = smooth(z, 1.38, 1.50)
            X = x * (1.04 * w_s * (1.0 - hf) + 1.03 * hf)
            Y = (y * 1.05 * d_s + 0.038) * (1.0 - hf) + (y * 1.04 + 0.042) * hf
            Z = z * 1.072 + 0.008 - 0.012 * hf

        # Legs alignment with KinemIQ thigh/calf/foot at x=±0.114
        if z < 0.86:
            lf = smooth(z, 0.0, 0.84)
            Z = z * 1.095 + 0.006
            # Pull stance slightly inward to match KinemIQ x=±0.114 legs cleanly
            target_leg_x = 0.114 + (a - 0.140) * (0.76 * (1.0 - 0.16 * gaunt_factor))
            X = sg * (target_leg_x * (1.0 - lf) + abs(X) * lf)
        if z < 0.14:
            Z = max(0.008, Z)
            X = sg * (0.114 + (abs(X) - 0.114) * 0.72)
            Y = 0.025 + (Y - 0.025) * 0.78

        if side > 0.0:
            # Map male A-pose arm centerline (sh=(0.195,-0.022,1.315) -> wrist=(0.388,-0.068,0.855)) onto T-pose
            bx = 0.192 + 0.420 * max(0.0, 1.315 - z)
            by = -0.022 + 0.018 * sin((1.315 - z) * 7.5) - max(0.0, 1.02 - z) * 0.34
            arm_len = (1.315 - z) * 1.09 + (a - bx) * 0.36
            tx = 0.205 + arm_len
            musc = (left_arm_muscle if sg > 0.0 else 1.0) * (1.0 - 0.22 * gaunt_factor)
            ty = 0.066 + (y - by) * 1.04 * musc
            tz = 1.455 + (a - bx) * 1.04 * musc
            if tx < 0.68:
                ty += 0.006 * np.sign(ty - 0.066) * (musc - 0.85)
                tz += 0.006 * np.sign(tz - 1.455) * (musc - 0.85)

            X = X * (1.0 - side) + sg * tx * side
            Y = Y * (1.0 - side) + ty * side
            Z = Z * (1.0 - side) + tz * side

            ws = arm_weights(abs(X), lr)
            if side < 1.0:
                ws = {k: v * side for k, v in ws.items()}
                ws["spine_03"] = ws.get("spine_03", 0.0) + (1.0 - side)
        else:
            ws = leg_weights(Z, lr) if Z < 0.96 else torso_weights(Z)

        weights.append(ws)
        is_arm.append(side)
        body.data.vertices[i].co = (X, Y, Z)

    # Assign 5 material slots: 0=torso, 1=legs, 2=skin, 3=arm_left, 4=arm_right
    body.data.materials.clear()
    for m in (torso_mat, legs_mat, skin_mat, arm_left_mat, arm_right_mat):
        body.data.materials.append(m)

    uv_layer = body.data.uv_layers.active or body.data.uv_layers.new(name="UVMap")
    for poly in body.data.polygons:
        vids = list(poly.vertices)
        mean_raw = P[vids].mean(axis=0)
        mean_arm = float(np.mean([is_arm[v] for v in vids]))
        mean_pos = np.mean([body.data.vertices[v].co[:] for v in vids], axis=0)
        if mean_arm > 0.45:
            poly.material_index = 3 if mean_pos[0] > 0.0 else 4
        elif mean_raw[2] > 1.40:
            poly.material_index = 2
        elif mean_pos[2] < 0.94:
            poly.material_index = 1
        else:
            poly.material_index = 0

        for li in poly.loop_indices:
            vi = body.data.loops[li].vertex_index
            vx, vy, vz = body.data.vertices[vi].co
            if poly.material_index in (3, 4):
                # Cylindrical UV along arm so cursed magma veins wrap cleanly shoulder->hand!
                ang = (atan2(vz - 1.455, vy - 0.066) / (2.0 * pi)) % 1.0
                v_arm = clamp((abs(vx) - 0.16) / 0.66, 0.0, 1.0)
                uv_layer.data[li].uv = (ang, v_arm)
            elif poly.material_index == 1:
                ang = (atan2(vx, -vy) / (2.0 * pi)) % 1.0
                uv_layer.data[li].uv = (ang * 2.0, clamp(vz / 0.95, 0.0, 1.0))
            else:
                ang = (atan2(vx, -(vy - 0.02)) / (2.0 * pi)) % 1.0
                uv_layer.data[li].uv = (ang * 2.0, clamp((vz - 0.92) / 0.56, 0.0, 1.0))

    skin_object(body, rig, weights, smooth_shade=True)

    # Optional clean decimation (preserves vertex groups & UVs!) to keep GLB ultra-lean
    if decimate_ratio < 0.99:
        dec = body.modifiers.new("Decimate", "DECIMATE")
        dec.ratio = decimate_ratio
        dec.use_collapse_triangulate = False
        bpy.context.view_layer.objects.active = body
        bpy.ops.object.modifier_apply(modifier="Decimate")

    # Fit glowing eyes for Tariq!
    if include_eyes and eye_mat is not None:
        for eye in dst.objects[1:]:
            side_s = 1.0 if eye.name.endswith("L") else -1.0
            eye.data.materials.clear()
            eye.data.materials.append(eye_mat)
            # Raw relative eye pos was (±0.0329, -0.1218, 1.5737)
            cx = side_s * 0.034
            cy = -0.1218 * 1.04 + 0.042
            cz = 1.5737 * 1.072 + 0.008 - 0.012
            for v in eye.data.vertices:
                v.co = (cx + v.co.x * 1.18, cy + v.co.y * 1.18, cz + v.co.z * 1.18)
            skin_object(eye, rig, [{"Head": 1.0}] * len(eye.data.vertices), smooth_shade=True)

    return body


# =============================================================================
# 5. PROCEDURAL COMBAT ANIMATION KEYFRAMING & SCALING / EXPORT PIPELINE
# =============================================================================


def _get_fcurves(action: bpy.types.Action):
    return action.layers[0].strips[0].channelbags[0].fcurves


def _aim_bone_quat(rig: bpy.types.Object, bone_name: str, world_dir: Tuple[float, float, float], parent_offset: Optional[Quaternion] = None) -> Tuple[Quaternion, Quaternion]:
    pb = rig.pose.bones[bone_name]
    vec = Vector(world_dir).normalized()
    rest = pb.bone.matrix_local.to_quaternion()
    target = (rest @ Vector((0, 1, 0))).rotation_difference(vec) @ rest
    new_offset = target @ rest.inverted()
    if parent_offset is not None:
        target = parent_offset.inverted() @ target
    q = rest.inverted() @ target
    return q, new_offset


def create_keyed_combat_action(
    rig: bpy.types.Object,
    base_action: bpy.types.Action,
    name: str,
    total_frames: int,
    keyframes: List[dict],
) -> bpy.types.Action:
    """Clone base_action and author crisp procedural combat keyframes on spine/arms/pelvis."""
    clip = base_action.copy()
    clip.name = name
    anim = rig.animation_data or rig.animation_data_create()
    anim.action = clip
    anim.action_slot = clip.slots[0]

    # Clear existing curves on bones we are explicitly authoring
    authored_bones = set()
    for kf in keyframes:
        for b in kf.get("aim_r", ()):
            authored_bones.add(b + "_r")
        for b in kf.get("aim_l", ()):
            authored_bones.add(b + "_l")
        for b in kf.get("euler", ()):
            authored_bones.add(b)
    fcurves = _get_fcurves(clip)
    for fc in list(fcurves):
        for b in authored_bones:
            if f'pose.bones["{b}"]' in fc.data_path:
                fcurves.remove(fc)
                break
        if any("pelvis_dz" in kf for kf in keyframes) and fc.data_path == 'pose.bones["pelvis"].location':
            fcurves.remove(fc)

    for kf in keyframes:
        frame = kf["f"]
        # Spine / pelvis / head Euler rotations (cleanly converted to quaternion)
        for bname, deg_xyz in kf.get("euler", {}).items():
            pb = rig.pose.bones[bname]
            pb.rotation_quaternion = Euler(tuple(math.radians(a) for a in deg_xyz), "XYZ").to_quaternion()
            pb.keyframe_insert("rotation_quaternion", frame=frame)
        if "pelvis_dz" in kf:
            pb = rig.pose.bones["pelvis"]
            pb.location = (0.0, kf["pelvis_dz"] * 0.96, -kf["pelvis_dz"] * 0.28)
            pb.keyframe_insert("location", frame=frame)
        # Right & Left arm aim chains
        for side_key, lr in (("aim_r", "_r"), ("aim_l", "_l")):
            aim_dict = kf.get(side_key)
            if not aim_dict:
                continue
            off = None
            for part in ("upperarm", "lowerarm", "hand"):
                if part in aim_dict:
                    q, off = _aim_bone_quat(rig, part + lr, aim_dict[part], off)
                    pb = rig.pose.bones[part + lr]
                    pb.rotation_quaternion = q
                    pb.keyframe_insert("rotation_quaternion", frame=frame)

    anim.action = None
    return clip


def trim_and_speed_action(action: bpy.types.Action, speed_mult: float = 1.0, max_frame: Optional[int] = None) -> int:
    """Scale keyframe times in place for snappy BDO combat speed; returns final frame."""
    fcurves = _get_fcurves(action)
    end_f = 1.0
    for fc in fcurves:
        for pt in fc.keyframe_points:
            pt.co[0] /= speed_mult
            pt.handle_left[0] /= speed_mult
            pt.handle_right[0] /= speed_mult
            if pt.co[0] > end_f:
                end_f = pt.co[0]
        fc.update()
    final_f = int(round(end_f))
    if max_frame is not None:
        final_f = min(final_f, max_frame)
    return max(final_f, 8)


def bake_uniform_scale_and_export(
    rig: bpy.types.Object,
    mesh_name: str,
    actions: Dict[str, Tuple[bpy.types.Action, int]],  # name -> (action, end_frame)
    out_path: Path,
    world_scale: float = 1.0,
    secondary_anim_fn: Optional[Callable[[bpy.types.Object, str, int], None]] = None,
) -> dict:
    """Join meshes, bake world_scale cleanly into bones/verts/pelvis-curves, attach NLA tracks, export Draco GLB."""
    scene = bpy.context.scene
    scene.render.fps = 30
    anim = rig.animation_data or rig.animation_data_create()

    # Optional secondary bone animations (ScarfTail, Astrolabe, CrownHalo, Mantle)
    if secondary_anim_fn is not None:
        for name, (clip, end_f) in actions.items():
            anim.action = clip
            anim.action_slot = clip.slots[0]
            secondary_anim_fn(rig, name, end_f)
            anim.action = None

    # Bake uniform scale directly into edit bones, all mesh vertices, and pelvis translation curves!
    if abs(world_scale - 1.0) > 1e-4:
        bpy.context.view_layer.objects.active = rig
        rig.select_set(True)
        bpy.ops.object.mode_set(mode="EDIT")
        for eb in rig.data.edit_bones:
            eb.head = eb.head * world_scale
            eb.tail = eb.tail * world_scale
        bpy.ops.object.mode_set(mode="OBJECT")

        for obj in scene.objects:
            if obj.type == "MESH":
                for v in obj.data.vertices:
                    v.co = v.co * world_scale
                obj.data.update()

        for name, (clip, _) in actions.items():
            for fc in _get_fcurves(clip):
                if fc.data_path.endswith(".location"):
                    for pt in fc.keyframe_points:
                        pt.co[1] *= world_scale
                        pt.handle_left[1] *= world_scale
                        pt.handle_right[1] *= world_scale
                    fc.update()

    # Register every clip on its own NLA track for multi-clip GLB export
    for name, (clip, end_f) in actions.items():
        clip.name = name
        track = anim.nla_tracks.new()
        track.name = name
        strip = track.strips.new(name, 0, clip)
        strip.action_slot = clip.slots[0]
        strip.action_frame_start = 0
        strip.action_frame_end = end_f
        strip.frame_end = end_f
        track.mute = False

    scene.frame_set(0)
    # Join all meshes into one clean skinned mesh (keeps all material slots & vertex groups!)
    bpy.ops.object.select_all(action="DESELECT")
    meshes = [o for o in scene.objects if o.type == "MESH"]
    for o in meshes:
        o.select_set(True)
    main_mesh = meshes[0]
    bpy.context.view_layer.objects.active = main_mesh
    if len(meshes) > 1:
        bpy.ops.object.join()
    main_mesh.name = mesh_name

    # Ground feet cleanly at z = 0 (compute exact min Z across mesh)
    zs = [v.co.z for v in main_mesh.data.vertices]
    min_z, max_z = min(zs), max(zs)
    if abs(min_z) > 0.004:
        shift_z = -min_z
        for v in main_mesh.data.vertices:
            v.co.z += shift_z
        main_mesh.data.update()
        bpy.context.view_layer.objects.active = rig
        bpy.ops.object.mode_set(mode="EDIT")
        for eb in rig.data.edit_bones:
            eb.head.z += shift_z
            eb.tail.z += shift_z
        bpy.ops.object.mode_set(mode="OBJECT")
        max_z += shift_z
        min_z = 0.0

    bpy.ops.object.select_all(action="DESELECT")
    main_mesh.select_set(True)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig

    bpy.ops.file.pack_all()
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        use_selection=True,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=12,
        export_image_format="WEBP",
        export_image_quality=72,
        export_animation_mode="NLA_TRACKS",
        export_force_sampling=True,
        export_optimize_animation_size=True,
    )

    size_kb = out_path.stat().st_size / 1024.0
    info = {
        "file": out_path.name,
        "size_kb": round(size_kb, 1),
        "verts": len(main_mesh.data.vertices),
        "tris": sum(max(1, len(p.vertices) - 2) for p in main_mesh.data.polygons),
        "bones": len(rig.data.bones),
        "height_m": round(max_z - min_z, 2),
        "clips": list(actions.keys()),
    }
    print(
        f"[OK] {info['file']:14s} | {info['size_kb']:6.1f} KB | "
        f"verts={info['verts']:5d} tris={info['tris']:5d} bones={info['bones']:2d} | "
        f"H={info['height_m']:.2f}m | clips={len(info['clips'])} {info['clips']}"
    )
    return info


# =============================================================================
# 6. CHARACTER 1: TARIQ — CONCEPT C "THE CURSED JINN-BLADE"
# =============================================================================


def build_tariq() -> dict:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    rig, base_clips = load_rig_and_clips(
        "Tariq_Rig",
        [
            ("Idle", "Idle_with_a_sword", False),
            ("Walk", "Walk_forwards", False),
            ("Run", "Run_sprint", True),
            ("Slash1", "Sword_slash", True),
            ("Block", "Block_with_the_sword", False),
            ("Dodge", "Dodge_roll", True),
            ("Hit", "Hit_to_the_chest", False),
            ("Death", "Death_fall_backwards", False),
        ],
    )
    # Add billowing tattered scarf tail bone attached to upper back
    add_custom_bone(rig, "ScarfTail", (0.14, 0.14, 1.46), (0.34, 0.56, 1.05), "spine_03")

    # BDO-grade PBR Material Palette
    mat_cursed_arm = create_cursed_arm_material("Tariq_Cursed_Arm")
    mat_armor = create_moroccan_armor_material("Tariq_Gunmetal_Armor", base_dark=(0.20, 0.23, 0.30), gold_tint=(0.94, 0.72, 0.32))
    mat_brass = create_solid_pbr("Tariq_Antique_Brass", (0.90, 0.68, 0.28), metallic=0.92, roughness=0.24)
    mat_leather = create_leather_material("Tariq_Dark_Leather", tint=(0.22, 0.175, 0.15))
    mat_cloth = create_ash_cloth_material("Tariq_Ash_Cloth", tint=(0.18, 0.19, 0.235), ember_hem=True)
    mat_veil = create_ash_cloth_material("Tariq_Face_Veil", tint=(0.16, 0.17, 0.21), ember_hem=False)
    mat_skin = create_solid_pbr("Tariq_Skin", (0.48, 0.30, 0.21), metallic=0.0, roughness=0.45, double_sided=False)
    mat_hair = create_solid_pbr("Tariq_Hair", (0.075, 0.065, 0.078), metallic=0.10, roughness=0.38)
    mat_eyes = create_solid_pbr("Tariq_Amber_Eyes", (1.0, 0.72, 0.16), metallic=0.0, roughness=0.12, emissive=(1.0, 0.68, 0.12), emissive_strength=5.0)
    mat_blade = create_jinn_blade_material("Tariq_Jinn_Blade", glow_color=(1.0, 0.54, 0.10))

    # 1. Realistic male base body (bare cursed obsidian left arm, armored right sleeve, combat trousers)
    load_and_fit_male_body(
        rig,
        arm_left_mat=mat_cursed_arm,
        arm_right_mat=mat_leather,
        torso_mat=mat_leather,
        legs_mat=mat_cloth,
        skin_mat=mat_skin,
        eye_mat=mat_eyes,
        width_scale=1.03,
        depth_scale=1.02,
        left_arm_muscle=1.07,
        decimate_ratio=0.80,
        include_eyes=True,
    )

    # 2. Dark Buckled Leather Chest Cuirass + High Layered Collar + Cross-Straps
    make_loft_shell(
        rig, "Tariq_Cuirass",
        [
            (1.03, 0.176, 0.138, 0.018),
            (1.13, 0.184, 0.148, 0.016),
            (1.25, 0.205, 0.160, 0.015),
            (1.37, 0.214, 0.158, 0.018),
            (1.46, 0.175, 0.132, 0.025),
        ],
        mat_leather, lambda x, y, z: torso_weights(z), segs=26, uv_scale=(2.0, 1.5), thickness=0.010,
    )
    # Armored gunmetal chest plate overlays (V-shaped sternum armor)
    make_loft_shell(
        rig, "Tariq_ChestPlate",
        [
            (1.18, 0.194, 0.158, 0.012),
            (1.30, 0.215, 0.170, 0.012),
            (1.41, 0.212, 0.162, 0.016),
        ],
        mat_armor, lambda x, y, z: torso_weights(z), arc=(-1.35, 1.35), segs=18, thickness=0.008,
    )
    # Diagonal leather cross-straps (chest & back) + central brass harness ring
    for sign in (-1.0, 1.0):
        front_strap = [
            (sign * (-0.17 + 0.34 * u), -0.158 - 0.014 * sin(u * pi), 1.44 - 0.38 * u)
            for u in np.linspace(0.0, 1.0, 10)
        ]
        make_tube_strand(rig, f"Tariq_CrossStrapF_{sign}", front_strap, lambda u: 0.022, mat_leather, lambda u, c: torso_weights(c[2]), sides=6, flatten_y=0.45)
        back_strap = [
            (sign * (-0.16 + 0.32 * u), 0.178 + 0.010 * sin(u * pi), 1.44 - 0.38 * u)
            for u in np.linspace(0.0, 1.0, 10)
        ]
        make_tube_strand(rig, f"Tariq_CrossStrapB_{sign}", back_strap, lambda u: 0.022, mat_leather, lambda u, c: torso_weights(c[2]), sides=6, flatten_y=0.45)
    make_torus_ring(rig, "Tariq_BackHarnessRing", (0.0, 0.188, 1.26), 0.036, 0.008, (pi * 0.5, 0.0, 0.0), mat_brass, {"spine_02": 1.0})

    # 3. Engraved Moroccan-Brass Belt + 8-Point Star Medallion Buckle + Layered Armored Tassets
    make_loft_shell(
        rig, "Tariq_Belt",
        [(0.995, 0.190, 0.150, 0.016), (1.045, 0.194, 0.154, 0.014), (1.088, 0.188, 0.148, 0.015)],
        mat_armor, lambda x, y, z: torso_weights(z), segs=28, uv_scale=(3.0, 1.0), thickness=0.011,
    )
    make_star_medallion(
        rig, "Tariq_BeltStar", (0.0, -0.150, 1.042), (0.0, -1.0, 0.0), (0.0, 0.0, 1.0),
        outer_r=0.052, inner_r=0.032, depth=0.018, material=mat_brass, weight={"pelvis": 0.5, "spine_01": 0.5},
    )
    # Layered segmented gunmetal-and-gold hip tassets (left, right, back, front codpiece)
    for side in (-1, 1):
        lr = "_l" if side > 0 else "_r"
        for tier, (z_top, z_bot, r_off) in enumerate([(1.01, 0.86, 0.0), (0.88, 0.72, 0.012)]):
            make_loft_shell(
                rig, f"Tariq_Tasset_{lr}_{tier}",
                [(z_bot, 0.228 + r_off, 0.175 + r_off, 0.022), (z_top, 0.198 + r_off, 0.156 + r_off, 0.018)],
                mat_armor,
                lambda x, y, z, _lr=lr: {"pelvis": smooth(z, 0.68, 1.02), "thigh" + _lr: 1.0 - smooth(z, 0.68, 1.02)},
                arc=(0.42, 2.55) if side > 0 else (-2.55, -0.42),
                segs=14, thickness=0.009,
            )
    # Front armored diamond groin/hip guard plate
    make_beveled_plate(
        rig, "Tariq_FrontTasset",
        [(-0.082, -0.155, 0.85), (0.082, -0.155, 0.85), (0.095, -0.148, 1.01), (-0.095, -0.148, 1.01)],
        0.014, mat_armor, {"pelvis": 1.0}, curve_out=0.016,
    )

    # 4. Flowing Tattered Dark-Ash Waist Sash Tabards & Asymmetric Shoulder Scarf Tail
    # Front & Back jagged tattered waist cloth drapes
    make_loft_shell(
        rig, "Tariq_FrontSash",
        [(0.42, 0.195, 0.175, 0.01), (0.68, 0.188, 0.165, 0.012), (0.98, 0.178, 0.150, 0.016)],
        mat_cloth,
        lambda x, y, z: {"pelvis": 0.65 + 0.35 * smooth(z, 0.42, 0.98), "thigh_l": 0.175 * (1.0 - smooth(z, 0.42, 0.98)), "thigh_r": 0.175 * (1.0 - smooth(z, 0.42, 0.98))},
        arc=(-0.55, 0.55), segs=12, fold_amp=0.06, tatter_amp=0.14, tatter_freq=7.0,
    )
    make_loft_shell(
        rig, "Tariq_BackSash",
        [(0.34, 0.255, 0.235, 0.045), (0.64, 0.222, 0.200, 0.032), (0.98, 0.192, 0.162, 0.018)],
        mat_cloth,
        lambda x, y, z: {"pelvis": 0.55 + 0.45 * smooth(z, 0.34, 0.98), "thigh_l": 0.225 * (1.0 - smooth(z, 0.34, 0.98)), "thigh_r": 0.225 * (1.0 - smooth(z, 0.34, 0.98))},
        arc=(2.05, 4.23), segs=16, fold_amp=0.09, tatter_amp=0.18, tatter_freq=8.5,
    )
    # Signature billowing tattered shoulder scarf tail streaming off left shoulder/back!
    scarf_verts, scarf_uvs, scarf_faces, scarf_ws = [], [], [], []
    n_len, n_w = 14, 6
    for i in range(n_len):
        u = i / (n_len - 1)
        cx = 0.11 + 0.28 * (u ** 1.15) + 0.05 * sin(u * 4.5)
        cy = 0.11 + 0.58 * u
        cz = 1.49 - 0.44 * (u ** 1.25) + 0.05 * sin(u * 5.2)
        half_w = 0.075 + 0.095 * (u ** 0.8)
        wf = smooth(u, 0.05, 0.55)
        w_row = {"spine_03": 1.0 - wf, "ScarfTail": wf}
        for j in range(n_w):
            v = j / (n_w - 1)
            s = (v - 0.5) * 2.0
            # Tattered jagged trailing edge at the end
            jag = -0.14 * (0.5 + 0.5 * sin(v * 14.0)) if i == n_len - 1 else 0.0
            px = cx + s * half_w * 0.45
            py = cy + jag * 0.65
            pz = cz + s * half_w * 0.82 + 0.025 * sin(u * 7.0 + v * 5.0)
            scarf_verts.append((px, py, pz))
            scarf_uvs.append((v, 1.0 - u))  # V=0 near trailing tip for scorched ember hem glow!
            scarf_ws.append(w_row)
            if i > 0 and j > 0:
                k = len(scarf_verts) - 1
                scarf_faces.append((k - n_w - 1, k - n_w, k, k - 1))
    create_piece(rig, "Tariq_ScarfTail", scarf_verts, scarf_faces, mat_cloth, scarf_ws, scarf_uvs)

    # 5. ASYMMETRIC SPIKED MOROCCAN RIGHT PAULDRON (-X / _r) & SPIKED RIGHT BRACER
    # 3 overlapping tiered pauldron plates covering right shoulder (-X)
    for tier, (x0, x1, ry, rz) in enumerate([(0.16, 0.30, 0.125, 0.120), (0.25, 0.36, 0.105, 0.100), (0.33, 0.41, 0.088, 0.084)]):
        make_arm_sleeve_shell(
            rig, f"Tariq_PauldronR_{tier}", side=-1,
            x_rings=[(x0, ry * 0.92, rz * 0.95), ((x0 + x1) * 0.5, ry * 1.12, rz * 1.15), (x1, ry * 0.96, rz * 0.92)],
            material=mat_armor, segs=16, arc=(-0.35 * pi, 1.35 * pi), thickness=0.012,
        )
    # 4 razor-sharp curved metallic spikes erupting from the right pauldron!
    spike_specs = [
        ((-0.24, 0.06, 1.56), (-0.31, 0.04, 1.72)),
        ((-0.29, 0.01, 1.53), (-0.42, -0.05, 1.65)),
        ((-0.29, 0.13, 1.53), (-0.41, 0.18, 1.65)),
        ((-0.20, 0.07, 1.57), (-0.22, 0.08, 1.68)),
    ]
    for idx, (p0, p1) in enumerate(spike_specs):
        p0v, p1v = Vector(p0), Vector(p1)
        mid = p0v.lerp(p1v, 0.52) + Vector((-0.015, 0.0, 0.018))
        path = [tuple(p0v), tuple(mid), tuple(p1v)]
        make_tube_strand(
            rig, f"Tariq_PauldronSpike_{idx}", path,
            lambda u: 0.022 * (1.0 - 0.92 * u),
            mat_brass, lambda u, c: {"upperarm_r": 0.85, "clavicle_r": 0.15}, sides=6,
        )
    # Right forearm armored gunmetal-and-brass bracer + elbow spike
    make_arm_sleeve_shell(
        rig, "Tariq_BracerR", side=-1,
        x_rings=[(0.48, 0.064, 0.064), (0.58, 0.056, 0.056), (0.68, 0.046, 0.046)],
        material=mat_armor, segs=16, thickness=0.008,
    )
    make_tube_strand(
        rig, "Tariq_BracerSpikeR",
        [(-0.50, 0.09, 1.51), (-0.47, 0.14, 1.57)],
        lambda u: 0.014 * (1.0 - 0.9 * u),
        mat_brass, lambda u, c: {"lowerarm_r": 1.0}, sides=6,
    )
    # Left shoulder collar rim framing the bare cursed obsidian arm (leaves the whole arm exposed!)
    make_arm_sleeve_shell(
        rig, "Tariq_LeftShoulderRim", side=1,
        x_rings=[(0.155, 0.096, 0.098), (0.195, 0.094, 0.094)],
        material=mat_brass, segs=16, thickness=0.008,
    )

    # 6. Reinforced Knee Guards, Strapped Leather Greaves & Rugged Boots
    for side in (-1, 1):
        lr = "_l" if side > 0 else "_r"
        x_leg = side * 0.114
        # Faceted gunmetal-and-gold knee guard
        make_beveled_plate(
            rig, f"Tariq_KneeGuard{lr}",
            [(x_leg - 0.058, -0.052, 0.48), (x_leg + 0.058, -0.052, 0.48),
             (x_leg + 0.062, -0.048, 0.60), (x_leg - 0.062, -0.048, 0.60)],
            0.016, mat_armor, {"thigh" + lr: 0.45, "calf" + lr: 0.55}, curve_out=0.020,
        )
        # Reinforced strapped boots + shin greaves
        make_loft_shell(
            rig, f"Tariq_Boot{lr}",
            [
                (0.008, 0.062, 0.150, -0.020),
                (0.045, 0.066, 0.152, -0.020),
                (0.090, 0.060, 0.115, 0.008),
                (0.160, 0.062, 0.075, 0.048),
                (0.320, 0.072, 0.080, 0.042),
                (0.455, 0.078, 0.085, 0.036),
            ],
            mat_leather, lambda x, y, z, _lr=lr: leg_weights(z, _lr),
            segs=16, x_offset=x_leg, uv_scale=(2.0, 2.0), cap_bottom=True, thickness=0.006,
        )
        # Armored shin cuff strap
        make_loft_shell(
            rig, f"Tariq_BootCuff{lr}",
            [(0.385, 0.082, 0.090, 0.038), (0.460, 0.086, 0.094, 0.034)],
            mat_armor, lambda x, y, z, _lr=lr: leg_weights(z, _lr),
            segs=16, x_offset=x_leg, thickness=0.006,
        )

    # 7. Dark Wrapped Desert-Shadow Face Veil (Litham) & Neck Cowl + Windswept Layered Hair
    # Multi-layered wrapped neck cowl + lower face mask (covers nose bridge down, leaves fierce glowing eyes visible!)
    make_loft_shell(
        rig, "Tariq_NeckCowl",
        [
            (1.44, 0.180, 0.150, 0.020),
            (1.49, 0.138, 0.124, 0.015),
            (1.54, 0.106, 0.112, 0.006),
            (1.60, 0.094, 0.108, -0.006),
            (1.655, 0.092, 0.114, -0.012),
        ],
        mat_veil, lambda x, y, z: torso_weights(z), segs=26, fold_amp=0.035, fold_freq=7.0, thickness=0.007,
    )
    # Sculpted dark windswept layered hair dome hugging the skull + sweeping warrior locks!
    make_loft_shell(
        rig, "Tariq_HairCap",
        [
            (1.665, 0.095, 0.108, 0.028),
            (1.725, 0.102, 0.116, 0.014),
            (1.775, 0.092, 0.105, 0.010),
            (1.812, 0.056, 0.065, 0.010),
        ],
        mat_hair, lambda x, y, z: {"Head": 1.0}, arc=(-pi, pi), segs=22, cap_top=True,
    )
    # 18 sleek swept locks flowing from the crown down & back around temples and nape!
    for k in range(18):
        ang = -2.35 + 4.7 * (k / 17.0)
        sx = sin(ang)
        is_bang = abs(ang) < 0.78
        path = []
        for u in np.linspace(0.0, 1.0, 8):
            if is_bang:
                # Swept dark warrior bangs curving gently across brow/temples!
                s_side = 1.0 if ang >= 0 else -1.0
                a_cur = ang + s_side * 0.55 * (u ** 1.2)
                rad = 0.042 + 0.072 * (u ** 0.75)
                px = rad * sin(a_cur)
                py = 0.005 - rad * cos(a_cur) - 0.010 * sin(u * pi)
                pz = 1.805 - 0.095 * (u ** 1.35)
            else:
                # Windswept side & back locks sweeping smoothly back & down!
                rad = 0.048 + 0.068 * (u ** 0.7) + 0.018 * (u ** 1.8)
                a_cur = ang + (0.28 if sx >= 0 else -0.28) * u
                px = rad * sin(a_cur)
                py = 0.012 - rad * cos(a_cur) + 0.055 * (u ** 1.4)
                pz = 1.802 - 0.195 * (u ** 1.18)
            path.append((px, py, pz))
        make_tube_strand(
            rig, f"Tariq_HairLock_{k}", path,
            lambda u: 0.020 * (0.35 + 0.65 * sin(u * pi * 0.85)) * (1.0 - 0.82 * (u ** 1.8)),
            mat_hair, lambda u, c: {"Head": 1.0}, sides=5, flatten_y=0.50,
        )

    # 8. TWIN CURVED SERRATED OBSIDIAN-AND-MOLTEN-GOLD JINN SABERS!
    # Right saber (hand_r at -0.706, 0.065, 1.456): points forward (-Y) & slightly outward (-X)
    make_curved_jinn_saber(
        rig, "Tariq_SaberR", "hand_r",
        hand_origin=(-0.745, 0.062, 1.448),
        forward_dir=(-0.18, -0.97, 0.08),
        edge_dir=(0.0, 0.08, 1.0),
        blade_mat=mat_blade, brass_mat=mat_brass, leather_mat=mat_leather, length=0.86,
    )
    # Left saber (hand_l at +0.706, 0.065, 1.456): aligns with hand_l +X/-Y so in Idle it sweeps outward-left & forward!
    make_curved_jinn_saber(
        rig, "Tariq_SaberL", "hand_l",
        hand_origin=(0.745, 0.062, 1.448),
        forward_dir=(0.88, -0.44, -0.14),
        edge_dir=(0.14, 0.0, 0.98),
        blade_mat=mat_blade, brass_mat=mat_brass, leather_mat=mat_leather, length=0.86,
    )

    # 9. EMBEDDED 13 SKELETAL ANIMATION CLIPS (Real KinemIQ + Dynamic Dual-Blade Ability Clips!)
    idle_act = base_clips["Idle"]
    actions_out: Dict[str, Tuple[bpy.types.Action, int]] = {}
    actions_out["Idle"] = (idle_act, int(round(idle_act.frame_range[1])))
    actions_out["Walk"] = (base_clips["Walk"], int(round(base_clips["Walk"].frame_range[1])))
    actions_out["Run"] = (base_clips["Run"], int(round(base_clips["Run"].frame_range[1])))
    # Tighten Slash1 for crisp BDO responsiveness
    actions_out["Slash1"] = (base_clips["Slash1"], trim_and_speed_action(base_clips["Slash1"], speed_mult=1.75))
    actions_out["Block"] = (base_clips["Block"], trim_and_speed_action(base_clips["Block"], speed_mult=1.25))
    # Add ground clearance during Dodge_roll inverted phase
    dodge_act = base_clips["Dodge"]
    for fc in _get_fcurves(dodge_act):
        if fc.data_path == 'pose.bones["pelvis"].location':
            for pt in fc.keyframe_points:
                f = pt.co[0]
                dz = 0.145 * smooth(f, 5, 11) * (1.0 - smooth(f, 18, 26))
                pt.co[1] += dz * [0.0, 0.9595, -0.2818][fc.array_index]
            fc.update()
    actions_out["Dodge"] = (dodge_act, trim_and_speed_action(dodge_act, speed_mult=1.65))
    actions_out["Hit"] = (base_clips["Hit"], int(round(base_clips["Hit"].frame_range[1])))
    actions_out["Death"] = (base_clips["Death"], int(round(base_clips["Death"].frame_range[1])))

    # Slash2: Fierce cursed left-arm reverse saber sweep!
    actions_out["Slash2"] = (
        create_keyed_combat_action(
            rig, idle_act, "Slash2", 22,
            [
                {"f": 0, "euler": {"spine_02": (0, 0, -18)}, "aim_l": {"upperarm": (0.4, 0.55, -0.5), "lowerarm": (-0.2, -0.8, 0.1)}, "aim_r": {"upperarm": (-0.5, 0.3, -0.7), "lowerarm": (-0.5, -0.4, -0.4)}},
                {"f": 5, "euler": {"spine_02": (8, 0, -34)}, "aim_l": {"upperarm": (0.85, 0.35, -0.15), "lowerarm": (0.7, 0.45, 0.2)}, "aim_r": {"upperarm": (-0.65, 0.45, -0.5), "lowerarm": (-0.6, 0.1, -0.5)}},
                {"f": 11, "euler": {"spine_02": (16, 0, 38)}, "aim_l": {"upperarm": (-0.35, -0.85, 0.25), "lowerarm": (-0.75, -0.55, 0.35)}, "aim_r": {"upperarm": (-0.7, 0.65, -0.25), "lowerarm": (-0.5, 0.7, -0.2)}},
                {"f": 16, "euler": {"spine_02": (10, 0, 26)}, "aim_l": {"upperarm": (-0.45, -0.65, 0.05), "lowerarm": (-0.65, -0.55, 0.05)}, "aim_r": {"upperarm": (-0.5, 0.2, -0.6), "lowerarm": (-0.3, -0.4, -0.4)}},
                {"f": 22, "euler": {"spine_02": (0, 0, 0)}, "aim_l": {"upperarm": (0.4, -0.35, -0.75), "lowerarm": (0.3, -0.75, -0.2)}, "aim_r": {"upperarm": (-0.4, -0.35, -0.75), "lowerarm": (-0.3, -0.75, -0.2)}},
            ],
        ),
        22,
    )
    # Slash3: Dramatic dual-saber X-cross heavy finisher!
    actions_out["Slash3"] = (
        create_keyed_combat_action(
            rig, idle_act, "Slash3", 26,
            [
                {"f": 0, "euler": {"spine_02": (-10, 0, 0)}, "aim_r": {"upperarm": (-0.75, 0.2, 0.6), "lowerarm": (-0.3, -0.3, 0.85)}, "aim_l": {"upperarm": (0.75, 0.2, 0.6), "lowerarm": (0.3, -0.3, 0.85)}},
                {"f": 7, "euler": {"spine_02": (-18, 0, 0)}, "aim_r": {"upperarm": (-0.6, 0.45, 0.7), "lowerarm": (0.15, -0.25, 0.92)}, "aim_l": {"upperarm": (0.6, 0.45, 0.7), "lowerarm": (-0.15, -0.25, 0.92)}},
                {"f": 14, "euler": {"spine_02": (24, 0, 0)}, "aim_r": {"upperarm": (0.35, -0.82, -0.38), "lowerarm": (0.55, -0.72, -0.42)}, "aim_l": {"upperarm": (-0.35, -0.82, -0.38), "lowerarm": (-0.55, -0.72, -0.42)}},
                {"f": 20, "euler": {"spine_02": (16, 0, 0)}, "aim_r": {"upperarm": (-0.78, -0.45, -0.32), "lowerarm": (-0.85, -0.42, -0.22)}, "aim_l": {"upperarm": (0.78, -0.45, -0.32), "lowerarm": (0.85, -0.42, -0.22)}},
                {"f": 26, "euler": {"spine_02": (0, 0, 0)}, "aim_r": {"upperarm": (-0.4, -0.35, -0.75), "lowerarm": (-0.3, -0.75, -0.2)}, "aim_l": {"upperarm": (0.4, -0.35, -0.75), "lowerarm": (0.3, -0.75, -0.2)}},
            ],
        ),
        26,
    )
    # Nova (Qaws Al-Nar): Twin-blade wide horizontal molten fire wave release!
    actions_out["Nova"] = (
        create_keyed_combat_action(
            rig, idle_act, "Nova", 26,
            [
                {"f": 0, "euler": {"spine_02": (12, 0, 0)}, "aim_r": {"upperarm": (0.35, -0.85, -0.25), "lowerarm": (0.55, -0.75, 0.1)}, "aim_l": {"upperarm": (-0.35, -0.85, -0.25), "lowerarm": (-0.55, -0.75, 0.1)}},
                {"f": 8, "euler": {"spine_02": (20, 0, 0)}, "aim_r": {"upperarm": (0.45, -0.85, -0.15), "lowerarm": (0.65, -0.65, 0.2)}, "aim_l": {"upperarm": (-0.45, -0.85, -0.15), "lowerarm": (-0.65, -0.65, 0.2)}},
                {"f": 14, "euler": {"spine_02": (-12, 0, 0)}, "aim_r": {"upperarm": (-0.95, -0.20, 0.18), "lowerarm": (-0.96, -0.18, 0.16)}, "aim_l": {"upperarm": (0.95, -0.20, 0.18), "lowerarm": (0.96, -0.18, 0.16)}},
                {"f": 21, "euler": {"spine_02": (-4, 0, 0)}, "aim_r": {"upperarm": (-0.82, 0.15, -0.35), "lowerarm": (-0.72, -0.35, -0.45)}, "aim_l": {"upperarm": (0.82, 0.15, -0.35), "lowerarm": (0.72, -0.35, -0.45)}},
                {"f": 26, "euler": {"spine_02": (0, 0, 0)}, "aim_r": {"upperarm": (-0.4, -0.35, -0.75), "lowerarm": (-0.3, -0.75, -0.2)}, "aim_l": {"upperarm": (0.4, -0.35, -0.75), "lowerarm": (0.3, -0.75, -0.2)}},
            ],
        ),
        26,
    )
    # Spears (Rmah L-Koussouf): Cursed left arm thrusts forward commanding eclipse spears!
    actions_out["Spears"] = (
        create_keyed_combat_action(
            rig, idle_act, "Spears", 24,
            [
                {"f": 0, "euler": {"spine_02": (4, 0, -24)}, "aim_l": {"upperarm": (0.75, 0.3, 0.3), "lowerarm": (0.4, -0.4, 0.65)}, "aim_r": {"upperarm": (-0.65, 0.35, -0.55), "lowerarm": (-0.5, 0.15, -0.65)}},
                {"f": 7, "euler": {"spine_02": (12, 0, 22)}, "aim_l": {"upperarm": (0.12, -0.96, 0.22), "lowerarm": (0.06, -0.98, 0.15)}, "aim_r": {"upperarm": (-0.75, 0.55, -0.3), "lowerarm": (-0.65, 0.65, -0.2)}},
                {"f": 16, "euler": {"spine_02": (8, 0, 18)}, "aim_l": {"upperarm": (0.15, -0.95, 0.28), "lowerarm": (0.08, -0.97, 0.22)}, "aim_r": {"upperarm": (-0.65, 0.45, -0.4), "lowerarm": (-0.55, 0.45, -0.3)}},
                {"f": 24, "euler": {"spine_02": (0, 0, 0)}, "aim_l": {"upperarm": (0.4, -0.35, -0.75), "lowerarm": (0.3, -0.75, -0.2)}, "aim_r": {"upperarm": (-0.4, -0.35, -0.75), "lowerarm": (-0.3, -0.75, -0.2)}},
            ],
        ),
        24,
    )
    # Ultimate (Lailat L-Koussouf): Levitate -> Twin sabers raised to Black Sun -> Cataclysmic ground plunge!
    actions_out["Ultimate"] = (
        create_keyed_combat_action(
            rig, idle_act, "Ultimate", 38,
            [
                {"f": 0, "pelvis_dz": 0.0, "euler": {"spine_02": (14, 0, 0)}, "aim_r": {"upperarm": (-0.5, -0.4, -0.7), "lowerarm": (-0.3, -0.7, -0.4)}, "aim_l": {"upperarm": (0.5, -0.4, -0.7), "lowerarm": (0.3, -0.7, -0.4)}},
                {"f": 10, "pelvis_dz": 0.42, "euler": {"spine_02": (-16, 0, 0)}, "aim_r": {"upperarm": (-0.65, -0.15, 0.75), "lowerarm": (-0.35, -0.15, 0.92)}, "aim_l": {"upperarm": (0.65, -0.15, 0.75), "lowerarm": (0.35, -0.15, 0.92)}},
                {"f": 18, "pelvis_dz": 0.56, "euler": {"spine_02": (-22, 0, 0)}, "aim_r": {"upperarm": (-0.25, -0.25, 0.94), "lowerarm": (-0.1, -0.2, 0.97)}, "aim_l": {"upperarm": (0.25, -0.25, 0.94), "lowerarm": (0.1, -0.2, 0.97)}},
                {"f": 25, "pelvis_dz": -0.22, "euler": {"spine_02": (34, 0, 0)}, "aim_r": {"upperarm": (-0.28, -0.68, -0.68), "lowerarm": (-0.18, -0.58, -0.79)}, "aim_l": {"upperarm": (0.28, -0.68, -0.68), "lowerarm": (0.18, -0.58, -0.79)}},
                {"f": 32, "pelvis_dz": -0.14, "euler": {"spine_02": (20, 0, 0)}, "aim_r": {"upperarm": (-0.82, -0.35, -0.45), "lowerarm": (-0.75, -0.45, -0.45)}, "aim_l": {"upperarm": (0.82, -0.35, -0.45), "lowerarm": (0.75, -0.45, -0.45)}},
                {"f": 38, "pelvis_dz": 0.0, "euler": {"spine_02": (0, 0, 0)}, "aim_r": {"upperarm": (-0.4, -0.35, -0.75), "lowerarm": (-0.3, -0.75, -0.2)}, "aim_l": {"upperarm": (0.4, -0.35, -0.75), "lowerarm": (0.3, -0.75, -0.2)}},
            ],
        ),
        38,
    )

    def anim_tariq_scarf(r: bpy.types.Object, cname: str, end_f: int) -> None:
        pb = r.pose.bones["ScarfTail"]
        amp = {"Idle": 0.14, "Walk": 0.24, "Run": 0.42, "Dodge": 0.55, "Ultimate": 0.65}.get(cname, 0.34)
        lift = 0.28 if cname in ("Run", "Dodge", "Slash3", "Ultimate") else 0.08
        for k in range(9):
            ph = 2.0 * pi * k / 8.0
            pb.rotation_quaternion = Quaternion((1, 0, 0), lift + amp * 0.55 * cos(ph)) @ Quaternion((0, 0, 1), amp * sin(ph))
            pb.keyframe_insert("rotation_quaternion", frame=round(k * end_f / 8.0))

    return bake_uniform_scale_and_export(
        rig, "Tariq_JinnBlade", actions_out, OUT_DIR / "tariq.glb", world_scale=1.06, secondary_anim_fn=anim_tariq_scarf
    )


# =============================================================================
# 7. CHARACTER 2: STALKER — RAMAD STALKER (ASH-JINN DEMON)
# =============================================================================


def build_stalker() -> dict:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    rig, base_clips = load_rig_and_clips(
        "Stalker_Rig",
        [
            ("Idle", "Idle_zombie", False),
            ("Walk", "Walk_zombie_forwards", False),
            ("Attack", "Strike_zombie_scratch", True),
            ("Hit", "Hit_knockback", False),
            ("Death", "Death_fall_backwards", False),
        ],
    )

    mat_charred = create_cursed_arm_material("Stalker_AshFlesh")
    mat_shroud = create_ash_cloth_material("Stalker_AshShroud", tint=(0.11, 0.105, 0.125), ember_hem=True)
    mat_skull = create_skull_mask_material("Stalker_SkullMask")
    mat_horn = create_solid_pbr("Stalker_ObsidianHorn", (0.09, 0.085, 0.105), metallic=0.45, roughness=0.28)
    mat_claw = create_jinn_blade_material("Stalker_MoltenClaw", glow_color=(1.0, 0.44, 0.06))
    mat_eye = create_solid_pbr("Stalker_BurnEye", (1.0, 0.62, 0.08), emissive=(1.0, 0.54, 0.04), emissive_strength=5.5)

    # 1. Gaunt sinewy warped ash-demon body
    load_and_fit_male_body(
        rig,
        arm_left_mat=mat_charred,
        arm_right_mat=mat_charred,
        torso_mat=mat_charred,
        legs_mat=mat_shroud,
        skin_mat=mat_charred,
        width_scale=0.92,
        depth_scale=0.90,
        gaunt_factor=0.65,
        decimate_ratio=0.58,
    )

    # 2. Horned Carved Obsidian-and-Gold Skull Mask + Burning Amber Eyes
    make_loft_shell(
        rig, "Stalker_SkullMask",
        [
            (1.56, 0.068, 0.088, -0.014),
            (1.63, 0.088, 0.114, -0.010),
            (1.71, 0.100, 0.122, -0.002),
            (1.78, 0.092, 0.112, 0.008),
            (1.83, 0.058, 0.072, 0.012),
        ],
        mat_skull, lambda x, y, z: {"Head": 1.0}, segs=20, cap_top=True, cap_bottom=True,
    )
    # Recessed burning amber demon eyes
    for side in (-1.0, 1.0):
        make_loft_shell(
            rig, f"Stalker_Eye_{side}",
            [(1.682, 0.016, 0.016, -0.124), (1.700, 0.022, 0.018, -0.126), (1.716, 0.014, 0.014, -0.124)],
            mat_eye, lambda x, y, z: {"Head": 1.0}, segs=10, x_offset=side * 0.036, cap_top=True, cap_bottom=True,
        )
        # Sweeping curved obsidian-gold Jinn horns!
        horn_path = [
            (
                side * (0.065 + 0.135 * u + 0.04 * sin(u * pi)),
                -0.055 + 0.18 * (u ** 1.25),
                1.765 + 0.24 * (u ** 0.9) - 0.06 * (u ** 2.6),
            )
            for u in np.linspace(0.0, 1.0, 10)
        ]
        make_tube_strand(
            rig, f"Stalker_Horn_{side}", horn_path,
            lambda u: 0.028 * (1.0 - 0.88 * (u ** 1.15)),
            mat_horn, lambda u, c: {"Head": 1.0}, sides=7,
        )

    # 3. Jagged Obsidian Spine Spikes erupting down the back!
    for k, z_s in enumerate([1.44, 1.35, 1.26, 1.17]):
        length = 0.13 - 0.018 * k
        make_tube_strand(
            rig, f"Stalker_SpineSpike_{k}",
            [(0.0, 0.13, z_s), (0.0, 0.13 + length * 0.75, z_s + length * 0.55), (0.0, 0.13 + length, z_s + length * 0.82)],
            lambda u: 0.020 * (1.0 - 0.92 * u),
            mat_horn, lambda u, c, _z=z_s: torso_weights(_z), sides=5,
        )

    # 4. Shredded Charcoal Ash-Cloth Shrouds (ragged cowl + tattered hip strips + arm wraps)
    make_loft_shell(
        rig, "Stalker_RaggedCowl",
        [(1.26, 0.245, 0.195, 0.025), (1.42, 0.215, 0.175, 0.022), (1.53, 0.130, 0.125, 0.015)],
        mat_shroud, lambda x, y, z: torso_weights(z), segs=22, fold_amp=0.08, tatter_amp=0.16, tatter_freq=9.0,
    )
    make_loft_shell(
        rig, "Stalker_TatteredSkirt",
        [(0.34, 0.265, 0.215, 0.03), (0.68, 0.210, 0.175, 0.022), (1.02, 0.168, 0.140, 0.018)],
        mat_shroud,
        lambda x, y, z: {"pelvis": 0.45 + 0.55 * smooth(z, 0.34, 1.02), "thigh_l": 0.275 * (1.0 - smooth(z, 0.34, 1.02)), "thigh_r": 0.275 * (1.0 - smooth(z, 0.34, 1.02))},
        segs=24, fold_amp=0.10, tatter_amp=0.20, tatter_freq=10.0,
    )

    # 5. Elongated Molten-Tipped Demon Claws on both hands!
    for side in (-1.0, 1.0):
        bname = "hand_l" if side > 0 else "hand_r"
        for fi, off_y in enumerate([-0.032, -0.010, 0.012, 0.034]):
            claw_path = [
                (
                    side * (0.76 + 0.24 * u),
                    0.065 + off_y - 0.045 * (u ** 1.6),
                    1.455 + 0.015 * sin(u * pi) - 0.04 * (u ** 1.8),
                )
                for u in np.linspace(0.0, 1.0, 6)
            ]
            make_tube_strand(
                rig, f"Stalker_Claw_{bname}_{fi}", claw_path,
                lambda u: 0.012 * (1.0 - 0.90 * u),
                mat_claw, lambda u, c, _b=bname: {_b: 1.0}, sides=5,
            )

    actions_out = {
        "Idle": (base_clips["Idle"], int(round(base_clips["Idle"].frame_range[1]))),
        "Walk": (base_clips["Walk"], int(round(base_clips["Walk"].frame_range[1]))),
        "Attack": (base_clips["Attack"], trim_and_speed_action(base_clips["Attack"], speed_mult=1.45)),
        "Hit": (base_clips["Hit"], int(round(base_clips["Hit"].frame_range[1]))),
        "Death": (base_clips["Death"], int(round(base_clips["Death"].frame_range[1]))),
    }
    return bake_uniform_scale_and_export(rig, "Ramad_Stalker", actions_out, OUT_DIR / "stalker.glb", world_scale=1.00)


# =============================================================================
# 8. CHARACTER 3: SENTINEL — HARIS AL-NHAS (GILDED BRASS COLOSSUS, 1.35x)
# =============================================================================


def build_sentinel() -> dict:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    rig, base_clips = load_rig_and_clips(
        "Sentinel_Rig",
        [
            ("Idle", "Idle_with_a_sword", False),
            ("Walk", "Walk_forwards", False),
            ("Attack", "Sword_slash", True),
            ("Block", "Block_with_the_sword", False),
            ("Hit", "Hit_to_the_chest", False),
            ("Death", "Death_fall_backwards", False),
        ],
    )

    mat_brass_armor = create_moroccan_armor_material(
        "Sentinel_BrassPlate", base_dark=(0.14, 0.14, 0.18), gold_tint=(0.84, 0.62, 0.25), brass_dominant=True
    )
    mat_obs_armor = create_moroccan_armor_material(
        "Sentinel_ObsidianPlate", base_dark=(0.13, 0.15, 0.20), gold_tint=(0.90, 0.68, 0.28), brass_dominant=False
    )
    mat_gold = create_solid_pbr("Sentinel_GoldTrim", (0.92, 0.70, 0.30), metallic=0.94, roughness=0.22)
    mat_furnace = create_solid_pbr("Sentinel_FurnaceCore", (1.0, 0.52, 0.08), emissive=(1.0, 0.48, 0.05), emissive_strength=5.2)
    mat_blade = create_jinn_blade_material("Sentinel_HalberdEdge", glow_color=(1.0, 0.56, 0.10))
    mat_under = create_leather_material("Sentinel_UnderArmor", tint=(0.12, 0.11, 0.13))

    # 1. Bulky broad-shouldered heroic warrior base
    load_and_fit_male_body(
        rig,
        arm_left_mat=mat_obs_armor,
        arm_right_mat=mat_obs_armor,
        torso_mat=mat_under,
        legs_mat=mat_under,
        skin_mat=mat_under,
        width_scale=1.18,
        depth_scale=1.16,
        decimate_ratio=0.52,
    )

    # 2. Heavy Layered Hammered Antique Brass Cuirass + Glowing Furnace Core!
    make_loft_shell(
        rig, "Sentinel_Cuirass",
        [
            (1.00, 0.215, 0.175, 0.015),
            (1.16, 0.238, 0.195, 0.014),
            (1.33, 0.275, 0.218, 0.012),
            (1.47, 0.235, 0.182, 0.018),
        ],
        mat_brass_armor, lambda x, y, z: torso_weights(z), segs=22, uv_scale=(2.0, 1.5), thickness=0.016,
    )
    # Recessed chest furnace core + Moroccan 8-point brass cage star!
    make_loft_shell(
        rig, "Sentinel_FurnaceCore",
        [(1.21, 0.058, 0.045, -0.205), (1.28, 0.075, 0.055, -0.212), (1.35, 0.055, 0.045, -0.205)],
        mat_furnace, lambda x, y, z: {"spine_02": 0.5, "spine_03": 0.5}, segs=14, cap_top=True, cap_bottom=True,
    )
    make_torus_ring(rig, "Sentinel_CoreRim", (0.0, -0.212, 1.28), 0.088, 0.016, (pi * 0.5, 0.0, 0.0), mat_gold, {"spine_02": 0.5, "spine_03": 0.5})
    make_star_medallion(
        rig, "Sentinel_CoreStar", (0.0, -0.224, 1.28), (0.0, -1.0, 0.0), (0.0, 0.0, 1.0),
        0.078, 0.042, 0.014, mat_obs_armor, {"spine_02": 0.5, "spine_03": 0.5},
    )

    # 3. Heavy Layered Armored Faulds / Tassets & Flanged Greaves
    make_loft_shell(
        rig, "Sentinel_Faulds",
        [(0.66, 0.285, 0.235, 0.025), (0.85, 0.258, 0.210, 0.020), (1.03, 0.232, 0.188, 0.016)],
        mat_obs_armor,
        lambda x, y, z: {"pelvis": smooth(z, 0.64, 1.02), "thigh_l": 0.5 * (1.0 - smooth(z, 0.64, 1.02)), "thigh_r": 0.5 * (1.0 - smooth(z, 0.64, 1.02))},
        segs=20, thickness=0.014,
    )
    for side in (-1, 1):
        lr = "_l" if side > 0 else "_r"
        x_leg = side * 0.125
        make_loft_shell(
            rig, f"Sentinel_Greave{lr}",
            [(0.01, 0.072, 0.155, -0.022), (0.09, 0.066, 0.105, 0.020), (0.24, 0.076, 0.082, 0.036), (0.44, 0.094, 0.098, 0.034), (0.56, 0.098, 0.102, 0.030)],
            mat_brass_armor, lambda x, y, z, _lr=lr: leg_weights(z, _lr),
            segs=16, x_offset=x_leg, cap_bottom=True, thickness=0.010,
        )
        make_beveled_plate(
            rig, f"Sentinel_Knee{lr}",
            [(x_leg - 0.068, -0.062, 0.48), (x_leg + 0.068, -0.062, 0.48), (x_leg + 0.072, -0.056, 0.62), (x_leg - 0.072, -0.056, 0.62)],
            0.018, mat_gold, {"thigh" + lr: 0.45, "calf" + lr: 0.55}, curve_out=0.024,
        )

    # 4. Twin Oversized Spiked Brass-and-Obsidian Shoulder Pauldrons
    for side in (-1, 1):
        lr = "_l" if side > 0 else "_r"
        for tier, (x0, x1, r) in enumerate([(0.17, 0.34, 0.155), (0.29, 0.43, 0.125)]):
            make_arm_sleeve_shell(
                rig, f"Sentinel_Pauldron{lr}_{tier}", side=side,
                x_rings=[(x0, r * 0.92, r * 0.98), ((x0 + x1) * 0.5, r * 1.16, r * 1.22), (x1, r * 0.95, r * 0.90)],
                material=mat_brass_armor if tier == 0 else mat_obs_armor,
                segs=16, arc=(-0.35 * pi, 1.35 * pi), thickness=0.015,
            )
        # Pauldron spikes
        for sp_i, (dy, dz) in enumerate([(0.0, 0.22), (-0.06, 0.15), (0.06, 0.15)]):
            make_tube_strand(
                rig, f"Sentinel_PSpike{lr}_{sp_i}",
                [(side * 0.27, 0.065 + dy * 0.4, 1.58), (side * 0.35, 0.065 + dy, 1.58 + dz)],
                lambda u: 0.024 * (1.0 - 0.9 * u),
                mat_gold, lambda u, c, _lr=lr: {"upperarm" + _lr: 0.85, "clavicle" + _lr: 0.15}, sides=6,
            )
        # Heavy forearm vambraces
        make_arm_sleeve_shell(
            rig, f"Sentinel_Vambrace{lr}", side=side,
            x_rings=[(0.47, 0.082, 0.082), (0.68, 0.064, 0.064)],
            material=mat_brass_armor, segs=14, thickness=0.010,
        )

    # 5. Tall Crested Moroccan Bronze War Helm + Glowing Visor Slit
    make_loft_shell(
        rig, "Sentinel_Helm",
        [
            (1.54, 0.125, 0.135, 0.012),
            (1.64, 0.132, 0.145, 0.012),
            (1.75, 0.128, 0.138, 0.015),
            (1.86, 0.095, 0.105, 0.018),
            (1.98, 0.028, 0.032, 0.020),
        ],
        mat_brass_armor, lambda x, y, z: {"Head": 1.0}, segs=20, cap_top=True, cap_bottom=True, thickness=0.010,
    )
    # Glowing visor slit + crescent helm crest
    make_loft_shell(
        rig, "Sentinel_VisorGlow",
        [(1.675, 0.134, 0.148, 0.010), (1.702, 0.136, 0.150, 0.010)],
        mat_furnace, lambda x, y, z: {"Head": 1.0}, arc=(-0.62, 0.62), segs=12,
    )
    # Sweeping crescent horn crest atop helm
    crest_path = [(0.16 * sin(a), 0.018, 1.98 + 0.14 * (1.0 - cos(a))) for a in np.linspace(-1.35, 1.35, 13)]
    make_tube_strand(
        rig, "Sentinel_HelmCrest", crest_path,
        lambda u: 0.022 * (1.0 - 0.65 * abs(2.0 * u - 1.0)),
        mat_gold, lambda u, c: {"Head": 1.0}, sides=6,
    )

    # 6. TOWERING 8-POINT MOROCCAN STAR TOWER SHIELD on Left Forearm (lowerarm_l)
    sh_w = {"lowerarm_l": 0.7, "hand_l": 0.3}
    # Shield aligned along left forearm (+X) with face pointing outward-forward (+Z/-Y diagonal)
    sc = Vector((0.60, 0.00, 1.54))
    s_n = Vector((0.0, -0.74, 0.67)).normalized()   # shield front normal
    s_up = Vector((1.0, 0.0, 0.0))                 # shield vertical axis along forearm!
    s_rt = s_n.cross(s_up).normalized()
    # Hexagonal Moroccan arched fortress shield silhouette
    hw, hh = 0.28, 0.54
    corners_2d = [(-hw * 0.72, -hh), (hw * 0.72, -hh), (hw, hh * 0.55), (-hw, hh * 0.55)]
    c3 = [tuple(sc + s_rt * x + s_up * y) for x, y in corners_2d]
    make_beveled_plate(rig, "Sentinel_TowerShield", c3, 0.036, mat_obs_armor, sh_w, curve_out=0.035)
    # Pointed upper arch crown of shield
    arch_c = [
        tuple(sc + s_rt * (-hw) + s_up * (hh * 0.52)),
        tuple(sc + s_rt * hw + s_up * (hh * 0.52)),
        tuple(sc + s_rt * (hw * 0.45) + s_up * (hh * 1.08)),
        tuple(sc + s_rt * (-hw * 0.45) + s_up * (hh * 1.08)),
    ]
    make_beveled_plate(rig, "Sentinel_ShieldArch", arch_c, 0.036, mat_brass_armor, sh_w, curve_out=0.028)
    # Embossed glowing 8-point Moroccan star centerpiece on shield face!
    make_star_medallion(
        rig, "Sentinel_ShieldStar", tuple(sc + s_n * 0.062), tuple(s_n), tuple(s_up),
        outer_r=0.22, inner_r=0.115, depth=0.032, material=mat_gold, weight=sh_w,
    )
    make_star_medallion(
        rig, "Sentinel_ShieldStarCore", tuple(sc + s_n * 0.088), tuple(s_n), tuple(s_up),
        outer_r=0.095, inner_r=0.055, depth=0.022, material=mat_furnace, weight=sh_w,
    )

    # 7. HEAVY CRESCENT HALBERD in Right Hand (hand_r)
    hw_r = {"hand_r": 1.0}
    ho = Vector((-0.745, 0.065, 1.456))
    hfwd = Vector((-0.08, -0.99, 0.06)).normalized()
    hedge = Vector((0.0, 0.06, 1.0)).normalized()
    # Long reinforced polearm shaft
    shaft_path = [tuple(ho + hfwd * (-0.52 + 1.98 * u)) for u in np.linspace(0.0, 1.0, 10)]
    make_tube_strand(rig, "Sentinel_HalberdShaft", shaft_path, lambda u: 0.024, mat_brass_armor, lambda u, c: hw_r, sides=8)
    # Spear pike tip
    make_tube_strand(
        rig, "Sentinel_HalberdTip",
        [tuple(ho + hfwd * 1.44), tuple(ho + hfwd * 1.78)],
        lambda u: 0.038 * (1.0 - 0.92 * u),
        mat_blade, lambda u, c: hw_r, sides=4,
    )
    # Giant curved crescent axe head with molten edge!
    axe_verts, axe_uvs, axe_faces = [], [], []
    hside = hfwd.cross(hedge).normalized()
    for i in range(11):
        u = i / 10.0
        ang = (u - 0.5) * 2.15
        p_in = ho + hfwd * (1.16 + 0.16 * sin(ang)) + hedge * (0.04 + 0.08 * cos(ang))
        p_out = ho + hfwd * (1.16 + 0.34 * sin(ang)) + hedge * (0.04 + 0.32 * cos(ang))
        p_mid_r = p_in.lerp(p_out, 0.45) + hside * 0.016
        p_mid_l = p_in.lerp(p_out, 0.45) - hside * 0.016
        for pt, uv in [(p_in, (u, 0.05)), (p_mid_r, (u, 0.45)), (p_out, (u, 0.98)), (p_mid_l, (u, 0.45))]:
            axe_verts.append((pt.x, pt.y, pt.z))
            axe_uvs.append(uv)
        if i > 0:
            b = i * 4
            p0 = b - 4
            for k in range(4):
                k2 = (k + 1) % 4
                axe_faces.append((p0 + k, p0 + k2, b + k2, b + k))
    create_piece(rig, "Sentinel_HalberdBlade", axe_verts, axe_faces, mat_blade, [hw_r] * len(axe_verts), axe_uvs, smooth_shade=False)

    actions_out = {
        "Idle": (base_clips["Idle"], int(round(base_clips["Idle"].frame_range[1]))),
        "Walk": (base_clips["Walk"], int(round(base_clips["Walk"].frame_range[1]))),
        "Attack": (base_clips["Attack"], trim_and_speed_action(base_clips["Attack"], speed_mult=1.10)),
        "Block": (base_clips["Block"], int(round(base_clips["Block"].frame_range[1]))),
        "Hit": (base_clips["Hit"], int(round(base_clips["Hit"].frame_range[1]))),
        "Death": (base_clips["Death"], int(round(base_clips["Death"].frame_range[1]))),
    }
    return bake_uniform_scale_and_export(rig, "Haris_AlNhas", actions_out, OUT_DIR / "sentinel.glb", world_scale=1.35)


# =============================================================================
# 9. CHARACTER 4: WEAVER — KAHIN AL-ZALAM (ECLIPSE WEAVER SORCERER, 1.12x)
# =============================================================================


def build_weaver() -> dict:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    rig, base_clips = load_rig_and_clips(
        "Weaver_Rig",
        [
            ("Idle", "Idle_with_a_sword", False),
            ("Walk", "Walk_forwards", False),
            ("Hit", "Hit_knockback", False),
            ("Death", "Death_fall_backwards", False),
        ],
    )
    add_custom_bone(rig, "Astrolabe", (0.0, 0.08, 1.62), (0.0, 0.08, 1.98), "spine_03")

    mat_robe = create_indigo_brocade_material("Weaver_IndigoBrocade")
    mat_dark = create_ash_cloth_material("Weaver_DarkVestment", tint=(0.09, 0.11, 0.22), ember_hem=False)
    mat_gold = create_solid_pbr("Weaver_GildedBrass", (0.90, 0.70, 0.30), metallic=0.92, roughness=0.22)
    mat_mask = create_moroccan_armor_material("Weaver_LunarMask", base_dark=(0.14, 0.16, 0.28), gold_tint=(0.94, 0.74, 0.34), brass_dominant=True)
    mat_arcane = create_solid_pbr("Weaver_ArcaneGlow", (0.86, 0.56, 1.0), emissive=(0.82, 0.44, 1.0), emissive_strength=5.0)
    mat_sun = create_solid_pbr("Weaver_GoldGlow", (1.0, 0.78, 0.25), emissive=(1.0, 0.70, 0.18), emissive_strength=5.2)

    # 1. Tall slender mystic base body
    load_and_fit_male_body(
        rig,
        arm_left_mat=mat_dark,
        arm_right_mat=mat_dark,
        torso_mat=mat_dark,
        legs_mat=mat_dark,
        skin_mat=mat_dark,
        width_scale=0.92,
        depth_scale=0.92,
        decimate_ratio=0.48,
    )

    # 2. Flowing Layered Indigo-and-Gold Mystic Vestments & Split Robe Skirt
    make_loft_shell(
        rig, "Weaver_RobeSkirt",
        [
            (0.05, 0.42, 0.36, 0.045),
            (0.45, 0.34, 0.29, 0.032),
            (0.82, 0.25, 0.21, 0.022),
            (1.06, 0.19, 0.16, 0.018),
            (1.36, 0.20, 0.16, 0.018),
            (1.50, 0.15, 0.13, 0.020),
        ],
        mat_robe,
        lambda x, y, z: torso_weights(z) if z > 0.96 else {"pelvis": 0.40 + 0.60 * smooth(z, 0.05, 0.96), "thigh_l": 0.30 * (1.0 - smooth(z, 0.05, 0.96)), "thigh_r": 0.30 * (1.0 - smooth(z, 0.05, 0.96))},
        segs=26, fold_amp=0.07, fold_freq=10.0, uv_scale=(2.5, 2.0),
    )
    # Embroidered front/back stole tabard & shoulder mantle
    make_loft_shell(
        rig, "Weaver_ShoulderMantle",
        [(1.28, 0.29, 0.23, 0.025), (1.44, 0.23, 0.18, 0.022), (1.53, 0.14, 0.13, 0.018)],
        mat_robe, lambda x, y, z: torso_weights(z), segs=22, fold_amp=0.05, thickness=0.008,
    )
    # Flared mystic sleeves
    for side in (-1, 1):
        make_arm_sleeve_shell(
            rig, f"Weaver_Sleeve_{side}", side=side,
            x_rings=[(0.24, 0.085, 0.085), (0.48, 0.095, 0.115), (0.68, 0.125, 0.165)],
            material=mat_robe, segs=16,
        )

    # 3. Hooded Gilded Lunar Mask with Luminous Violet-Gold Eyes
    make_loft_shell(
        rig, "Weaver_Hood",
        [
            (1.52, 0.145, 0.155, 0.018),
            (1.66, 0.158, 0.175, 0.012),
            (1.79, 0.138, 0.162, 0.028),
            (1.88, 0.075, 0.115, 0.075),
            (1.94, 0.018, 0.025, 0.145),
        ],
        mat_dark, lambda x, y, z: {"Head": 1.0}, arc=(-2.85, 2.85), segs=22, cap_top=True, thickness=0.008,
    )
    # Sleek sculpted antique gold eclipse face mask
    make_loft_shell(
        rig, "Weaver_LunarMask",
        [(1.58, 0.072, 0.102, -0.015), (1.68, 0.092, 0.118, -0.018), (1.77, 0.082, 0.106, -0.012)],
        mat_mask, lambda x, y, z: {"Head": 1.0}, arc=(-1.15, 1.15), segs=16, thickness=0.007,
    )
    for side in (-1.0, 1.0):
        make_loft_shell(
            rig, f"Weaver_Eye_{side}",
            [(1.682, 0.018, 0.014, -0.134), (1.696, 0.020, 0.014, -0.136)],
            mat_arcane, lambda x, y, z: {"Head": 1.0}, segs=8, x_offset=side * 0.032, cap_top=True, cap_bottom=True,
        )

    # 4. FLOATING GOLDEN ASTROLABE COLLAR RINGS (orbiting via Astrolabe bone!)
    astro_w = {"Astrolabe": 1.0}
    make_torus_ring(rig, "Weaver_AstroOuter", (0.0, 0.16, 1.68), 0.36, 0.014, (pi * 0.44, 0.15, 0.0), mat_gold, astro_w, 32, 8)
    make_torus_ring(rig, "Weaver_AstroMid", (0.0, 0.16, 1.68), 0.27, 0.011, (pi * 0.56, -0.25, 0.3), mat_gold, astro_w, 28, 6)
    make_torus_ring(rig, "Weaver_AstroInner", (0.0, 0.16, 1.68), 0.18, 0.009, (pi * 0.48, 0.35, -0.2), mat_arcane, astro_w, 24, 6)
    # 4 glowing celestial star nodes on the outer astrolabe ring
    for k in range(4):
        ang = k * pi * 0.5 + 0.4
        make_star_medallion(
            rig, f"Weaver_AstroNode_{k}",
            (0.36 * cos(ang), 0.16, 1.68 + 0.36 * sin(ang)), (0.0, -1.0, 0.0), (0.0, 0.0, 1.0),
            0.048, 0.022, 0.016, mat_sun, astro_w, points=4,
        )

    # 5. ORNATE CRESCENT ECLIPSE STAFF in Right Hand (hand_r)
    sw = {"hand_r": 1.0}
    so = Vector((-0.745, 0.065, 1.456))
    sfwd = Vector((-0.06, -0.99, 0.10)).normalized()
    sup = Vector((0.0, 0.10, 1.0)).normalized()
    staff_path = [tuple(so + sfwd * (-0.65 + 1.95 * u) + sup * (0.015 * sin(u * pi * 5.0))) for u in np.linspace(0.0, 1.0, 14)]
    make_tube_strand(rig, "Weaver_StaffShaft", staff_path, lambda u: 0.018 + 0.006 * u, mat_gold, lambda u, c: sw, sides=8)
    # Crescent moon crown + glowing eclipse orb at staff head!
    head_c = so + sfwd * 1.42
    crescent = [tuple(head_c + sfwd * (-0.12 * cos(a)) + sup * (0.16 * sin(a))) for a in np.linspace(-2.1, 2.1, 15)]
    make_tube_strand(rig, "Weaver_StaffCrescent", crescent, lambda u: 0.022 * (1.0 - 0.72 * abs(2.0 * u - 1.0)), mat_gold, lambda u, c: sw, sides=6)
    make_loft_shell(
        rig, "Weaver_StaffOrb",
        [(head_c.z - 0.065, 0.02, 0.02, head_c.y), (head_c.z, 0.068, 0.068, head_c.y), (head_c.z + 0.065, 0.02, 0.02, head_c.y)],
        mat_arcane, lambda x, y, z: sw, segs=12, x_offset=head_c.x, cap_top=True, cap_bottom=True,
    )

    # 6. Animations (Idle, Walk, custom Arcane Cast Attack, Hit, Death)
    idle_act = base_clips["Idle"]
    attack_act = create_keyed_combat_action(
        rig, idle_act, "Attack", 28,
        [
            {"f": 0, "euler": {"spine_02": (0, 0, 0)}, "aim_r": {"upperarm": (-0.4, -0.4, -0.6), "lowerarm": (-0.3, -0.8, 0.2)}, "aim_l": {"upperarm": (0.4, -0.3, -0.7), "lowerarm": (0.2, -0.7, -0.1)}},
            {"f": 8, "euler": {"spine_02": (-14, 0, -16)}, "aim_r": {"upperarm": (-0.55, -0.35, 0.72), "lowerarm": (-0.25, -0.35, 0.90)}, "aim_l": {"upperarm": (0.55, -0.45, 0.45), "lowerarm": (0.25, -0.75, 0.55)}},
            {"f": 16, "euler": {"spine_02": (16, 0, 14)}, "aim_r": {"upperarm": (-0.25, -0.92, 0.25), "lowerarm": (-0.12, -0.96, 0.22)}, "aim_l": {"upperarm": (0.18, -0.95, 0.18), "lowerarm": (0.08, -0.98, 0.14)}},
            {"f": 28, "euler": {"spine_02": (0, 0, 0)}, "aim_r": {"upperarm": (-0.4, -0.4, -0.6), "lowerarm": (-0.3, -0.8, 0.2)}, "aim_l": {"upperarm": (0.4, -0.3, -0.7), "lowerarm": (0.2, -0.7, -0.1)}},
        ],
    )
    actions_out = {
        "Idle": (idle_act, int(round(idle_act.frame_range[1]))),
        "Walk": (base_clips["Walk"], int(round(base_clips["Walk"].frame_range[1]))),
        "Attack": (attack_act, 28),
        "Hit": (base_clips["Hit"], int(round(base_clips["Hit"].frame_range[1]))),
        "Death": (base_clips["Death"], int(round(base_clips["Death"].frame_range[1]))),
    }

    def anim_astrolabe(r: bpy.types.Object, cname: str, end_f: int) -> None:
        pb = r.pose.bones["Astrolabe"]
        speed = 2.0 if cname == "Attack" else 1.0
        for k in range(9):
            ph = 2.0 * pi * speed * k / 8.0
            pb.rotation_quaternion = Quaternion((0, 1, 0), ph) @ Quaternion((1, 0, 0), 0.14 * sin(ph))
            pb.keyframe_insert("rotation_quaternion", frame=round(k * end_f / 8.0))

    return bake_uniform_scale_and_export(
        rig, "Kahin_AlZalam", actions_out, OUT_DIR / "weaver.glb", world_scale=1.06, secondary_anim_fn=anim_astrolabe
    )


# =============================================================================
# 10. CHARACTER 5: SULTAN AL-GHAMAM — TOWERING ECLIPSE SOVEREIGN BOSS (1.85x)
# =============================================================================


def build_sultan() -> dict:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    rig, base_clips = load_rig_and_clips(
        "Sultan_Rig",
        [
            ("Idle", "Idle_with_a_sword", False),
            ("Walk", "Walk_forwards", False),
            ("Attack", "Sword_slash", True),
            ("Hit", "Hit_to_the_chest", False),
            ("Death", "Death_fall_backwards", False),
        ],
    )
    add_custom_bone(rig, "CrownHalo", (0.0, 0.02, 1.92), (0.0, 0.02, 2.25), "Head")
    add_custom_bone(rig, "Mantle", (0.0, 0.20, 1.46), (0.0, 0.42, 0.55), "spine_03")

    mat_royal_plate = create_moroccan_armor_material(
        "Sultan_RoyalObsidianPlate", base_dark=(0.11, 0.12, 0.18), gold_tint=(0.94, 0.72, 0.28), filigree_density=1.2, brass_dominant=False
    )
    mat_gold = create_solid_pbr("Sultan_ImperialGold", (0.95, 0.73, 0.28), metallic=0.95, roughness=0.20)
    mat_mantle = create_indigo_brocade_material("Sultan_RoyalMantle")
    mat_eclipse_glow = create_solid_pbr("Sultan_EclipseFire", (1.0, 0.62, 0.12), emissive=(1.0, 0.56, 0.08), emissive_strength=5.6)
    mat_glaive_blade = create_jinn_blade_material("Sultan_GlaiveBlade", glow_color=(1.0, 0.54, 0.10))
    mat_under = create_leather_material("Sultan_UnderPlate", tint=(0.10, 0.10, 0.14))

    # 1. Colossal imperial god-king physique
    load_and_fit_male_body(
        rig,
        arm_left_mat=mat_royal_plate,
        arm_right_mat=mat_royal_plate,
        torso_mat=mat_under,
        legs_mat=mat_under,
        skin_mat=mat_under,
        width_scale=1.15,
        depth_scale=1.12,
        decimate_ratio=0.52,
    )

    # 2. Royal Gilded Obsidian Plate Cuirass + Glowing Eclipse Chest Sigil
    make_loft_shell(
        rig, "Sultan_Cuirass",
        [
            (1.00, 0.210, 0.172, 0.015),
            (1.16, 0.232, 0.188, 0.014),
            (1.34, 0.270, 0.212, 0.012),
            (1.48, 0.232, 0.178, 0.018),
        ],
        mat_royal_plate, lambda x, y, z: torso_weights(z), segs=24, uv_scale=(2.0, 1.5), thickness=0.015,
    )
    make_star_medallion(
        rig, "Sultan_ChestSigil", (0.0, -0.214, 1.30), (0.0, -1.0, 0.0), (0.0, 0.0, 1.0),
        0.105, 0.052, 0.022, mat_gold, {"spine_02": 0.4, "spine_03": 0.6},
    )
    make_star_medallion(
        rig, "Sultan_ChestSigilCore", (0.0, -0.230, 1.30), (0.0, -1.0, 0.0), (0.0, 0.0, 1.0),
        0.056, 0.032, 0.014, mat_eclipse_glow, {"spine_02": 0.4, "spine_03": 0.6},
    )

    # 3. Massive Winged Imperial Pauldrons & Spiked Gauntlets
    for side in (-1, 1):
        lr = "_l" if side > 0 else "_r"
        for tier, (x0, x1, r) in enumerate([(0.16, 0.34, 0.165), (0.28, 0.44, 0.130)]):
            make_arm_sleeve_shell(
                rig, f"Sultan_Pauldron{lr}_{tier}", side=side,
                x_rings=[(x0, r * 0.94, r * 1.02), ((x0 + x1) * 0.5, r * 1.20, r * 1.26), (x1, r * 0.96, r * 0.92)],
                material=mat_royal_plate if tier == 0 else mat_gold,
                segs=16, arc=(-0.35 * pi, 1.35 * pi), thickness=0.016,
            )
        # Dramatic sweeping gilded wing-fins rising off both pauldrons!
        for fin_i, (dz_fin, dy_fin, fin_len) in enumerate([(0.34, 0.06, 0.36), (0.24, 0.12, 0.28)]):
            fin_path = [
                (side * (0.25 + fin_len * u), 0.08 + dy_fin * u, 1.56 + dz_fin * (u ** 0.85))
                for u in np.linspace(0.0, 1.0, 7)
            ]
            make_tube_strand(
                rig, f"Sultan_PauldronWing{lr}_{fin_i}", fin_path,
                lambda u: 0.030 * (1.0 - 0.85 * u),
                mat_gold, lambda u, c, _lr=lr: {"upperarm" + _lr: 0.75, "clavicle" + _lr: 0.25}, sides=5, flatten_y=0.42,
            )
        make_arm_sleeve_shell(
            rig, f"Sultan_Gauntlet{lr}", side=side,
            x_rings=[(0.48, 0.082, 0.082), (0.69, 0.064, 0.064)],
            material=mat_royal_plate, segs=14, thickness=0.010,
        )

    # 4. Royal Armored Tassets & Monarch Greaves
    make_loft_shell(
        rig, "Sultan_RoyalTassets",
        [(0.52, 0.32, 0.26, 0.028), (0.78, 0.26, 0.21, 0.022), (1.03, 0.22, 0.18, 0.016)],
        mat_royal_plate,
        lambda x, y, z: {"pelvis": smooth(z, 0.50, 1.02), "thigh_l": 0.5 * (1.0 - smooth(z, 0.50, 1.02)), "thigh_r": 0.5 * (1.0 - smooth(z, 0.50, 1.02))},
        segs=22, fold_amp=0.04, tatter_amp=0.07, tatter_freq=6.0, thickness=0.012,
    )
    for side in (-1, 1):
        lr = "_l" if side > 0 else "_r"
        make_loft_shell(
            rig, f"Sultan_Greave{lr}",
            [(0.01, 0.085, 0.168, -0.015), (0.11, 0.085, 0.115, 0.028), (0.36, 0.098, 0.105, 0.036), (0.58, 0.110, 0.115, 0.030)],
            mat_royal_plate, lambda x, y, z, _lr=lr: leg_weights(z, _lr),
            segs=16, x_offset=side * 0.125, cap_bottom=True, thickness=0.010,
        )

    # 5. SOVEREIGN HORNED HELM + FLOATING FRACTURED CELESTIAL CROWN OF BRASS RINGS!
    make_loft_shell(
        rig, "Sultan_Helm",
        [
            (1.55, 0.120, 0.130, 0.014),
            (1.66, 0.128, 0.142, 0.014),
            (1.78, 0.122, 0.134, 0.016),
            (1.88, 0.088, 0.098, 0.018),
        ],
        mat_royal_plate, lambda x, y, z: {"Head": 1.0}, segs=20, cap_top=True, cap_bottom=True, thickness=0.010,
    )
    # Piercing golden eclipse eye slits
    for side in (-1.0, 1.0):
        make_loft_shell(
            rig, f"Sultan_EyeSlit_{side}",
            [(1.685, 0.022, 0.014, -0.138), (1.702, 0.024, 0.014, -0.140)],
            mat_eclipse_glow, lambda x, y, z: {"Head": 1.0}, segs=8, x_offset=side * 0.038, cap_top=True, cap_bottom=True,
        )
        # Sweeping royal crown horns
        ch_path = [
            (side * (0.07 + 0.11 * u), -0.04 + 0.08 * u, 1.82 + 0.24 * (u ** 0.9))
            for u in np.linspace(0.0, 1.0, 8)
        ]
        make_tube_strand(rig, f"Sultan_CrownHorn_{side}", ch_path, lambda u: 0.022 * (1.0 - 0.85 * u), mat_gold, lambda u, c: {"Head": 1.0}, sides=6)

    # Floating Fractured Celestial Crown of Brass Rings & Shards above helm (driven by CrownHalo bone!)
    cw = {"CrownHalo": 1.0}
    make_torus_ring(rig, "Sultan_CrownRing1", (0.0, 0.02, 2.04), 0.24, 0.016, (0.22, 0.14, 0.0), mat_gold, cw, 30, 8)
    make_torus_ring(rig, "Sultan_CrownRing2", (0.0, 0.02, 2.10), 0.32, 0.013, (-0.30, 0.26, 0.4), mat_gold, cw, 32, 6)
    make_torus_ring(rig, "Sultan_CrownRingGlow", (0.0, 0.02, 2.07), 0.17, 0.010, (0.08, -0.22, 0.2), mat_eclipse_glow, cw, 24, 6)
    # 6 hovering gilded crown spires around the celestial ring!
    for k in range(6):
        ang = 2.0 * pi * k / 6.0
        cx = 0.26 * cos(ang)
        cy = 0.02 + 0.26 * sin(ang)
        make_tube_strand(
            rig, f"Sultan_CrownShard_{k}",
            [(cx, cy, 1.98), (cx * 1.12, cy * 1.08, 2.22 + 0.06 * (k % 2))],
            lambda u: 0.024 * sin(u * pi) + 0.004,
            mat_gold if k % 2 == 0 else mat_eclipse_glow, lambda u, c: cw, sides=4,
        )

    # 6. DRAMATIC TATTERED ROYAL SHADOW-GOLD MANTLE / WING-CLOAK (driven by Mantle bone!)
    make_loft_shell(
        rig, "Sultan_RoyalMantle",
        [
            (0.18, 0.62, 0.48, 0.16),
            (0.60, 0.50, 0.36, 0.12),
            (1.06, 0.38, 0.26, 0.07),
            (1.48, 0.30, 0.21, 0.03),
        ],
        mat_mantle,
        lambda x, y, z: {"spine_03": smooth(z, 0.72, 1.48), "Mantle": 1.0 - smooth(z, 0.72, 1.48)},
        arc=(1.75, 4.53), segs=22, fold_amp=0.11, fold_freq=9.0, tatter_amp=0.22, tatter_freq=8.0, uv_scale=(2.0, 2.0),
    )

    # 7. COLOSSAL GLOWING CRESCENT ECLIPSE GLAIVE in Right Hand (hand_r)
    gw = {"hand_r": 1.0}
    go = Vector((-0.745, 0.065, 1.456))
    gfwd = Vector((-0.08, -0.99, 0.08)).normalized()
    gedge = Vector((0.0, 0.08, 1.0)).normalized()
    gside = gfwd.cross(gedge).normalized()

    shaft = [tuple(go + gfwd * (-0.75 + 2.35 * u)) for u in np.linspace(0.0, 1.0, 12)]
    make_tube_strand(rig, "Sultan_GlaiveShaft", shaft, lambda u: 0.024 + 0.005 * sin(u * pi * 6.0), mat_gold, lambda u, c: gw, sides=8)
    # Glowing solar-eclipse ring collar at the glaive neck!
    neck_c = go + gfwd * 1.45
    make_torus_ring(rig, "Sultan_GlaiveRing", tuple(neck_c), 0.125, 0.018, (0.0, pi * 0.5, 0.0), mat_eclipse_glow, gw, 20, 6)

    # Sweeping massive dual-crescent glowing Eclipse Glaive blade!
    gv, guv, gf = [], [], []
    for i in range(15):
        u = i / 14.0
        # Sweeps gracefully from neck (1.42) to razor crescent tip (2.38)
        curve = 0.22 * sin(u * pi * 0.92) + 0.12 * (u ** 2.2)
        bw = 0.135 * sin(u * pi) + 0.025 * (1.0 - u)
        base_p = go + gfwd * (1.42 + 0.96 * u) + gedge * curve
        if i == 14:
            p_sp = p_r = p_ed = p_l = go + gfwd * 2.42 + gedge * (curve + 0.06)
        else:
            p_sp = base_p - gedge * (bw * 0.35)
            p_r = base_p + gside * 0.018 + gedge * (bw * 0.15)
            p_ed = base_p + gedge * (bw * 1.05)
            p_l = base_p - gside * 0.018 + gedge * (bw * 0.15)
        for pt, uv in [(p_sp, (u, 0.04)), (p_r, (u, 0.45)), (p_ed, (u, 0.98)), (p_l, (u, 0.45))]:
            gv.append((pt.x, pt.y, pt.z))
            guv.append(uv)
        if i > 0:
            b = i * 4
            p0 = b - 4
            for k in range(4):
                k2 = (k + 1) % 4
                gf.append((p0 + k, p0 + k2, b + k2, b + k))
    create_piece(rig, "Sultan_GlaiveBlade", gv, gf, mat_glaive_blade, [gw] * len(gv), guv, smooth_shade=False)

    # 8. 8 BOSS SKELETAL ANIMATION CLIPS (Idle, Walk, Attack, Slam, Decree, Stagger, Hit, Death)
    idle_act = base_clips["Idle"]
    slam_act = create_keyed_combat_action(
        rig, idle_act, "Slam", 34,
        [
            {"f": 0, "pelvis_dz": 0.0, "euler": {"spine_02": (0, 0, 0)}, "aim_r": {"upperarm": (-0.4, -0.35, -0.75), "lowerarm": (-0.3, -0.75, -0.2)}, "aim_l": {"upperarm": (0.4, -0.35, -0.75), "lowerarm": (0.3, -0.75, -0.2)}},
            {"f": 10, "pelvis_dz": 0.25, "euler": {"spine_02": (-22, 0, -14)}, "aim_r": {"upperarm": (-0.35, -0.15, 0.92), "lowerarm": (-0.15, -0.15, 0.97)}, "aim_l": {"upperarm": (0.55, -0.25, 0.72), "lowerarm": (0.25, -0.45, 0.85)}},
            {"f": 18, "pelvis_dz": -0.18, "euler": {"spine_02": (36, 0, 12)}, "aim_r": {"upperarm": (-0.18, -0.72, -0.66), "lowerarm": (-0.10, -0.58, -0.80)}, "aim_l": {"upperarm": (0.65, 0.35, -0.65), "lowerarm": (0.55, 0.25, -0.75)}},
            {"f": 26, "pelvis_dz": -0.10, "euler": {"spine_02": (24, 0, 8)}, "aim_r": {"upperarm": (-0.24, -0.74, -0.62), "lowerarm": (-0.15, -0.62, -0.75)}, "aim_l": {"upperarm": (0.52, 0.15, -0.72), "lowerarm": (0.42, -0.15, -0.78)}},
            {"f": 34, "pelvis_dz": 0.0, "euler": {"spine_02": (0, 0, 0)}, "aim_r": {"upperarm": (-0.4, -0.35, -0.75), "lowerarm": (-0.3, -0.75, -0.2)}, "aim_l": {"upperarm": (0.4, -0.35, -0.75), "lowerarm": (0.3, -0.75, -0.2)}},
        ],
    )
    decree_act = create_keyed_combat_action(
        rig, idle_act, "Decree", 36,
        [
            {"f": 0, "euler": {"spine_02": (0, 0, 0)}, "aim_r": {"upperarm": (-0.4, -0.35, -0.75), "lowerarm": (-0.3, -0.75, -0.2)}, "aim_l": {"upperarm": (0.4, -0.35, -0.75), "lowerarm": (0.3, -0.75, -0.2)}},
            {"f": 10, "euler": {"spine_02": (-16, 0, -10)}, "aim_r": {"upperarm": (-0.45, -0.15, 0.88), "lowerarm": (-0.18, -0.12, 0.97)}, "aim_l": {"upperarm": (0.18, -0.94, 0.28), "lowerarm": (0.08, -0.97, 0.22)}},
            {"f": 24, "euler": {"spine_02": (-12, 0, 10)}, "aim_r": {"upperarm": (-0.52, -0.20, 0.82), "lowerarm": (-0.22, -0.18, 0.95)}, "aim_l": {"upperarm": (0.72, -0.62, 0.30), "lowerarm": (0.82, -0.50, 0.28)}},
            {"f": 36, "euler": {"spine_02": (0, 0, 0)}, "aim_r": {"upperarm": (-0.4, -0.35, -0.75), "lowerarm": (-0.3, -0.75, -0.2)}, "aim_l": {"upperarm": (0.4, -0.35, -0.75), "lowerarm": (0.3, -0.75, -0.2)}},
        ],
    )
    stagger_act = create_keyed_combat_action(
        rig, idle_act, "Stagger", 36,
        [
            {"f": 0, "pelvis_dz": -0.24, "euler": {"spine_02": (30, 0, 0), "Head": (24, 0, 0)}, "aim_r": {"upperarm": (-0.55, -0.25, -0.78), "lowerarm": (-0.45, -0.35, -0.80)}, "aim_l": {"upperarm": (0.55, -0.25, -0.78), "lowerarm": (0.45, -0.35, -0.80)}},
            {"f": 18, "pelvis_dz": -0.28, "euler": {"spine_02": (34, 6, 0), "Head": (28, -5, 0)}, "aim_r": {"upperarm": (-0.58, -0.20, -0.78), "lowerarm": (-0.48, -0.30, -0.82)}, "aim_l": {"upperarm": (0.58, -0.20, -0.78), "lowerarm": (0.48, -0.30, -0.82)}},
            {"f": 36, "pelvis_dz": -0.24, "euler": {"spine_02": (30, 0, 0), "Head": (24, 0, 0)}, "aim_r": {"upperarm": (-0.55, -0.25, -0.78), "lowerarm": (-0.45, -0.35, -0.80)}, "aim_l": {"upperarm": (0.55, -0.25, -0.78), "lowerarm": (0.45, -0.35, -0.80)}},
        ],
    )
    actions_out = {
        "Idle": (idle_act, int(round(idle_act.frame_range[1]))),
        "Walk": (base_clips["Walk"], int(round(base_clips["Walk"].frame_range[1]))),
        "Attack": (base_clips["Attack"], trim_and_speed_action(base_clips["Attack"], speed_mult=0.95)),
        "Slam": (slam_act, 34),
        "Decree": (decree_act, 36),
        "Stagger": (stagger_act, 36),
        "Hit": (base_clips["Hit"], int(round(base_clips["Hit"].frame_range[1]))),
        "Death": (base_clips["Death"], int(round(base_clips["Death"].frame_range[1]))),
    }

    def anim_sultan_secondary(r: bpy.types.Object, cname: str, end_f: int) -> None:
        crown = r.pose.bones["CrownHalo"]
        mantle = r.pose.bones["Mantle"]
        m_amp = 0.28 if cname in ("Walk", "Attack", "Slam", "Decree") else 0.12
        for k in range(9):
            ph = 2.0 * pi * k / 8.0
            crown.rotation_quaternion = Quaternion((0, 1, 0), ph)
            crown.keyframe_insert("rotation_quaternion", frame=round(k * end_f / 8.0))
            mantle.rotation_quaternion = Quaternion((1, 0, 0), 0.10 + m_amp * cos(ph)) @ Quaternion((0, 0, 1), m_amp * 0.5 * sin(ph))
            mantle.keyframe_insert("rotation_quaternion", frame=round(k * end_f / 8.0))

    return bake_uniform_scale_and_export(
        rig, "Sultan_AlGhamam", actions_out, OUT_DIR / "sultan.glb", world_scale=1.62, secondary_anim_fn=anim_sultan_secondary
    )


# =============================================================================
# 11. CLI ENTRYPOINT
# =============================================================================

BUILDERS = {
    "tariq": build_tariq,
    "stalker": build_stalker,
    "sentinel": build_sentinel,
    "weaver": build_weaver,
    "sultan": build_sultan,
}


def main() -> None:
    t0 = time.time()
    selected = [a.lower() for a in sys.argv[1:] if a.lower() in BUILDERS] or list(BUILDERS.keys())
    print(f"=== KOUSSOUF V2 Blender 5.1.2 Sculpt Pipeline ({', '.join(selected)}) ===")
    results = []
    for key in selected:
        results.append(BUILDERS[key]())
    total_kb = sum(r["size_kb"] for r in results)
    print(f"=== DONE in {time.time() - t0:.1f}s | Total {len(results)} GLBs: {total_kb:.1f} KB ({total_kb / 1024:.2f} MB) ===")


if __name__ == "__main__":
    main()
