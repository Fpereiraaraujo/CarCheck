# Ilustração do carro do Início: glifo car-sport (Ionicons, MIT) com degradê, brilho e sombra.
import json, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
root = sys.argv[1]
nm = root + '/../../node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons'
glyphs = json.load(open(nm + '/glyphmaps/Ionicons.json'))
W, H = 720, 440
font = ImageFont.truetype(nm + '/Fonts/Ionicons.ttf', 520)
mask = Image.new('L', (W, H), 0)
d = ImageDraw.Draw(mask)
ch = chr(glyphs['car-sport'])
box = d.textbbox((0, 0), ch, font=font)
x = (W - (box[2] - box[0])) / 2 - box[0]
y = (H - (box[3] - box[1])) / 2 - box[1] - 20
d.text((x, y), ch, font=font, fill=255)
# Degradê vertical: lilás claro em cima, branco no meio, lilás embaixo.
grad = Image.new('RGBA', (W, H))
top, mid, bot = (233, 226, 255), (255, 255, 255), (196, 182, 255)
for yy in range(H):
    t = yy / (H - 1)
    a, b, u = (top, mid, t / 0.45) if t < 0.45 else (mid, bot, (t - 0.45) / 0.55)
    c = tuple(int(a[i] + (b[i] - a[i]) * u) for i in range(3))
    ImageDraw.Draw(grad).line([(0, yy), (W, yy)], fill=c + (255,))
car = Image.new('RGBA', (W, H), (0, 0, 0, 0))
car.paste(grad, (0, 0), mask)
# Sombra no chão e brilho atrás.
out = Image.new('RGBA', (W, H), (0, 0, 0, 0))
shadow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
bb = mask.getbbox()
ImageDraw.Draw(shadow).ellipse((bb[0] + 30, bb[3] - 22, bb[2] - 30, bb[3] + 26), fill=(20, 8, 60, 150))
out = Image.alpha_composite(out, shadow.filter(ImageFilter.GaussianBlur(14)))
glow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
glow.paste((190, 170, 255, 150), (0, 0), mask.filter(ImageFilter.GaussianBlur(26)))
out = Image.alpha_composite(out, glow)
out = Image.alpha_composite(out, car)
out = out.crop(out.getbbox())
out.save(root + '/assets/images/hero-car.png', optimize=True)
prev = Image.new('RGBA', (out.width + 80, out.height + 80), (74, 45, 224, 255))
prev.alpha_composite(out, (40, 40)); prev.resize((prev.width // 2, prev.height // 2)).save('/tmp/iconwork/hero_prev.png')
print(out.size)
