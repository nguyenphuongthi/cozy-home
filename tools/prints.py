"""Draws book spines and product labels into one texture.

Usage: python tools/prints.py   (writes public/textures/prints.webp and tools/blender/prints.json)
"""
import json
import os

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS = 'C:/Windows/Fonts/'
SIZE = 2048
FACES = {'sans': 'arialbd.ttf', 'thin': 'arial.ttf', 'serif': 'georgiab.ttf', 'book': 'georgia.ttf', 'narrow': 'ARIALNB.TTF', 'heavy': 'impact.ttf', 'italic': 'georgiai.ttf', 'round': 'bahnschrift.ttf', 'script': 'segoeuiz.ttf'}

# title, author, background, text color, font
BOOKS = [
    ('Clean Code', 'Robert C. Martin', '#20242c', '#f2f2f2', 'sans'), ('The Pragmatic Programmer', 'Hunt · Thomas', '#f4f1ea', '#b03a2e', 'serif'),
    ('Design Patterns', 'Gamma et al.', '#e9eef2', '#1f3f66', 'sans'), ('Refactoring', 'Martin Fowler', '#7a2230', '#f6efe4', 'serif'),
    ("Don't Make Me Think", 'Steve Krug', '#f2c230', '#1d1d1d', 'sans'), ('The Design of Everyday Things', 'Don Norman', '#f3d24b', '#a32020', 'narrow'),
    ('Code Complete', 'Steve McConnell', '#1f5c8a', '#ffffff', 'sans'), ('Introduction to Algorithms', 'Cormen et al.', '#eeeae2', '#2a2a2a', 'sans'),
    ('Eloquent JavaScript', 'Marijn Haverbeke', '#f0d74c', '#222222', 'round'), ('Deep Work', 'Cal Newport', '#f5f3ee', '#1c1c1c', 'sans'),
    ('Atomic Habits', 'James Clear', '#efe9dc', '#a9812f', 'serif'), ('Thinking, Fast and Slow', 'Daniel Kahneman', '#fbfaf6', '#1c1c1c', 'sans'),
    ('Sapiens', 'Yuval Noah Harari', '#f6f4ef', '#8f2a21', 'serif'), ('The Little Prince', 'Antoine de Saint-Exupéry', '#274b73', '#f5dc7a', 'italic'),
    ('Pride and Prejudice', 'Jane Austen', '#8fa58d', '#fbf7ec', 'italic'), ('1984', 'George Orwell', '#b5281f', '#f7f1e5', 'heavy'),
    ('The Great Gatsby', 'F. Scott Fitzgerald', '#16294a', '#e4c36a', 'serif'), ('The Alchemist', 'Paulo Coelho', '#d98a35', '#fff6e2', 'serif'),
    ('The Hobbit', 'J. R. R. Tolkien', '#2f5a3b', '#eadfae', 'serif'), ('Dune', 'Frank Herbert', '#c4682c', '#fbe9c9', 'thin'),
    ('Project Hail Mary', 'Andy Weir', '#161616', '#f0c93c', 'narrow'), ('The Martian', 'Andy Weir', '#c65a34', '#ffffff', 'narrow'),
    ('Steve Jobs', 'Walter Isaacson', '#f8f8f6', '#1a1a1a', 'thin'), ('Zero to One', 'Peter Thiel', '#e8eef5', '#1f56a0', 'sans'),
    ('The Lean Startup', 'Eric Ries', '#2b7fb8', '#ffffff', 'sans'), ('Quiet', 'Susan Cain', '#e9e4da', '#6b6b6b', 'serif'),
    ('Becoming', 'Michelle Obama', '#9fc4d6', '#ffffff', 'thin'), ('Educated', 'Tara Westover', '#e3d6c4', '#a5322b', 'serif'),
    ('Matilda', 'Roald Dahl', '#f4cf57', '#2857a4', 'heavy'), ('Salt Fat Acid Heat', 'Samin Nosrat', '#f7f2e6', '#d2572c', 'round'),
    ('Jane Eyre', 'Charlotte Brontë', '#54304a', '#efe0cf', 'italic'), ('Sherlock Holmes', 'Arthur Conan Doyle', '#3a2c25', '#dcb96f', 'serif'),
    ('Cat Sense', 'John Bradshaw', '#eef0ea', '#3e5a46', 'serif'), ('Total Cat Mojo', 'Jackson Galaxy', '#5c3a86', '#ffffff', 'round'),
    ('Vietnam', 'Lonely Planet', '#2a5fa8', '#ffffff', 'sans'), ('Hooked', 'Nir Eyal', '#f5d63c', '#222222', 'heavy'),
]

