"""
Blender 5.3 Headless Procedural Asset Generator for 《瓷韵 · 一窑天青》
Generates three rich, historically grounded traditional Chinese ceramic environment GLB bundles:
  1. public/models/workshop_scene.glb  (景德镇古坯房与青花画堂 + 真实多器型素坯架 + 匠人器具)
  2. public/models/kiln_scene.glb      (景德镇传统柴窑/镇窑拱券窑膛 + 剖面匣钵与真瓷器 + 松柴垛 + 木风箱 + 火照架)
  3. public/models/gallery_scene.glb   (宋韵开窑博古雅室 + 中式博古架 + 8件成品传世名瓷 + 三足香炉)

Coordinate convention (Blender Z-up -> glTF/Three.js Y-up via export_yup=True):
  Blender X -> Three.js X (left -, right +)
  Blender Z -> Three.js Y (floor = -0.34, hero vessel base = 0.0)
  Blender Y -> Three.js -Z (+Y is behind hero vessel, -Y is toward camera)
"""

import math
import os
import random
import bpy
import bmesh
from mathutils import Vector, Matrix

PROJECT_ROOT = r"C:\Users\hp\Desktop\团队协作T3"
OUTPUT_DIR = os.path.join(PROJECT_ROOT, "public", "models")
os.makedirs(OUTPUT_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Scene & Mesh Utilities
# ---------------------------------------------------------------------------

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def set_smooth(obj):
    if obj.type == "MESH" and obj.data:
        polys = obj.data.polygons
        polys.foreach_set("use_smooth", [True] * len(polys))
        obj.data.update()


def make_pbr_mat(
    name,
    base_color,
    roughness=0.5,
    metallic=0.0,
    coat_weight=0.0,
    coat_roughness=0.08,
    emission_color=None,
    emission_strength=0.0,
):
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = coat_weight
        if "Coat Roughness" in bsdf.inputs:
            bsdf.inputs["Coat Roughness"].default_value = coat_roughness
        if emission_color is not None and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission_color, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def assign_mat(obj, mat):
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)


def add_box(name, size, location, rotation=(0, 0, 0), mat=None, bevel=0.012):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=min(bevel, min(size) * 0.28),
            segments=2,
            affect="EDGES",
            clamp_overlap=True,
        )
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.rotation_euler = rotation
    bpy.context.collection.objects.link(obj)
    if mat:
        assign_mat(obj, mat)
    return obj


def add_cylinder(name, radius_bottom, radius_top, depth, location, rotation=(0, 0, 0), segs=24, mat=None, smooth=True):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=radius_bottom,
        radius2=radius_top,
        depth=depth,
    )
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.rotation_euler = rotation
    bpy.context.collection.objects.link(obj)
    if smooth:
        set_smooth(obj)
    if mat:
        assign_mat(obj, mat)
    return obj


def catmull_rom_profile(knots, samples=34):
    """Smoothly oversample (radius, height) profile knots for authentic porcelain silhouettes."""
    pts = []
    n = len(knots)
    for s in range(samples):
        u_global = (s / (samples - 1)) * (n - 1)
        idx = min(n - 2, int(u_global))
        u = u_global - idx
        p0 = knots[max(0, idx - 1)]
        p1 = knots[idx]
        p2 = knots[idx + 1]
        p3 = knots[min(n - 1, idx + 2)]
        u2 = u * u
        u3 = u2 * u
        r = 0.5 * (
            2 * p1[0]
            + (-p0[0] + p2[0]) * u
            + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * u2
            + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * u3
        )
        z = 0.5 * (
            2 * p1[1]
            + (-p0[1] + p2[1]) * u
            + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * u2
            + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * u3
        )
        pts.append((max(0.015, r), max(0.0, z)))
    return pts


