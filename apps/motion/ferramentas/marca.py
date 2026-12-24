"""Troca o nome do produto na imagem do filme inteiro. Uso: python ferramentas/marca.py "NovoNome" [simbolo.png]
Refaz a estampa do scanner e o nome que aparece nas telas do app, e grava src/theme/marca.json (letras 3D, legenda e capa).
O símbolo novo, se houver, é um PNG branco com fundo transparente. A voz é à parte: só as frases 8 e 13 dizem o nome."""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

R = Path(__file__).parent.parent
SRC, PUB = R / "ferramentas/originais", R / "public"
name = sys.argv[1]
wide = lambda px: ImageFont.truetype(str(PUB / "fontes/Michroma_400Regular.ttf"), px)


def fit(text, width, size):
    f = wide(size)
    while f.getlength(text) > width:
        size -= 1; f = wide(size)
    return f


def erase(im, box):
    """Apaga o texto ligando, coluna a coluna, as cores de cima e de baixo."""
    x0, y0, x1, y1 = box; a = np.asarray(im).astype(float).copy(); soft = lambda r: np.stack([np.convolve(np.pad(r[:, c], 20, "edge"), np.ones(41) / 41, "valid") for c in range(3)], 1)
    u, d = soft(np.median(a[y0 - 8 : y0, x0:x1], 0)), soft(np.median(a[y1 : y1 + 8, x0:x1], 0)); k = np.linspace(0, 1, y1 - y0)[:, None, None]
    a[y0:y1, x0:x1] = u[None] * (1 - k) + d[None] * k
    return Image.fromarray(a.round().astype(np.uint8))


def title(file, box, text, size):
    im = erase(Image.open(SRC / file).convert("RGB"), box); x0, y0, x1, y1 = box
    ImageDraw.Draw(im).text(((x0 + x1) / 2, (y0 + y1) / 2), text, font=fit(text, x1 - x0, size), fill="#f3f4ff", anchor="mm")
    im.save(PUB / "telas" / file, quality=95)


title("inicio.jpg", (240, 176, 840, 240), name.upper(), 60)
title("ia.jpg", (270, 46, 820, 110), f"{name.upper()} AI", 54)
for file, y in (("falha.jpg", 1110), ("falha2.jpg", 200)):  # "Explicação geral do CarCheck, ainda..." perde o "do CarCheck"
    im = Image.open(SRC / file).convert("RGB"); a = np.asarray(im).copy(); y1 = y + 48; line = a[y:y1].copy()
    cut, back, end = 319, 502, 1000
    a[y:y1, cut : cut + end - back] = line[:, back:end]; a[y:y1, cut + end - back : end] = line[:, 1000:1001]
    Image.fromarray(a).save(PUB / "telas" / file, quality=95)

art = Image.open(SRC / "serigrafia.png").convert("RGBA"); a = np.asarray(art).copy(); a[570:775] = 0
if len(sys.argv) > 2:
    a[:570] = 0
art = Image.fromarray(a); d = ImageDraw.Draw(art)
if len(sys.argv) > 2:
    s = Image.open(sys.argv[2]).convert("RGBA"); s = s.crop(s.getbbox()); q = s.copy(); q.thumbnail((820, 820))
    base = Image.new("RGBA", (1024, 1024)); base.alpha_composite(q, ((1024 - q.width) // 2, (1024 - q.height) // 2)); base.save(PUB / "marca/simbolo.png")
    s.thumbnail((520, 345)); art.alpha_composite(s, (1024 - s.width // 2, 232 - s.height // 2))
d.text((1027, 673), name.upper(), font=fit(name.upper(), 1580, 208), fill="white", anchor="mm")
art.save(PUB / "marca/serigrafia.png")
(R / "src/theme/marca.json").write_text(json.dumps({"nome": name}, ensure_ascii=False) + "\n", encoding="utf-8")
print("nome do produto agora é", name)
