"""Bedroom, desk, living room, storage and balcony furniture."""
import math
import random

import bpy
from mathutils import Vector

from kit import PRINTS, TO_BLENDER, at, box, cushion, cyl, drape, lathe, material, part, poster, rounded, sheet, slab, tag, text, tube
from shell import bottle, globe, light, louver, mug

BOOKS = list(range(len(PRINTS['books'])))


def book_color(i):
    """A plain cover color close to the printed spine."""
    r, g, b = (int(PRINTS['books'][i][k:k + 2], 16) for k in (1, 3, 5))
    if min(r, g, b) > 205:
        return 'paper'
    if max(r, g, b) < 75:
        return 'ink'
    options = {'yellow': (237, 200, 92), 'red': (190, 60, 50), 'blue': (60, 110, 165), 'green': (80, 125, 85), 'orange': (205, 110, 60), 'coral': (221, 143, 120), 'taupeFabric': (190, 175, 155), 'denim': (90, 90, 130)}
    return min(options, key=lambda m: sum((p - q) ** 2 for p, q in zip(options[m], (r, g, b))))


def books(x0, x1, y, back, rnd, depth=0.16, lean=True):
    """A row of books along local x with printed spines facing +z."""
    x = x0
    global BOOKS
    while x < x1 - 0.024:
        w = rnd.uniform(0.024, 0.042)
        h = rnd.uniform(0.19, 0.25)
        d = depth * rnd.uniform(0.82, 1)
        if x + w > x1:
            break
        i, BOOKS = BOOKS[0], BOOKS[1:] + BOOKS[:1]
        tilt = -9 if lean and x + 0.09 > x1 else 0
        with at(x=x, y=y, z=back, rz=tilt):
            m = book_color(i)
            box((0, w), (0, h), (0, d), m, bevel=0.0015, seg=1)
            box((0.002, w - 0.002), (h - 0.002, h + 0.0005), (0.002, d - 0.004), 'paper', bevel=0)
            poster(f'book{i}', (0.0012, w - 0.0012), (0.0012, h - 0.0012), d + 0.0006)
        x += w + 0.001


def frame(x, y, z, w, h, ry, art, name=None, **extras):
    """Picture frame hanging on a wall, facing local +z."""
    def body():
        with at(x=x, y=y, z=z, ry=ry):
            for a, b, c, d in ((-w / 2, w / 2, h / 2 - 0.014, h / 2), (-w / 2, w / 2, -h / 2, -h / 2 + 0.014),
                               (-w / 2, -w / 2 + 0.014, -h / 2, h / 2), (w / 2 - 0.014, w / 2, -h / 2, h / 2)):
                box((a, b), (c, d), (0, 0.02), 'wood', bevel=0.002)
            box((-w / 2 + 0.01, w / 2 - 0.01), (-h / 2 + 0.01, h / 2 - 0.01), (0.002, 0.008), 'paper', bevel=0)
            art(w, h)
    if name:
        with part(name, (x, y, z), **extras):
            body()
    else:
        body()


def blob(cx, cy, rx, ry, m, z=0.0085, n=28):
    pts = [(cx + math.cos(a) * rx, cy + math.sin(a) * ry) for a in (2 * math.pi * i / n for i in range(n))]
    with at(z=z, rx=90):
        slab([(px, -py) for px, py in pts], (0, 0.0004), m, bevel=0)


def art_hills(w, h):
    blob(0, h * 0.12, w * 0.16, w * 0.16, 'coral')
    blob(-w * 0.12, -h * 0.2, w * 0.26, h * 0.13, 'sage', 0.009)
    blob(w * 0.14, -h * 0.24, w * 0.24, h * 0.1, 'yellow', 0.0095)


def art_cat(w, h):
    """A sitting white cat seen from behind, on sage."""
    box((-w * 0.38, w * 0.38), (-h * 0.4, h * 0.4), (0.0081, 0.0084), 'sage', bevel=0)
    blob(w * 0.13, -h * 0.17, w * 0.16, h * 0.035, 'paper', 0.0088)
    blob(0, -h * 0.09, w * 0.17, h * 0.17, 'paper', 0.0092)
    blob(0, h * 0.11, w * 0.125, w * 0.11, 'paper', 0.0096)
    for s in (-1, 1):
        with at(x=s * w * 0.07, y=h * 0.11 + w * 0.055, z=0.0096, rx=90):
            slab([(-w * 0.05, 0), (w * 0.05, 0), (s * w * 0.028, -w * 0.115)], (0, 0.0004), 'paper', bevel=0)


def art_lines(w, h):
    for i in range(5):
        blob(math.sin(i * 2) * w * 0.1, h * (0.25 - i * 0.12), w * (0.12 + 0.04 * (i % 3)), h * 0.035, ('sage', 'coral', 'yellow', 'blue', 'pink')[i], 0.0085 + i * 0.0002)


def master():
    rnd = random.Random(4)
    with tag(room='master'):
        bed()
        nightstand()
        desk()
        office_chair()
        wardrobe()
        # Bookshelf against the left wall, facing +x.
        with at(x=0.005, z=3.1, ry=90):
            w, d, h = 1.0, 0.29, 1.9
            for s in (-1, 1):
                box((s * w / 2 - (0.02 if s > 0 else 0), s * w / 2 + (0.02 if s < 0 else 0)), (0, h), (0, d), 'lacquer', grain='y')
            box((-w / 2 + 0.02, w / 2 - 0.02), (0.02, h - 0.01), (0, 0.008), 'lacquer', bevel=0, grain='y')
            for i in range(6):
                y = 0.05 + i * 0.362
                box((-w / 2 + 0.02, w / 2 - 0.02), (y, y + 0.022), (0.008, d - 0.002), 'wood', grain='x')
            for i, (a, b) in enumerate(((-0.46, 0.2), (-0.1, 0.46), (-0.46, 0.05), (0.0, 0.46), (-0.46, -0.05))):
                books(a, b, 0.072 + i * 0.362, 0.03, rnd, 0.2)
            with at(x=0.33, y=0.072, z=0.15):
                lathe([(0, 0), (0.09, 0), (0.1, 0.14), (0.094, 0.14), (0.085, 0.01), (0, 0.01)], 'wicker')
            with at(x=-0.3, y=0.434, z=0.14):
                lathe([(0, 0), (0.05, 0), (0.075, 0.07), (0.03, 0.16), (0.036, 0.19), (0.03, 0.19), (0, 0.15)], 'coral')
            with part('photo', (0.26, 0.88, 0.16), kind='story', id='photo', label='Framed photo'):
                with at(x=0.26, y=0.796, z=0.13, rx=-10):
                    frame(0, 0.09, 0, 0.14, 0.18, 0, art_cat)
            with at(x=-0.28, y=1.158, z=0.13):  # small robot, a maker project
                box((-0.045, 0.045), (0.05, 0.12), (-0.035, 0.035), 'lacquer', bevel=0.01)
                box((-0.035, 0.035), (0.125, 0.18), (-0.03, 0.03), 'lacquer', bevel=0.01)
                box((-0.027, 0.027), (0.135, 0.17), (0.028, 0.032), 'blackGlass', bevel=0)
                for s in (-1, 1):
                    with at(x=s * 0.05, y=0.04, rz=90):
                        cyl(0.03, -0.01, 0.01, 'black')
            with at(x=0.24, y=1.52, z=0.14):
                mug(0, 0, 0, 'sage')
                for i in range(4):
                    tube([(0.01 * i - 0.015, 0.02, 0), (0.016 * i - 0.024, 0.16, 0.01 * (i % 2))], 0.003, ('ink', 'red', 'blue', 'wood')[i], seg=6)
        slab(rounded((0.9, 2.5), (1.95, 3.2), 0.6, 10), (0, 0.014), 'rug', bevel=0.005, name='rug')
        frame(0.0, 1.72, 0.92, 0.5, 0.7, 90, art_hills)
        # Air conditioner above the wardrobe side.
        air_conditioner(0.005, 2.33, 2.6, 90)


