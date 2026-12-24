"""Gera a serigrafia do aparelho a partir do símbolo oficial e da fonte da marca (RaioX Motor)."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

A = Path(__file__).parent.parent / "assets"
W, H = 2048, 1024
icon = Image.open(A / "marca/simbolo-branco.png").convert("RGBA")
icon.thumbnail((460, 400), Image.LANCZOS)
out = Image.new("RGBA", (W, H), (255, 255, 255, 0))
out.alpha_composite(icon, ((W - icon.width) // 2, 60))
f = ImageFont.truetype(str(A / "fontes/Michroma_400Regular.ttf"), 172)
d = ImageDraw.Draw(out)
d.text((W / 2, 680), "RAIOX MOTOR", font=f, fill="white", anchor="mm")
g = ImageFont.truetype(str(A / "fontes/Exo2_600SemiBold.ttf"), 120)
d.text((W / 2, 880), "OBD2", font=g, fill=(255, 255, 255, 170), anchor="mm")
out.save(A / "marca/serigrafia.png")
