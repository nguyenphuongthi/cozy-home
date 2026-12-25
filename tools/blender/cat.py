"""Builds the rigged white cat: blender -b -P tools/blender/cat.py -- <out.glb> [preview.png]

Cat space: z forward, y up, x to the cat's left. Bones are plain pivots; the runtime poses them.
"""
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

args = sys.argv[sys.argv.index('--') + 1:]
TO_BLENDER = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))

# name: (parent, head, tail)
BONES = {
    'hips': (None, (0, 0.205, -0.115), (0, 0.21, -0.04)),
    'spine': ('hips', (0, 0.21, -0.04), (0, 0.208, 0.04)),
    'chest': ('spine', (0, 0.208, 0.04), (0, 0.21, 0.125)),
    'neck': ('chest', (0, 0.222, 0.125), (0, 0.262, 0.168)),
    'head': ('neck', (0, 0.262, 0.168), (0, 0.27, 0.235)),
}
for s, x in (('L', 1), ('R', -1)):
    BONES[f'ear{s}'] = ('head', (x * 0.027, 0.302, 0.182), (x * 0.036, 0.342, 0.178))
    BONES[f'lid{s}'] = ('head', (x * 0.0192, 0.2795, 0.2224), (x * 0.0192, 0.2795, 0.235))
    BONES[f'arm{s}'] = ('chest', (x * 0.034, 0.178, 0.112), (x * 0.036, 0.112, 0.09))
    BONES[f'fore{s}'] = (f'arm{s}', (x * 0.036, 0.112, 0.09), (x * 0.034, 0.03, 0.102))
    BONES[f'paw{s}'] = (f'fore{s}', (x * 0.034, 0.03, 0.102), (x * 0.034, 0.012, 0.135))
    BONES[f'thigh{s}'] = ('hips', (x * 0.036, 0.185, -0.12), (x * 0.044, 0.115, -0.085))
    BONES[f'shin{s}'] = (f'thigh{s}', (x * 0.044, 0.115, -0.085), (x * 0.04, 0.066, -0.16))
    BONES[f'hock{s}'] = (f'shin{s}', (x * 0.04, 0.066, -0.16), (x * 0.039, 0.016, -0.142))
    BONES[f'foot{s}'] = (f'hock{s}', (x * 0.039, 0.016, -0.142), (x * 0.039, 0.011, -0.105))
prev, start = 'hips', Vector((0, 0.215, -0.135))
for i in range(7):
    a = math.radians(208 - i * 6)
    end = start + Vector((0, math.sin(a) * 0.036, math.cos(a) * 0.036))
    BONES[f'tail{i}'] = (prev, tuple(start), tuple(end))
    prev, start = f'tail{i}', end

# Body volume as tapered capsules: bone, from, to, radius, radius, x scale.
CAPSULES = [
    ('hips', (0, 0.193, -0.108), (0, 0.194, -0.045), 0.056, 0.056, 0.92),
    ('spine', (0, 0.19, -0.045), (0, 0.185, 0.045), 0.056, 0.057, 0.94),
    ('chest', (0, 0.185, 0.045), (0, 0.185, 0.11), 0.058, 0.053, 0.9),
    ('chest', (0, 0.178, 0.11), (0, 0.196, 0.135), 0.046, 0.042, 0.9),
    ('neck', (0, 0.212, 0.122), (0, 0.255, 0.168), 0.045, 0.041, 0.95),
    ('head', (0, 0.272, 0.183), (0, 0.27, 0.193), 0.0445, 0.043, 1.07),
    ('head', (0, 0.257, 0.212), (0, 0.255, 0.23), 0.024, 0.0165, 1.25),
    ('head', (0.011, 0.2545, 0.227), (0.0095, 0.2545, 0.2355), 0.0125, 0.0108, 1),
    ('head', (-0.011, 0.2545, 0.227), (-0.0095, 0.2545, 0.2355), 0.0125, 0.0108, 1),
    ('head', (0.024, 0.26, 0.194), (0.022, 0.258, 0.205), 0.025, 0.02, 1),
    ('head', (-0.024, 0.26, 0.194), (-0.022, 0.258, 0.205), 0.025, 0.02, 1),
    ('head', (0, 0.276, 0.218), (0, 0.265, 0.239), 0.0135, 0.0082, 1.1),
]
for s, x in (('L', 1), ('R', -1)):
    CAPSULES += [
        (f'thigh{s}', (x * 0.03, 0.18, -0.118), (x * 0.041, 0.122, -0.092), 0.043, 0.027, 0.8),
        (f'shin{s}', (x * 0.043, 0.115, -0.088), (x * 0.04, 0.068, -0.157), 0.023, 0.0135, 0.95),
        (f'hock{s}', (x * 0.04, 0.066, -0.158), (x * 0.039, 0.018, -0.143), 0.0128, 0.0125, 1),
        (f'foot{s}', (x * 0.039, 0.0135, -0.138), (x * 0.039, 0.0125, -0.108), 0.0135, 0.0142, 1.15),
        (f'arm{s}', (x * 0.03, 0.172, 0.108), (x * 0.036, 0.115, 0.091), 0.033, 0.0205, 0.8),
        (f'fore{s}', (x * 0.036, 0.112, 0.09), (x * 0.034, 0.034, 0.102), 0.0185, 0.0128, 1),
        (f'paw{s}', (x * 0.034, 0.0145, 0.106), (x * 0.034, 0.0135, 0.127), 0.0142, 0.0148, 1.15),
    ]
