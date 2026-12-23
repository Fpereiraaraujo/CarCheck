"""Brilho leve em volta das luzes e saída em JPEG. Uso: brilho.py <pngs> <jpgs> [largura]"""
import sys
from pathlib import Path
from PIL import Image, ImageChops, ImageFilter

src, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
for f in sorted(src.glob("*.png")):
    im = Image.open(f).convert("RGB")
    if len(sys.argv) > 3:
        w = int(sys.argv[3])
        im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    dash = f.stem in ("painel", "c1")
    small = im.resize((im.width // 4, im.height // 4))
    hot = small.point(lambda v: max(0, v - (120 if dash else 170)) * (2 if dash else 3))
    near = hot.filter(ImageFilter.GaussianBlur(4)).point(lambda v: v * 0.45)
    far = hot.filter(ImageFilter.GaussianBlur(22 if dash else 14)).point(lambda v: v * (0.9 if dash else 0.3))
    glow = ImageChops.add(near, far).resize(im.size, Image.BICUBIC)
    ImageChops.screen(im, glow).save(out / f"{f.stem}.jpg", quality=93)
