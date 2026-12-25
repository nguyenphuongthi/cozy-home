"""Floors, walls, windows, doors, ceiling lamps, kitchen and bathrooms."""
import math

from kit import at, box, cushion, cyl, lathe, part, rounded, sheet, slab, tag, text, tube

LIGHTS = []  # (group, x, y, z, watts, radius)
GROUPS = ['master', 'living', 'kitchen', 'storage', 'bath', 'desk']


def light(group, x, y, z, watts, radius=0.08):
    LIGHTS.append((group, x, y, z, watts, radius))


def architecture(layout):
    h = layout['height']
    floors = {'wood': 'floorOak', 'tile': 'floorTile', 'deck': 'deck'}
    with tag(atlas='arch'):
        for r in layout['rooms']:
            with tag(room=r['id']):
                box(r['x'], (-0.1, 0), r['z'], floors[r['floor']], bevel=0, name='floor', grain='z')
                box(r['x'], (h, h + 0.1), r['z'], 'ceiling', bevel=0, name='ceiling')
        for w in layout['walls']:
            if w['kind'] == 'wall':
                with tag(room='shell'):
                    box(w['x'], w['y'], w['z'], 'wall', bevel=0, name='wall', grain='y')
    skirting(layout)
    windows()
    doors()
    ceiling_lamps()


def skirting(layout):
    t, top = 0.012, 0.07
    with tag(atlas='arch', room='shell'):
        for w in layout['walls']:
            if w['kind'] != 'wall' or w['y'][0] > 0 or w['y'][1] < 0.5:
                continue
            x, z = w['x'], w['z']
            cx, cz = (x[0] + x[1]) / 2, (z[0] + z[1]) / 2
            if w['axis'] == 'x':
                for side, zz in ((-1, z[0]), (1, z[1])):
                    if indoors(cx, zz + side * 0.05):
                        box(x, (0, top), (zz, zz + side * t) if side > 0 else (zz - t, zz), 'trim', bevel=0.002, seg=1)
            else:
                for side, xx in ((-1, x[0]), (1, x[1])):
                    if indoors(xx + side * 0.05, cz):
                        box((xx, xx + t) if side > 0 else (xx - t, xx), (0, top), z, 'trim', bevel=0.002, seg=1)


def indoors(x, z):
    bath = x < 3.8 and z > 4.2
    balcony = 3.8 < x < 7 and z < 1.2
    return 0 < x < 10 and 0 < z < 7 and not bath and not balcony


def windows():
    def frame_x(x, y, z, bars, room):
        d, f = (z - 0.03, z + 0.03), 0.045
        with tag(room=room, atlas='arch'):
            box(x, (y[0], y[0] + f), d, 'darkMetal')
            box(x, (y[1] - f, y[1]), d, 'darkMetal')
            for i in range(bars + 1):
                c = x[0] + f / 2 + (x[1] - x[0] - f) * i / bars
                box((c - f / 2, c + f / 2), (y[0] + f, y[1] - f), d, 'darkMetal')
            box((x[0] - 0.03, x[1] + 0.03), (y[0] - 0.03, y[0]), (z + 0.03, z + 0.19), 'trim')
        with tag(room=room, atlas='none'):
            box((x[0] + f, x[1] - f), (y[0] + f, y[1] - f), (z - 0.004, z + 0.004), 'glass', bevel=0, name='pane')

    frame_x((0.4, 3.4), (0.85, 2.35), -0.12, 3, 'master')
    frame_x((7.9, 9.1), (0.95, 2.25), -0.12, 2, 'storage')
    with tag(room='kitchen', atlas='arch'):
        f = 0.045
        for y in ((1.1, 1.1 + f), (2.2 - f, 2.2)):
            box((10.09, 10.15), y, (5.0, 6.3), 'darkMetal')
        for z in (5.0, 5.63, 6.255):
            box((10.09, 10.15), (1.1 + f, 2.2 - f), (z, z + f), 'darkMetal')
        box((9.985, 10.09), (1.07, 1.1), (4.97, 6.33), 'trim')
    with tag(room='kitchen', atlas='none'):
        box((10.116, 10.124), (1.145, 2.155), (5.045, 6.255), 'glass', bevel=0, name='pane')

    # Balcony: fixed and sliding glass panels, handrail and cat netting posts.
    def panel(x, z):
        f = 0.05
        for xx in (x[0], x[1] - f):
            box((xx, xx + f), (0.02, 2.33), (z - 0.018, z + 0.018), 'darkMetal')
        for y in ((0.02, 0.1), (2.27, 2.33)):
            box((x[0] + f, x[1] - f), y, (z - 0.018, z + 0.018), 'darkMetal')
        with tag(atlas='none'):
            box((x[0] + f, x[1] - f), (0.1, 2.27), (z - 0.004, z + 0.004), 'glass', bevel=0, name='pane')

    with tag(room='living', atlas='arch'):
        for y in ((0, 0.02), (2.33, 2.35)):
            box((4.4, 6.9), y, (1.15, 1.25), 'darkMetal')
        panel((5.38, 6.9), 1.18)
        with part('balcony_door', (5.9, 1.1, 1.222), kind='slide', dx=-1.02, label='Balcony door', blocks='4.4,5.4,1.2,1.25'):
            panel((5.42, 6.44), 1.222)
            box((5.435, 5.455), (0.95, 1.15), (1.24, 1.262), 'steel')
    with tag(room='balcony', atlas='props'):
        for x in (3.9, 4.9, 5.9, 6.9):
            box((x - 0.02, x + 0.02), (0, 1.08), (-0.07, -0.03), 'darkMetal')
        box((3.85, 6.95), (1.07, 1.11), (-0.085, -0.015), 'oakDark', grain='x')
        box((3.85, 6.95), (0.06, 0.09), (-0.065, -0.035), 'darkMetal')
        box((3.85, 6.95), (2.66, 2.69), (-0.065, -0.035), 'darkMetal')
        for i in range(27):
            x = 3.95 + i * 0.112
            box((x - 0.006, x + 0.006), (0.09, 1.07), (-0.056, -0.044), 'darkMetal', bevel=0)