# name: (width, height, background, lines of (text, font, size, color, y as a share of the height))
LABELS = {
    'tresemme': (512, 384, '#141414', [('TRESemmé', 'sans', 74, '#ffffff', .24), ('KERATIN SMOOTH', 'thin', 40, '#e7c98f', .48), ('SHAMPOO', 'thin', 34, '#ffffff', .64), ('640 mL', 'thin', 24, '#b9b9b9', .86)]),
    'larocheposay': (512, 384, '#ffffff', [('LA ROCHE-POSAY', 'sans', 48, '#1b4f9c', .16), ('LABORATOIRE DERMATOLOGIQUE', 'thin', 20, '#1b4f9c', .28), ('EFFACLAR', 'sans', 58, '#1b8fcf', .5), ('Purifying Foaming Gel', 'thin', 32, '#444444', .67), ('400 mL', 'thin', 24, '#777777', .87)]),
    'cerave': (512, 384, '#ffffff', [('CeraVe', 'sans', 88, '#0f4f8f', .24), ('Hydrating Cleanser', 'thin', 38, '#0f4f8f', .5), ('with 3 essential ceramides', 'thin', 24, '#5f87ad', .65), ('473 mL', 'thin', 24, '#777777', .87)]),
    'dove': (512, 384, '#ffffff', [('Dove', 'script', 112, '#15356b', .26), ('Deeply Nourishing', 'thin', 40, '#b08d3c', .54), ('BODY WASH', 'thin', 32, '#15356b', .7), ('500 mL', 'thin', 24, '#777777', .88)]),
    'nivea': (512, 384, '#0a2f87', [('NIVEA', 'sans', 104, '#ffffff', .3), ('Body Lotion', 'thin', 42, '#ffffff', .58), ('48h moisture', 'thin', 28, '#bcd0ff', .74)]),
    'listerine': (512, 384, '#1f9fb0', [('LISTERINE', 'sans', 78, '#ffffff', .28), ('COOL MINT', 'sans', 44, '#d5fbff', .52), ('Antiseptic Mouthwash', 'thin', 30, '#ffffff', .7)]),
    'colgate': (512, 128, '#d3222a', [('Colgate', 'sans', 86, '#ffffff', .5)]),
    'omo': (512, 384, '#1746a2', [('OMO', 'heavy', 170, '#ffffff', .36), ('MATIC', 'sans', 48, '#ffd23c', .7), ('Liquid Detergent', 'thin', 30, '#ffffff', .86)]),
    'comfort': (512, 384, '#8fc6ea', [('Comfort', 'script', 96, '#ffffff', .3), ('Fabric Softener', 'thin', 40, '#15497d', .58), ('Morning Fresh', 'thin', 32, '#15497d', .74)]),
    'sunlight': (512, 384, '#f6d821', [('Sunlight', 'script', 100, '#0b7a3b', .32), ('Lemon', 'sans', 46, '#0b7a3b', .6), ('Dishwashing Liquid', 'thin', 32, '#0b7a3b', .78)]),
    'coke': (512, 384, '#d5121b', [('Coca-Cola', 'script', 104, '#ffffff', .42), ('ORIGINAL TASTE', 'thin', 32, '#ffffff', .72)]),
    'pepsi': (512, 384, '#0a4da2', [('PEPSI', 'round', 120, '#ffffff', .44), ('330 mL', 'thin', 28, '#ffffff', .8)]),
    'sprite': (512, 384, '#0f9a48', [('Sprite', 'script', 124, '#ffffff', .4), ('LEMON-LIME', 'sans', 38, '#f7ec4d', .72)]),
    'fanta': (512, 384, '#f07d14', [('Fanta', 'heavy', 140, '#ffffff', .38), ('ORANGE', 'sans', 44, '#0c3f7d', .74)]),
    'evian': (512, 192, '#f7f7fa', [('evian', 'italic', 110, '#d8294f', .42), ('natural spring water', 'thin', 28, '#3568a8', .82)]),
    'milk': (256, 384, '#ffffff', [('Vinamilk', 'script', 52, '#0a4ea2', .2), ('FRESH MILK', 'sans', 34, '#0a4ea2', .46), ('100%', 'heavy', 64, '#3aa0dd', .66), ('1 L', 'thin', 28, '#0a4ea2', .88)]),
    'yogurt': (512, 192, '#ffffff', [('Vinamilk', 'script', 66, '#0a4ea2', .3), ('Yogurt · Strawberry', 'thin', 38, '#d8456b', .72)]),
    'ketchup': (512, 384, '#f7f3ea', [('HEINZ', 'serif', 92, '#1f3b2a', .28), ('TOMATO KETCHUP', 'sans', 46, '#b3261e', .58), ('EST. 1869', 'thin', 28, '#1f3b2a', .8)]),
    'mustard': (512, 384, '#f3c81c', [('MAILLE', 'serif', 92, '#1d1d1d', .32), ('Dijon Mustard', 'italic', 50, '#1d1d1d', .64)]),
    'mayo': (512, 384, '#ffffff', [("Hellmann's", 'serif', 74, '#1c4f9c', .32), ('REAL', 'sans', 40, '#c9a227', .56), ('Mayonnaise', 'italic', 52, '#1c4f9c', .75)]),
    'chili': (512, 384, '#1f7a34', [('SRIRACHA', 'heavy', 96, '#ffffff', .36), ('Hot Chili Sauce', 'thin', 42, '#ffffff', .68)]),
    'nescafe': (512, 384, '#2b1a12', [('NESCAFÉ', 'sans', 88, '#ffffff', .34), ('GOLD', 'serif', 64, '#d8b25a', .64)]),
    'lipton': (512, 384, '#f7d417', [('Lipton', 'script', 116, '#c41f26', .36), ('Yellow Label Tea', 'thin', 40, '#1d1d1d', .7)]),
    'oats': (512, 384, '#f4ead6', [('QUAKER', 'serif', 86, '#1c4f9c', .34), ('Rolled Oats', 'italic', 50, '#8c2b22', .64)]),
    'pasta': (512, 384, '#12407f', [('Barilla', 'script', 108, '#ffffff', .36), ('Spaghetti n.5', 'thin', 44, '#ffffff', .7)]),
    'catfood': (384, 512, '#7a2a86', [('whiskas', 'round', 84, '#ffffff', .2), ('ADULT 1+', 'sans', 44, '#ffd23c', .42), ('with tuna', 'italic', 48, '#ffffff', .6), ('1.2 kg', 'thin', 40, '#ffffff', .88)]),
    'butter': (384, 128, '#e9e7e2', [('Président', 'script', 64, '#b3261e', .5)]),
    'cheese': (384, 128, '#e33b30', [('La Vache Qui Rit', 'script', 44, '#ffffff', .5)]),
}
COVERS = {
    'novel': ('The Midnight Library', 'Matt Haig', '#1f3158', '#f4e7bd', 'serif'), 'bath': ('Murder on the Orient Express', 'Agatha Christie', '#8c2b2b', '#f6e7c8', 'serif'),
    'travel': ('Vietnam', 'Lonely Planet', '#2a5fa8', '#ffffff', 'sans'), 'design': ('Interior Style', 'Modern Homes', '#efece6', '#2a2a2a', 'thin'),
}