for i in range(7):
    _, a, b = BONES[f'tail{i}']
    CAPSULES.append((f'tail{i}', a, b, 0.0135 - i * 0.0004, 0.0131 - i * 0.0004, 1))


def capsule(bm, a, b, ra, rb, sx, seg=20, rings=8):
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    side = d.orthogonal().normalized()
    up = d.cross(side)
    loops = []
    for i in range(rings + 1):
        t = -math.pi / 2 + math.pi / 2 * i / rings
        loops.append((a + d * math.sin(t) * ra, math.cos(t) * ra))
    for i in range(rings + 1):
        t = math.pi / 2 * i / rings
        loops.append((b + d * math.sin(t) * rb, math.cos(t) * rb))
    prev = None
    mid = (a.x + b.x) / 2
    for c, r in loops:
        ring = []
        for k in range(seg):
            t = 2 * math.pi * k / seg
            p = c + (side * math.cos(t) + up * math.sin(t)) * max(r, 1e-4)
            p.x = mid + (p.x - mid) * sx
            ring.append(bm.verts.new(p))
        if prev:
            for k in range(seg):
                bm.faces.new((prev[k], prev[(k + 1) % seg], ring[(k + 1) % seg], ring[k]))
        else:
            bm.faces.new(ring[::-1])
        prev = ring
    bm.faces.new(prev)


def ear(bm, x):
    """A hollow triangular shell."""
    n, m = 10, 8
    outer, inner = [], []
    for grid, inset in ((outer, 0.0), (inner, 0.0028)):
        for i in range(m + 1):
            v = i / m
            w = 0.021 * (1 - v ** 1.45) ** 0.95 + 0.0007 - inset * (1 - v)
            row = []
            for j in range(n + 1):
                u = j / n * 2 - 1
                bend = 0.013 * (1 - u * u) * (1 - v) ** 0.8
                p = Vector((x * (0.0275 + 0.0125 * v + u * w * 0.95), 0.285 + 0.05 * v - 0.007 * u * (1 - v), 0.183 - bend - 0.004 * v + (inset * 1.2) + abs(u) * 0.004))
                row.append(bm.verts.new(p))
            grid.append(row)
    for grid in (outer, inner):
        for i in range(m):
            for j in range(n):
                bm.faces.new((grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]))
    rim_o = [outer[i][0] for i in range(m + 1)] + outer[m][1:] + [outer[i][n] for i in range(m - 1, -1, -1)]
    rim_i = [inner[i][0] for i in range(m + 1)] + inner[m][1:] + [inner[i][n] for i in range(m - 1, -1, -1)]
    for k in range(len(rim_o) - 1):
        bm.faces.new((rim_o[k], rim_o[k + 1], rim_i[k + 1], rim_i[k]))
    base_o, base_i = outer[0], inner[0]
    for k in range(n):
        bm.faces.new((base_o[k], base_i[k], base_i[k + 1], base_o[k + 1]))


EYE = 0.0108


def eye_center(x):
    return Vector((x * 0.0192, 0.2795, 0.2224))