def door_leaf(width, direction, flap=False):
    """Leaf from the hinge at the origin along direction ('x', '-x' or 'z')."""
    turn = {'x': 0, '-x': 180, 'z': -90}[direction]
    with at(ry=turn):
        lo = 0.0
        if flap:
            lo = 0.32
            box((0.01, 0.29), (0.01, 0.32), (-0.02, 0.02), 'trim')
            box((0.51, width), (0.01, 0.32), (-0.02, 0.02), 'trim')
            for z in (-0.024, 0.024):
                for x in ((0.27, 0.29), (0.51, 0.53)):
                    box(x, (0.01, 0.34), (z - 0.004, z + 0.004), 'oak')
                box((0.27, 0.53), (0.31, 0.34), (z - 0.004, z + 0.004), 'oak')
        box((0.01, width), (max(0.01, lo), 2.08), (-0.02, 0.02), 'trim')
        for z in (-0.022, 0.022):
            for y in ((0.45, 1.0), (1.12, 1.95)):
                box((0.1, width - 0.1), y, (z - 0.003, z + 0.003), 'trim', bevel=0.003)
        for s in (-1, 1):
            tube([(width - 0.07, 1.03, s * 0.02), (width - 0.07, 1.03, s * 0.055), (width - 0.1, 1.03, s * 0.06),
                  (width - 0.19, 1.03, s * 0.06)], 0.008, 'brass')
            with at(x=width - 0.07, y=1.03, z=s * 0.02, rx=90 * s):
                cyl(0.024, 0, 0.006, 'brass')


def doors():
    # Built open, flat against the wall; the runtime swings them shut.
    specs = [
        ('door_master', 'Bedroom door', (3.725, 2.6), 'z', -178, 'master', '3.75,3.85,2.6,3.4', False),
        ('door_wc_master', 'Bathroom door', (1.3, 4.125), '-x', -178, 'master', '0.5,1.3,4.15,4.25', False),
        ('door_wc', 'Bathroom door', (3.875, 5.0), 'z', 178, 'living', '3.75,3.85,5.0,5.8', True),
        ('door_storage', 'Storage door', (8.6, 3.925), 'x', 178, 'storage', '8.6,9.4,3.95,4.05', False),
    ]
    for name, label, (px, pz), direction, angle, room, blocks, flap in specs:
        with tag(room=room, atlas='arch'), at(x=px, z=pz, ry=angle):
            with part(name, (0, 1, 0), kind='hinge', angle=-angle, label=label, blocks=blocks, door=1):
                door_leaf(0.79, direction, flap)
    with tag(room='shell', atlas='arch'):
        lining = [('z', 3.8, 2.6, 3.4), ('z', 3.8, 5.0, 5.8), ('x', 4.2, 0.5, 1.3), ('x', 4.0, 8.6, 9.4)]
        for axis, c, a, b in lining:
            d = (c - 0.052, c + 0.052)
            for s in ((a, a + 0.012), (b - 0.012, b)):
                box(d if axis == 'z' else s, (0, 2.1), s if axis == 'z' else d, 'oak', bevel=0.001, seg=1)
            s = (a, b)
            box(d if axis == 'z' else s, (2.088, 2.1), s if axis == 'z' else d, 'oak', bevel=0.001, seg=1)
    # Front door, always locked.
    with tag(room='living', atlas='arch'):
        box((4.62, 5.48), (0.01, 2.08), (6.96, 7.02), 'oak', grain='y')
        for x in ((4.55, 4.62), (5.48, 5.55)):
            box(x, (0, 2.15), (6.95, 7.0), 'trim')
        box((4.62, 5.48), (2.08, 2.15), (6.95, 7.0), 'trim')
        box((4.69, 4.74), (0.92, 1.2), (6.945, 6.965), 'black')
        tube([(4.715, 1.0, 6.95), (4.715, 1.0, 6.9), (4.76, 1.0, 6.89), (4.85, 1.0, 6.89)], 0.009, 'darkMetal')
        with at(x=5.05, y=1.5, z=6.955, rx=-90):
            cyl(0.012, 0, 0.008, 'brass')
        box((4.7, 5.4), (0, 0.012), (6.3, 6.75), 'grayFabric', bevel=0.004, name='doormat')


def ceiling_disc(name, group, x, z, r, watts, room, y=2.7):
    with tag(room=room), part(name, (x, y, z), kind='lamp', group=group, label='Light'):
        with at(x=x, y=y, z=z):
            cyl(r + 0.012, -0.03, 0, 'oak')
            with tag(atlas='none'):
                cyl(r, -0.07, -0.02, 'lampShade', seg=40, bevel=0.02)
    light(group, x, y - 0.12, z, watts, r * 0.8)


def switch(x, y, z, face, name, group, room):
    ry = {'+z': 0, '-z': 180, '+x': 90, '-x': -90}[face]
    with tag(room=room), part(name, (x, y, z), kind='lamp', group=group, label='Light switch'):
        with at(x=x, y=y, z=z, ry=ry):
            box((-0.04, 0.04), (-0.04, 0.04), (0, 0.008), 'trim')
            box((-0.025, 0.025), (-0.03, 0.03), (0.008, 0.012), 'lacquer')


def ceiling_lamps():
    ceiling_disc('lamp_master', 'master', 2.1, 2.3, 0.2, 38, 'master')
    ceiling_disc('lamp_living', 'living', 5.4, 2.8, 0.22, 42, 'living')
    ceiling_disc('lamp_entry', 'living', 5.05, 5.9, 0.12, 16, 'living')
    ceiling_disc('lamp_kitchen', 'kitchen', 8.6, 5.6, 0.17, 26, 'kitchen')
    ceiling_disc('lamp_storage', 'storage', 8.4, 2.0, 0.17, 30, 'storage')
    ceiling_disc('lamp_wc_master', 'bath', 0.9, 5.4, 0.12, 20, 'wcMaster')
    ceiling_disc('lamp_wc', 'bath', 2.8, 5.4, 0.12, 20, 'wc')
    switch(3.745, 1.2, 3.5, '-x', 'switch_master', 'master', 'master')
    switch(4.45, 1.2, 6.995, '-z', 'switch_living', 'living', 'living')
    switch(8.5, 1.2, 4.055, '+z', 'switch_kitchen', 'kitchen', 'kitchen')
    switch(9.5, 1.2, 3.945, '-z', 'switch_storage', 'storage', 'storage')
    switch(1.4, 1.2, 4.255, '+z', 'switch_wc_master', 'bath', 'wcMaster')
    switch(3.745, 1.2, 4.9, '-x', 'switch_wc', 'bath', 'wc')


