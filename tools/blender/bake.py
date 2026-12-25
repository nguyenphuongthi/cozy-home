"""Packs light map UVs, bakes the lighting sets and exports the web model."""
import json
import math
import os

import bpy
import numpy as np
from mathutils import Vector

import kit
import shell

MATS = {}


def proxies():
    """Stand-ins for objects the runtime builds itself, so they still cast shadows."""
    from kit import at, box, cyl, tag
    with tag(atlas='proxy', room='living'):
        for x, y, z, r, h in ((5.4, 0.4, 2.85, 0.055, 0.21), (7.5, 0.68, 4.4, 0.052, 0.2), (0.2, 0.5, 1.98, 0.036, 0.14),
                              (3.96, 0.28, 0.32, 0.06, 0.12), (3.96, 0.28, 0.74, 0.06, 0.12), (4.17, 0.12, 0.22, 0.052, 0.1),
                              (4.17, 0.12, 0.53, 0.052, 0.1), (4.17, 0.12, 0.84, 0.052, 0.1)):
            with at(x=x, y=y, z=z):
                cyl(r, 0, h, 'linen')
        for x, y, z in (((0.12, 0.6), (0.78, 2.5), 0.06), ((3.2, 3.68), (0.78, 2.5), 0.06), ((3.9, 4.4), (0.02, 2.5), 1.32),
                        ((6.48, 6.92), (0.02, 2.5), 1.32), ((7.68, 7.98), (0.75, 2.4), 0.06), ((9.02, 9.32), (0.75, 2.4), 0.06)):
            box(x, y, (z - 0.004, z + 0.004), 'linen', bevel=0)
        box((9.96, 9.965), (1.72, 2.3), (4.95, 6.35), 'linen', bevel=0)
        for x in (5.05, 5.25, 5.47, 5.7):
            box((x - 0.006, x + 0.006), (1.7, 2.25), (0.33, 0.67), 'linen', bevel=0)
        box((4.72, 5.12), (1.78, 2.33), (0.21, 0.23), 'linen', bevel=0)
        # Roof and floor slabs stop light leaking in along wall joints.
        box((-0.3, 10.3), (2.72, 2.9), (-0.3, 7.3), 'linen', bevel=0)
        box((-0.3, 10.3), (-0.3, -0.12), (-0.3, 7.3), 'linen', bevel=0)


def split_exterior():
    """Moves faces nobody sees up close out of the light map, and drops hidden ones."""
    import bmesh
    flip = kit.TO_BLENDER.inverted()
    walls = []
    for ob in [o for o in bpy.data.objects if o.type == 'MESH' and o['mat'] == 'wall']:
        pts = [flip @ ob.matrix_world @ v.co for v in ob.data.vertices]
        walls.append([(min(p[i] for p in pts), max(p[i] for p in pts)) for i in range(3)])
    for ob in [o for o in bpy.data.objects if o.type == 'MESH' and o['atlas'] == 'arch' and o['mat'] in ('wall', 'ceiling', 'floorWood', 'floorStone', 'floorTile', 'deck')]:
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        hidden, outside = [], []
        for f in bm.faces:
            c = kit.TO_BLENDER.inverted() @ f.calc_center_median()
            front = c + flip.to_3x3() @ f.normal * 0.004
            if ob['mat'] == 'wall' and any(all(a < v < b for v, (a, b) in zip(front, box)) for box in walls):
                hidden.append(f)  # joint between two wall blocks
            elif ob['mat'] != 'wall':
                if abs(f.normal.z) < 0.5 or c.y < -0.05 or c.y > 2.75:
                    hidden.append(f)
            elif c.x < -0.15 or c.x > 10.15 or c.z < -0.15 or c.z > 7.15 or c.y > 2.69 or c.y < 0.001:
                outside.append(f)
        if outside:
            other = ob.copy()
            other.data = ob.data.copy()
            keep = {f.index for f in outside}
            bm2 = bmesh.new()
            bm2.from_mesh(other.data)
            bmesh.ops.delete(bm2, geom=[f for f in bm2.faces if f.index not in keep], context='FACES')
            bm2.to_mesh(other.data)
            bm2.free()
            other['atlas'], other['mat'] = 'none', 'exterior'
            bpy.context.scene.collection.objects.link(other)
        bmesh.ops.delete(bm, geom=hidden + outside, context='FACES')
        bm.to_mesh(ob.data)
        bm.free()