def air_conditioner(x, y, z, ry):
    with at(x=x, y=y, z=z, ry=ry):
        box((-0.42, 0.42), (0, 0.28), (0, 0.2), 'lacquer', bevel=0.03, seg=4)
        box((-0.38, 0.38), (0.008, 0.03), (0.13, 0.202), 'darkMetal', bevel=0.004)


def bed():
    box((0.05, 2.08), (0.1, 0.3), (0.11, 1.69), 'wood', bevel=0.012, grain='x')
    for x in (0.2, 1.93):
        for z in (0.25, 1.55):
            box((x - 0.03, x + 0.03), (0, 0.1), (z - 0.03, z + 0.03), 'woodDark')
    for i in range(4):
        cushion((0.0, 0.085), (0.32, 1.02), (0.11 + i * 0.395, 0.505 + i * 0.395), 'linen', 0.35, thin='x', cuts=8)
    cushion((0.07, 2.06), (0.28, 0.5), (0.12, 1.68), 'whiteFabric', 0.12, cuts=12, name='mattress')
    # The duvet is simulated over simple stand-in blocks.
    helpers = [box((0.05, 2.07), (0.0, 0.5), (0.11, 1.69), 'linen', bevel=0.03, name='helper'),
               box((-1, 4), (-0.05, 0), (-1, 4), 'linen', bevel=0, name='helper')]
    drape('whiteFabric', (1.36, 0.56, 0.9), (1.55, 2.0), helpers, frames=60, res=52, thickness=0.03, name='duvet', stiffness=2)
    drape('taupeFabric', (1.72, 0.66, 0.95), (0.6, 1.95), helpers + [bpy.context.scene.objects['duvet']], frames=55, res=24, thickness=0.012, name='throw', stiffness=1)
    for h in helpers:
        bpy.data.objects.remove(h)
    for i, z in enumerate((0.5, 1.28)):
        with at(x=0.3, y=0.6, z=z, rz=24):
            cushion((-0.19, 0.19), (-0.075, 0.075), (-0.33, 0.33), 'whiteFabric', 0.85, wrinkle=0.02, cuts=14)
    with at(x=0.5, y=0.66, z=0.86, rz=52):
        cushion((-0.18, 0.18), (-0.065, 0.065), (-0.2, 0.2), 'coralFabric', 0.9, wrinkle=0.012)


def nightstand():
    x, z = (0.01, 0.4), (1.75, 2.15)
    box(x, (0.12, 0.135), z, 'lacquer', bevel=0.004)
    box(x, (0.485, 0.5), z, 'wood', bevel=0.004, grain='z')
    for zz in ((1.75, 1.765), (2.135, 2.15)):
        box(x, (0.135, 0.485), zz, 'lacquer', bevel=0)
    box((0.01, 0.02), (0.135, 0.485), (1.765, 2.135), 'wood', bevel=0)
    for i, y in enumerate(((0.14, 0.305), (0.315, 0.48))):
        with part(f'drawer_{i}', (0.4, (y[0] + y[1]) / 2, 1.95), kind='slide', dx=0.24, label='Drawer', sound='wood'):
            box((0.396, 0.412), y, (1.769, 2.131), 'lacquer')
            box((0.04, 0.396), (y[0] + 0.01, y[0] + 0.018), (1.785, 2.115), 'wood', bevel=0)
            for zz in ((1.785, 1.795), (2.105, 2.115)):
                box((0.04, 0.396), (y[0] + 0.018, y[1] - 0.045), zz, 'wood', bevel=0)
            with at(x=0.412, y=(y[0] + y[1]) / 2, z=1.95, rz=-90):
                cyl(0.012, 0, 0.02, 'brass')
            if i:
                box((0.24, 0.34), (y[0] + 0.018, y[0] + 0.04), (1.84, 1.98), 'denim')
                box((0.25, 0.3), (y[0] + 0.018, y[0] + 0.03), (2.02, 2.08), 'black')
            else:
                cushion((0.2, 0.37), (y[0] + 0.018, y[0] + 0.07), (1.82, 2.08), 'coralFabric', 0.5, cuts=5)
    for xx in (0.04, 0.37):
        for zz in (1.78, 2.12):
            with at(x=xx, z=zz):
                cyl(0.012, 0, 0.12, 'woodDark')
    with part('lamp_bedside', (0.13, 0.6, 1.84), kind='lamp', group='master', label='Bedside lamp'):
        with at(x=0.13, y=0.5, z=1.85):
            cyl(0.05, 0, 0.012, 'brass')
            cyl(0.006, 0.012, 0.17, 'brass')
            with tag(atlas='none'):
                lathe([(0.075, 0.13), (0.05, 0.25), (0.048, 0.25), (0.073, 0.13)], 'lampShade')
    light('master', 0.13, 0.7, 1.85, 5, 0.05)
    with part('novel', (0.29, 0.51, 1.84), kind='story', id='novel', label='Half-read novel'):
        with at(x=0.3, y=0.5, z=1.85, ry=10):
            box((-0.06, 0.06), (0, 0.022), (-0.085, 0.085), 'coral')
            box((-0.057, 0.061), (0.002, 0.02), (-0.083, 0.086), 'paper', bevel=0)
            with at(y=0.0224, rx=-90):
                poster('cover_novel', (-0.058, 0.058), (-0.083, 0.083))
            box((0.0, 0.012), (0.0226, 0.023), (0.05, 0.13), 'coral', bevel=0)