def fronts(x, y, z, count, mat, handle=True, gap=0.004, depth=0.018):
    """A row of cabinet doors facing -z."""
    w = (x[1] - x[0]) / count
    for i in range(count):
        a, b = x[0] + i * w + gap / 2, x[0] + (i + 1) * w - gap / 2
        box((a, b), y, (z - depth, z), mat, bevel=0.002)
        if handle:
            hy = y[1] - 0.05 if y[0] < 1 else y[0] + 0.05
            box(((a + b) / 2 - 0.06, (a + b) / 2 + 0.06), (hy - 0.005, hy + 0.005), (z - depth - 0.022, z - depth - 0.014), 'brass')
            for dx in (-0.045, 0.045):
                box(((a + b) / 2 + dx - 0.004, (a + b) / 2 + dx + 0.004), (hy - 0.004, hy + 0.004), (z - depth - 0.015, z - depth), 'brass', bevel=0)


def kitchen():
    with tag(room='kitchen', atlas='props'):
        # Bottom run, facing -z.
        box((7.75, 9.98), (0.08, 0.85), (6.44, 6.98), 'oliveCabinet')
        box((7.77, 9.4), (0, 0.08), (6.5, 6.9), 'black', bevel=0)
        fronts((7.75, 9.4), (0.09, 0.84), 6.44, 4, 'oliveCabinet')
        box((7.73, 9.99), (0.85, 0.88), (6.4, 6.99), 'stone')
        # Right run, facing -x.
        box((9.44, 9.98), (0.08, 0.85), (4.92, 6.44), 'oliveCabinet')
        box((9.5, 9.9), (0, 0.08), (4.94, 6.5), 'black', bevel=0)
        with at(x=9.44, z=0, ry=90):
            fronts((-6.4, -4.92), (0.09, 0.84), 0, 3, 'oliveCabinet')
        for x, z in (((9.4, 9.99), (4.9, 5.4)), ((9.4, 9.99), (5.95, 6.4)), ((9.4, 9.5), (5.4, 5.95)), ((9.88, 9.99), (5.4, 5.95))):
            box(x, (0.85, 0.88), z, 'stone', bevel=0.001)
        # Sink and faucet.
        box((9.5, 9.88), (0.68, 0.685), (5.4, 5.95), 'steel', bevel=0)
        for x, z in (((9.495, 9.5), (5.4, 5.95)), ((9.88, 9.885), (5.4, 5.95)), ((9.5, 9.88), (5.395, 5.4)), ((9.5, 9.88), (5.95, 5.955))):
            box(x, (0.68, 0.882), z, 'steel', bevel=0)
        tube([(9.93, 0.88, 5.67), (9.93, 1.1, 5.67), (9.9, 1.18, 5.67), (9.8, 1.19, 5.67), (9.74, 1.12, 5.67)], 0.011, 'chrome')
        box((9.915, 9.945), (0.93, 0.945), (5.68, 5.75), 'chrome')
        # Backsplash.
        with tag(atlas='arch'):
            box((7.72, 9.99), (0.88, 1.5), (6.985, 6.998), 'wallTile', bevel=0, grain='y')
            box((9.985, 9.998), (0.88, 1.07), (4.9, 6.985), 'wallTile', bevel=0, grain='y')
        # Hob, pot, hood and wall cabinets.
        box((8.35, 8.95), (0.88, 0.886), (6.47, 6.92), 'blackGlass')
        for x, z, r in ((8.51, 6.6, 0.08), (8.79, 6.6, 0.07), (8.51, 6.81, 0.06), (8.79, 6.81, 0.08)):
            with at(x=x, y=0.886, z=z):
                lathe([(r, 0), (r, 0.0006), (r - 0.003, 0.0006), (r - 0.003, 0)], 'grayFabric')
        with at(x=8.79, y=0.887, z=6.79):
            lathe([(0, 0), (0.095, 0), (0.1, 0.01), (0.1, 0.11), (0.104, 0.114), (0.1, 0.116), (0.095, 0.118), (0.04, 0.135), (0, 0.137)], 'terracotta')
            cyl(0.014, 0.135, 0.16, 'oak')
            for s in (-1, 1):
                tube([(s * 0.098, 0.09, -0.03), (s * 0.13, 0.092, -0.025), (s * 0.13, 0.092, 0.025), (s * 0.098, 0.09, 0.03)], 0.006, 'terracotta')
        box((8.35, 8.95), (1.46, 1.52), (6.6, 6.98), 'steel')
        box((8.38, 8.92), (1.455, 1.46), (6.64, 6.94), 'darkMetal', bevel=0)
        box((7.75, 9.62), (1.52, 2.3), (6.67, 6.98), 'lacquer')
        fronts((7.75, 9.62), (1.525, 2.295), 6.67, 4, 'lacquer')
        kitchen_items()
        fridge()
        dining()


def mug(x, y, z, mat, ry=0, coffee=False):
    with at(x=x, y=y, z=z, ry=ry):
        lathe([(0, 0), (0.034, 0), (0.039, 0.006), (0.04, 0.085), (0.0375, 0.087), (0.036, 0.083), (0.035, 0.012), (0, 0.01)], mat, seg=24)
        tube([(0.038, 0.07, 0), (0.062, 0.068, 0), (0.066, 0.045, 0), (0.055, 0.025, 0), (0.038, 0.022, 0)], 0.0045, mat)
        if coffee:
            cyl(0.0355, 0.066, 0.068, 'coffee', bevel=0)


def bowl(x, y, z, r, mat):
    with at(x=x, y=y, z=z):
        lathe([(0, 0), (r * 0.5, 0), (r * 0.8, r * 0.25), (r, r * 0.55), (r * 0.96, r * 0.56), (r * 0.76, r * 0.3), (r * 0.45, r * 0.1), (0, r * 0.09)], mat)


def fruit(x, y, z, r, mat, stem=True):
    with at(x=x, y=y, z=z):
        lathe([(0, 0.08 * r), (0.45 * r, 0), (0.85 * r, 0.45 * r), (r, 1.0 * r), (0.8 * r, 1.6 * r), (0.35 * r, 1.82 * r), (0, 1.68 * r)], mat, seg=18, smooth=80)
        if stem:
            cyl(0.0025, 1.7 * r, 2.1 * r, 'oakDark', seg=6, bevel=0)