def key_materials(spec):
    """One material slot per (material, room, part) so a joined mesh can be split again."""
    for ob in [o for o in bpy.data.objects if o.type == 'MESH']:
        if ob['atlas'] == 'proxy':
            continue
        name = f"{ob['mat']}|{ob['room']}|{ob.get('part', '')}|{ob['atlas']}"
        if name not in MATS:
            s = spec.get(ob['mat'], {'color': '#cccccc'})
            mat = bpy.data.materials.new(name)
            mat.use_nodes = True
            nodes = mat.node_tree.nodes
            bsdf = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
            c = kit_linear(s.get('avg', s['color']))
            if s.get('metal', 0) > 0.5:
                c = [v * 0.6 for v in c]
            bsdf.inputs['Base Color'].default_value = (*c, 1)
            bsdf.inputs['Roughness'].default_value = 0.9
            bsdf.inputs['Specular IOR Level'].default_value = 0.2
            tex = nodes.new('ShaderNodeTexImage')
            nodes.active = tex
            MATS[name] = (mat, bsdf, tex, c)
        ob.data.materials.clear()
        ob.data.materials.append(MATS[name][0])


def kit_linear(hex_color):
    rgb = [int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [c / 12.92 if c < 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]


def join(atlas):
    obs = [o for o in bpy.data.objects if o.type == 'MESH' and o['atlas'] == atlas]
    for o in obs:
        if o.modifiers:
            bpy.context.view_layer.update()
            data = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
            o.modifiers.clear()
            o.data = data
        if not o.data.uv_layers:
            o.data.uv_layers.new(name='UVMap')
        o.data.uv_layers[0].name = 'UVMap'
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = 'joined_' + atlas
    drop_slivers(ob)
    return ob


def drop_slivers(ob):
    """Deletes faces without area: their light map charts would cover everything else."""
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    empty = [f for f in bm.faces if f.calc_area() < 1e-9]
    print('SLIVERS', ob.name, len(empty), 'of', len(bm.faces))
    bmesh.ops.delete(bm, geom=empty, context='FACES')
    bm.to_mesh(ob.data)
    bm.free()


def light_uv(ob, margin):
    layer = ob.data.uv_layers.new(name='LightMap')
    ob.data.uv_layers.active = layer
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0, area_weight=0, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=margin, shape_method='AABB')
    bpy.ops.object.mode_set(mode='OBJECT')
    uv = np.empty(len(ob.data.loops) * 2, np.float32)
    ob.data.uv_layers['LightMap'].uv.foreach_get('vector', uv)
    print('UV range', ob.name, uv.min(), uv.max())


def split_movers(ob):
    """Doors, drawers and lids get their own object, so they leave no shadow on what they cover."""
    slots = {i for i, m in enumerate(ob.data.materials) if kit.PARTS.get(m.name.split('|')[2], {'extras': {}})['extras'].get('kind') in ('hinge', 'slide')}
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='DESELECT')
    bpy.ops.object.mode_set(mode='OBJECT')
    for p in ob.data.polygons:
        p.select = p.material_index in slots
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.separate(type='SELECTED')
    bpy.ops.object.mode_set(mode='OBJECT')
    other = next(o for o in bpy.context.selected_objects if o != ob)
    other.name = ob.name + '_movers'
    for o in (ob, other):  # separating may change the active layer, which is the one baked
        o.data.uv_layers.active = o.data.uv_layers['LightMap']
    return other


def swing(ob, amount):
    """Turns room doors half way, where both faces catch light. Call with -amount to undo."""
    from mathutils import Matrix
    done = set()
    for p in ob.data.polygons:
        extras = kit.PARTS[ob.data.materials[p.material_index].name.split('|')[2]]
        if not extras['extras'].get('door'):
            continue
        pivot = kit.TO_BLENDER @ extras['pivot']
        turn = Matrix.Translation(pivot) @ Matrix.Rotation(math.radians(extras['extras']['angle'] * amount), 4, 'Z') @ Matrix.Translation(-pivot)
        for v in p.vertices:
            if v not in done:
                done.add(v)
                ob.data.vertices[v].co = turn @ ob.data.vertices[v].co
    ob.data.update()