def desk():
    x, z = (2.3, 3.7), (0.01, 0.7)
    slab(rounded(x, z, 0.03), (0.715, 0.742), 'wood', bevel=0.004, grain='x')
    for xx in (2.5, 3.5):
        box((xx - 0.035, xx + 0.035), (0.04, 0.68), (0.32, 0.38), 'lacquer')
        box((xx - 0.027, xx + 0.027), (0.3, 0.7), (0.325, 0.375), 'darkMetal')
        box((xx - 0.04, xx + 0.04), (0.0, 0.04), (0.05, 0.66), 'lacquer', bevel=0.01)
        box((xx - 0.03, xx + 0.03), (0.69, 0.715), (0.08, 0.62), 'lacquer')
    box((2.5, 3.5), (0.66, 0.7), (0.33, 0.37), 'lacquer')
    with tag(atlas='props'):
        box((2.62, 2.74), (0.69, 0.715), (0.68, 0.71), 'black')
    # Two monitors on an arm; the panel faces +z.
    for i, (cx, turn) in enumerate(((2.68, 9), (3.3, -9))):
        with at(x=cx, y=1.1, z=0.2, ry=turn):
            box((-0.305, 0.305), (-0.18, 0.18), (-0.02, 0.008), 'black', bevel=0.004)
            box((-0.09, 0.09), (-0.09, 0.09), (-0.045, -0.02), 'black', bevel=0.01)
            with tag(atlas='none'), part(f'monitor_{i}', (0, 0, 0.009), kind='monitor', label='Computer', id=i):
                sheet(lambda u, v: ((u - 0.5) * 0.594, (0.5 - v) * 0.336, 0.0088), 1, 1, 'monitor', 'panel')
    tube([(2.99, 0.742, 0.12), (2.99, 1.08, 0.12)], 0.018, 'darkMetal')
    for cx in (2.68, 3.3):
        tube([(2.99, 1.08, 0.12), ((2.99 + cx) / 2, 1.09, 0.13), (cx, 1.1, 0.16)], 0.013, 'darkMetal')
    with at(x=2.99, y=0.742, z=0.12):
        cyl(0.05, 0, 0.012, 'darkMetal')
    # Light bar on the left monitor.
    with part('lamp_desk', (2.68, 1.3, 0.24), kind='lamp', group='desk', label='Monitor light bar'):
        with at(x=2.68, y=1.295, z=0.225, ry=9):
            with at(x=-0.22, rz=-90):
                cyl(0.011, 0, 0.44, 'black')
            with tag(atlas='none'):
                box((-0.2, 0.2), (-0.013, -0.009), (-0.004, 0.009), 'lampShade', bevel=0)
    light('desk', 2.75, 1.26, 0.3, 6, 0.06)
    light('desk', 2.99, 1.1, 0.42, 5, 0.12)
    # Mat, mechanical keyboard, mouse.
    slab(rounded((2.6, 3.42), (0.32, 0.64), 0.015), (0.742, 0.745), 'grayFabric', bevel=0.001)
    keyboard(2.94, 0.746, 0.48)
    with at(x=3.27, y=0.745, z=0.48, ry=-8):
        cushion((-0.03, 0.03), (-0.012, 0.034), (-0.055, 0.055), 'lacquer', 0.7, cuts=8, wrinkle=0)
        cyl(0.004, 0.03, 0.036, 'black', seg=10, bevel=0)
    mug(2.46, 0.742, 0.5, 'coral', 30, coffee=True)
    with part('notebook', (3.55, 0.76, 0.42), kind='story', id='notebook', label='Open notebook'):
        with at(x=3.545, y=0.742, z=0.43, ry=-14):
            for s in (-1, 1):
                sheet(lambda u, v, s=s: (s * (0.002 + u * 0.1), 0.004 + 0.011 * math.sin(min(1, u * 1.3) * math.pi) * 0.8 + 0.003, (v - 0.5) * 0.2), 10, 1, 'paper', 'page', 0.003)
                for k in range(9):
                    box((s * 0.05 - 0.036, s * 0.05 + 0.036 - (k % 3) * 0.012), (0.0163, 0.0166), (-0.076 + k * 0.017, -0.0745 + k * 0.017), 'ink', bevel=0)
            tube([(0.02, 0.022, 0.05), (0.09, 0.022, -0.03)], 0.004, 'brass', seg=8)
    # Headphones on a stand, a tiny speaker and a PC under the desk.
    with at(x=3.6, y=0.742, z=0.14):
        cyl(0.045, 0, 0.01, 'wood')
        cyl(0.007, 0.01, 0.24, 'wood')
        tube([(-0.075, 0.13, 0), (-0.08, 0.2, 0), (0, 0.262, 0), (0.08, 0.2, 0), (0.075, 0.13, 0)], 0.007, 'black')
        for s in (-1, 1):
            with at(x=s * 0.065, y=0.115, rz=-90 * s):
                cyl(0.036, 0, 0.028, 'coral', bevel=0.01)
    with at(x=2.4, y=0.742, z=0.15):
        box((-0.05, 0.05), (0, 0.17), (-0.06, 0.06), 'wood', bevel=0.008)
        for y, r in ((0.115, 0.03), (0.05, 0.036)):
            with at(y=y, z=0.06, rx=90):
                cyl(r, 0, 0.004, 'black')
    with part('computer', (3.52, 0.25, 0.3), kind='monitor', label='Computer', id=2):
        box((3.42, 3.62), (0.02, 0.45), (0.1, 0.5), 'black', bevel=0.006)
        with tag(atlas='none'):
            box((3.416, 3.42), (0.05, 0.42), (0.13, 0.47), 'blackGlass', bevel=0)
            for y in (0.12, 0.24, 0.36):
                with at(x=3.4155, y=y, z=0.44, rz=90):
                    lathe([(0.044, 0), (0.044, 0.001), (0.036, 0.001), (0.036, 0)], 'pcGlow', seg=28)
    pinboard()


def keyboard(x, y, z):
    with at(x=x, y=y, z=z):
        box((-0.16, 0.16), (0, 0.018), (-0.058, 0.058), 'lacquer', bevel=0.005)
        rows = ([1] * 15, [1.5] + [1] * 12 + [1.5], [1.75] + [1] * 11 + [2.25], [2.25] + [1] * 10 + [1.75, 1], [1.25, 1.25, 1.25, 6.25, 1, 1, 1, 1, 1])
        for r, row in enumerate(rows):
            unit = 0.306 / sum(row)
            cx = -0.153
            for k, w in enumerate(row):
                m = 'paper'
                if (r, k) in ((0, 0), (2, len(row) - 1)):
                    m = 'coral'
                elif w > 1 and w < 6:
                    m = 'sage'
                box((cx + 0.001, cx + unit * w - 0.001), (0.018, 0.0275 - r * 0.0008), (-0.05 + r * 0.0205, -0.0315 + r * 0.0205), m, bevel=0.002, seg=1)
                cx += unit * w


def pinboard():
    with part('pinboard', (3.74, 1.5, 0.95), kind='story', id='pinboard', label='Pinboard'):
        with at(x=3.748, y=1.5, z=1.0, ry=-90):
            w, h = 0.8, 0.55
            box((-w / 2, w / 2), (-h / 2, h / 2), (0, 0.012), 'cork', bevel=0)
            for a, b, c, d in ((-w / 2 - 0.012, w / 2 + 0.012, h / 2, h / 2 + 0.015), (-w / 2 - 0.012, w / 2 + 0.012, -h / 2 - 0.015, -h / 2),
                               (-w / 2 - 0.015, -w / 2, -h / 2, h / 2), (w / 2, w / 2 + 0.015, -h / 2, h / 2)):
                box((a, b), (c, d), (0, 0.02), 'wood')
            notes = [(-0.28, 0.14, 0.12, 0.12, 'yellow', 'ship v2\non friday', 4), (-0.12, 0.16, 0.12, 0.12, 'pink', 'vet at 10:30\nSaturday', -5),
                     (0.05, 0.12, 0.15, 0.2, 'paper', None, 2), (0.26, 0.13, 0.16, 0.12, 'blue', 'fix the lamp\n(again)', -3),
                     (-0.25, -0.1, 0.17, 0.13, 'paper', None, -4), (-0.03, -0.13, 0.12, 0.12, 'yellow', 'water the\ntulips', 6),
                     (0.2, -0.1, 0.2, 0.15, 'paper', None, 3)]
            for i, (nx, ny, nw, nh, m, body, turn) in enumerate(notes):
                with at(x=nx, y=ny, z=0.0125 + i * 0.0003, rz=turn):
                    box((-nw / 2, nw / 2), (-nh / 2, nh / 2), (0, 0.0006), m, bevel=0)
                    if body:
                        with at(z=0.0011):
                            text(body, 0.02, 'ink')
                    elif i == 2:
                        with at(z=-0.0072, y=0.01):
                            art_cat(nw, nh)
                    elif i == 4:
                        for k in range(5):
                            box((-0.065, 0.02 + 0.012 * (k % 3)), (0.04 - k * 0.02, 0.042 - k * 0.02), (0.0008, 0.001), 'ink', bevel=0)
                    else:
                        with at(z=-0.0072):
                            art_hills(nw, nh)
                    with at(y=nh / 2 - 0.012, z=0.001, rx=90):
                        cyl(0.006, 0, 0.01, ('red', 'sage', 'coral')[i % 3], seg=12)


