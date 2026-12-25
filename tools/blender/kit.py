"""Modeling helpers. Everything uses layout space: x right, y up, z toward the entrance."""
import json
import math
import os
from contextlib import contextmanager

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

TO_BLENDER = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
_stack = [Matrix.Identity(4)]
_state = {'room': 'living', 'atlas': 'props', 'part': None}


@contextmanager
def at(x=0, y=0, z=0, ry=0, rx=0, rz=0, s=1):
    """Places everything built inside the block; angles in degrees."""
    m = Matrix.Translation((x, y, z))
    m = m @ Matrix.Rotation(math.radians(ry), 4, 'Y') @ Matrix.Rotation(math.radians(rx), 4, 'X')
    m = m @ Matrix.Rotation(math.radians(rz), 4, 'Z') @ Matrix.Scale(s, 4)
    _stack.append(_stack[-1] @ m)
    yield
    _stack.pop()


@contextmanager
def tag(**kw):
    """Sets room, atlas or part for objects built inside the block."""
    old = dict(_state)
    _state.update(kw)
    yield
    _state.clear()
    _state.update(old)


@contextmanager
def part(name, pivot, **extras):
    """A movable node with its own pivot and custom properties for the runtime."""
    info = {'name': name, 'pivot': _stack[-1] @ Vector(pivot), 'extras': extras}
    with tag(part=info):
        yield


def material(name):
    return bpy.data.materials.get(name) or bpy.data.materials.new(name)


def finish(bm, mat, name='mesh', smooth=40, grain=None, uv=None):
    m = _stack[-1]
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    if m.determinant() < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.normal_update()
    for f in bm.faces:
        f.smooth = True
    limit = math.radians(smooth)
    for e in bm.edges:
        e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(4) < limit
    layer = bm.loops.layers.uv.new('UVMap') if not bm.loops.layers.uv else bm.loops.layers.uv[0]
    if uv is None:
        project(bm, layer, grain)
    bmesh.ops.transform(bm, matrix=TO_BLENDER, verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(material(mat))
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(ob)
    for key in ('room', 'atlas'):
        ob[key] = _state[key]
    if _state['part']:
        ob['part'] = _state['part']['name']
        PARTS[_state['part']['name']] = _state['part']
    ob['mat'] = mat
    return ob


PARTS = {}
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'prints.json')) as _fh:
    PRINTS = json.load(_fh)


def project(bm, layer, grain):
    """Box projection in meters; the grain axis maps to v."""
    lo = Vector([min(v.co[i] for v in bm.verts) for i in range(3)])
    hi = Vector([max(v.co[i] for v in bm.verts) for i in range(3)])
    size = hi - lo
    main = 'xyz'.index(grain) if grain else max(range(3), key=lambda i: size[i])
    shift = noise.random() * 3.7
    for f in bm.faces:
        n = [abs(c) for c in f.normal]
        axis = n.index(max(n))
        a, b = [i for i in range(3) if i != axis]
        if a == main:
            a, b = b, a
        for loop in f.loops:
            loop[layer].uv = (loop.vert.co[a] + shift, loop.vert.co[b] + shift * 0.7)


def box(x, y, z, mat, bevel=0.003, seg=2, name='box', grain=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector([r[0] + (c + 0.5) * (r[1] - r[0]) for r, c in zip((x, y, z), v.co)])
    limit = min(abs(r[1] - r[0]) for r in (x, y, z)) * 0.45
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, limit), segments=seg, profile=0.5, affect='EDGES')
    return finish(bm, mat, name, grain=grain)


def lathe(profile, mat, seg=32, name='lathe', smooth=50):
    """Revolves [(radius, height), ...] around the local y axis."""
    bm = bmesh.new()
    rings = []
    for r, y in profile:
        if r < 1e-5:
            rings.append([bm.verts.new((0, y, 0))])
        else:
            rings.append([bm.verts.new((math.cos(a) * r, y, math.sin(a) * r))
                          for a in (2 * math.pi * i / seg for i in range(seg))])
    for lower, upper in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            quad = [lower[i % len(lower)], upper[i % len(upper)], upper[j % len(upper)], lower[j % len(lower)]]
            face = list(dict.fromkeys(quad))
            if len(face) > 2:
                bm.faces.new(face)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return finish(bm, mat, name, smooth=smooth)


def cyl(r, y0, y1, mat, seg=24, bevel=0.002, r2=None, name='cyl'):
    top = r if r2 is None else r2
    b = min(bevel, (y1 - y0) * 0.4, r * 0.4, top * 0.4)
    return lathe([(0, y0), (r - b, y0), (r, y0 + b), (top, y1 - b), (top - b, y1), (0, y1)], mat, seg, name, smooth=35)


