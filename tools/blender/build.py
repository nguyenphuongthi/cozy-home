"""Entry point: blender -b -P tools/blender/build.py -- <layout.json> <out_dir> <step> [options]

Steps: preview (test renders), all (bake light maps and export the web model).
"""
import json
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import kit  # noqa: E402
import rooms  # noqa: E402
import shell  # noqa: E402

args = sys.argv[sys.argv.index('--') + 1:]
layout_path, out_dir, step = args[:3]
options = dict(a.split('=') for a in args[3:])
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def linear(hex_color):
    rgb = [int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [c / 12.92 if c < 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]


def setup_materials():
    with open(os.path.join(ROOT, 'src', 'materials.json')) as fh:
        spec = json.load(fh)
    for mat in bpy.data.materials:
        s = spec.get(mat.name, {'color': '#ffffff'})
        mat.use_nodes = True
        bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        bsdf.inputs['Base Color'].default_value = (*linear(s.get('avg', s['color'])), 1)
        bsdf.inputs['Roughness'].default_value = s.get('rough', 0.8)
        bsdf.inputs['Metallic'].default_value = s.get('metal', 0)
        if 'opacity' in s:
            bsdf.inputs['Base Color'].default_value = (1, 1, 1, 1)
            bsdf.inputs['Transmission Weight'].default_value = 1
            bsdf.inputs['IOR'].default_value = 1.0


def use_gpu(samples):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('CUDA', 'OPTIX'):
        try:
            prefs.compute_device_type = kind
            prefs.get_devices()
            break
        except TypeError:
            continue
    for d in prefs.devices:
        d.use = d.type != 'CPU'
    scene.cycles.device = 'GPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 10
    scene.cycles.diffuse_bounces = 8
    scene.cycles.transparent_max_bounces = 16
    scene.cycles.caustics_refractive = False


def set_world(path, strength, rotation, tint=(1, 1, 1)):
    world = bpy.data.worlds.new('sky')
    bpy.context.scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld')
    bg = nt.nodes.new('ShaderNodeBackground')
    bg.inputs['Strength'].default_value = strength
    if path:
        env = nt.nodes.new('ShaderNodeTexEnvironment')
        env.image = bpy.data.images.load(path)
        mapping = nt.nodes.new('ShaderNodeMapping')
        coord = nt.nodes.new('ShaderNodeTexCoord')
        mapping.inputs['Rotation'].default_value[2] = rotation
        nt.links.new(coord.outputs['Generated'], mapping.inputs['Vector'])
        nt.links.new(mapping.outputs['Vector'], env.inputs['Vector'])
        nt.links.new(env.outputs['Color'], bg.inputs['Color'])
    else:
        bg.inputs['Color'].default_value = (*tint, 1)
    nt.links.new(bg.outputs['Background'], out.inputs['Surface'])


def add_sun(direction, energy, color, angle):
    from mathutils import Vector
    data = bpy.data.lights.new('sun', 'SUN')
    data.energy, data.color, data.angle = energy, color, math.radians(angle)
    ob = bpy.data.objects.new('sun', data)
    ob.rotation_euler = (kit.TO_BLENDER.to_3x3() @ Vector(direction)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(ob)
    return ob


def add_lamps(colors):
    from mathutils import Vector
    obs = []
    for group, x, y, z, watts, radius in shell.LIGHTS:
        if group not in colors:
            continue
        data = bpy.data.lights.new('lamp', 'POINT')
        data.energy, data.color, data.shadow_soft_size = watts, colors[group], radius
        ob = bpy.data.objects.new('lamp', data)
        ob.location = kit.TO_BLENDER @ Vector((x, y, z))
        bpy.context.scene.collection.objects.link(ob)
        obs.append(ob)
    return obs


def preview():
    from mathutils import Vector
    use_gpu(int(options.get('samples', 48)))
    set_world(None, 1.4, 0, (0.75, 0.85, 1.0))
    add_sun((-0.35, -0.55, 0.8), 5, (1, 0.9, 0.75), 1)
    lamps = add_lamps({g: (1, 0.82, 0.6) for g in shell.GROUPS})
    for ob in lamps:
        ob.data.energy *= 0.5
    for ob in bpy.data.objects:
        if ob.get('mat') in ('lampShade', 'fridgeLight'):
            ob.visible_shadow = False
    scene = bpy.context.scene
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.exposure = 0.6
    width = int(options.get('width', 960))
    scene.render.resolution_x, scene.render.resolution_y = width, width * 5 // 8
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.lens = 20
    cam.data.clip_start = 0.02
    scene.collection.objects.link(cam)
    scene.camera = cam
    views = {
        'living': ((4.5, 1.45, 4.6), (5.9, 0.6, 2.0)), 'tv': ((6.2, 1.45, 3.9), (4.2, 0.8, 1.6)), 'entry': ((5.7, 1.45, 4.6), (4.1, 0.9, 6.6)),
        'kitchen': ((7.4, 1.5, 5.0), (9.5, 0.8, 6.5)), 'dining': ((8.9, 1.45, 6.2), (7.2, 0.7, 4.3)), 'master': ((3.5, 1.5, 3.2), (0.8, 0.6, 0.8)),
        'desk': ((2.2, 1.45, 2.1), (3.2, 0.9, 0.2)), 'shelf': ((2.6, 1.45, 1.9), (0.2, 0.9, 3.4)), 'wcm': ((0.9, 1.5, 4.35), (0.95, 0.5, 7.0)),
        'vanity': ((0.4, 1.45, 5.8), (1.7, 0.95, 4.5)), 'wc': ((3.6, 1.5, 5.8), (2.2, 0.6, 4.4)), 'storage': ((8.9, 1.5, 3.7), (8.0, 0.7, 0.8)),
        'boxes': ((8.0, 1.45, 1.6), (9.8, 0.4, 2.8)), 'balcony': ((4.7, 1.45, 1.0), (6.6, 0.4, 0.3)),
    }
    wanted = options.get('views', ','.join(views)).split(',')
    for name in wanted:
        eye, target = (kit.TO_BLENDER @ Vector(p) for p in views[name])
        cam.location = eye
        cam.rotation_euler = (target - eye).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(out_dir, f'{name}.png')
        bpy.ops.render.render(write_still=True)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.engine = 'CYCLES'
    with open(layout_path) as fh:
        layout = json.load(fh)
    shell.architecture(layout)
    shell.kitchen()
    shell.bathrooms()
    rooms.build()
    setup_materials()
    tris = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == 'MESH' for p in o.data.polygons)
    print('BUILT', len(bpy.data.objects), 'objects', tris, 'triangles')
    os.makedirs(out_dir, exist_ok=True)
    if step == 'preview':
        preview()
    else:
        import bake
        bake.run(out_dir, options, use_gpu, set_world, add_sun, add_lamps)


main()