def office_chair():
    with at(x=3.0, z=0.98, ry=14):
        for k in range(5):
            with at(ry=k * 72):
                tube([(0, 0.09, 0), (0.15, 0.085, 0), (0.29, 0.065, 0)], 0.017, 'black')
                with at(x=0.29, y=0.03, rx=90):
                    cyl(0.03, -0.018, 0.018, 'black', seg=16)
        cyl(0.028, 0.08, 0.3, 'black')
        cyl(0.018, 0.3, 0.44, 'chrome')
        box((-0.11, 0.11), (0.42, 0.46), (-0.12, 0.12), 'black', bevel=0.01)
        cushion((-0.25, 0.25), (0.45, 0.53), (-0.24, 0.24), 'taupeFabric', 0.4)
        # Curved mesh back, lumbar bar, headrest and armrests. The sitter faces -z.
        def back(u, v):
            px = (u - 0.5) * 0.46
            return (px, 0.6 + v * 0.55, 0.235 + 0.05 * v + 0.035 * math.sin(v * math.pi) - 0.16 * (px * 2) ** 2)
        sheet(back, 12, 14, 'grayFabric', 'back', 0.012)
        rim = [back(0, v / 6) for v in range(7)] + [back(u / 5, 1) for u in range(1, 5)] + [back(1, 1 - v / 6) for v in range(7)] + [back(1 - u / 5, 0) for u in range(1, 5)]
        tube(rim, 0.013, 'black', closed=True, steps=3)
        tube([(0, 0.44, 0.1), (0, 0.5, 0.28), (0, 0.8, 0.33), (0, 1.12, 0.31)], 0.018, 'black')
        cushion((-0.13, 0.13), (1.2, 1.34), (0.235, 0.29), 'grayFabric', 0.5, thin='z', cuts=7)
        tube([(0, 1.1, 0.31), (0, 1.27, 0.29)], 0.012, 'black')
        for s in (-1, 1):
            tube([(s * 0.12, 0.44, 0), (s * 0.29, 0.46, 0.02), (s * 0.3, 0.66, 0.02)], 0.014, 'black')
            box((s * 0.3 - 0.04, s * 0.3 + 0.04), (0.665, 0.69), (-0.13, 0.12), 'black', bevel=0.01)
        jacket()


def jacket():
    """Denim jacket hung over the chair back."""
    def body(u, v):
        a = (u - 0.5) * 2
        fold = 0.012 * math.sin(u * 23) * v + 0.008 * math.sin(v * 9 + u * 5)
        px = a * (0.245 + 0.03 * v)
        return (px, 1.17 - v * 0.62 - 0.05 * a * a, 0.335 + 0.05 * math.sin(min(1, v * 3) * math.pi / 2) - 0.13 * a * a + fold)
    sheet(body, 26, 20, 'denim', 'jacket', 0.01)

    def front(s):
        return lambda u, v: (s * (0.1 + 0.15 * u + 0.01 * v), 1.17 - 0.05 * u * u - v * 0.42 + 0.02 * (1 - u), 0.2 - 0.1 * u + 0.01 * math.sin(v * 8 + u * 3))
    for s in (-1, 1):
        sheet(front(s), 8, 12, 'denim', 'jacket', 0.01)
        sheet(lambda u, v, s=s: (s * (0.1 + 0.15 * u), 1.17 + 0.035 * math.sin(v * math.pi) - 0.05 * u * u, 0.2 - 0.1 * u + v * (0.14 - 0.03 * u)), 8, 8, 'denim', 'jacket', 0.01)
        tube([(s * 0.27, 1.08, 0.2), (s * 0.31, 0.95, 0.21), (s * 0.315, 0.78, 0.24), (s * 0.3, 0.58, 0.27)], 0.047, 'denim', seg=12)


def wardrobe():
    x, z = (2.15, 3.745), (3.56, 4.145)
    top, w = 2.69, 1.595 / 4
    for xx in (x[0], x[0] + 2 * w - 0.01, x[1] - 0.018):
        box((xx, xx + 0.018), (0.06, top), z, 'lacquer', bevel=0)
    box((x[0] + 0.018, x[1] - 0.018), (0.06, 0.08), z, 'lacquer', bevel=0)
    box(x, (top - 0.02, top), z, 'lacquer', bevel=0)
    box((x[0] + 0.018, x[1] - 0.018), (0.08, top - 0.02), (4.13, 4.145), 'lacquer', bevel=0)
    box(x, (0, 0.06), (3.59, 4.14), 'trim', bevel=0)
    box((x[0] + 0.02, x[0] + 2 * w - 0.01), (2.1, 2.118), (3.6, 4.13), 'lacquer', bevel=0)
    # Clothes rail behind the first two doors.
    tube([(x[0] + 0.02, 1.98, 3.86), (x[0] + 2 * w - 0.02, 1.98, 3.86)], 0.011, 'chrome')
    mats = ['clothesWhite', 'taupeFabric', 'denim', 'coralFabric', 'linen', 'grayFabric', 'clothesWhite', 'pink', 'denim', 'taupeFabric']
    for i, m in enumerate(mats):
        cx = x[0] + 0.07 + i * 0.07
        length = 0.72 + 0.3 * ((i * 37) % 10) / 10
        tube([(cx, 1.985, 3.86), (cx, 1.94, 3.86), (cx, 1.92, 3.86)], 0.0025, 'chrome', seg=5)
        sheet(lambda u, v, cx=cx, length=length, i=i: (cx + 0.02 * math.sin(u * math.pi) * (1 if v < 0.5 else 1) + 0.006 * math.sin(v * 11 + i),
                                                       1.93 - length * v - 0.09 * abs(u - 0.5) * 2 * (1 - v),
                                                       3.86 + (u - 0.5) * (0.42 + 0.03 * v)), 10, 10, m, 'garment', 0.012)
    for i, m in enumerate(('linen', 'coralFabric', 'grayFabric')):
        cushion((2.2 + i * 0.24, 2.42 + i * 0.24), (0.08, 0.2), (3.7, 4.05), m, 0.25, cuts=5)
    for i in range(4):
        hinge = x[0] + (i if i % 2 == 0 else i + 1) * w
        a, b = x[0] + i * w + 0.002, x[0] + (i + 1) * w - 0.002
        opens = i < 2
        def leaf():
            louver((a, b), (0.065, 1.32), (3.558, 3.54))
            louver((a, b), (1.32, top), (3.558, 3.54))
            hx = b - 0.03 if i % 2 == 0 else a + 0.03
            box((hx - 0.005, hx + 0.005), (0.95, 1.25), (3.522, 3.53), 'brass')
            for y in (0.97, 1.23):
                box((hx - 0.004, hx + 0.004), (y - 0.004, y + 0.004), (3.53, 3.54), 'brass', bevel=0)
        if opens:
            with part(f'wardrobe_{i}', (hinge, 1.3, 3.558), kind='hinge', angle=105 if i % 2 == 0 else -105, label='Wardrobe', sound='wood', pair='wardrobe'):
                leaf()
        else:
            leaf()