def clipped_sky(path, limit, out):
    """Copies the sky without its sun disc and returns the sun direction in it."""
    img = bpy.data.images.load(path)
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    lum = px[..., :3].sum(2)
    y, x = np.unravel_index(np.argmax(lum), lum.shape)
    azimuth = (x + 0.5) / w * 2 * math.pi
    print('SKY', os.path.basename(path), 'mean', lum.mean() / 3, 'sun azimuth', math.degrees(azimuth), 'row', y / h)
    px[..., :3] = np.minimum(px[..., :3], limit)
    # The ground half reflects a little light back instead of mirroring the sky.
    px[: h // 2, :, :3] = px[h // 2:, :, :3].mean((0, 1)) * 0.3
    new = bpy.data.images.new('clipped', w, h, float_buffer=True)
    new.pixels.foreach_set(px.ravel())
    new.filepath_raw, new.file_format = out, 'OPEN_EXR'
    new.save()
    return azimuth


def denoise(px, size):
    """Runs a baked image through the compositor denoiser."""
    scene = bpy.context.scene
    src = bpy.data.images.new('noisy', size, size, float_buffer=True)
    src.pixels.foreach_set(px)
    src.update()
    tree = bpy.data.node_groups.new('denoise', 'CompositorNodeTree')
    tree.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    a = tree.nodes.new('CompositorNodeImage')
    a.image = src
    b = tree.nodes.new('CompositorNodeDenoise')
    c = tree.nodes.new('NodeGroupOutput')
    tree.links.new(a.outputs['Image'], b.inputs['Image'])
    tree.links.new(b.outputs['Image'], c.inputs[0])
    scene.compositing_node_group = tree
    old = (scene.render.resolution_x, scene.render.resolution_y, scene.render.engine)
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'OPEN_EXR'
    scene.render.filepath = os.path.join(bpy.app.tempdir, 'dn.exr')
    if not scene.camera:
        cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
        scene.collection.objects.link(cam)
        scene.camera = cam
    hidden = [(o, o.hide_render) for o in bpy.data.objects]
    for o, _ in hidden:
        o.hide_render = True
    samples, scene.cycles.samples = scene.cycles.samples, 1
    bpy.ops.render.render(write_still=True)
    scene.cycles.samples = samples
    for o, h in hidden:
        o.hide_render = h
    out = bpy.data.images.load(scene.render.filepath, check_existing=False)
    res = np.empty(size * size * 4, np.float32)
    out.pixels.foreach_get(res)
    scene.compositing_node_group = None
    scene.render.resolution_x, scene.render.resolution_y = old[:2]
    for i in (src, out):
        bpy.data.images.remove(i)
    return res


def run(out_dir, options, use_gpu, set_world, add_sun, add_lamps):
    size = int(options.get('size', 2048))
    samples = int(options.get('samples', 256))
    sky_dir = options['sky']
    with open(os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'src', 'materials.json')) as fh:
        spec = json.load(fh)
    proxies()
    split_exterior()
    key_materials(spec)
    joined = {a: join(a) for a in ('arch', 'props', 'none')}
    light_uv(joined['arch'], 0.0028)
    light_uv(joined['props'], 0.0011)
    movers = {a: split_movers(joined[a]) for a in ('arch', 'props')}
    use_gpu(samples)
    scene = bpy.context.scene
    scene.cycles.use_denoising = False
    scene.render.bake.margin = max(2, size // 512)
    # Glass, lamp shades and fridge contents take no part in the light simulation.
    joined['none'].hide_render = True
    sets = {
        'day': dict(sky='qwantani_afternoon_puresky', limit=6, strength=2.0, sun=((-0.35, -0.55, 0.8), 6.0, (1, 0.93, 0.82), 0.8), azimuth=1),
        'sunset': dict(sky='qwantani_sunset_puresky', limit=5, strength=1.8, sun=((-0.42, -0.2, 0.86), 5.0, (1, 0.52, 0.24), 1.2), azimuth=1),
        'ambient': dict(),
        'lampsA': dict(lamps={'master': (1, 0, 0), 'living': (0, 1, 0), 'kitchen': (0, 0, 1)}),
        'lampsB': dict(lamps={'storage': (1, 0, 0), 'bath': (0, 1, 0), 'desk': (0, 0, 1)}),
    }
    only = options.get('sets', ','.join(sets)).split(',')
    for name in only:
        cfg = sets[name]
        extra = []
        if 'sky' in cfg:
            clipped = os.path.join(out_dir, name + '_sky.exr')
            az = clipped_sky(os.path.join(sky_dir, cfg['sky'] + '_1k.hdr'), cfg['limit'], clipped)
            d = -(kit.TO_BLENDER.to_3x3() @ Vector(cfg['sun'][0]))
            want = math.atan2(d.y, d.x)
            have = math.pi - az  # Blender's equirect: u grows clockwise from -x... verified in the runtime
            set_world(clipped, cfg['strength'], have - want)
            extra.append(add_sun(*cfg['sun']))
        elif name == 'ambient':
            set_world(None, 1.0, 0, (1, 1, 1))
        else:
            set_world(None, 0.0, 0, (0, 0, 0))
            extra += add_lamps(cfg['lamps'])
        for mat, bsdf, _, c in MATS.values():
            gray = c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15
            bsdf.inputs['Base Color'].default_value = (gray, gray, gray, 1) if 'lamps' in cfg else (*c, 1)
        for atlas in ('arch', 'props'):
            img = bpy.data.images.new(f'{name}_{atlas}', size, size, float_buffer=True)
            img.colorspace_settings.name = 'Non-Color'
            for _, _, tex, _ in MATS.values():
                tex.image = img
            for ob, clear in ((joined[atlas], True), (movers[atlas], False)):
                for m in movers.values():
                    m.hide_render = clear
                if not clear:
                    swing(ob, 0.5)
                bpy.ops.object.select_all(action='DESELECT')
                ob.select_set(True)
                bpy.context.view_layer.objects.active = ob
                bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=scene.render.bake.margin, use_clear=clear)
                if not clear:
                    swing(ob, -0.5)
            px = np.empty(size * size * 4, np.float32)
            img.pixels.foreach_get(px)
            np.save(os.path.join(out_dir, f'{name}_{atlas}_raw.npy'), px.reshape(size, size, 4)[::-1, :, :3].astype(np.float16))
            px = denoise(px, size)
            np.save(os.path.join(out_dir, f'{name}_{atlas}.npy'), px.reshape(size, size, 4)[::-1, :, :3].astype(np.float16))
            print('BAKED', name, atlas, float(px.max()), flush=True)
        for ob in extra:
            bpy.data.objects.remove(ob)
    joined.update({a + '_movers': m for a, m in movers.items()})
    export(joined, os.path.join(out_dir, 'apartment.glb'))


