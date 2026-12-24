"""Capa do Reels da campanha 03: o carro com a lente, a pergunta inteira e a assinatura, dentro do recorte 3:4 da grade.
O quadro sai de `FILME=usado LENTE=33 node ferramentas/quadros.mjs <pasta> 1080 24 t=6.4`. Uso: python ferramentas/usado/capa.py <quadro.jpg> <capa.png>"""
import json, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).parent.parent.parent
im = Image.open(sys.argv[1]).convert("RGB")
W, H = im.size
k = W / 1080
fonte = lambda f, s: ImageFont.truetype(str(ROOT / f"public/fontes/{f}.ttf"), round(s * k))
mask = Image.new("L", im.size)
ImageDraw.Draw(mask).text((W / 2, 1462 * k), "E POR DENTRO?", font=fonte("CB", 164), fill=255, anchor="mm")
grad = Image.new("RGB", (2, 1)); grad.putpixel((0, 0), (0xFF, 0x52, 0x6B)); grad.putpixel((1, 0), (0xFF, 0x89, 0x59))
im.paste(grad.resize(im.size, Image.BILINEAR), (0, 0), mask)
ImageDraw.Draw(im).text((W / 2, 1602 * k), json.loads((ROOT / "src/theme/marca.json").read_text())["nome"].upper(), font=fonte("Michroma_400Regular", 44), fill="#f2f4ff", anchor="mm")
im.save(sys.argv[2])