def living():
    with tag(room='living'):
        sofa()
        coffee_table()
        tv_area()
        cat_tree()
        house_plant()
        entrance()
        slab(rounded((4.42, 6.32), (1.95, 3.75), 0.05), (0, 0.012), 'rug', bevel=0.004, name='rug')
        for z in (2.1, 2.16, 3.54, 3.6):
            box((4.44, 6.3), (0.012, 0.0135), (z - 0.012, z + 0.012), 'rugLine', bevel=0)
        frame(6.945, 1.62, 2.4, 0.5, 0.7, -90, art_lines)
        frame(6.945, 1.62, 3.1, 0.5, 0.7, -90, art_cat, name='cat_print', kind='story', id='print', label='Print on the wall')
        air_conditioner(6.945, 2.32, 2.75, -90)
        # Floor lamp next to the sofa.
        with part('lamp_floor', (6.74, 1.2, 4.02), kind='lamp', group='living', label='Floor lamp'):
            with at(x=6.74, z=4.02):
                cyl(0.13, 0, 0.03, 'stone', bevel=0.006)
                tube([(0, 0.03, 0), (0, 1.2, 0)], 0.009, 'brass')
                with tag(atlas='none'):
                    globe(0, 1.3, 0, 0.115)
        light('living', 6.74, 1.3, 4.02, 9, 0.12)
        # Ceiling fan with three wooden blades.
        with tag(atlas='none'), part('ceiling_fan', (5.4, 2.44, 4.62), kind='fan', label='Ceiling fan'):
            with at(x=5.4, y=0, z=4.62):
                cyl(0.06, 2.67, 2.7, 'lacquer')
                cyl(0.014, 2.48, 2.68, 'lacquer')
                cyl(0.075, 2.4, 2.49, 'lacquer', bevel=0.02)
                for k in range(3):
                    with at(y=2.445, ry=k * 120, rx=9):
                        slab([(0.06, -0.03), (0.2, -0.062), (0.56, -0.05), (0.6, 0.0), (0.56, 0.05), (0.2, 0.055), (0.06, 0.03)], (-0.005, 0.005), 'wood', bevel=0.002, grain='x')


def sofa():
    x, z = (6.06, 6.94), (1.86, 3.84)
    box((x[0] + 0.02, x[1]), (0.12, 0.26), (z[0] + 0.01, z[1] - 0.01), 'sofaFabric', bevel=0.02, seg=3)
    for xx in (x[0] + 0.08, x[1] - 0.08):
        for zz in (z[0] + 0.1, z[1] - 0.1):
            with at(x=xx, z=zz):
                cyl(0.018, 0, 0.08, 'black')
    box((x[0] + 0.05, x[1] - 0.02), (0.075, 0.12), (z[0] + 0.04, z[1] - 0.04), 'wood', bevel=0.006, grain='z')
    for a in (z[0], z[1] - 0.15):
        cushion((x[0], x[1]), (0.12, 0.6), (a, a + 0.15), 'sofaFabric', 0.22, thin='z', cuts=12)
    cushion((x[1] - 0.19, x[1]), (0.12, 0.76), (z[0] + 0.1, z[1] - 0.1), 'sofaFabric', 0.2, thin='x', cuts=12)
    mid = (z[0] + z[1]) / 2
    for a, b in ((z[0] + 0.15, mid), (mid, z[1] - 0.15)):
        cushion((x[0] - 0.01, x[1] - 0.17), (0.25, 0.44), (a + 0.003, b - 0.003), 'sofaFabric', 0.3, cuts=12)
        with at(x=x[1] - 0.24, y=0.64, z=(a + b) / 2, rz=10):
            cushion((-0.09, 0.09), (-0.22, 0.22), (-(b - a) / 2 + 0.01, (b - a) / 2 - 0.01), 'sofaFabric', 0.5, thin='x', cuts=12, wrinkle=0.012)
    for zz, m, turn in ((2.2, 'taupeFabric', 20), (2.46, 'whiteFabric', -8), (3.52, 'sageFabric', 14)):
        with at(x=6.55, y=0.62, z=zz, ry=turn, rz=20):
            cushion((-0.065, 0.065), (-0.2, 0.2), (-0.2, 0.2), m, 0.9, thin='x', wrinkle=0.012)

    # Knitted throw over the arm.
    def throw(u, v):
        s = (v - 0.4) * 1.05
        px = 6.18 + u * 0.42 + 0.012 * math.sin(v * 6)
        wave = 0.008 * math.sin(u * 19 + v * 3)
        if s < -0.08:
            return (px, 0.622 + (s + 0.08), 3.683 - 0.012 + wave)
        if s > 0.09:
            return (px, 0.622 - (s - 0.09), 3.862 + wave)
        return (px, 0.622 + 0.006 * math.cos(s * 18), 3.76 + s)
    sheet(throw, 18, 34, 'whiteFabric', 'throw', 0.012)


def coffee_table():
    with at(x=5.4, z=2.85):
        slab(rounded((-0.3, 0.3), (-0.3, 0.3), 0.2999, 10), (0.374, 0.4), 'stone', bevel=0.006)
        for k in range(3):
            with at(ry=k * 120 + 15):
                tube([(0.14, 0.372, 0), (0.2, 0.2, 0), (0.25, 0, 0)], 0.018, 'wood')
        cyl(0.17, 0.355, 0.372, 'wood')
        mug(-0.17, 0.4, 0.12, 'ceramic', 140, coffee=True)
        with part('open_book', (0.12, 0.41, 0.13), kind='story', id='book', label='Open book'):
            with at(x=0.1, y=0.4, z=0.14, ry=24):
                for s in (-1, 1):
                    box((s * 0.001 if s > 0 else -0.108, 0.108 if s > 0 else -0.001), (0, 0.003), (-0.08, 0.08), 'sage', bevel=0)
                    sheet(lambda u, v, s=s: (s * (0.001 + u * 0.103), 0.005 + 0.016 * math.sin(min(1, u * 1.15) * math.pi) ** 0.8, (v - 0.5) * 0.152), 12, 1, 'paper', 'page', 0.004)
                    for k in range(8):
                        box((s * 0.054 - 0.033, s * 0.054 + 0.033 - (k % 4 == 3) * 0.02), (0.0226, 0.0229), (-0.056 + k * 0.015, -0.0545 + k * 0.015), 'ink', bevel=0)
        with at(x=0.02, y=0.4, z=-0.2):  # remote
            box((-0.02, 0.02), (0, 0.015), (-0.075, 0.075), 'black', bevel=0.006)


def tv_area():
    z = (1.44, 2.5)
    # Wooden wall panel, white floating console with a wooden top.
    box((3.851, 3.862), (0.42, 2.69), (1.45, 2.49), 'wood', bevel=0.001, grain='y')
    box((3.852, 4.17), (0.16, 0.398), z, 'lacquer', bevel=0.004)
    box((3.852, 4.19), (0.398, 0.42), (1.43, 2.51), 'wood', bevel=0.004, grain='z')
    for i in range(3):
        a = z[0] + i * 0.3533
        box((4.17, 4.186), (0.165, 0.392), (a + 0.002, a + 0.351), 'lacquer', bevel=0.002)
    box((3.862, 3.895), (0.74, 1.36), (1.44, 2.5), 'black', bevel=0.004)
    with tag(atlas='none'), part('tv', (3.896, 1.05, 1.97), kind='tv', label='TV'):
        with at(x=3.8965, y=1.05, z=1.97, ry=90):
            sheet(lambda u, v: ((u - 0.5) * 1.044, (0.5 - v) * 0.602, 0), 1, 1, 'screen', 'panel')
    box((3.9, 3.97), (0.42, 0.47), (1.5, 2.04), 'grayFabric', bevel=0.02)
    record_player()