img = Image.new('RGB', (SIZE, SIZE), '#e8e6e1')
draw = ImageDraw.Draw(img)
cells = {}


def font(name, size):
    return ImageFont.truetype(FONTS + FACES[name], size)


def fit(text, face, size, width):
    while size > 10 and font(face, size).getlength(text) > width:
        size -= 2
    return font(face, size)


def add(name, x, y, w, h):
    cells[name] = [round(x / SIZE, 5), round(y / SIZE, 5), round((x + w) / SIZE, 5), round((y + h) / SIZE, 5)]


# Spines: drawn sideways, then turned so the title reads from top to bottom.
W, H = 104, 512
for i, (title, author, back, ink, face) in enumerate(BOOKS):
    strip = Image.new('RGB', (H, W), back)
    d = ImageDraw.Draw(strip)
    d.rectangle((14, 0, 18, W), fill=ink)
    d.rectangle((H - 18, 0, H - 14, W), fill=ink)
    d.text((32, W / 2), title, font=fit(title, face, 60, 318), fill=ink, anchor='lm')
    d.text((H - 28, W / 2), author, font=fit(author, 'thin', 26, 118), fill=ink, anchor='rm')
    x, y = (i % 19) * (W + 3), (i // 19) * (H + 4)
    img.paste(strip.rotate(-90, expand=True), (x, y))
    add(f'book{i}', x + 1, y + 1, W - 2, H - 2)

# Shelf packing for labels and covers.
x = 0
y = 2 * (H + 4)
row = 0
todo = [(n, w // 2 * 1, h // 2 * 1, back, lines) for n, (w, h, back, lines) in LABELS.items()]
for name, w, h, back, lines in sorted(todo, key=lambda t: -t[2]):
    if x + w > SIZE:
        x, y, row = 0, y + row + 4, 0
    big = Image.new('RGB', (w * 2, h * 2), back)
    d = ImageDraw.Draw(big)
    for text, face, size, color, at in lines:
        d.text((w, h * 2 * at), text, font=fit(text, face, size, w * 1.86), fill=color, anchor='mm')
    img.paste(big.resize((w, h), Image.LANCZOS), (x, y))
    add(name, x + 1, y + 1, w - 2, h - 2)
    x, row = x + w + 4, max(row, h)
x, y = 0, y + row + 4
for name, (title, author, back, ink, face) in COVERS.items():
    w, h = 176, 256
    cover = Image.new('RGB', (w, h), back)
    d = ImageDraw.Draw(cover)
    d.rectangle((9, 9, w - 10, h - 10), outline=ink, width=2)
    words = title.split()
    for k, word in enumerate(words):
        d.text((w / 2, h * 0.2 + k * 31), word, font=fit(word, face, 31, w - 34), fill=ink, anchor='mm')
    d.text((w / 2, h * 0.88), author, font=fit(author, 'thin', 18, w - 34), fill=ink, anchor='mm')
    img.paste(cover, (x, y))
    add('cover_' + name, x + 1, y + 1, w - 2, h - 2)
    x += w + 4
assert y + 256 < SIZE, y
img.save(os.path.join(ROOT, 'public', 'textures', 'prints.webp'), quality=88, method=6)
with open(os.path.join(ROOT, 'tools', 'blender', 'prints.json'), 'w', newline='\n') as fh:
    json.dump({'cells': cells, 'books': [b[2] for b in BOOKS]}, fh, separators=(',', ':'))
print(len(cells), 'prints', os.path.getsize(os.path.join(ROOT, 'public', 'textures', 'prints.webp')) // 1024, 'KB')
