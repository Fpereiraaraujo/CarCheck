"""Gera a serigrafia do aparelho a partir dos arquivos oficiais (ícone e fonte do app)."""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

A = Path(__file__).parent.parent / "assets"
icon = Image.open(A / "marca/android-icon-monochrome.png").convert("RGBA")
icon = icon.crop(icon.getchannel("A").getbbox())
W, H = 2048, 1024
out = Image.new("RGBA", (W, H), (255, 255, 255, 0))
icon = icon.resize((520, round(520 * icon.height / icon.width)), Image.LANCZOS)
out.alpha_composite(icon, ((W - icon.width) // 2, 60))
f = ImageFont.truetype(str(A / "fontes/Michroma_400Regular.ttf"), 196)
d = ImageDraw.Draw(out)
b = d.textbbox((0, 0), "CARCHECK", font=f)
d.text(((W - b[2] + b[0]) / 2 - b[0], 520), "CARCHECK", font=f, fill="white")
g = ImageFont.truetype(str(A / "fontes/Exo2_600SemiBold.ttf"), 120)
d.text((W / 2, 880), "OBD2", font=g, fill=(255, 255, 255, 170), anchor="mm")
a = out.getchannel("A")
out = Image.new("RGBA", (W, H), (255, 255, 255, 0)); out.putalpha(a)
out.save(A / "marca/serigrafia.png")