def tube(points, r, mat, seg=8, name='tube', closed=False, steps=6):
    """A round tube through points, smoothed with Catmull-Rom."""
    pts = [Vector(p) for p in points]
    path = []
    n = len(pts)
    for i in range(n if closed else n - 1):
        p1, p2 = pts[i], pts[(i + 1) % n]
        p0 = pts[i - 1] if i > 0 or closed else p1
        p3 = pts[(i + 2) % n] if i + 2 < n or closed else p2
        for k in range(steps):
            t = k / steps
            path.append(0.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                               + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    if not closed:
        path.append(pts[-1])
    bm = bmesh.new()
    rings = []
    normal = None
    count = len(path)
    for i, p in enumerate(path):
        a = path[(i + 1) % count] if closed or i + 1 < count else p
        b = path[i - 1] if closed or i > 0 else p
        d = (a - b).normalized()
        if normal is None:
            normal = d.orthogonal().normalized()
        normal = (normal - d * normal.dot(d)).normalized()
        side = d.cross(normal)
        rings.append([bm.verts.new(p + (normal * math.cos(t) + side * math.sin(t)) * r)
                      for t in (2 * math.pi * k / seg for k in range(seg))])
    pairs = list(zip(rings, rings[1:])) + ([(rings[-1], rings[0])] if closed else [])
    for one, two in pairs:
        for k in range(seg):
            bm.faces.new((one[k], one[(k + 1) % seg], two[(k + 1) % seg], two[k]))
    if not closed:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return finish(bm, mat, name, smooth=60)


def cushion(x, y, z, mat, puff=0.6, thin='y', cuts=10, wrinkle=0.004, name='cushion'):
    """A soft pillow filling the given box; puff controls how much the rim narrows."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True)
    t = 'xyz'.index(thin)
    wide = [i for i in range(3) if i != t]
    center = Vector([(r[0] + r[1]) / 2 for r in (x, y, z)])
    half = Vector([(r[1] - r[0]) / 2 for r in (x, y, z)])
    seed = Vector((center.x * 3.1, center.y * 5.3, center.z * 7.7))
    for v in bm.verts:
        p = v.co.copy()
        u, w = p[wide[0]], p[wide[1]]
        rim = ((1 - abs(u) ** 4) * (1 - abs(w) ** 4)) ** 0.5
        q = Vector((0, 0, 0))
        # Rounded corners in plan, bulging thickness.
        q[wide[0]] = u * (1 - 0.05 * abs(w) ** 6)
        q[wide[1]] = w * (1 - 0.05 * abs(u) ** 6)
        q[t] = p[t] * ((1 - puff) + puff * rim)
        co = center + Vector([q[i] * half[i] for i in range(3)])
        co += Vector((1, 1, 1)) * noise.noise(co * 9 + seed) * wrinkle
        v.co = co
    ob = finish(bm, mat, name, smooth=80)
    return ob


def slab(points, y, mat, bevel=0.004, name='slab', grain=None):
    """Extrudes a plan outline [(x, z), ...] between two heights."""
    bm = bmesh.new()
    bottom = [bm.verts.new((px, y[0], pz)) for px, pz in points]
    face = bm.faces.new(bottom)
    ext = bmesh.ops.extrude_face_region(bm, geom=[face])
    for v in ext['geom']:
        if isinstance(v, bmesh.types.BMVert):
            v.co.y = y[1]
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel:
        rims = [e for e in bm.edges if abs(e.verts[0].co.y - e.verts[1].co.y) < 1e-6]
        bmesh.ops.bevel(bm, geom=rims, offset=bevel, segments=2, profile=0.5, affect='EDGES')
    return finish(bm, mat, name, grain=grain)


def rounded(x, z, r, n=6):
    """Outline of a rounded rectangle."""
    out = []
    for cx, cz, start in ((x[1] - r, z[1] - r, 0), (x[0] + r, z[1] - r, 90), (x[0] + r, z[0] + r, 180), (x[1] - r, z[0] + r, 270)):
        for i in range(n + 1):
            a = math.radians(start + 90 * i / n)
            out.append((cx + math.cos(a) * r, cz + math.sin(a) * r))
    return out


def sheet(fn, nu, nv, mat, name='sheet', thickness=0.0, smooth=80):
    """A parametric surface fn(u, v) -> (x, y, z), optionally thickened."""
    bm = bmesh.new()
    grid = [[bm.verts.new(fn(i / nu, j / nv)) for j in range(nv + 1)] for i in range(nu + 1)]
    for i in range(nu):
        for j in range(nv):
            bm.faces.new((grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]))
    if thickness:
        bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=thickness)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return finish(bm, mat, name, smooth=smooth)


def printed(name, fn, nu=1, nv=1):
    """A surface fn(u, v) carrying one cell of the print texture; v runs from top to bottom."""
    x0, y0, x1, y1 = PRINTS['cells'][name]
    bm = bmesh.new()
    layer = bm.loops.layers.uv.new('UVMap')
    grid = [[bm.verts.new(fn(i / nu, j / nv)) for j in range(nv + 1)] for i in range(nu + 1)]
    for i in range(nu):
        for j in range(nv):
            corners = ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))
            face = bm.faces.new([grid[a][b] for a, b in corners])
            for loop, (a, b) in zip(face.loops, corners):
                loop[layer].uv = (x0 + (x1 - x0) * a / nu, 1 - (y0 + (y1 - y0) * b / nv))
    return finish(bm, 'prints', 'print', smooth=80, uv=True)


def wrap(name, r, y, turn=0, span=150, seg=14):
    """A label around a cylinder at the local origin, readable from local +z turned by turn degrees."""
    def at_angle(u, v):
        a = math.radians(turn + (u - 0.5) * span)
        return (math.sin(a) * r, y[1] + (y[0] - y[1]) * v, math.cos(a) * r)
    return printed(name, at_angle, seg, 1)


def poster(name, x, y, z=0.0):
    """A flat print facing local +z."""
    return printed(name, lambda u, v: (x[0] + (x[1] - x[0]) * u, y[1] + (y[0] - y[1]) * v, z))


def text(body, size, mat, depth=0.0004):
    """Flat text in the local xy plane, centered on the origin."""
    curve = bpy.data.curves.new('text', 'FONT')
    curve.body, curve.size, curve.extrude = body, size, depth
    curve.align_x, curve.align_y = 'CENTER', 'CENTER'
    curve.resolution_u = 2
    ob = bpy.data.objects.new('text', curve)
    bpy.context.scene.collection.objects.link(ob)
    mesh = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bpy.data.objects.remove(ob)
    return finish(bm, mat, 'text', smooth=20)


def drape(ob_mat, center, size, colliders, frames=70, res=44, thickness=0.02, name='cloth', stiffness=8, rot=0):
    """Drops a cloth onto existing objects and keeps the settled shape."""
    scene = bpy.context.scene
    cx, cy, cz = center
    bm = bmesh.new()
    nx = res
    nz = max(4, int(res * size[1] / size[0]))
    c, s = math.cos(math.radians(rot)), math.sin(math.radians(rot))
    grid = []
    for i in range(nx + 1):
        row = []
        for j in range(nz + 1):
            u, w = (i / nx - 0.5) * size[0], (j / nz - 0.5) * size[1]
            p = Vector((cx + u * c - w * s, cy + noise.noise((u * 4, w * 4, cx)) * 0.012, cz + u * s + w * c))
            row.append(bm.verts.new(TO_BLENDER @ (_stack[-1] @ p)))
        grid.append(row)
    layer = bm.loops.layers.uv.new('UVMap')
    for i in range(nx):
        for j in range(nz):
            f = bm.faces.new((grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]))
            f.smooth = True
            for loop, (a, b) in zip(f.loops, ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))):
                loop[layer].uv = (a / nx * size[0], b / nz * size[1])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    ob = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(ob)
    for col in colliders:
        mod = col.modifiers.new('hit', 'COLLISION')
        col.collision.thickness_outer = 0.008
        col.collision.cloth_friction = 25
    mod = ob.modifiers.new('cloth', 'CLOTH')
    st = mod.settings
    st.quality = 6
    st.mass = 0.35
    st.tension_stiffness = st.compression_stiffness = 18
    st.bending_stiffness = stiffness
    st.air_damping = 2
    mod.collision_settings.distance_min = 0.008
    mod.collision_settings.use_self_collision = True
    mod.collision_settings.self_distance_min = 0.006
    mod.point_cache.frame_start, mod.point_cache.frame_end = 1, frames
    for frame in range(1, frames + 1):
        scene.frame_set(frame)
    settled = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    ob.modifiers.clear()
    ob.data = settled
    scene.frame_set(1)
    for col in colliders:
        col.modifiers.clear()
    if thickness:
        solid = ob.modifiers.new('solid', 'SOLIDIFY')
        solid.thickness, solid.offset = thickness, 1
    sub = ob.modifiers.new('sub', 'SUBSURF')
    sub.levels = sub.render_levels = 1
    ob.data = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    ob.modifiers.clear()
    for p in ob.data.polygons:
        p.use_smooth = True
    ob.data.materials.clear()
    ob.data.materials.append(material(ob_mat))
    for key in ('room', 'atlas'):
        ob[key] = _state[key]
    ob['mat'] = ob_mat
    return ob