def bottle(x, y, z, h, r, mat, cap, label=None):
    with at(x=x, y=y, z=z):
        lathe([(0, 0), (r * 0.9, 0), (r, h * 0.04), (r, h * 0.62), (r * 0.4, h * 0.84), (r * 0.36, h * 0.92), (0, h * 0.92)], mat, seg=20)
        cyl(r * 0.42, h * 0.92, h, cap, seg=16)
        if label:
            lathe([(r * 1.01, h * 0.22), (r * 1.01, h * 0.5)], label, seg=20)


def kitchen_items():
    # Coffee machine.
    with part('coffee_machine', (9.72, 0.88, 5.12), kind='coffee', label='Coffee machine'):
        box((9.6, 9.92), (0.88, 0.91), (4.98, 5.24), 'black')
        box((9.76, 9.92), (0.91, 1.2), (4.98, 5.24), 'terracotta', bevel=0.012)
        box((9.6, 9.92), (1.13, 1.22), (4.98, 5.24), 'terracotta', bevel=0.012)
        with at(x=9.68, z=5.11):
            cyl(0.034, 1.09, 1.13, 'chrome')
            cyl(0.03, 1.07, 1.09, 'darkMetal')
        tube([(9.65, 1.08, 5.11), (9.57, 1.07, 5.11), (9.51, 1.065, 5.11)], 0.01, 'black')
        box((9.597, 9.6), (1.16, 1.19), (5.05, 5.17), 'blackGlass', bevel=0)
    mug(9.68, 0.911, 5.11, 'ceramic', 90, coffee=True)
    # Kettle, board, knives, jars.
    with at(x=9.75, y=0.88, z=6.62, ry=30):
        lathe([(0, 0), (0.08, 0), (0.083, 0.01), (0.066, 0.17), (0.05, 0.19), (0, 0.2)], 'olivePaint')
        cyl(0.012, 0.2, 0.22, 'oak')
        tube([(0.06, 0.17, 0), (0.12, 0.17, 0), (0.125, 0.09, 0), (0.078, 0.04, 0)], 0.009, 'oak')
        tube([(-0.066, 0.08, 0), (-0.1, 0.13, 0), (-0.125, 0.165, 0)], 0.011, 'olivePaint')
    with at(x=8.18, y=0.88, z=6.955, rx=-8):
        slab(rounded((-0.13, 0.13), (-0.01, 0.01), 0.009, 3), (0, 0.36), 'oak', grain='y')
    with at(x=9.12, y=0.88, z=6.88):
        box((-0.05, 0.05), (0, 0.17), (-0.05, 0.04), 'oakDark')
        for i in range(4):
            box((-0.036 + i * 0.022, -0.024 + i * 0.022), (0.17, 0.25), (-0.03, -0.012), 'black')
    for i, m in enumerate(('coffee', 'orange', 'green', 'sand')):
        with at(x=7.86 + i * 0.085, y=0.88, z=6.92):
            cyl(0.034, 0.002, 0.075, m)
            lathe([(0.036, 0), (0.036, 0.09), (0.034, 0.09)], 'ceramic' if i % 2 else 'glass')
            cyl(0.037, 0.09, 0.108, 'oak')
    with part('fruit_bowl', (9.72, 0.9, 6.2), kind='story', id='fruit', label='Fruit bowl'):
        bowl(9.72, 0.88, 6.2, 0.13, 'oak')
        for x, z, m in ((9.68, 6.17, 'red'), (9.76, 6.18, 'orange'), (9.71, 6.25, 'green'), (9.73, 6.21, 'orange')):
            fruit(x, 0.925 if m != 'orange' else 0.93, z, 0.036, m)
    # Dish rack with plates.
    for i in range(5):
        with at(x=9.6 + i * 0.05, y=0.99, z=5.315, rz=78):
            lathe([(0, 0), (0.06, 0.0), (0.095, 0.014), (0.097, 0.017), (0.058, 0.006), (0, 0.006)], 'ceramic', seg=28)
    box((9.56, 9.86), (0.88, 0.89), (5.24, 5.385), 'darkMetal')
    for z in (5.25, 5.375):
        tube([(9.56, 0.95, z), (9.86, 0.95, z)], 0.003, 'darkMetal', seg=6)
    # Paper towel and a hanging cloth on the oven rail.
    with at(x=7.86, y=0.88, z=6.62):
        cyl(0.07, 0, 0.012, 'oak')
        cyl(0.055, 0.014, 0.25, 'paper')
        cyl(0.008, 0.25, 0.29, 'oak')
    sheet(lambda u, v: (8.62 + u * 0.24, 0.78 - v * 0.42, 6.392 - 0.008 * math.sin(u * 14) * v), 14, 10, 'terracottaFabric', 'towel', 0.004)
    # Cat bowls on a mat.
    with part('cat_bowls', (9.77, 0, 4.55), kind='bowls', label='Food bowls'):
        slab(rounded((9.55, 9.97), (4.42, 4.7), 0.05), (0, 0.004), 'grayFabric', bevel=0.001)
        for x, m in ((9.66, 'orange'), (9.86, 'blue')):
            with at(x=x, y=0.004, z=4.56):
                lathe([(0, 0), (0.07, 0), (0.078, 0.004), (0.066, 0.045), (0.06, 0.046), (0.055, 0.02), (0, 0.018)], 'terracotta' if m == 'orange' else 'olivePaint')
                cyl(0.056, 0.02, 0.032, 'oakDark' if m == 'orange' else 'glass', bevel=0.004)


