"""Gera o ícone, a splash e o ícone de notificação do RaioX Motor.

Símbolo: um X cortado pela linha do raio-x, cheio em cima e só em contorno embaixo.
Uso (na raiz do repositório): python3 apps/mobile/scripts/make_icons.py
"""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[3]
MOBILE = ROOT / "apps/mobile/assets/images"
SITE = ROOT / "apps/site/src/app"

NAVY = (0x0E, 0x12, 0x35, 255)
WHITE = (255, 255, 255, 255)
CORAL = (0xFF, 0x5A, 0x66, 255)

# Desenho numa grade de 512, com o centro em (256, 256).
TOP = [(100, 96), (184, 96), (256, 202), (328, 96), (412, 96), (314, 240), (198, 240)]
BOTTOM = [(198, 272), (100, 416), (184, 416), (256, 310), (328, 416), (412, 416), (314, 272)]
LINE = [(76, 256), (436, 256)]
SMOOTH = 4


def mark(size: int, width: float, stroke: float = 15, line=CORAL) -> Image.Image:
    """Símbolo centralizado e transparente; `width` é a parte da largura que ele ocupa."""
    big = size * SMOOTH
    scale = big * width / 372
    image = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)

    def place(points):
        return [((x - 256) * scale + big / 2, (y - 256) * scale + big / 2) for x, y in points]

    def trace(points, color):
        radius = stroke * scale / 2
        placed = place(points)
        draw.line(placed, fill=color, width=round(radius * 2))
        for x, y in placed:
            draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=color)

    draw.polygon(place(TOP), fill=WHITE)
    trace(BOTTOM, WHITE)
    trace(LINE, line)
    return image.resize((size, size), Image.LANCZOS)


def on_navy(size: int, width: float) -> Image.Image:
    return Image.alpha_composite(Image.new("RGBA", (size, size), NAVY), mark(size, width)).convert("RGB")


on_navy(1024, 0.62).save(MOBILE / "icon.png")
Image.new("RGB", (512, 512), NAVY[:3]).save(MOBILE / "android-icon-background.png")
# Ícone adaptativo: tudo dentro da zona segura de 66%.
mark(512, 0.46).save(MOBILE / "android-icon-foreground.png")
mark(432, 0.46, line=WHITE).save(MOBILE / "android-icon-monochrome.png")
mark(456, 0.9).save(MOBILE / "splash-icon.png")
# O Android pinta a notificação de uma cor só: traço mais grosso para ler pequeno.
mark(96, 0.86, stroke=24, line=WHITE).save(MOBILE / "notification-icon.png")
on_navy(192, 0.68).save(SITE / "icon.png")
