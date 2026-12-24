"""Capa do Reels: o quadro "MAS VOCÊ CONHECE ELE DE VERDADE?" com lente mais aberta e a assinatura.
Tudo cabe no recorte 3:4 da grade do perfil. Uso: python ferramentas/capa.py <quadro.jpg> <capa.png>"""
import json, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).parent.parent
im = Image.open(sys.argv[1]).convert("RGB")
W, H = im.size
k = W / 1080
f = ImageFont.truetype(str(ROOT / "public/fontes/Michroma_400Regular.ttf"), round(40 * k))
ImageDraw.Draw(im).text((W / 2, 1745 * k), json.loads((ROOT / "src/theme/marca.json").read_text())["nome"].upper(), font=f, fill="#0b0b0d", anchor="mm")
im.save(sys.argv[2])