def fridge():
    x, z = (7.08, 7.7), (6.42, 6.99)
    shell = 0.04
    box((x[0], x[0] + shell), (0.02, 1.8), z, 'steel')
    box((x[1] - shell, x[1]), (0.02, 1.8), z, 'steel')
    box(x, (1.76, 1.8), z, 'steel')
    box((x[0] + shell, x[1] - shell), (0.02, 1.76), (6.95, 6.99), 'steel')
    box((x[0] + shell, x[1] - shell), (0.02, 0.08), (6.44, 6.95), 'black', bevel=0)
    # Freezer drawers at the bottom stay closed.
    for y in ((0.08, 0.33), (0.335, 0.58)):
        box(x, y, (6.36, 6.42), 'steel', bevel=0.006)
        box((7.2, 7.58), (y[1] - 0.04, y[1] - 0.025), (6.335, 6.35), 'chrome')
    box((x[0] + shell, x[1] - shell), (0.56, 0.6), (6.42, 6.95), 'lacquer')
    with tag(atlas='none'):
        inner = (x[0] + shell, x[1] - shell)
        box((inner[0], inner[0] + 0.006), (0.6, 1.76), (6.43, 6.95), 'fridgeInside', bevel=0)
        box((inner[1] - 0.006, inner[1]), (0.6, 1.76), (6.43, 6.95), 'fridgeInside', bevel=0)
        box(inner, (0.6, 1.76), (6.944, 6.95), 'fridgeInside', bevel=0)
        box(inner, (0.6, 0.606), (6.43, 6.95), 'fridgeInside', bevel=0)
        box(inner, (1.754, 1.76), (6.43, 6.95), 'fridgeInside', bevel=0)
        box((7.3, 7.48), (1.744, 1.754), (6.6, 6.72), 'fridgeLight', bevel=0)
        for y in (0.84, 1.1, 1.38):
            box((inner[0] + 0.006, inner[1] - 0.006), (y, y + 0.008), (6.47, 6.94), 'glass', bevel=0)
            box((inner[0] + 0.006, inner[1] - 0.006), (y - 0.004, y + 0.012), (6.462, 6.47), 'lacquer', bevel=0)
        # Crisper: vegetables and fruit.
        for vx, m in ((7.18, 'green'), (7.3, 'red'), (7.4, 'red'), (7.5, 'orange'), (7.6, 'orange')):
            fruit(vx, 0.606, 6.6, 0.042, m)
        for i in range(5):
            with at(x=7.2 + i * 0.035, y=0.63, z=6.78, rx=90):
                lathe([(0, -0.09), (0.006, -0.07), (0.016, 0.05), (0.013, 0.07), (0, 0.075)], 'orange', seg=12)
                cyl(0.004, 0.07, 0.12, 'green', seg=6, bevel=0)
        for i in range(3):
            with at(x=7.45 + i * 0.06, y=0.632, z=6.8, rx=90):
                lathe([(0, -0.11), (0.02, -0.1), (0.024, 0), (0.02, 0.1), (0, 0.11)], 'green', seg=14)
        with at(x=7.24, y=0.86, z=6.7):
            sheet(lambda u, v: ((0.055 + 0.03 * v * math.sin(u * 31.4) ** 2) * math.cos(u * 6.2832) * (0.3 + v), 0.0 + 0.11 * v,
                                (0.055 + 0.03 * v * math.sin(u * 31.4) ** 2) * math.sin(u * 6.2832) * (0.3 + v)), 40, 5, 'green', 'lettuce')
            fruit(0, 0.0, 0, 0.055, 'leafLight', stem=False)
        for i in range(3):
            fruit(7.42 + i * 0.08, 0.852, 6.62, 0.032, 'red')
        box((7.4, 7.62), (0.85, 0.91), (6.74, 6.88), 'yellow', bevel=0.004)
        # Yogurt cups.
        for i in range(8):
            with at(x=7.18 + (i % 4) * 0.075, y=1.108, z=6.56 + (i // 4) * 0.085):
                lathe([(0, 0), (0.024, 0), (0.031, 0.065), (0.033, 0.068)], 'ceramic', seg=20)
                lathe([(0.0262, 0.012), (0.0305, 0.055)], ('pink', 'blue', 'yellow', 'olivePaint')[i % 4], seg=20)
                cyl(0.033, 0.067, 0.07, 'steel', seg=20, bevel=0)
        box((7.52, 7.62), (1.108, 1.3), (6.56, 6.66), 'blue', bevel=0.003)
        box((7.52, 7.62), (1.16, 1.24), (6.558, 6.56), 'paper', bevel=0)
        # Soft drinks.
        for i in range(10):
            with at(x=7.17 + (i % 5) * 0.075, y=1.388, z=6.55 + (i // 5) * 0.09):
                m = ('red', 'green', 'orange', 'red', 'blue')[(i + i // 5) % 5]
                lathe([(0, 0), (0.024, 0), (0.031, 0.01), (0.031, 0.105), (0.025, 0.117), (0, 0.115)], m, seg=22)
                cyl(0.0255, 0.115, 0.119, 'steel', seg=22, bevel=0)
        bottle(7.58, 1.388, 6.6, 0.28, 0.035, 'orange', 'green', 'paper')
        bottle(7.58, 1.388, 6.72, 0.28, 0.035, 'coffee', 'red', 'red')
    with part('fridge_door', (x[0], 1.2, 6.42), kind='hinge', angle=112, label='Fridge', sound='fridge'):
        box(x, (0.59, 1.8), (6.36, 6.42), 'steel', bevel=0.006)
        box((7.63, 7.645), (0.85, 1.45), (6.325, 6.34), 'chrome')
        for y in (0.87, 1.43):
            box((7.63, 7.645), (y - 0.008, y + 0.008), (6.335, 6.362), 'chrome', bevel=0)
        box((7.2, 7.29), (1.42, 1.54), (6.357, 6.36), 'yellow', bevel=0)
        box((7.31, 7.41), (1.36, 1.44), (6.357, 6.36), 'paper', bevel=0)
        with at(x=7.36, y=1.4, z=6.3565, ry=180):
            text('buy cat food!', 0.014, 'ink')
        for mx, my, m in ((7.245, 1.53, 'red'), (7.36, 1.433, 'olivePaint')):
            with at(x=mx, y=my, z=6.358, rx=-90):
                cyl(0.01, 0, 0.006, m, seg=16)
        with tag(atlas='none'):
            box((7.13, 7.65), (0.62, 1.76), (6.42, 6.428), 'fridgeInside', bevel=0)
            for y in (0.68, 1.0, 1.36):
                box((7.13, 7.65), (y, y + 0.01), (6.428, 6.5), 'fridgeInside', bevel=0)
                box((7.13, 7.65), (y, y + 0.06), (6.494, 6.5), 'glass', bevel=0)
            for i, (m, c, l) in enumerate((('glass', 'blue', 'blue'), ('glass', 'blue', 'blue'), ('orange', 'green', 'paper'), ('red', 'paper', 'paper'))):
                bottle(7.2 + i * 0.1, 0.69, 6.461, 0.25, 0.03, m, c, l)
            for i in range(4):
                bottle(7.19 + i * 0.085, 1.01, 6.461, 0.15, 0.024, ('red', 'yellow', 'coffee', 'green')[i], 'paper')
            for i in range(6):
                with at(x=7.19 + i * 0.065, y=1.37, z=6.461):
                    lathe([(0, 0), (0.014, 0.004), (0.022, 0.022), (0.018, 0.042), (0, 0.055)], 'sand', seg=14, smooth=80)


def chair(x, z, ry):
    """Dining chair facing local -z."""
    with at(x=x, z=z, ry=ry):
        slab(rounded((-0.2, 0.2), (-0.2, 0.2), 0.07), (0.405, 0.43), 'oak', bevel=0.008, grain='z')
        cushion((-0.185, 0.185), (0.425, 0.455), (-0.185, 0.185), 'terracottaFabric', 0.5, cuts=8)
        for sx in (-1, 1):
            tube([(sx * 0.17, 0.41, -0.16), (sx * 0.19, 0.2, -0.185), (sx * 0.2, 0.0, -0.2)], 0.013, 'oak')
            tube([(sx * 0.2, 0.0, 0.2), (sx * 0.185, 0.41, 0.18), (sx * 0.178, 0.6, 0.2), (sx * 0.17, 0.74, 0.225)], 0.013, 'oak')
        sheet(lambda u, v: ((u - 0.5) * 0.4, 0.6 + v * 0.17, 0.2 + v * 0.03 + 0.035 * math.sin(u * math.pi)), 12, 5, 'oak', 'back', 0.014)
        for zz in (-0.17, 0.17):
            tube([(-0.17, 0.38, zz), (0.17, 0.38, zz)], 0.009, 'oak')


def dining():
    slab(rounded((7.15, 7.85), (4.08, 4.78), 0.1), (0.655, 0.68), 'oak', bevel=0.008, grain='x')
    for x in (7.24, 7.76):
        for z in (4.17, 4.69):
            s = 1 if x > 7.5 else -1
            t = 1 if z > 4.43 else -1
            tube([(x, 0.655, z), (x + s * 0.03, 0, z + t * 0.03)], 0.018, 'oak')
    for z in (4.17, 4.69):
        box((7.25, 7.75), (0.605, 0.655), (z - 0.009, z + 0.009), 'oak')
    chair(6.93, 4.44, -90)
    chair(8.07, 4.44, 90)
    # Placemat, plate, cutlery.
    slab(rounded((7.58, 7.82), (4.28, 4.6), 0.02), (0.68, 0.683), 'oliveFabric', bevel=0.001)
    with at(x=7.7, y=0.683, z=4.44):
        lathe([(0, 0), (0.06, 0), (0.1, 0.014), (0.102, 0.017), (0.06, 0.006), (0, 0.006)], 'ceramic')
        for i, a in enumerate((20, 140, 260)):
            with at(x=0.025 * math.cos(math.radians(a)), y=0.006, z=0.025 * math.sin(math.radians(a))):
                lathe([(0, 0), (0.021, 0.002), (0.024, 0.008), (0.018, 0.015), (0, 0.017)], 'oak', seg=18)
    mug(7.3, 0.68, 4.6, 'olivePaint', 200, coffee=True)
    # Pendant lamp.
    with part('lamp_pendant', (7.5, 1.7, 4.43), kind='lamp', group='kitchen', label='Pendant lamp'):
        with at(x=7.5, y=1.62, z=4.43):
            tube([(0, 0.2, 0), (0, 1.08, 0)], 0.003, 'black', seg=6)
            lathe([(0.17, 0), (0.165, 0.05), (0.12, 0.13), (0.03, 0.19), (0.02, 0.21), (0, 0.21)], 'olivePaint')
            with tag(atlas='none'):
                lathe([(0.163, 0.004), (0.158, 0.05), (0.114, 0.124), (0, 0.18)], 'lampShade')
            cyl(0.045, 1.06, 1.08, 'olivePaint')
    light('kitchen', 7.5, 1.58, 4.43, 13, 0.1)


def tile_lining(x, z, holes):
    """Tiled walls inside a room box; holes are (side, from, to)."""
    t, top = 0.008, 2.7
    for side in ('x0', 'x1', 'z0', 'z1'):
        span = z if side[0] == 'x' else x
        cuts = [h for h in holes if h[0] == side]
        pieces = []
        start = span[0]
        for _, a, b in cuts:
            pieces += [((start, a), (0, top)), ((a, b), (2.1, top))]
            start = b
        pieces.append(((start, span[1]), (0, top)))
        for s, y in pieces:
            if side[0] == 'x':
                xx = x[0] if side == 'x0' else x[1] - t
                box((xx, xx + t), y, s, 'wallTile', bevel=0, name='tiles', grain='y')
            else:
                zz = z[0] if side == 'z0' else z[1] - t
                box(s, y, (zz, zz + t), 'wallTile', bevel=0, name='tiles', grain='y')


def toilet(z):
    """Toilet against a wall at local x = 0, facing +x."""
    with at(z=z):
        box((0.01, 0.17), (0.38, 0.76), (-0.18, 0.18), 'ceramic', bevel=0.02, seg=3)
        box((0.005, 0.175), (0.76, 0.785), (-0.185, 0.185), 'ceramic', bevel=0.01)
        with at(x=0.09, y=0.785):
            cyl(0.022, 0, 0.006, 'chrome')

        def oval(k, grow=0.0):
            a = k / 32 * 2 * math.pi
            r = 0.17 + grow
            return (0.4 + math.cos(a) * (r + 0.07 if math.cos(a) > 0 else r + 0.05), math.sin(a) * r)
        import bmesh
        from kit import finish
        bm = bmesh.new()
        rings = []
        for y, g in ((0, -0.055), (0.05, -0.06), (0.2, -0.05), (0.33, -0.006), (0.38, 0.004), (0.4, 0.004), (0.4, -0.04), (0.3, -0.06), (0.24, -0.11)):
            rings.append([bm.verts.new((oval(k, g)[0], y, oval(k, g)[1])) for k in range(32)])
        for a, b in zip(rings, rings[1:]):
            for k in range(32):
                bm.faces.new((a[k], b[k], b[(k + 1) % 32], a[(k + 1) % 32]))
        bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        finish(bm, 'ceramic', 'bowl', smooth=50)
        slab([oval(k, 0.008) for k in range(32)], (0.402, 0.425), 'ceramic', bevel=0.006)
        box((0.15, 0.24), (0, 0.4), (-0.1, 0.1), 'ceramic', bevel=0.02)


def vanity(x, z, mirror_name, facing):
    """Vanity along local x with its back at local z = 0, facing +z."""
    w = x[1] - x[0]
    with at(x=(x[0] + x[1]) / 2 if facing == '+z' else x[1], z=z, ry=0 if facing == '+z' else -90):
        d = 0.4
        box((-w / 2, w / 2), (0.42, 0.78), (0.005, d - 0.02), 'oak', grain='x')
        box((-w / 2 + 0.004, w / 2 - 0.004), (0.61, 0.775), (d - 0.02, d - 0.004), 'oak', grain='x')
        box((-w / 2 + 0.004, w / 2 - 0.004), (0.425, 0.6), (d - 0.02, d - 0.004), 'oak', grain='x')
        box((-w / 2 - 0.005, w / 2 + 0.005), (0.78, 0.8), (0.002, d), 'stone')
        with at(y=0.8, z=0.21):
            lathe([(0, 0), (0.1, 0), (0.155, 0.05), (0.17, 0.11), (0.164, 0.112), (0.148, 0.055), (0.09, 0.012), (0, 0.01)], 'ceramic', seg=40)
        tube([(0, 0.8, 0.03), (0, 1.0, 0.03), (0, 1.04, 0.06), (0, 1.04, 0.13), (0, 1.02, 0.145)], 0.01, 'chrome')
        box((-0.006, 0.006), (1.0, 1.012), (0.01, 0.03), 'chrome')
        with at(x=-w / 2 + 0.07, y=0.8, z=0.09):
            cyl(0.03, 0, 0.09, 'olivePaint')
            tube([(0.008, 0.085, 0), (0.014, 0.17, 0.005)], 0.004, 'terracotta', seg=6)
            tube([(-0.008, 0.085, 0), (-0.016, 0.175, -0.004)], 0.004, 'blue', seg=6)
        bottle(w / 2 - 0.06, 0.8, 0.09, 0.16, 0.027, 'terracotta', 'black')
        mw = min(w, 0.6)
        with tag(atlas='none'), part(mirror_name, (0, 1.45, 0.012), kind='mirror', w=mw, h=0.75):
            box((-mw / 2, mw / 2), (1.08, 1.83), (0.01, 0.012), 'mirror', bevel=0)
        with tag(atlas='none'), part(mirror_name + '_light', (0, 1.88, 0.03), kind='lamp', group='bath', label='Mirror light'):
            box((-mw / 2 + 0.03, mw / 2 - 0.03), (1.87, 1.895), (0.01, 0.055), 'lampShade', bevel=0.006)


def towel(x, z, ry, mat, width=0.4):
    with at(x=x, z=z, ry=ry):
        tube([(-width / 2 - 0.05, 1.3, 0.05), (width / 2 + 0.05, 1.3, 0.05)], 0.008, 'chrome')
        for s in (-1, 1):
            tube([(s * (width / 2 + 0.04), 1.3, 0), (s * (width / 2 + 0.04), 1.3, 0.05)], 0.006, 'chrome')
        sheet(lambda u, v: ((u - 0.5) * width, 1.312 - abs(v - 0.45) * 1.25, 0.05 + (0.014 if v < 0.45 else -0.014) + 0.004 * math.sin(u * 20) * abs(v - 0.45) * 2), 16, 24, mat, 'towel', 0.006)


def bathrooms():
    with tag(room='wcMaster', atlas='arch'):
        tile_lining((0, 1.75), (4.25, 7), [('z0', 0.5, 1.3)])
    with tag(room='wc', atlas='arch'):
        tile_lining((1.85, 3.75), (4.25, 7), [('x1', 5.0, 5.8)])
    with tag(room='wcMaster', atlas='props'):
        with at(x=0.008):
            toilet(5.6)
        # Vanity on the right wall, facing -x.
        vanity((1.142, 1.742), 4.65, 'mirror_master', '-x')
        light('bath', 1.55, 1.95, 4.65, 7, 0.05)
        bathtub()
        towel(0.01, 4.8, 90, 'whiteFabric')
        slab(rounded((0.75, 1.35), (5.5, 6.1), 0.06), (0, 0.016), 'rugOlive', bevel=0.004)
    with tag(room='wc', atlas='props'):
        with at(x=1.858):
            toilet(5.4)
        vanity((2.55, 3.2), 4.258, 'mirror_wc', '+z')
        light('bath', 2.87, 1.95, 4.4, 7, 0.05)
        washer()
        shower()
        litter_box()
        towel(3.74, 6.35, -90, 'terracottaFabric', 0.36)
        slab(rounded((2.95, 3.6), (5.45, 5.88), 0.06), (0, 0.016), 'rug', bevel=0.004)


def bathtub():
    import bmesh
    from kit import finish

    def ring(bm, inset, y, r):
        pts = rounded((0.03 + inset, 1.72 - inset), (6.27 + inset, 6.98 - inset), r, 6)
        return [bm.verts.new((px, y, pz)) for px, pz in pts]
    bm = bmesh.new()
    rings = [ring(bm, *a) for a in ((0.0, 0, 0.04), (0.0, 0.54, 0.04), (0.004, 0.555, 0.04), (0.012, 0.56, 0.05), (0.055, 0.56, 0.12),
                                    (0.068, 0.55, 0.14), (0.085, 0.35, 0.16), (0.12, 0.17, 0.18), (0.2, 0.12, 0.14))]
    for a, b in zip(rings, rings[1:]):
        for k in range(len(a)):
            j = (k + 1) % len(a)
            bm.faces.new((a[k], b[k], b[j], a[j]))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    finish(bm, 'ceramic', 'tub', smooth=50)
    with at(x=0.875, y=0.125, z=6.62):
        cyl(0.025, 0, 0.004, 'chrome')
    with tag(atlas='none'):
        box((0.03, 0.72), (0.56, 2.0), (6.276, 6.284), 'glass', bevel=0, name='pane')
    box((0.715, 0.73), (0.56, 2.0), (6.272, 6.288), 'chrome')
    # Wall mixer, hand shower and rain head.
    tube([(0.01, 0.8, 6.62), (0.14, 0.8, 6.62), (0.17, 0.77, 6.62)], 0.014, 'chrome')
    box((0.008, 0.05), (0.92, 0.97), (6.52, 6.72), 'chrome')
    tube([(0.03, 0.97, 6.62), (0.03, 2.05, 6.62), (0.08, 2.1, 6.62), (0.3, 2.1, 6.62)], 0.009, 'chrome')
    with at(x=0.3, y=2.075, z=6.62):
        cyl(0.1, 0, 0.014, 'chrome')
    # Bath tray with candle and book.
    box((0.95, 1.12), (0.562, 0.578), (6.25, 6.99), 'oak', grain='z')
    with at(x=1.03, y=0.578, z=6.45):
        cyl(0.035, 0, 0.06, 'terracotta')
        cyl(0.031, 0.06, 0.062, 'paper', bevel=0)
    with part('bath_book', (1.03, 0.59, 6.7), kind='story', id='bath', label='Paperback'):
        with at(x=1.03, y=0.578, z=6.72, ry=12):
            box((-0.055, 0.055), (0, 0.018), (-0.08, 0.08), 'olivePaint')
            box((-0.052, 0.056), (0.002, 0.016), (-0.078, 0.081), 'paper', bevel=0)
    for i, m in enumerate(('olivePaint', 'terracotta', 'ceramic')):
        bottle(1.66, 0.56, 6.42 + i * 0.09, 0.19 - i * 0.02, 0.028, m, 'black')


def washer():
    x, z = (1.862, 2.46), (4.262, 4.84)
    box(x, (0.01, 0.85), z, 'lacquer', bevel=0.012, seg=3)
    with at(x=2.16, y=0.44, z=4.84, rx=90):
        lathe([(0.0, 0.004), (0.15, 0.004), (0.165, 0.012), (0.2, 0.026), (0.215, 0.018), (0.215, 0)], 'chrome', seg=48)
        with tag(atlas='none'), part('washer_drum', (0, 0.02, 0), kind='washer', label='Washing machine'):
            for i, m in enumerate(('terracottaFabric', 'linen', 'denim', 'oliveFabric')):
                a = i * 1.7
                with at(x=math.cos(a) * 0.075, y=0.012, z=math.sin(a) * 0.075, ry=i * 40):
                    cushion((-0.07, 0.07), (-0.008, 0.012), (-0.05, 0.05), m, 0.6, cuts=4)
            lathe([(0, 0.006), (0.155, 0.006)], 'blackGlass', seg=40)
        with tag(atlas='none'):
            lathe([(0, 0.034), (0.1, 0.032), (0.165, 0.02)], 'glass', seg=40)
    box((1.9, 2.42), (0.74, 0.82), (4.838, 4.846), 'trim')
    box((2.1, 2.24), (0.76, 0.8), (4.845, 4.848), 'blackGlass', bevel=0)
    with at(x=2.34, y=0.78, z=4.845, rx=90):
        cyl(0.024, 0, 0.014, 'chrome')
    # Shelf above with detergents and folded towels.
    box((1.862, 2.46), (1.42, 1.445), (4.262, 4.5), 'oak', grain='x')
    bottle(1.95, 1.445, 4.37, 0.24, 0.045, 'olivePaint', 'paper', 'paper')
    bottle(2.07, 1.445, 4.37, 0.2, 0.04, 'blue', 'paper', 'paper')
    for i, m in enumerate(('whiteFabric', 'terracottaFabric', 'oliveFabric')):
        cushion((2.18, 2.42), (1.445 + i * 0.05, 1.495 + i * 0.05), (4.28, 4.48), m, 0.25, cuts=6)
    with at(x=2.1, y=0.85, z=4.55):
        lathe([(0, 0), (0.15, 0), (0.18, 0.2), (0.184, 0.21), (0.174, 0.2), (0.145, 0.01), (0, 0.01)], 'wicker')
        for i, m in enumerate(('linen', 'denim', 'terracottaFabric')):
            with at(y=0.13 + i * 0.03, ry=i * 50):
                cushion((-0.12, 0.12), (0, 0.07), (-0.1, 0.1), m, 0.7, cuts=6, wrinkle=0.02)


def shower():
    with tag(atlas='none'):
        box((1.862, 2.9), (0.03, 2.0), (6.006, 6.014), 'glass', bevel=0, name='pane')
    box((2.895, 2.91), (0.0, 2.0), (6.002, 6.018), 'chrome')
    box((1.86, 3.74), (0, 0.025), (5.98, 6.04), 'stone')
    tube([(1.875, 1.0, 6.5), (1.875, 2.1, 6.5), (1.92, 2.15, 6.5), (2.2, 2.15, 6.5)], 0.009, 'chrome')
    with at(x=2.2, y=2.125, z=6.5):
        cyl(0.11, 0, 0.014, 'chrome')
    box((1.862, 1.9), (1.0, 1.05), (6.4, 6.6), 'chrome')
    box((2.5, 2.62), (0.0, 0.003), (6.45, 6.57), 'steel')
    box((1.862, 1.98), (1.2, 1.215), (6.72, 6.99), 'stone')
    bottle(1.92, 1.215, 6.8, 0.2, 0.03, 'terracotta', 'black')
    bottle(1.92, 1.215, 6.9, 0.17, 0.028, 'olivePaint', 'black')


def litter_box():
    x, z = (3.28, 3.72), (4.28, 4.68)
    with part('litter_box', (3.5, 0.1, 4.5), kind='story', id='litter', label='Litter box'):
        slab(rounded(x, z, 0.06), (0, 0.015), 'olivePaint')
        for xx, zz in (((x[0], x[0] + 0.012), (z[0] + 0.03, z[1] - 0.03)), ((x[1] - 0.012, x[1]), (z[0] + 0.03, z[1] - 0.03)),
                       ((x[0] + 0.01, x[1] - 0.01), (z[0], z[0] + 0.012)), ((x[0] + 0.01, x[1] - 0.01), (z[1] - 0.012, z[1]))):
            box(xx, (0.0, 0.17 if zz[1] < z[1] or zz[0] < 4.6 else 0.11), zz, 'olivePaint', bevel=0.005)
        sheet(lambda u, v: (x[0] + 0.012 + u * 0.416, 0.055 + 0.012 * math.sin(u * 7) * math.cos(v * 6), z[0] + 0.012 + v * 0.376), 16, 16, 'sand', 'sand')
        tube([(3.42, 0.07, 4.42), (3.5, 0.13, 4.5), (3.6, 0.21, 4.58)], 0.008, 'terracotta')