def record_player():
    with at(x=4.02, y=0.42, z=2.29):
        with part('record_player', (0, 0.06, 0), kind='record', label='Record player'):
            box((-0.145, 0.145), (0.012, 0.075), (-0.175, 0.175), 'woodDark', bevel=0.006, grain='z')
            box((-0.138, 0.138), (0.075, 0.079), (-0.168, 0.168), 'black', bevel=0.001)
            for px in (-0.12, 0.12):
                for pz in (-0.15, 0.15):
                    with at(x=px, z=pz):
                        cyl(0.012, 0, 0.012, 'black', seg=12)
            with at(x=0.115, y=0.079, z=0.14):
                cyl(0.012, 0, 0.01, 'brass', seg=16)
        with tag(atlas='none'), part('record_disc', (-0.01, 0.08, -0.035), kind='record', label='Record player', spin=1):
            with at(x=-0.01, y=0.08, z=-0.035):
                cyl(0.125, 0, 0.004, 'steel', seg=48)
                cyl(0.12, 0.004, 0.007, 'vinyl', seg=48, bevel=0.0005)
                cyl(0.04, 0.007, 0.0075, 'coral', seg=32, bevel=0)
                box((0.012, 0.034), (0.0075, 0.0078), (-0.004, 0.004), 'paper', bevel=0)
                cyl(0.0025, 0.007, 0.018, 'chrome', seg=8, bevel=0)
        with part('record_arm', (-0.1, 0.1, 0.135), kind='record', label='Record player', arm=1):
            with at(x=-0.1, y=0.079, z=0.135):
                cyl(0.016, 0, 0.024, 'steel', seg=20)
                tube([(-0.02, 0.028, 0.012), (0, 0.028, 0), (0.12, 0.028, 0.0), (0.17, 0.026, -0.012)], 0.0035, 'chrome')
                box((0.162, 0.186), (0.014, 0.027), (-0.022, -0.008), 'black', bevel=0.002)


def cat_tree():
    x, z = (6.48, 6.92), (1.4, 1.83)
    slab(rounded(x, z, 0.04), (0, 0.03), 'linen')
    for px, pz, top in ((6.56, 1.48, 0.78), (6.84, 1.75, 1.32), (6.84, 1.48, 0.45)):
        with at(x=px, z=pz):
            cyl(0.043, 0.03, top, 'sisal', seg=20)
    box((6.62, 6.92), (0.03, 0.06), (1.5, 1.82), 'rug', bevel=0.01)
    # Cube house with a round entrance on the -x side.
    y = (0.42, 0.72)
    box((6.5, 6.9), (y[0], y[0] + 0.02), (1.42, 1.81), 'linen', bevel=0.004)
    box((6.5, 6.9), (y[1], y[1] + 0.02), (1.42, 1.81), 'linen', bevel=0.004)
    for zz in ((1.42, 1.44), (1.79, 1.81)):
        box((6.5, 6.9), (y[0] + 0.02, y[1]), zz, 'linen', bevel=0)
    box((6.88, 6.9), (y[0] + 0.02, y[1]), (1.44, 1.79), 'linen', bevel=0)
    with at(x=6.51, y=0.57, z=1.615, rz=90):
        pts = []
        for i in range(24):
            a = 2 * math.pi * i / 24
            pts.append((math.cos(a), math.sin(a)))
        sheet(lambda u, v: ((0.1 + 0.0 * v) * (1 - v) * math.cos(u * 2 * math.pi) + v * max(-0.13, min(0.13, 0.19 * math.cos(u * 2 * math.pi))), 0,
                            0.1 * (1 - v) * math.sin(u * 2 * math.pi) + v * max(-0.175, min(0.175, 0.26 * math.sin(u * 2 * math.pi)))), 48, 3, 'linen', 'front', 0.012)
    slab(rounded((6.5, 6.74), (1.4, 1.66), 0.05), (0.78, 0.81), 'linen')
    with at(x=6.79, y=1.32, z=1.68):
        lathe([(0, 0), (0.15, 0), (0.19, 0.03), (0.195, 0.09), (0.17, 0.1), (0.14, 0.045), (0, 0.035)], 'rug', seg=28)
    tube([(6.58, 0.78, 1.44), (6.58, 0.66, 1.41)], 0.002, 'ink', seg=5)
    fluff(6.58, 0.63, 1.405, 0.026, 'coralFabric')


def fluff(x, y, z, r, m):
    with at(x=x, y=y, z=z):
        lathe([(0, -r), (r * 0.7, -r * 0.7), (r, 0), (r * 0.7, r * 0.7), (0, r)], m, seg=14, smooth=80)


def house_plant():
    """Free CC0 plant model from Poly Haven (potted_plant_02)."""
    import os
    path = os.environ.get('PLANT_GLTF')
    if not path:
        return
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in new if o.type == 'MESH']
    top = max((o.matrix_world @ v.co).z for o in meshes for v in o.data.vertices)
    scale = 1.02 / top
    for o in meshes:
        world = o.matrix_world.copy()
        o.parent = None
        base = o.data.copy()
        base.transform(world)
        for v in base.vertices:
            v.co *= scale
            p = TO_BLENDER.inverted() @ v.co
            p += Vector((4.06, 0, 3.72))
            p.x = max(3.862, p.x)  # keep leaves out of the wall
            v.co = TO_BLENDER @ p
        o.data = base
        o.matrix_world.identity()
        leafy = 'lea' in (o.name + base.materials[0].name).lower()
        base.materials.clear()
        base.materials.append(material('leaves' if leafy else 'plantPot'))
        dec = o.modifiers.new('dec', 'DECIMATE')
        dec.ratio = min(1, 9000 / max(1, len(base.polygons)))
        o['room'], o['atlas'], o['mat'], o['own_uv'] = 'living', 'props', 'leaves' if leafy else 'plantPot', 1
    for o in new:
        if o.type != 'MESH':
            bpy.data.objects.remove(o)


def shoe(x, z, ry, mat, sole='lacquer', y=0.0):
    with at(x=x, y=y, z=z, ry=ry):
        def outline(k):
            return [(0.04 * k * (1 + 0.12 * math.sin(a)) * math.cos(a) + 0.004 * math.sin(a), 0.128 * k * math.sin(a)) for a in (2 * math.pi * i / 28 for i in range(28))]
        slab(outline(1), (0, 0.024), sole, bevel=0.006)
        import bmesh
        from kit import finish
        bm = bmesh.new()
        rings = []
        for yy, k, shift, squash in ((0.024, 0.95, 0, 1), (0.05, 0.93, -0.002, 1), (0.072, 0.78, -0.014, 0.92), (0.09, 0.62, -0.04, 0.78), (0.1, 0.55, -0.055, 0.66), (0.095, 0.48, -0.055, 0.6), (0.045, 0.45, -0.05, 0.6)):
            rings.append([bm.verts.new((px, yy, pz * squash + shift)) for px, pz in outline(k)])
        for a, b in zip(rings, rings[1:]):
            for i in range(28):
                bm.faces.new((a[i], b[i], b[(i + 1) % 28], a[(i + 1) % 28]))
        bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        finish(bm, mat, 'shoe', smooth=60)
        for k in range(4):
            box((-0.018, 0.018), (0.078 + 0.006 * (3 - k) - 0.012, 0.083 + 0.006 * (3 - k) - 0.012), (0.012 + k * 0.014 - 0.02, 0.017 + k * 0.014 - 0.02), 'paper', bevel=0.001, seg=1)