def gaze(x):
    """Forward and slightly outward."""
    return Matrix.Rotation(math.radians(17 * x), 3, 'Y') @ Matrix.Rotation(math.radians(-4), 3, 'X')


def almond(x, t, grow=0.0):
    """Direction from the eye center to the edge of the lids; grow 1 is far outside."""
    c, k = math.cos(t), math.sin(t)
    wide = 45 + 40 * grow
    high = (38 if k > 0 else 32) + (45 if k > 0 else 50) * grow
    h, v = wide * c * x, high * math.copysign(abs(k) ** (1.25 - 0.25 * grow), k)
    tilt = math.radians(9 * x * (1 - grow))
    h, v = math.radians(h * math.cos(tilt) - v * math.sin(tilt)), math.radians(h * math.sin(tilt) + v * math.cos(tilt))
    return gaze(x) @ Vector((math.sin(h) * math.cos(v), math.sin(v), math.cos(h) * math.cos(v)))


def socket(bm, x, skull):
    """Skin around the eye: an almond opening that flows into the head."""
    n = 36
    middle = Vector((0, 0.27, 0.188))

    def surface(p, lift):
        d = (p - middle).normalized()
        hit = skull.ray_cast(middle + d * 0.09, -d)[0]
        return (hit or p) + d * lift
    grid = []
    for grow, reach, blend, lift in ((0, 1.03, 0, 0), (0.07, 1.07, 0, 0), (0.2, 1.1, 0.25, 0.0012), (0.42, 1.18, 0.75, 0.0009), (0.7, 1.35, 1, 0.0004), (1.0, 1.6, 1, -0.0008)):
        ring = []
        for i in range(n):
            p = eye_center(x) + almond(x, 2 * math.pi * i / n, grow) * EYE * reach
            ring.append(bm.verts.new(p.lerp(surface(p, lift), blend)))
        grid.append(ring)
    for a, b in zip(grid, grid[1:]):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((a[i], a[j], b[j], b[i]) if x < 0 else (a[i], b[i], b[j], a[j]))


def segment_distance(p, a, b):
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(p - (a + t[:, None] * ab), axis=1)


def new_object(name, bm):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def apply_modifiers(ob):
    data = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    ob.modifiers.clear()
    ob.data = data


