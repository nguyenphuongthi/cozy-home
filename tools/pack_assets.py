"""Turns downloaded CC0 textures and baked light maps into web-sized files.

Usage: python tools/pack_assets.py <textures|lightmaps> <source_dir> <public_dir>
"""
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

mode, src, public = sys.argv[1:4]
RANGE = 8.0  # must match LIGHT_RANGE in src/lighting.js


def save(img, name, quality=86):
    path = os.path.join(public, name)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, quality=quality, method=6)
    print(name, os.path.getsize(path) // 1024, 'KB')


def load(name, size=1024):
    return Image.open(os.path.join(src, name + '.jpg')).convert('RGB').resize((size, size), Image.LANCZOS)


def toned(img, mean, contrast=1.0):
    """Shifts the average color while keeping the grain."""
    a = np.asarray(img, np.float32) / 255
    target = np.array([int(mean[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
    a = target + (a - a.mean((0, 1))) * contrast
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))


def terrazzo(size, chips, scale, seed, base, grout=0):
    rnd = np.random.default_rng(seed)
    big = size * 2
    img = Image.new('RGB', (big, big), base)
    draw = ImageDraw.Draw(img)
    palette = ['#b9ae9c', '#efe9dd', '#a79f92', '#d3b497', '#9da085', '#c9c3b7', '#8f8a80']
    for _ in range(chips):
        cx, cy = rnd.uniform(0, big, 2)
        r = scale * rnd.uniform(0.3, 1) ** 1.6 * 2
        n = rnd.integers(5, 8)
        angles = np.sort(rnd.uniform(0, 2 * np.pi, n))
        radii = r * rnd.uniform(0.6, 1, n)
        color = palette[rnd.integers(len(palette))]
        for ox in (-big, 0, big):
            for oy in (-big, 0, big):
                if -r < cx + ox < big + r and -r < cy + oy < big + r:
                    draw.polygon([(cx + ox + np.cos(a) * q, cy + oy + np.sin(a) * q) for a, q in zip(angles, radii)], fill=color)
    if grout:
        for k in range(0, 2):
            p = k * big // 2
            draw.rectangle((p - grout, 0, p + grout, big), fill='#a8a498')
            draw.rectangle((0, p - grout, big, p + grout), fill='#a8a498')
        draw.rectangle((big - grout, 0, big, big), fill='#a8a498')
        draw.rectangle((0, big - grout, big, big), fill='#a8a498')
    return img.resize((size, size), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.4))


def textures():
    save(toned(load('laminate_floor_02_diff'), '#c6a681', 1.0), 'textures/laminate_floor_02.webp')
    save(load('laminate_floor_02_nor'), 'textures/laminate_floor_02_nor.webp', 90)
    save(toned(load('oak_veneer_02_diff'), '#cfae88', 1.25), 'textures/oak_veneer_02.webp')
    linen = np.asarray(load('rough_linen_diff', 512).convert('L'), np.float32)
    linen = np.clip(0.9 + (linen - linen.mean()) / 255 * 1.4, 0, 1)
    save(Image.fromarray((linen * 255).astype(np.uint8)).convert('RGB'), 'textures/linen_gray.webp')
    for name in ('rough_linen', 'wool_boucle', 'knitted_fleece', 'white_stucco'):
        save(load(name + '_nor', 512), f'textures/{name}_nor.webp', 90)
    save(toned(load('long_white_tiles_diff'), '#e4dfd3', 0.8), 'textures/wall_tile.webp')
    save(load('long_white_tiles_nor'), 'textures/wall_tile_nor.webp', 90)
    save(terrazzo(1024, 2600, 11, 3, '#d9d5ca', 3), 'textures/terrazzo.webp')
    save(terrazzo(512, 1500, 4, 5, '#e7e2d7'), 'textures/terrazzo_fine.webp')
    plant = os.path.join(src, 'plant', 'textures')
    for part, name in (('leaves', 'plant_leaves'), ('pot', 'plant_pot')):
        img = Image.open(os.path.join(plant, f'potted_plant_02_{part}_diff_1k.jpg')).convert('RGB').resize((512, 512), Image.LANCZOS)
        save(img, f'textures/{name}.webp')
    skies()


def read_hdr(path):
    """Minimal Radiance RGBE reader (new-style run-length encoding)."""
    with open(path, 'rb') as fh:
        data = fh.read()
    pos = data.index(b'\n\n') + 2
    end = data.index(b'\n', pos)
    parts = data[pos:end].split()
    h, w = int(parts[1]), int(parts[3])
    pos = end + 1
    out = np.empty((h, w, 4), np.uint8)
    for y in range(h):
        assert data[pos] == 2 and data[pos + 1] == 2
        pos += 4
        for c in range(4):
            x = 0
            while x < w:
                n = data[pos]
                pos += 1
                if n > 128:
                    out[y, x:x + n - 128, c] = data[pos]
                    pos += 1
                    x += n - 128
                else:
                    out[y, x:x + n, c] = np.frombuffer(data, np.uint8, n, pos)
                    pos += n
                    x += n
    rgb = out[..., :3].astype(np.float32)
    return rgb * np.ldexp(1.0, out[..., 3].astype(int) - 136)[..., None].astype(np.float32)


def skies():
    """Display-ready upper hemisphere, plus a slice below the horizon."""
    for name, src_name, exposure in (('day', 'qwantani_afternoon_puresky', 0.9), ('sunset', 'qwantani_sunset_puresky', 0.9),
                                     ('night', 'qwantani_night_puresky', 1.0), ('rain', 'kloofendal_overcast_puresky', 0.7)):
        a = read_hdr(os.path.join(src, src_name + '_4k.hdr'))
        h, w = a.shape[:2]
        top = a[: h // 2]
        lum = top.mean(2)
        y, x = np.unravel_index(np.argmax(lum), lum.shape)
        level = float(np.percentile(lum, 60))
        v = top / level * 0.42 * exposure
        v = v * (1 + v / 9) / (1 + v)
        img = Image.fromarray((np.clip(v, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8))
        size = (2048, 512) if name == 'rain' else (4096, 1024)
        save(img.resize(size, Image.LANCZOS), f'sky/{name}.webp', 84)
        print(f'  brightest point of {name}: u={x / w:.4f} v={y / h:.4f}')


def shrink(a, k):
    n = a.shape[0] // k
    return a.reshape(n, k, n, k, -1).mean((1, 3)) if k > 1 else a


def blur(a):
    p = np.pad(a, ((2, 2), (2, 2), (0, 0)), 'edge')
    w = np.array([1, 4, 6, 4, 1], np.float32) / 16
    p = sum(w[i] * p[i:p.shape[0] - 4 + i] for i in range(5))
    return sum(w[i] * p[:, i:p.shape[1] - 4 + i] for i in range(5))


def lightmaps():
    """Brightness goes into gray images (three stacked per file), color into a small lossless map.

    Color compression would blur the hues, and the lamp maps hold a different lamp in every channel.
    """
    for atlas in ('arch', 'props'):
        maps = {n: np.load(os.path.join(src, f'{n}_{atlas}.npy')).astype(np.float32) for n in ('day', 'sunset', 'ambient', 'lampsA', 'lampsB')}
        sky = [maps[n] for n in ('day', 'sunset', 'ambient')]
        hues = []
        for m in sky:
            c = blur(blur(shrink(m, 4))) + 1e-5
            c /= c.sum(2, keepdims=True)
            hues += [c[..., 0], c[..., 2]]
        stacks = {'sky': np.stack([m.mean(2) for m in sky], 2), 'lampsA': maps['lampsA'], 'lampsB': maps['lampsB']}
        for level, k in (('high', 1), ('low', 2)):
            for name, m in stacks.items():
                v = np.cbrt(np.clip(shrink(m, k) / RANGE, 0, 1))
                tall = np.concatenate([v[..., i] for i in range(3)])
                save(Image.fromarray((tall * 255 + 0.5).astype(np.uint8)).convert('RGB'), f'light/{name}_{atlas}_{level}.webp', 93)
        tall = np.concatenate([np.stack(hues[:3], 2), np.stack(hues[3:], 2)])
        path = os.path.join(public, 'light', f'hue_{atlas}.webp')
        Image.fromarray((np.clip(tall, 0, 1) * 255 + 0.5).astype(np.uint8)).save(path, lossless=True, quality=80, method=6)
        print('hue', atlas, os.path.getsize(path) // 1024, 'KB')


textures() if mode == 'textures' else lightmaps()
