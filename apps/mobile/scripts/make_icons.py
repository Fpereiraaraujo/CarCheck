# Gera o ícone e a splash do app a partir do glifo car-sport do Ionicons (licença MIT).
# Uso: python3 apps/mobile/scripts/make_icons.py apps/mobile
import json, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
root = sys.argv[1]
nm = root + '/../../node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons'
glyphs = json.load(open(nm + '/glyphmaps/Ionicons.json'))
TTF = nm + '/Fonts/Ionicons.ttf'
START, END = (0x5B, 0x3D, 0xF5), (0x2A, 0x14, 0x9A)

def gradient(size):
    im = Image.new('RGB', (size, size))
    px = im.load()
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * (size - 1))
            px[x, y] = tuple(int(START[i] + (END[i] - START[i]) * t) for i in range(3))
    return im

def glyph_layer(size, name, scale, color, offset=(0, 0)):
    layer = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    font = ImageFont.truetype(TTF, int(size * scale))
    d = ImageDraw.Draw(layer)
    ch = chr(glyphs[name])
    box = d.textbbox((0, 0), ch, font=font)
    w, h = box[2] - box[0], box[3] - box[1]
    x = (size - w) / 2 - box[0] + offset[0] * size
    y = (size - h) / 2 - box[1] + offset[1] * size
    d.text((x, y), ch, font=font, fill=color)
    return layer

def mark(size, scale, color, badge=True):
    """Carro + selo de verificação: a marca do CarCheck."""
    layer = glyph_layer(size, 'car-sport', scale, color, (0, -0.02))
    if badge:
        b = int(size * scale * 0.42)
        cx, cy = int(size * (0.5 + scale * 0.36)), int(size * (0.5 + scale * 0.22))
        d = ImageDraw.Draw(layer)
        d.ellipse((cx - b // 2 - 8, cy - b // 2 - 8, cx + b // 2 + 8, cy + b // 2 + 8), fill=(0x3A, 0x1F, 0xB8, 255))
        chk = glyph_layer(size, 'checkmark-circle', scale * 0.42, (0x6E, 0xE7, 0xB7, 255),
                          ((cx - size / 2) / size, (cy - size / 2) / size))
        layer = Image.alpha_composite(layer, chk)
    return layer

def rounded(im, radius):
    m = Image.new('L', im.size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, im.size[0] - 1, im.size[1] - 1), radius, fill=255)
    out = im.convert('RGBA'); out.putalpha(m); return out

out = root + '/assets/images/'
# Ícone principal (1024): fundo em degradê + marca branca.
icon = gradient(1024).convert('RGBA')
glow = mark(1024, 0.56, (255, 255, 255, 110)).filter(ImageFilter.GaussianBlur(28))
icon = Image.alpha_composite(icon, glow)
icon = Image.alpha_composite(icon, mark(1024, 0.56, (255, 255, 255, 255)))
icon.convert('RGB').save(out + 'icon.png')
# Ícone adaptativo do Android: fundo e frente separados (a frente fica na zona segura de 66%).
gradient(512).save(out + 'android-icon-background.png')
mark(512, 0.50, (255, 255, 255, 255)).save(out + 'android-icon-foreground.png')
mono = glyph_layer(432, 'car-sport', 0.42, (255, 255, 255, 255))
mono.save(out + 'android-icon-monochrome.png')
# Splash: só a marca, sobre o fundo da splash (claro ou escuro).
splash = mark(456, 0.8, (0x6D, 0x4A, 0xFF, 255))
splash.save(out + 'splash-icon.png')
rounded(icon, 220).resize((256, 256)).save('/tmp/iconwork/preview.png')
print('ok')