def body():
    bm = bmesh.new()
    for bone, a, b, ra, rb, sx in CAPSULES:
        capsule(bm, a, b, ra, rb, sx)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = new_object('body', bm)
    mod = ob.modifiers.new('remesh', 'REMESH')
    mod.mode, mod.voxel_size = 'VOXEL', 0.0026
    smooth = ob.modifiers.new('smooth', 'SMOOTH')
    smooth.factor, smooth.iterations = 0.5, 9
    dec = ob.modifiers.new('dec', 'DECIMATE')
    dec.ratio = 0.13
    apply_modifiers(ob)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    skull = len(bm.verts)
    for x in (1, -1):
        ear(bm, x)
    bm.verts.index_update()
    lids = len(bm.verts)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    skull_tree = BVHTree.FromBMesh(bm)
    for x in (1, -1):
        socket(bm, x, skull_tree)
    bm.verts.index_update()
    layer = bm.loops.layers.uv.new('UVMap')
    hair = bm.loops.layers.uv.new('Hair')
    bm.normal_update()
    for f in bm.faces:
        f.smooth = True
        n = [abs(c) for c in f.normal]
        axis = n.index(max(n))
        ia, ib = [i for i in range(3) if i != axis]
        for loop in f.loops:
            co = loop.vert.co
            loop[layer].uv = (co[ia] * 10 + axis * 0.37, co[ib] * 10)
            tint = 0.0
            if loop.vert.index >= skull and co.y > 0.3 and loop.vert.normal.z > 0.25:
                tint = 0.75 * min(1, (co.y - 0.3) / 0.008)
            if co.y < 0.006 and loop.vert.normal.y < -0.5:
                tint = 0.8
            # The second UV layer holds fur length and pink skin: short on the face, paws and ears, longer on chest and tail.
            length = 1.0
            if co.z > 0.2 and co.y > 0.22:
                length = 0.28
            elif co.y > 0.3:
                length = 0.18
            elif co.y > 0.235 and co.z > 0.14:
                length = 0.55
            elif co.y < 0.04:
                length = 0.4
            elif co.z < -0.15 and co.y > 0.08:
                length = 1.25
            if tint > 0.3:
                length = 0.3
            near = min((co - eye_center(x)).length for x in (1, -1))
            if loop.vert.index >= lids:
                length = 0.03 if near < 0.0119 else 0.2
            elif near < 0.019:
                length = min(length, 0.02 if near < 0.0155 else 0.22)
            loop[hair].uv = (length / 1.25, tint)
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def weights(ob):
    pts = np.array([v.co[:] for v in ob.data.vertices])
    names = list(BONES)
    dist = np.full((len(pts), len(names)), 9.0)
    for bone, a, b, ra, rb, sx in CAPSULES:
        i = names.index(bone)
        d = segment_distance(pts, np.array(a), np.array(b)) - (ra + rb) / 2
        dist[:, i] = np.minimum(dist[:, i], d)
    for s, x in (('L', 1), ('R', -1)):
        i = names.index(f'ear{s}')
        d = segment_distance(pts, np.array((x * 0.032, 0.316, 0.18)), np.array((x * 0.04, 0.346, 0.176))) - 0.016
        dist[:, i] = np.where(pts[:, 1] > 0.296, d, 9)
        # Keep the left legs from pulling on the right side.
        for part in ('arm', 'fore', 'paw', 'thigh', 'shin', 'hock', 'foot'):
            j = names.index(part + s)
            dist[:, j] = np.where(pts[:, 0] * x > 0.002, dist[:, j], 9)
    w = np.exp(-(dist - dist.min(1, keepdims=True)) / 0.0105)
    order = np.argsort(-w, 1)[:, :4]
    groups = [ob.vertex_groups.new(name=n) for n in names]
    for v in range(len(pts)):
        row = w[v, order[v]]
        row = row / row.sum()
        for k, value in zip(order[v], row):
            if value > 0.01:
                groups[k].add([v], float(value), 'REPLACE')


def solid(name, points_fn, bone, mat):
    bm = bmesh.new()
    points_fn(bm)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = True
    ob = new_object(name, bm)
    ob.vertex_groups.new(name=bone).add(range(len(ob.data.vertices)), 1, 'REPLACE')
    ob.data.materials.append(bpy.data.materials.new(mat))
    return ob


def face_parts():
    out = []

    def nose(bm):
        bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=1)
        for v in bm.verts:
            k = 1 - 0.55 * max(0, -v.co.y)
            v.co = Vector((v.co.x * 0.0058 * k, 0.2645 + v.co.y * 0.0042, 0.2452 + v.co.z * 0.0042))
    out.append(solid('nose', nose, 'head', 'nose'))

    def mouth(bm):
        for x in (1, -1):
            pts = [Vector((0, 0.2605, 0.2478)), Vector((0, 0.2555, 0.2474)), Vector((x * 0.004, 0.2505, 0.2459)), Vector((x * 0.009, 0.249, 0.2428)), Vector((x * 0.0145, 0.2505, 0.2375))]
            for a, b in zip(pts, pts[1:]):
                capsule(bm, a, b, 0.0004, 0.0004, 1, 6, 2)
    out.append(solid('mouth', mouth, 'head', 'mouth'))

    def whiskers(bm):
        for x in (1, -1):
            for k in range(5):
                a = Vector((x * 0.0145, 0.2575 - k * 0.0018, 0.2395 - k * 0.0008))
                pts = [a + Vector((x * 0.056 * t, (0.012 - k * 0.006) * t - 0.016 * t * t, 0.004 * t - (0.014 + k * 0.002) * t * t)) for t in (i / 8 for i in range(9))]
                for i, (p, q) in enumerate(zip(pts, pts[1:])):
                    capsule(bm, p, q, 0.0003 * (1 - i / 9), 0.0003 * (1 - (i + 0.9) / 9), 1, 5, 1)
    out.append(solid('whiskers', whiskers, 'head', 'whiskers'))

    for s, x in (('L', 1), ('R', -1)):
        def eye(bm, x=x):
            bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=18, radius=EYE)
            uv = bm.loops.layers.uv.new('UVMap')
            # Looking forward and slightly outward; uv is centered on the pupil.
            turn = gaze(x)
            for f in bm.faces:
                for loop in f.loops:
                    p = loop.vert.co
                    loop[uv].uv = (0.5 + p.x / 0.0216, 0.5 + p.y / 0.0216) if p.z > 0 else (0.01, 0.01)
            for v in bm.verts:
                v.co = turn @ v.co + eye_center(x)
        out.append(solid(f'eye{s}', eye, 'head', 'eye'))

        def lid(bm, x=x):
            # Built closed over the eye; the runtime turns it up into the head.
            bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=16, radius=0.01094)
            bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.001], context='VERTS')
            for v in bm.verts:
                v.co += eye_center(x)
        out.append(solid(f'lid{s}', lid, f'lid{s}', 'lid'))

        def lash(bm, x=x):
            arc = [eye_center(x) + almond(x, math.pi * (1 + k / 14)) * 0.0110 for k in range(15)]
            for a, b in zip(arc, arc[1:]):
                capsule(bm, a, b, 0.0004, 0.0004, 1, 6, 2)
        out.append(solid(f'lash{s}', lash, f'lid{s}', 'lash'))

        def rim(bm, x=x):
            ring = [eye_center(x) + almond(x, 2 * math.pi * k / 40) * EYE * 1.028 for k in range(40)]
            for k in range(40):
                capsule(bm, ring[k], ring[(k + 1) % 40], 0.0005, 0.0005, 1, 6, 2)
        out.append(solid(f'rim{s}', rim, 'head', 'rim'))
    return out


