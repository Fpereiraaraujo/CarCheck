# Ilustração do carro do Início: glifo car-sport (Ionicons, MIT) com volume, para-brisa
# refletindo, faróis acesos com facho de luz, grade escura e sombra no chão.
# Uso: python3 scripts/hero_car.py apps/mobile   (gera assets/images/hero-car.png)
import json
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

root = sys.argv[1]
nm = root + '/../../node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons'
glyphs = json.load(open(nm + '/glyphmaps/Ionicons.json'))
W, H = 900, 600
font = ImageFont.truetype(nm + '/Fonts/Ionicons.ttf', 520)

mask = Image.new('L', (W, H), 0)
d = ImageDraw.Draw(mask)
ch = chr(glyphs['car-sport'])
box = d.textbbox((0, 0), ch, font=font)
x = (W - (box[2] - box[0])) / 2 - box[0]
y = (H - (box[3] - box[1])) / 2 - box[1] - 70
d.text((x, y), ch, font=font, fill=255)
bb = mask.getbbox()

# Furos do glifo (para-brisa, faróis, grade): o que não é carro nem fundo externo.
outside = mask.copy()
ImageDraw.floodfill(outside, (0, 0), 128)
o = np.array(outside)
holes = (o == 0).astype(np.uint8)


def components(arr):
    """Rótulos 4-conectados simples (sem scipy)."""
    lab = np.zeros(arr.shape, np.int32)
    n = 0
    hh, ww = arr.shape
    for yy in range(hh):
        for xx in range(ww):
            if arr[yy, xx] and not lab[yy, xx]:
                n += 1
                stack = [(yy, xx)]
                lab[yy, xx] = n
                while stack:
                    cy, cx = stack.pop()
                    for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
                        if 0 <= ny < hh and 0 <= nx < ww and arr[ny, nx] and not lab[ny, nx]:
                            lab[ny, nx] = n
                            stack.append((ny, nx))
    return lab, n


lab, n = components(holes)
parts = []
for i in range(1, n + 1):
    ys, xs = np.nonzero(lab == i)
    if len(xs) < 200:
        continue
    parts.append({'id': i, 'cx': xs.mean(), 'cy': ys.mean(), 'area': len(xs),
                  'box': (xs.min(), ys.min(), xs.max(), ys.max())})
parts.sort(key=lambda p: p['cy'])
windshield = parts[0]
grille = parts[-1]
lights = [p for p in parts[1:-1]]


def region(p):
    return Image.fromarray(((lab == p['id']) * 255).astype(np.uint8))


def vgrad(stops):
    g = np.zeros((H, W, 4), np.float32)
    ts = np.linspace(0, 1, H)
    for c in range(4):
        g[:, :, c] = np.interp(ts, [s[0] for s in stops], [s[1][c] for s in stops])[:, None]
    return Image.fromarray(g.astype(np.uint8), 'RGBA')


top, bottom = bb[1], bb[3]
f = lambda yy: (yy - top) / (bottom - top)
# Carroceria: lilás claro em cima, branco na linha dos faróis, lilás mais fundo embaixo.
body_grad = vgrad([(0, (236, 231, 255, 255)), (f(top + 0.15 * (bottom - top)) * 1, (246, 243, 255, 255)),
                   (f(top + 0.5 * (bottom - top)), (255, 255, 255, 255)),
                   (f(bottom), (170, 152, 246, 255)), (1, (170, 152, 246, 255))])
# Sombra lateral: escurece as bordas esquerda e direita para dar volume.
xs = np.linspace(-1, 1, W)
side = np.clip((np.abs(xs) - 0.25) / 0.45, 0, 1) ** 1.6
shade = np.zeros((H, W, 4), np.uint8)
shade[:, :, 0], shade[:, :, 1], shade[:, :, 2] = 60, 36, 160
shade[:, :, 3] = (side * 95)[None, :].astype(np.uint8)
body = Image.new('RGBA', (W, H), (0, 0, 0, 0))
body.paste(body_grad, (0, 0), mask)
body = Image.alpha_composite(body, Image.composite(Image.fromarray(shade, 'RGBA'),
                                                   Image.new('RGBA', (W, H), (0, 0, 0, 0)), mask))