def export(joined, path):
    for o in [o for o in bpy.data.objects if o not in joined.values()]:
        bpy.data.objects.remove(o)
    for ob in joined.values():
        ob.hide_render = False
        bpy.ops.object.select_all(action='DESELECT')
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.separate(type='MATERIAL')
        bpy.ops.object.mode_set(mode='OBJECT')
    empties = {}
    for name, info in kit.PARTS.items():
        e = bpy.data.objects.new(name, None)
        e.location = kit.TO_BLENDER @ info['pivot']
        for k, v in info['extras'].items():
            e[k] = v
        bpy.context.scene.collection.objects.link(e)
        empties[name] = e
    bpy.context.view_layer.update()
    plain = {}
    for ob in [o for o in bpy.data.objects if o.type == 'MESH']:
        if not ob.data.polygons:
            bpy.data.objects.remove(ob)
            continue
        slot = ob.data.materials[ob.data.polygons[0].material_index].name
        mat, room, part, atlas = slot.split('|')
        ob.data.materials.clear()
        if mat not in plain:
            plain[mat] = bpy.data.materials.new('m_' + mat)
        ob.data.materials.append(plain[mat])
        for k in list(ob.keys()):
            del ob[k]
        ob['mat'], ob['room'], ob['atlas'] = mat, room, atlas
        ob.name = f'{mat}.{room}.{atlas}' + (f'.{part}' if part else '')
        if part:
            ob.parent = empties[part]
            ob.matrix_parent_inverse = empties[part].matrix_world.inverted()
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', export_extras=True, export_materials='EXPORT', export_image_format='NONE',
        export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7, export_draco_position_quantization=15,
        export_draco_normal_quantization=10, export_draco_texcoord_quantization=14, export_yup=True, export_animations=False)
    print('EXPORTED', os.path.getsize(path) // 1024, 'KB', len(bpy.data.objects), 'objects')