def rig(objects):
    arm = bpy.data.armatures.new('rig')
    ob = bpy.data.objects.new('rig', arm)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    for name, (parent, head, tail) in BONES.items():
        b = arm.edit_bones.new(name)
        # All bones share one orientation so the runtime rotates around fixed cat axes.
        h = TO_BLENDER @ Vector(head)
        b.head, b.tail = h, h + Vector((0, 0, 0.02))
        b.roll = 0
        if parent:
            b.parent = arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    for o in objects:
        o.data.transform(TO_BLENDER)
        o.parent = ob
        o.modifiers.new('rig', 'ARMATURE').object = ob
    return ob


def preview(path):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.render.resolution_x, scene.render.resolution_y = 900, 560
    world = bpy.data.worlds.new('w')
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.35, 0.4, 0.38, 1)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3
    sun.rotation_euler = (0.7, 0.5, 0.3)
    scene.collection.objects.link(sun)
    colors = {'nose': (0.85, 0.4, 0.38, 1), 'mouth': (0.2, 0.1, 0.1, 1), 'eye': (0.25, 0.4, 0.12, 1), 'lash': (0.2, 0.13, 0.12, 1), 'rim': (0.25, 0.17, 0.16, 1)}
    for m in bpy.data.materials:
        m.use_nodes = True
        m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = colors.get(m.name.split('.')[0], (0.9, 0.9, 0.88, 1))
    for o in bpy.data.objects:
        o.hide_render = o.name.startswith(('lid', 'lash'))
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.lens = 60
    scene.collection.objects.link(cam)
    scene.camera = cam
    for i, (eye, target) in enumerate((((0.62, 0.32, 0.74), (0, 0.17, 0.02)), ((0.16, 0.3, 0.66), (0, 0.275, 0.2)))):
        e, t = TO_BLENDER @ Vector(eye), TO_BLENDER @ Vector(target)
        cam.location = e
        cam.rotation_euler = (t - e).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = path.replace('.png', f'_{i}.png')
        bpy.ops.render.render(write_still=True)


bpy.ops.wm.read_factory_settings(use_empty=True)
fur = body()
fur.data.materials.append(bpy.data.materials.new('fur'))
weights(fur)
parts = [fur, *face_parts()]
rig(parts)
bpy.ops.export_scene.gltf(filepath=args[0], export_format='GLB', export_yup=True, export_skins=True, export_animations=False,
                          export_apply=False, export_def_bones=False,
                          export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7, export_draco_position_quantization=15,
                          export_draco_normal_quantization=10, export_draco_texcoord_quantization=13)
print('CAT', len(fur.data.polygons), 'faces', os.path.getsize(args[0]) // 1024, 'KB')
if len(args) > 1:
    preview(args[1])