def entrance():
    # Shoe cabinet up to the ceiling with an open, lit niche, facing +x.
    with at(x=3.852, z=6.45, ry=90):
        box((-0.48, 0.48), (0.14, 0.96), (0.0, 0.3), 'lacquer', bevel=0.002)
        box((-0.48, 0.48), (1.42, 2.69), (0.0, 0.3), 'lacquer', bevel=0.002)
        for a, b in ((-0.478, -0.161), (-0.158, 0.158), (0.161, 0.478)):
            louver((a, b), (0.145, 0.955), (0.3, 0.32))
            louver((a, b), (1.425, 2.685), (0.3, 0.32))
        for px in (-0.46, 0.44):
            box((px, px + 0.02), (0, 0.14), (0.02, 0.28), 'lacquer', bevel=0)
        box((-0.48, 0.48), (0.96, 0.98), (0.0, 0.32), 'wood', grain='x')
        box((-0.48, 0.48), (1.4, 1.42), (0.0, 0.32), 'wood', grain='x')
        box((-0.46, 0.46), (0.98, 1.4), (0.0, 0.012), 'wood', bevel=0, grain='x')
        for px in ((-0.48, -0.46), (0.46, 0.48)):
            box(px, (0.98, 1.4), (0.0, 0.32), 'wood', bevel=0.001, grain='y')
        with part('lamp_niche', (0, 1.39, 0.05), kind='lamp', group='living', label='Niche light'), tag(atlas='none'):
            box((-0.44, 0.44), (1.392, 1.4), (0.03, 0.05), 'lampShade', bevel=0)
        # Key tray, clock and a few books.
        with at(x=-0.3, y=0.98, z=0.17):
            lathe([(0, 0), (0.07, 0), (0.09, 0.02), (0.086, 0.021), (0.066, 0.006), (0, 0.006)], 'coral')
            tube([(0.02, 0.012, 0), (0.035, 0.012, 0.012), (0.02, 0.012, 0.024), (0.006, 0.012, 0.012)], 0.0015, 'steel', closed=True, seg=6)
            box((-0.03, 0.01), (0.009, 0.012), (0.0, 0.008), 'brass')
        for i, m in enumerate(('linen', 'grayFabric', 'sageFabric')):
            with at(x=-0.02, y=0.98 + i * 0.026, z=0.15, ry=(4, -5, 2)[i]):
                box((-0.1, 0.1), (0, 0.025), (-0.07, 0.07), m, bevel=0.002)
                box((-0.098, 0.102), (0.003, 0.022), (-0.068, 0.071), 'paper', bevel=0)
        with at(x=-0.02, y=1.142, z=0.16, rx=90):
            cyl(0.08, -0.02, 0.02, 'brass', seg=40)
            cyl(0.07, 0.02, 0.022, 'paper', seg=40)
            for turn, length in ((60, 0.034), (-60, 0.054)):
                with at(y=0.0222, ry=180 + turn):
                    box((-0.002, 0.002), (0, 0.001), (0, length), 'ink', bevel=0)
        with part('postcard', (0.29, 1.04, 0.1), kind='story', id='postcard', label='Postcard'):
            with at(x=0.29, y=0.98, z=0.1, rx=-12):
                box((-0.075, 0.075), (0, 0.105), (0, 0.0015), 'paper', bevel=0)
                with at(y=0.0525, z=-0.007):
                    art_hills(0.14, 0.1)
    light('living', 4.02, 1.34, 6.45, 3, 0.04)
    shoe(4.36, 6.12, 80, 'lacquer')
    shoe(4.37, 6.24, 95, 'lacquer')
    shoe(4.36, 6.78, 84, 'coral', 'paper')
    shoe(4.36, 6.89, 90, 'coral', 'paper')


def storage():
    rnd = random.Random(9)
    with tag(room='storage'):
        # Single bed with a bare mattress and a folded blanket.
        box((8.98, 9.99), (0.1, 0.24), (0.03, 2.03), 'wood', bevel=0.01, grain='z')
        for xx in (9.04, 9.93):
            for zz in (0.09, 1.97):
                box((xx - 0.025, xx + 0.025), (0, 0.1), (zz - 0.025, zz + 0.025), 'woodDark')
        box((8.98, 9.99), (0.1, 0.85), (0.012, 0.045), 'wood', bevel=0.01, grain='x')
        cushion((9.0, 9.98), (0.23, 0.45), (0.05, 2.01), 'whiteFabric', 0.1, cuts=12)
        for i, m in enumerate(('taupeFabric', 'linen')):
            cushion((9.02, 9.96), (0.43 + i * 0.045, 0.49 + i * 0.045), (1.2 + i * 0.1, 1.95), m, 0.2, cuts=10)
        cushion((9.18, 9.82), (0.44, 0.58), (0.1, 0.5), 'whiteFabric', 0.85, wrinkle=0.018)
        # Tall cabinet facing +x.
        with at(x=7.055, z=1.1, ry=90):
            box((-1.0, 1.0), (0, 2.69), (0, 0.57), 'lacquer', bevel=0.002)
            for i in range(4):
                a = -1.0 + i * 0.5 + 0.002
                box((a, a + 0.496), (0.06, 1.9), (0.57, 0.588), 'lacquer')
                box((a, a + 0.496), (1.904, 2.68), (0.57, 0.588), 'lacquer')
                hx = a + (0.465 if i % 2 == 0 else 0.03)
                box((hx - 0.005, hx + 0.005), (0.95, 1.25), (0.6, 0.608), 'brass')
        # White shelving with wooden boards: books, camera, folded things.
        with at(x=7.055, z=3.0, ry=90):
            for px in ((-0.7, -0.68), (0.68, 0.7), (-0.01, 0.01)):
                box(px, (0, 1.8), (0, 0.38), 'lacquer', bevel=0.002, grain='y')
            box((-0.69, 0.69), (0.06, 1.8), (0, 0.01), 'lacquer', bevel=0)
            for y in (0.06, 0.62, 1.0, 1.4, 1.78):
                box((-0.69, 0.69), (y, y + 0.022), (0, 0.38), 'wood', grain='x')
            # Drawers at the bottom.
            for a, b in ((-0.678, -0.012), (0.012, 0.678)):
                box((a, b), (0.085, 0.345), (0.36, 0.378), 'lacquer')
                box((a, b), (0.35, 0.615), (0.36, 0.378), 'lacquer')
                for y in (0.33, 0.6):
                    box(((a + b) / 2 - 0.07, (a + b) / 2 + 0.07), (y - 0.012, y - 0.004), (0.378, 0.392), 'brass')
            books(-0.66, -0.2, 0.642, 0.1, rnd, 0.2)
            books(0.04, 0.42, 1.022, 0.1, rnd, 0.2)
            for i, m in enumerate(('taupeFabric', 'whiteFabric', 'sageFabric')):
                cushion((0.08, 0.6), (0.642 + i * 0.075, 0.722 + i * 0.075), (0.04, 0.34), m, 0.22, cuts=7)
            # Camera and lens.
            with at(x=-0.42, y=1.022, z=0.2):
                box((-0.075, 0.075), (0, 0.09), (-0.03, 0.03), 'black', bevel=0.008)
                box((-0.03, 0.03), (0.088, 0.112), (-0.025, 0.025), 'black', bevel=0.006)
                with at(y=0.045, z=0.03, rx=90):
                    cyl(0.036, 0, 0.055, 'black')
                    cyl(0.029, 0.055, 0.057, 'blackGlass', bevel=0)
                    cyl(0.0365, 0.02, 0.026, 'steel', bevel=0)
            with at(x=-0.17, y=1.022, z=0.2):
                lathe([(0, 0), (0.05, 0), (0.075, 0.07), (0.03, 0.16), (0.036, 0.19), (0.03, 0.19), (0, 0.15)], 'ceramic')
            with at(x=0.56, y=1.022, z=0.2):
                lathe([(0, 0), (0.045, 0), (0.06, 0.04), (0.06, 0.13), (0.04, 0.17), (0.03, 0.2), (0.024, 0.2), (0, 0.15)], 'sage')
            with at(x=-0.36, y=1.422, z=0.17, rx=-8):
                frame(0, 0.13, 0, 0.2, 0.26, 0, art_hills)
            with at(x=0.3, y=1.422, z=0.19):  # toolbox
                box((-0.19, 0.19), (0, 0.15), (-0.09, 0.09), 'sage', bevel=0.012)
                box((-0.19, 0.19), (0.15, 0.185), (-0.09, 0.09), 'lacquer', bevel=0.012)
                tube([(-0.09, 0.185, 0), (-0.08, 0.235, 0), (0.08, 0.235, 0), (0.09, 0.185, 0)], 0.009, 'brass')
        # Low dresser with a mirror and a lamp.
        with at(x=9.985, z=2.55, ry=-90):
            box((-0.35, 0.35), (0.12, 0.74), (0, 0.45), 'lacquer', bevel=0.004)
            box((-0.36, 0.36), (0.74, 0.765), (0, 0.47), 'wood', grain='x')
            for k in range(3):
                box((-0.346, 0.346), (0.125 + k * 0.205, 0.325 + k * 0.205), (0.45, 0.468), 'lacquer')
                box((-0.08, 0.08), (0.303 + k * 0.205, 0.311 + k * 0.205), (0.468, 0.482), 'brass')
            for px in (-0.31, 0.31):
                for pz in (0.05, 0.4):
                    with at(x=px, z=pz):
                        cyl(0.014, 0, 0.12, 'wood')
            with at(y=1.35, z=0.0, rx=90):
                cyl(0.29, 0.002, 0.014, 'brass', seg=56)
                with tag(atlas='none'):
                    cyl(0.28, 0.0142, 0.0152, 'chrome', seg=56, bevel=0)
            bottle(-0.22, 0.765, 0.2, 0.14, 0.03, 'coral', 'brass')
            with part('robot_kit', (0.14, 0.8, 0.22), kind='story', id='box', label='First robot'):
                with at(x=0.16, y=0.765, z=0.22, ry=-18):
                    box((-0.05, 0.05), (0.03, 0.12), (-0.035, 0.035), 'lacquer', bevel=0.012)
                    box((-0.04, 0.04), (0.125, 0.19), (-0.03, 0.03), 'sage', bevel=0.012)
                    box((-0.03, 0.03), (0.138, 0.178), (0.028, 0.032), 'blackGlass', bevel=0.003)
                    tube([(0, 0.19, 0), (0, 0.225, 0)], 0.002, 'steel', seg=6)
                    fluff(0, 0.23, 0, 0.007, 'coral')
                    for sx in (-1, 1):
                        with at(x=sx * 0.05, y=0.03, rz=90):
                            cyl(0.03, -0.01, 0.01, 'black')
        frame(9.99, 1.5, 1.05, 0.7, 0.5, -90, art_lines)
        slab(rounded((7.75, 8.9), (0.6, 2.1), 0.05), (0, 0.012), 'rug', bevel=0.004, name='rug')
        suitcase()