out = Image.new('RGBA', (W, H), (0, 0, 0, 0))
# Facho dos faróis no chão e sombra.
beam = Image.new('RGBA', (W, H), (0, 0, 0, 0))
bd = ImageDraw.Draw(beam)
for p in lights:
    cx = p['cx']
    side = np.sign(cx - W / 2)
    bd.polygon([(cx - 40, p['cy']), (cx + 40, p['cy']), (cx + side * 70 + 70, bottom + 60),
                (cx + side * 70 - 90, bottom + 60)], fill=(255, 240, 200, 95))
out = Image.alpha_composite(out, beam.filter(ImageFilter.GaussianBlur(22)))
shadow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
ImageDraw.Draw(shadow).ellipse((bb[0] + 20, bottom - 26, bb[2] - 20, bottom + 30), fill=(12, 6, 40, 170))
out = Image.alpha_composite(out, shadow.filter(ImageFilter.GaussianBlur(16)))
glow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
glow.paste((190, 170, 255, 130), (0, 0), mask.filter(ImageFilter.GaussianBlur(30)))
out = Image.alpha_composite(out, glow)
out = Image.alpha_composite(out, body)

# Para-brisa: vidro escuro com reflexo diagonal.
ws = region(windshield)
glass = vgrad([(0, (58, 40, 150, 255)), (f(windshield['box'][3]), (24, 16, 80, 255)), (1, (24, 16, 80, 255))])
layer = Image.new('RGBA', (W, H), (0, 0, 0, 0))
layer.paste(glass, (0, 0), ws)
streak = Image.new('L', (W, H), 0)
x0, y0, x1, y1 = windshield['box']
ImageDraw.Draw(streak).polygon([(x0 + 0.55 * (x1 - x0), y0), (x0 + 0.72 * (x1 - x0), y0),
                                (x0 + 0.52 * (x1 - x0), y1), (x0 + 0.35 * (x1 - x0), y1)], fill=110)
streak = Image.fromarray(np.minimum(np.array(streak), np.array(ws)))
layer.paste((255, 255, 255, 255), (0, 0), streak.filter(ImageFilter.GaussianBlur(3)))
out = Image.alpha_composite(out, layer)

# Grade: escura com frisos.
gr = region(grille)
layer = Image.new('RGBA', (W, H), (0, 0, 0, 0))
layer.paste((30, 20, 90, 255), (0, 0), gr)
gx0, gy0, gx1, gy1 = grille['box']
lines = Image.new('L', (W, H), 0)
for k in range(1, 4):
    yy = gy0 + k * (gy1 - gy0) / 4
    ImageDraw.Draw(lines).line([(gx0, yy), (gx1, yy)], fill=120, width=3)
lines = Image.fromarray(np.minimum(np.array(lines), np.array(gr)))
layer.paste((120, 100, 220, 255), (0, 0), lines)
out = Image.alpha_composite(out, layer)

# Faróis acesos: miolo branco-quente e halo.
for p in lights:
    r = region(p)
    halo = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    halo.paste((255, 232, 170, 235), (0, 0), r.filter(ImageFilter.MaxFilter(15)).filter(ImageFilter.GaussianBlur(16)))
    out = Image.alpha_composite(out, halo)
    lamp = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    lamp.paste((255, 250, 232, 255), (0, 0), r)
    out = Image.alpha_composite(out, lamp)

out = out.crop(out.getbbox())
out.save(root + '/assets/images/hero-car.png', optimize=True)
prev = Image.new('RGBA', (out.width + 80, out.height + 80), (74, 45, 224, 255))
prev.alpha_composite(out, (40, 40))
prev.resize((prev.width // 2, prev.height // 2)).save('/tmp/iconwork/hero_prev.png')
print(out.size, len(parts), [round(p['cx']) for p in lights])
