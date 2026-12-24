"""Troca o nome do produto na imagem do filme inteiro. Uso: python ferramentas/marca.py "Nome" "Nome da IA" [simbolo.png]
Refaz a estampa do scanner e grava src/theme/marca.json (letras 3D, legenda e capa). As telas em public/telas são capturas do app: troque os arquivos.
O símbolo novo, se houver, é um PNG branco com fundo transparente. A voz é à parte: só as frases 8 e 13 dizem o nome."""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

R = Path(__file__).parent.parent
SRC, PUB = R / "ferramentas/originais", R / "public"
name, ai = sys.argv[1], sys.argv[2]
wide = lambda px: ImageFont.truetype(str(PUB / "fontes/Michroma_400Regular.ttf"), px)


def fit(text, width, size):
    f = wide(size)
    while f.getlength(text) > width:
        size -= 1; f = wide(size)
    return f


art = Image.open(SRC / "serigrafia.png").convert("RGBA"); a = np.asarray(art).copy(); a[570:775] = 0
if len(sys.argv) > 3:
    a[:570] = 0
art = Image.fromarray(a); d = ImageDraw.Draw(art)
if len(sys.argv) > 3:
    s = Image.open(sys.argv[3]).convert("RGBA"); s = s.crop(s.getbbox()); q = s.copy(); q.thumbnail((820, 820))
    base = Image.new("RGBA", (1024, 1024)); base.alpha_composite(q, ((1024 - q.width) // 2, (1024 - q.height) // 2)); base.save(PUB / "marca/simbolo.png")
    s.thumbnail((520, 345)); art.alpha_composite(s, (1024 - s.width // 2, 232 - s.height // 2))
d.text((1027, 673), name.upper(), font=fit(name.upper(), 1580, 208), fill="white", anchor="mm")
art.save(PUB / "marca/serigrafia.png")
(R / "src/theme/marca.json").write_text(json.dumps({"nome": name, "ia": ai}, ensure_ascii=False) + "\n", encoding="utf-8")
print("nome do produto agora é", name)