def suitcase():
    with part('suitcase', (9.74, 0.3, 3.13), kind='story', id='suitcase', label='Suitcase'):
        box((9.52, 9.94), (0.05, 0.64), (3.02, 3.26), 'coral', bevel=0.035, seg=4)
        for i in range(6):
            xx = 9.585 + i * 0.058
            for zz in (3.018, 3.262):
                box((xx - 0.008, xx + 0.008), (0.1, 0.59), (zz - 0.003, zz + 0.003), 'coral', bevel=0.002)
        box((9.518, 9.942), (0.06, 0.63), (3.135, 3.145), 'black', bevel=0)
        for xx in (9.57, 9.89):
            for zz in (3.06, 3.22):
                with at(x=xx, y=0.025, z=zz, rx=90):
                    cyl(0.025, -0.012, 0.012, 'black', seg=16)
        tube([(9.63, 0.62, 3.06), (9.63, 0.86, 3.06), (9.65, 0.875, 3.06), (9.81, 0.875, 3.06), (9.83, 0.86, 3.06), (9.83, 0.62, 3.06)], 0.008, 'steel')
        box((9.66, 9.8), (0.655, 0.672), (3.12, 3.15), 'black')


def balcony():
    with tag(room='balcony'):
        # Lounge chair with a slim metal frame, facing the view.
        with at(x=6.45, z=0.52, ry=62):
            for s in (-1, 1):
                tube([(s * 0.29, 0, -0.32), (s * 0.29, 0.3, -0.27), (s * 0.29, 0.47, -0.25)], 0.017, 'darkMetal')
                tube([(s * 0.29, 0, 0.3), (s * 0.29, 0.28, 0.2), (s * 0.29, 0.47, 0.14)], 0.017, 'darkMetal')
                box((s * 0.29 - 0.03, s * 0.29 + 0.03), (0.465, 0.488), (-0.32, 0.26), 'wood', bevel=0.008)
                tube([(s * 0.25, 0.27, -0.27), (s * 0.25, 0.22, 0.1), (s * 0.23, 0.5, 0.29), (s * 0.22, 0.74, 0.38)], 0.014, 'darkMetal')
            for zz, yy in ((-0.25, 0.265), (0.12, 0.225)):
                tube([(-0.29, yy, zz), (0.29, yy, zz)], 0.013, 'darkMetal')
            tube([(-0.22, 0.74, 0.38), (0.22, 0.74, 0.38)], 0.014, 'darkMetal')
            with at(y=0.29, z=-0.07, rx=8):
                cushion((-0.25, 0.25), (-0.045, 0.06), (-0.25, 0.25), 'taupeFabric', 0.4)
            with at(y=0.54, z=0.24, rx=-20):
                cushion((-0.24, 0.24), (-0.24, 0.25), (-0.055, 0.045), 'taupeFabric', 0.45, thin='z')
            with at(y=0.44, z=0.13, rx=-24):
                cushion((-0.16, 0.16), (-0.1, 0.1), (-0.05, 0.05), 'whiteFabric', 0.85, thin='z')
        # Low two-step plant stand.
        for x, top in (((3.86, 4.06), 0.28), ((4.06, 4.28), 0.12)):
            box(x, (top - 0.02, top), (0.08, 0.98), 'wood', grain='z')
            for z in (0.1, 0.96):
                box((x[0] + 0.01, x[1] - 0.01), (0, top - 0.02), (z - 0.012, z + 0.012), 'wood', grain='y')
        with at(x=4.17, y=0.0, z=1.06):
            lathe([(0, 0), (0.05, 0), (0.06, 0.12), (0.05, 0.13), (0, 0.13)], 'sage')
            tube([(0.05, 0.04, 0), (0.11, 0.12, 0), (0.15, 0.17, 0)], 0.007, 'sage')
            tube([(-0.05, 0.1, 0), (-0.1, 0.12, 0), (-0.09, 0.03, 0), (-0.056, 0.03, 0)], 0.006, 'sage')


def build():
    master()
    living()
    storage()
    balcony()