def create_porcelain_vessel(name, shape_kind, scale, location, mat, rim_mat=None, segs=36):
    """
    Sculpts a real thick-walled traditional Chinese porcelain vessel with foot ring,
    smooth belly, flared lip, and interior cavity.
    """
    profiles = {
        "meiping": [
            (0.16, 0.0), (0.17, 0.04), (0.21, 0.22), (0.31, 0.48),
            (0.34, 0.68), (0.28, 0.80), (0.11, 0.88), (0.10, 0.94), (0.13, 1.0),
        ],
        "yuhuchun": [
            (0.18, 0.0), (0.17, 0.05), (0.29, 0.22), (0.33, 0.38),
            (0.22, 0.58), (0.13, 0.76), (0.15, 0.89), (0.24, 1.0),
        ],
        "gourd": [
            (0.18, 0.0), (0.30, 0.14), (0.34, 0.30), (0.22, 0.46),
            (0.12, 0.56), (0.23, 0.72), (0.21, 0.84), (0.10, 0.95), (0.11, 1.0),
        ],
        "bowl": [
            (0.17, 0.0), (0.18, 0.06), (0.32, 0.18), (0.42, 0.34), (0.46, 0.48),
        ],
        "gu": [
            (0.24, 0.0), (0.18, 0.12), (0.14, 0.36), (0.17, 0.50),
            (0.14, 0.64), (0.20, 0.84), (0.31, 1.0),
        ],
        "jar": [
            (0.24, 0.0), (0.34, 0.16), (0.40, 0.38), (0.38, 0.58),
            (0.24, 0.74), (0.22, 0.82), (0.26, 0.86),
        ],
        "teapot": [
            (0.20, 0.0), (0.31, 0.14), (0.34, 0.30), (0.28, 0.46),
            (0.18, 0.54), (0.19, 0.58),
        ],
    }

    knots = profiles.get(shape_kind, profiles["meiping"])
    outer = catmull_rom_profile(knots, samples=28)

    # Build thick-walled ring list: foot center -> outer wall -> rounded lip -> inner cavity
    wall = 0.025
    ring = [(0.002, 0.025), (max(0.03, outer[0][0] - 0.035), 0.025), (outer[0][0] - 0.02, 0.0)]
    ring.extend(outer)
    rim_r, rim_z = outer[-1]
    ring.append((max(0.02, rim_r - wall * 0.5), rim_z + wall * 0.45))
    ring.append((max(0.02, rim_r - wall), rim_z))
    # Shallow interior cavity so rim looks authentically thick
    for p in reversed(outer[-8:]):
        ring.append((max(0.015, p[0] - wall * 1.1), max(0.05, p[1])))
    ring.append((0.002, max(0.05, outer[-8][1])))

    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()

    rings_verts = []
    for r, z in ring:
        row = []
        for s in range(segs):
            a = (s / segs) * math.pi * 2.0
            v = bm.verts.new((r * scale * math.cos(a), r * scale * math.sin(a), z * scale))
            row.append(v)
        rings_verts.append(row)

    for i in range(len(rings_verts) - 1):
        r0 = rings_verts[i]
        r1 = rings_verts[i + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            try:
                bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
            except ValueError:
                pass

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    bpy.context.collection.objects.link(obj)
    set_smooth(obj)
    assign_mat(obj, mat)

    # Optional decorative twin handles / tripod legs for special vessels
    if shape_kind == "jar":
        # Add subtle porcelain lid with lotus-bud finial
        lid = add_cylinder(
            f"{name}_lid",
            0.25 * scale,
            0.21 * scale,
            0.07 * scale,
            (location[0], location[1], location[2] + 0.86 * scale),
            segs=28,
            mat=rim_mat or mat,
        )
        finial = add_cylinder(
            f"{name}_finial",
            0.04 * scale,
            0.015 * scale,
            0.09 * scale,
            (location[0], location[1], location[2] + 0.93 * scale),
            segs=16,
            mat=rim_mat or mat,
        )
        return [obj, lid, finial]

    return [obj]


def create_open_saggar(name, location, radius, height, wall, mat, cutaway=False):
    """
    Creates an authentic coarse-clay Jingdezhen saggar (匣钵).
    When cutaway=True, opens a 135-degree front viewing window so visitors can see
    the real porcelain vase firing inside the saggar on a kiln stilt (垫饼)!
    """
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    segs = 28
    arc_start = math.radians(-22) if cutaway else 0.0
    arc_span = math.radians(224) if cutaway else math.pi * 2.0

    # Bottom disc + outer wall + inner wall
    if not cutaway:
        # Closed cylindrical saggar with rim lip
        outer = [
            (0.01, 0.0), (radius, 0.0), (radius, height * 0.92),
            (radius + 0.025, height * 0.96), (radius + 0.025, height),
            (radius - wall, height), (radius - wall, wall), (0.01, wall),
        ]
        rings = []
        for r, z in outer:
            row = []
            for s in range(segs):
                a = (s / segs) * math.pi * 2.0
                row.append(bm.verts.new((r * math.cos(a), r * math.sin(a), z)))
            rings.append(row)
        for i in range(len(rings) - 1):
            for s in range(segs):
                sn = (s + 1) % segs
                try:
                    bm.faces.new((rings[i][s], rings[i][sn], rings[i + 1][sn], rings[i + 1][s]))
                except ValueError:
                    pass
    else:
        # Open-front cutaway saggar wall (back + sides wrap around the porcelain piece)
        steps = 20
        profile = [
            (radius, 0.0), (radius, height),
            (radius - wall, height), (radius - wall, 0.0),
        ]
        cols = []
        for s in range(steps + 1):
            a = arc_start + (s / steps) * arc_span
            col = [bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for (r, z) in profile]
            cols.append(col)
        for s in range(steps):
            c0, c1 = cols[s], cols[s + 1]
            for k in range(4):
                kn = (k + 1) % 4
                try:
                    bm.faces.new((c0[k], c1[k], c1[kn], c0[kn]))
                except ValueError:
                    pass
        # Cap cut ends
        try:
            bm.faces.new(cols[0])
            bm.faces.new(list(reversed(cols[-1])))
        except ValueError:
            pass
        # Solid bottom base plate
        bmesh.ops.create_cone(
            bm,
            cap_ends=True,
            cap_tris=False,
            segments=28,
            radius1=radius,
            radius2=radius,
            depth=wall,
            matrix=Matrix.Translation((0, 0, wall * 0.5)),
        )

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    bpy.context.collection.objects.link(obj)
    set_smooth(obj)
    assign_mat(obj, mat)
    return obj


def export_all_to_glb(filename):
    bpy.ops.object.select_all(action="SELECT")
    out_path = os.path.join(OUTPUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_materials="EXPORT",
        export_yup=True,
        export_normals=True,
    )
    print(f"[OK] Exported {out_path} ({os.path.getsize(out_path) // 1024} KB)")


# ---------------------------------------------------------------------------
# 1. WORKSHOP SCENE (景德镇古坯房与青花画堂)
# ---------------------------------------------------------------------------

def build_workshop_scene():
    clear_scene()
    floor_z = -0.34

    # Materials
    wood_dark = make_pbr_mat("WoodDark", (0.14, 0.085, 0.055), roughness=0.74)
    wood_warm = make_pbr_mat("WoodWarm", (0.24, 0.145, 0.085), roughness=0.68)
    wood_board = make_pbr_mat("WoodBoard", (0.31, 0.21, 0.13), roughness=0.78)
    paper_win = make_pbr_mat(
        "WindowPaper",
        (0.24, 0.30, 0.37),
        roughness=0.92,
        emission_color=(0.35, 0.44, 0.56),
        emission_strength=0.45,
    )
    lantern_paper = make_pbr_mat(
        "LanternPaper",
        (0.95, 0.72, 0.38),
        roughness=0.85,
        emission_color=(1.0, 0.64, 0.25),
        emission_strength=1.8,
    )
    clay_wet = make_pbr_mat("ClayWet", (0.42, 0.31, 0.22), roughness=0.58, coat_weight=0.15)
    clay_dry = make_pbr_mat("ClayDry", (0.64, 0.56, 0.47), roughness=0.88)
    bisque_white = make_pbr_mat("BisqueWhite", (0.80, 0.76, 0.70), roughness=0.86)
    glaze_sample_blue = make_pbr_mat("SampleBlue", (0.86, 0.90, 0.92), roughness=0.14, coat_weight=1.0)
    glaze_sample_celadon = make_pbr_mat("SampleCeladon", (0.48, 0.66, 0.68), roughness=0.18, coat_weight=0.95)
    cobalt_ink = make_pbr_mat("CobaltInk", (0.08, 0.18, 0.42), roughness=0.12, coat_weight=0.9)
    water_mat = make_pbr_mat("Water", (0.16, 0.22, 0.24), roughness=0.05, coat_weight=1.0)
    brass_mat = make_pbr_mat("Brass", (0.72, 0.56, 0.32), roughness=0.32, metallic=0.88)
    wall_plaster = make_pbr_mat("PlasterWall", (0.13, 0.13, 0.14), roughness=0.92)

    # 1. Rear Traditional Chinese Timber Wall & Carved Lattice Window (中式木格花窗)
    win_y = 5.4
    # Flanking plaster walls
    add_box("WallLeft", (5.5, 0.24, 6.8), (-5.8, win_y + 0.12, floor_z + 3.4), mat=wall_plaster, bevel=0.0)
    add_box("WallRight", (5.5, 0.24, 6.8), (5.8, win_y + 0.12, floor_z + 3.4), mat=wall_plaster, bevel=0.0)
    add_box("WallBottom", (6.4, 0.26, 1.35), (0.0, win_y + 0.1, floor_z + 0.675), mat=wood_dark, bevel=0.015)
    add_box("WallTop", (6.4, 0.26, 1.6), (0.0, win_y + 0.1, floor_z + 5.75), mat=wood_dark, bevel=0.015)

    # Backlit translucent rice-paper window pane
    add_box("WindowPaperPane", (5.6, 0.03, 3.65), (0.0, win_y + 0.08, floor_z + 3.15), mat=paper_win, bevel=0.0)

    # Heavy timber columns & roof beam
    for px in (-3.1, 3.1, -6.2, 6.2):
        add_cylinder(f"Pillar_{px}", 0.19, 0.18, 6.6, (px, win_y - 0.08, floor_z + 3.3), segs=18, mat=wood_dark)
    add_box("TopBeam", (13.6, 0.38, 0.34), (0.0, win_y - 0.12, floor_z + 5.15), mat=wood_dark, bevel=0.02)

    # Detailed Chinese window lattice muntins (步步锦格栅)
    for lx in (-2.4, -1.6, -0.8, 0.0, 0.8, 1.6, 2.4):
        add_box(f"MuntinV_{lx}", (0.055, 0.08, 3.65), (lx, win_y, floor_z + 3.15), mat=wood_dark, bevel=0.008)
    for lz in (1.7, 2.42, 3.15, 3.88, 4.6):
        add_box(f"MuntinH_{lz}", (5.6, 0.08, 0.055), (0.0, win_y, floor_z + lz), mat=wood_dark, bevel=0.008)

    # 2. Left Multi-Tier Pottery Drying Rack (景德镇晒坯木架) loaded with REAL sculpted vessels!
    def build_drying_rack(prefix, origin, yaw):
        ox, oy, oz = origin
        cos_y, sin_y = math.cos(yaw), math.sin(yaw)

        def to_world(lx, ly, lz):
            return (ox + lx * cos_y - ly * sin_y, oy + lx * sin_y + ly * cos_y, oz + lz)

        # 4 wooden posts
        for px in (-1.35, 1.35):
            for py in (-0.30, 0.30):
                add_box(f"{prefix}_post_{px}_{py}", (0.10, 0.10, 3.85), to_world(px, py, 1.925), (0, 0, yaw), wood_dark)

        # 4 tiers of long carrying boards ("坯板") + real sculpted porcelain/clay shapes!
        shelf_configs = [
            (0.75, [("jar", 0.68, clay_dry), ("bowl", 0.62, clay_dry), ("meiping", 0.72, bisque_white), ("yuhuchun", 0.70, clay_dry)]),
            (1.68, [("yuhuchun", 0.72, bisque_white), ("gourd", 0.70, clay_dry), ("bowl", 0.58, bisque_white), ("gu", 0.72, clay_wet)]),
            (2.60, [("meiping", 0.74, clay_wet), ("teapot", 0.66, clay_dry), ("jar", 0.64, bisque_white), ("yuhuchun", 0.68, bisque_white)]),
            (3.45, [("gourd", 0.66, bisque_white), ("meiping", 0.70, glaze_sample_celadon), ("gu", 0.68, glaze_sample_blue)]),
        ]

        for t_idx, (sz, items) in enumerate(shelf_configs):
            add_box(f"{prefix}_plank_{t_idx}", (2.95, 0.66, 0.075), to_world(0, 0, sz), (0, 0, yaw), wood_board)
            count = len(items)
            for i, (kind, sc, vmat) in enumerate(items):
                lx = -1.02 + (i / max(1, count - 1)) * 2.04 if count > 1 else 0.0
                create_porcelain_vessel(
                    f"{prefix}_v_{t_idx}_{i}_{kind}",
                    kind,
                    sc,
                    to_world(lx, 0.0, sz + 0.038),
                    vmat,
                    segs=28,
                )

    build_drying_rack("RackLeft", (-3.85, 2.75, floor_z), math.radians(-28))
    build_drying_rack("RackRight", (3.85, 3.45, floor_z), math.radians(24))

    # 3. Artisan Wooden Workbench (左前匠人木案) with Water Basin, Pigment Bowls & Finished Reference Vase
    bench_pos = (-2.65, 0.25, floor_z)
    add_box("ArtisanBenchTop", (1.45, 0.86, 0.08), (bench_pos[0], bench_pos[1], floor_z + 0.72), (0, 0, 0.22), wood_warm)
    for lx in (-0.58, 0.58):
        for ly in (-0.32, 0.32):
            wx = bench_pos[0] + lx * math.cos(0.22) - ly * math.sin(0.22)
            wy = bench_pos[1] + lx * math.sin(0.22) + ly * math.cos(0.22)
            add_box(f"BenchLeg_{lx}_{ly}", (0.075, 0.075, 0.72), (wx, wy, floor_z + 0.36), (0, 0, 0.22), wood_dark)

    # Wooden water tub ("蘸手木盆") with brass hoops
    tub_x, tub_y, tub_z = bench_pos[0] + 0.25, bench_pos[1] - 0.08, floor_z + 0.76
    add_cylinder("WaterTub", 0.26, 0.31, 0.22, (tub_x, tub_y, tub_z + 0.11), segs=24, mat=wood_warm)
    add_cylinder("WaterSurface", 0.28, 0.28, 0.02, (tub_x, tub_y, tub_z + 0.19), segs=24, mat=water_mat)
    # Cobalt pigment bowl ("青花料碗") & master reference celadon vase on bench
    create_porcelain_vessel("PigmentBowl", "bowl", 0.42, (bench_pos[0] - 0.34, bench_pos[1] - 0.12, tub_z), bisque_white, segs=24)
    add_cylinder("CobaltPool", 0.15, 0.15, 0.015, (bench_pos[0] - 0.34, bench_pos[1] - 0.12, tub_z + 0.14), segs=20, mat=cobalt_ink)
    create_porcelain_vessel("RefMasterVase", "meiping", 0.62, (bench_pos[0] - 0.38, bench_pos[1] + 0.22, tub_z), glaze_sample_celadon, segs=32)

    # Traditional Hanging Warm Paper Lantern (暖黄古纸灯笼)
    lan_x, lan_y, lan_z = -2.45, 2.35, floor_z + 4.05
    add_cylinder("LanternCord", 0.012, 0.012, 1.3, (lan_x, lan_y, lan_z + 0.85), segs=8, mat=wood_dark)
    add_cylinder("LanternCapTop", 0.16, 0.11, 0.06, (lan_x, lan_y, lan_z + 0.28), segs=16, mat=wood_dark)
    add_cylinder("LanternBody", 0.22, 0.22, 0.50, (lan_x, lan_y, lan_z), segs=20, mat=lantern_paper)
    add_cylinder("LanternCapBot", 0.11, 0.16, 0.06, (lan_x, lan_y, lan_z - 0.28), segs=16, mat=wood_dark)
    add_cylinder("LanternRing", 0.06, 0.06, 0.02, (lan_x, lan_y, lan_z - 0.34), segs=16, mat=brass_mat)

    export_all_to_glb("workshop_scene.glb")


# ---------------------------------------------------------------------------
# 2. TRADITIONAL WOOD-FIRED KILN SCENE (景德镇镇窑 / 柴窑烧制现场)
# ---------------------------------------------------------------------------

def build_kiln_scene():
    clear_scene()
    floor_z = -0.34
    random.seed(1280)

    # Materials (named cleanly so Three.js can animate emissive heat glow on bricks, saggars & coals!)
    brick_mat = make_pbr_mat("KilnBrickMat", (0.30, 0.18, 0.13), roughness=0.92)
    brick_soot_mat = make_pbr_mat("KilnBrickSootMat", (0.16, 0.11, 0.09), roughness=0.94)
    saggar_mat = make_pbr_mat("KilnSaggarMat", (0.46, 0.34, 0.25), roughness=0.90)
    stilt_mat = make_pbr_mat("KilnStiltMat", (0.58, 0.48, 0.39), roughness=0.92)
    firing_porcelain_mat = make_pbr_mat("KilnPorcelainMat", (0.82, 0.84, 0.84), roughness=0.28, coat_weight=0.65)
    pine_bark = make_pbr_mat("PineBarkMat", (0.34, 0.21, 0.12), roughness=0.88)
    pine_split = make_pbr_mat("PineSplitMat", (0.62, 0.44, 0.24), roughness=0.82)
    charred_wood = make_pbr_mat(
        "KilnCoalMat",
        (0.08, 0.05, 0.04),
        roughness=0.95,
        emission_color=(1.0, 0.32, 0.05),
        emission_strength=1.2,
    )
    bellows_wood = make_pbr_mat("BellowsWoodMat", (0.28, 0.17, 0.10), roughness=0.72)
    iron_mat = make_pbr_mat("ForgedIronMat", (0.16, 0.16, 0.18), roughness=0.45, metallic=0.88)

    # 1. Arched Refractory Brick Kiln Vault built from real staggered beveled bricks!
    arch_radius = 3.85
    arch_center_z = floor_z + 1.65
    num_rings = 9
    bricks_per_arch = 19

    for r_idx in range(num_rings):
        ring_y = -0.85 + r_idx * 0.62
        for b_idx in range(bricks_per_arch):
            t = (b_idx + 0.5) / bricks_per_arch
            angle = t * math.pi
            # Slight organic hand-laid kiln masonry jitter
            jr = (random.random() - 0.5) * 0.045
            bx = math.cos(angle) * (arch_radius + jr)
            bz = arch_center_z + math.sin(angle) * (arch_radius + jr)
            mat = brick_soot_mat if (b_idx % 4 == 0 or r_idx >= 6) else brick_mat
            add_box(
                f"VaultBrick_{r_idx}_{b_idx}",
                (0.62, 0.58, 0.36),
                (bx, ring_y, bz),
                (0.0, -(angle - math.pi * 0.5), 0.0),
                mat=mat,
                bevel=0.025,
            )

    # Lower side masonry piers supporting the vault
    for side in (-1, 1):
        for row in range(5):
            for col in range(8):
                stagger = (row % 2) * 0.28
                by = -0.95 + col * 0.64 + stagger
                bz = floor_z + 0.18 + row * 0.34
                add_box(
                    f"SideBrick_{side}_{row}_{col}",
                    (0.55, 0.60, 0.31),
                    (side * arch_radius, by, bz),
                    mat=brick_mat if (row + col) % 3 != 0 else brick_soot_mat,
                    bevel=0.02,
                )

    # Rear curved brick kiln end-wall + chimney flue vent ("烟囱火道")
    for row in range(13):
        bz = floor_z + 0.2 + row * 0.36
        dz = bz - arch_center_z
        half_w = math.sqrt(max(0.0, arch_radius * arch_radius - max(0.0, dz) * max(0.0, dz)))
        cols = max(2, int((half_w * 2) / 0.62))
        for c in range(cols):
            bx = -half_w + (c + 0.5) * ((half_w * 2) / cols)
            # Leave glowing chimney flue arch in upper center back
            if abs(bx) < 0.52 and bz > floor_z + 3.2 and bz < floor_z + 4.35:
                continue
            add_box(
                f"BackBrick_{row}_{c}",
                (0.58, 0.42, 0.33),
                (bx, 4.35, bz),
                mat=brick_soot_mat if row > 7 else brick_mat,
                bevel=0.02,
            )

    # 2. Iconic Jingdezhen Saggar Columns ("满窑匣钵柱") WITH REAL PORCELAIN INSIDE CUTAWAY SAGGARS!
    # Rear closed saggar columns
    closed_cols = [
        (-2.55, 2.55, 5), (-1.45, 3.15, 5), (1.45, 3.15, 5), (2.55, 2.55, 5),
    ]
    for idx, (sx, sy, count) in enumerate(closed_cols):
        for k in range(count):
            create_open_saggar(
                f"SaggarClosed_{idx}_{k}",
                (sx + math.sin(k * 1.9) * 0.025, sy, floor_z + k * 0.72),
                radius=0.58,
                height=0.72,
                wall=0.07,
                mat=saggar_mat,
                cutaway=False,
            )

    # Foreground-flanking OPEN CUTAWAY SAGGARS revealing real sculpted porcelain vases on stilts!
    hero_saggar_stacks = [
        (-2.25, 0.95, [("meiping", 0.62), ("yuhuchun", 0.60), ("jar", 0.58), ("bowl", 0.58)]),
        (2.25, 0.95, [("gourd", 0.60), ("meiping", 0.62), ("gu", 0.60), ("yuhuchun", 0.58)]),
    ]
    for s_idx, (sx, sy, vessels) in enumerate(hero_saggar_stacks):
        for k, (kind, sc) in enumerate(vessels):
            base_z = floor_z + k * 0.76
            # Cutaway saggar facing forward (-Y) so visitor sees the porcelain firing inside!
            create_open_saggar(
                f"SaggarCutaway_{s_idx}_{k}",
                (sx, sy, base_z),
                radius=0.60,
                height=0.76,
                wall=0.068,
                mat=saggar_mat,
                cutaway=True,
            )
            # Refractory clay stilt ("垫饼")
            add_cylinder(
                f"Stilt_{s_idx}_{k}",
                0.22, 0.24, 0.06,
                (sx, sy, base_z + 0.095),
                segs=20,
                mat=stilt_mat,
            )
            # Real sculpted porcelain vessel firing inside the saggar!
            create_porcelain_vessel(
                f"KilnCompanionVase_{s_idx}_{k}_{kind}",
                kind,
                sc,
                (sx, sy, base_z + 0.125),
                firing_porcelain_mat,
                segs=28,
            )

    # 3. Glowing Firebox Charred Pine Log Bed ("柴窑火膛炽炭床")
    for i in range(14):
        a = (i / 14.0) * math.pi * 2.0
        r = 1.68 + (i % 3) * 0.22
        add_cylinder(
            f"CharredLog_{i}",
            0.09, 0.10, 0.85,
            (math.cos(a) * r, math.sin(a) * r * 0.85 + 0.35, floor_z + 0.08),
            rotation=(math.pi * 0.5, 0.0, a + 0.55),
            segs=9,
            mat=charred_wood,
            smooth=False,
        )

    # 4. Stacked Split Pine Wood Bundles ("马尾松柴垛") on front-left beside kiln mouth
    pile_origin = (-2.75, -1.65, floor_z)
    log_coords = [
        (0.0, -0.24, 0.10), (0.04, 0.0, 0.10), (-0.03, 0.24, 0.10),
        (0.02, -0.12, 0.28), (-0.02, 0.13, 0.28), (0.0, 0.0, 0.46),
        (0.05, -0.36, 0.10), (-0.04, 0.36, 0.10),
    ]
    for i, (lx, ly, lz) in enumerate(log_coords):
        add_cylinder(
            f"PineLog_{i}",
            0.105, 0.115, 1.32,
            (pile_origin[0] + lx, pile_origin[1] + ly, pile_origin[2] + lz),
            rotation=(0.0, math.pi * 0.5, 0.38 + (i % 3 - 1) * 0.04),
            segs=10,
            mat=pine_bark if i % 2 == 0 else pine_split,
            smooth=False,
        )

    # 5. Traditional Chinese Wooden Pull-Bellows ("老式拉杆木风箱") on front-right
    bel_x, bel_y, bel_z = 2.65, -1.55, floor_z
    bel_yaw = math.radians(-32)
    add_box("BellowsBody", (0.98, 0.44, 0.52), (bel_x, bel_y, bel_z + 0.32), (0, 0, bel_yaw), bellows_wood, bevel=0.02)
    # Wooden legs
    for dx in (-0.36, 0.36):
        add_box(f"BellowsLeg_{dx}", (0.10, 0.40, 0.12), (bel_x + dx * math.cos(bel_yaw), bel_y + dx * math.sin(bel_yaw), bel_z + 0.06), (0, 0, bel_yaw), wood_mat := brick_soot_mat, bevel=0.01)
    # Iron pull-rod & T-handle
    add_cylinder("BellowsRod", 0.022, 0.022, 0.65, (bel_x + 0.68 * math.cos(bel_yaw), bel_y + 0.68 * math.sin(bel_yaw), bel_z + 0.34), (0, math.pi * 0.5, bel_yaw), segs=10, mat=iron_mat)
    add_cylinder("BellowsHandle", 0.032, 0.032, 0.34, (bel_x + 0.98 * math.cos(bel_yaw), bel_y + 0.98 * math.sin(bel_yaw), bel_z + 0.34), (math.pi * 0.5, 0, bel_yaw), segs=10, mat=bellows_wood)

    # 6. Iron Fire-Hook ("火照铁钩") leaning near the pine logs + Clay Test-Rings ("火照试片")
    add_cylinder("IronFireHook", 0.02, 0.02, 2.35, (-2.15, -1.25, floor_z + 1.15), (0.18, 0.16, 0.0), segs=10, mat=iron_mat)
    # Small refractory tray with 3 clay test-rings ("火照")
    add_box("FireCheckTray", (0.48, 0.32, 0.06), (1.75, -1.15, floor_z + 0.03), (0, 0, -0.25), stilt_mat, bevel=0.01)
    for i in range(3):
        add_cylinder(f"FireCheckRing_{i}", 0.065, 0.065, 0.08, (1.64 + i * 0.11, -1.15, floor_z + 0.10), segs=16, mat=firing_porcelain_mat)

    # 7. Movable Kiln-Door Brick Piers ("砌砖窑门") — parented to named Empties so Three.js animates them!
    left_pier = bpy.data.objects.new("KilnDoorLeft", None)
    left_pier.location = (-3.55, -1.75, 0.0)
    bpy.context.collection.objects.link(left_pier)

    right_pier = bpy.data.objects.new("KilnDoorRight", None)
    right_pier.location = (3.55, -1.75, 0.0)
    bpy.context.collection.objects.link(right_pier)

    for row in range(10):
        bz = floor_z + 0.18 + row * 0.36
        stagger = (row % 2) * 0.14
        bL = add_box(f"DoorBrickL_{row}", (0.98, 0.44, 0.33), (-stagger, 0, bz), mat=brick_mat, bevel=0.02)
        bL.parent = left_pier
        bR = add_box(f"DoorBrickR_{row}", (0.98, 0.44, 0.33), (stagger, 0, bz), mat=brick_mat, bevel=0.02)
        bR.parent = right_pier

    export_all_to_glb("kiln_scene.glb")


# ---------------------------------------------------------------------------
# 3. GALLERY SCENE (宋韵开窑博古雅室 + 中式博古架 + 8件传世名瓷)
# ---------------------------------------------------------------------------

def build_gallery_scene():
    clear_scene()
    floor_z = -0.34

    rosewood = make_pbr_mat("Rosewood", (0.11, 0.055, 0.04), roughness=0.42, coat_weight=0.35)
    brass = make_pbr_mat("GalleryBrass", (0.76, 0.58, 0.30), roughness=0.28, metallic=0.90)
    screen_paper = make_pbr_mat(
        "GalleryScreenPaper",
        (0.18, 0.21, 0.25),
        roughness=0.9,
        emission_color=(0.24, 0.29, 0.36),
        emission_strength=0.35,
    )

    # Authentic finished museum glazes for background collection!
    glaze_celadon = make_pbr_mat("ColCeladon", (0.52, 0.70, 0.72), roughness=0.16, coat_weight=1.0, coat_roughness=0.06)
    glaze_qinghua = make_pbr_mat("ColQinghua", (0.88, 0.91, 0.93), roughness=0.12, coat_weight=1.0, coat_roughness=0.04)
    glaze_cobalt = make_pbr_mat("ColCobalt", (0.11, 0.24, 0.52), roughness=0.14, coat_weight=1.0, coat_roughness=0.05)
    glaze_jihong = make_pbr_mat("ColJihong", (0.56, 0.08, 0.10), roughness=0.11, coat_weight=1.0, coat_roughness=0.04)
    glaze_junyao = make_pbr_mat("ColJunyao", (0.44, 0.28, 0.48), roughness=0.15, coat_weight=1.0, coat_roughness=0.05)
    glaze_tenmoku = make_pbr_mat("ColTenmoku", (0.07, 0.08, 0.12), roughness=0.13, metallic=0.18, coat_weight=1.0, coat_roughness=0.04)

    # 1. Rear Subtle Silk Folding Screen (宋韵素纱屏风)
    screen_y = 5.2
    for i, sx in enumerate((-2.5, 0.0, 2.5)):
        yaw = (i - 1) * -0.14
        add_box(f"ScreenPanel_{i}", (2.35, 0.05, 4.6), (sx, screen_y, floor_z + 2.3), (0, 0, yaw), screen_paper, bevel=0.0)
        add_box(f"ScreenFrameT_{i}", (2.42, 0.09, 0.10), (sx, screen_y, floor_z + 4.6), (0, 0, yaw), rosewood)
        add_box(f"ScreenFrameB_{i}", (2.42, 0.09, 0.12), (sx, screen_y, floor_z + 0.06), (0, 0, yaw), rosewood)
        for side in (-1.18, 1.18):
            add_box(
                f"ScreenPost_{i}_{side}",
                (0.09, 0.09, 4.6),
                (sx + side * math.cos(yaw), screen_y + side * math.sin(yaw), floor_z + 2.3),
                (0, 0, yaw),
                rosewood,
            )

    # 2. Left & Right Carved Chinese Bogujia Display Cabinets ("中式博古架") with Real Glazed Porcelain!
    def build_bogujia(prefix, origin, yaw, treasures):
        ox, oy, oz = origin
        c, s = math.cos(yaw), math.sin(yaw)

        def tw(lx, ly, lz):
            return (ox + lx * c - ly * s, oy + lx * s + ly * c, oz + lz)

        # Outer cabinet frame
        for px in (-1.15, 1.15):
            for py in (-0.28, 0.28):
                add_box(f"{prefix}_st_{px}_{py}", (0.075, 0.075, 3.85), tw(px, py, 1.925), (0, 0, yaw), rosewood)
        # Top, bottom & staggered Bogujia shelves
        add_box(f"{prefix}_top", (2.42, 0.62, 0.08), tw(0, 0, 3.85), (0, 0, yaw), rosewood)
        add_box(f"{prefix}_base", (2.42, 0.62, 0.42), tw(0, 0, 0.21), (0, 0, yaw), rosewood)

        # Asymmetric Song-style interior shelves
        shelves = [
            (0.0, 1.18, 2.30),
            (-0.42, 2.08, 1.46),
            (0.42, 2.52, 1.46),
            (0.0, 3.05, 2.30),
        ]
        for idx, (sx, sz, sw) in enumerate(shelves):
            add_box(f"{prefix}_sh_{idx}", (sw, 0.56, 0.06), tw(sx, 0, sz), (0, 0, yaw), rosewood)

        # Vertical dividers
        add_box(f"{prefix}_div1", (0.055, 0.54, 0.90), tw(0.30, 0, 1.63), (0, 0, yaw), rosewood)
        add_box(f"{prefix}_div2", (0.055, 0.54, 0.97), tw(-0.30, 0, 2.56), (0, 0, yaw), rosewood)

        # Place finished glazed porcelain masterpieces on the shelves!
        for t_idx, (kind, sc, lx, sz, gmat) in enumerate(treasures):
            create_porcelain_vessel(
                f"{prefix}_treasure_{t_idx}_{kind}",
                kind,
                sc,
                tw(lx, 0.0, sz + 0.03),
                gmat,
                rim_mat=brass if kind == "jar" else gmat,
                segs=32,
            )

    build_bogujia(
        "BogujiaLeft",
        (-3.55, 2.85, floor_z),
        math.radians(-30),
        [
            ("meiping", 0.72, -0.58, 1.18, glaze_celadon),
            ("jar", 0.64, 0.58, 1.18, glaze_qinghua),
            ("gourd", 0.68, -0.55, 2.08, glaze_jihong),
            ("bowl", 0.62, 0.52, 2.52, glaze_junyao),
            ("gu", 0.68, -0.45, 3.05, glaze_cobalt),
        ],
    )

    build_bogujia(
        "BogujiaRight",
        (3.65, 3.15, floor_z),
        math.radians(28),
        [
            ("yuhuchun", 0.72, -0.52, 1.18, glaze_jihong),
            ("bowl", 0.64, 0.52, 1.18, glaze_tenmoku),
            ("meiping", 0.68, -0.48, 2.08, glaze_cobalt),
            ("teapot", 0.62, 0.52, 2.52, glaze_celadon),
            ("jar", 0.64, 0.15, 3.05, glaze_junyao),
        ],
    )

    # 3. Carved Rosewood Incense Stand ("香几与青瓷三足香炉") on front-left
    st_x, st_y = -2.45, 0.45
    add_cylinder("IncenseStandTop", 0.34, 0.36, 0.06, (st_x, st_y, floor_z + 0.92), segs=24, mat=rosewood)
    for i in range(4):
        a = (i / 4.0) * math.pi * 2.0 + math.pi * 0.25
        add_box(f"IncenseLeg_{i}", (0.055, 0.055, 0.92), (st_x + math.cos(a) * 0.22, st_y + math.sin(a) * 0.22, floor_z + 0.46), mat=rosewood)
    create_porcelain_vessel("CeladonCenser", "bowl", 0.48, (st_x, st_y, floor_z + 0.95), glaze_celadon, segs=28)
    add_cylinder("CenserBrassLid", 0.19, 0.12, 0.11, (st_x, st_y, floor_z + 1.22), segs=20, mat=brass)

    export_all_to_glb("gallery_scene.glb")


if __name__ == "__main__":
    print("=== Generating Blender 3D Ceramic Heritage Scenes ===")
    build_workshop_scene()
    build_kiln_scene()
    build_gallery_scene()
    print("=== All 3 GLB scenes exported successfully! ===")
