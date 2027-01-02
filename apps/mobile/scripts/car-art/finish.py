"""Transforma os PNG do render.py nas imagens do app (WebP com transparência).

Uso: python finish.py <pasta dos PNG> <pasta de saída>
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image

SIZE = (720, 461)


def finish(path: Path, out: Path) -> int:
    a = np.asarray(Image.open(path).convert("RGBA")).astype(np.float32) / 255
    rgb, alpha = a[..., :3], a[..., 3:]
    # Um pouco mais de contraste: a tinta escura fica funda e o brilho continua branco.
    rgb = rgb + 0.35 * (rgb * rgb * (3 - 2 * rgb) - rgb)
    # A sombra do chão some antes da borda da imagem, sem corte reto.
    h, w = alpha.shape[:2]
    y = np.minimum(1, (h - 1 - np.arange(h)) / (h * 0.12))[:, None]
    x = np.minimum(1, np.minimum(np.arange(w), w - 1 - np.arange(w)) / (w * 0.08))[None]
    shade = (rgb.max(2) < 0.02) & (alpha[..., 0] < 0.97)
    alpha = np.where(shade[..., None], alpha * (y * x)[..., None], alpha)
    image = Image.fromarray((np.dstack([rgb, alpha]).clip(0, 1) * 255).round().astype("uint8"), "RGBA")
    target = out / (path.stem.replace("_", "-") + ".webp")
    image.resize(SIZE, Image.LANCZOS).save(target, quality=84, method=6)
    return target.stat().st_size


src, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
sizes = [finish(p, out) for p in sorted(src.glob("*_*.png"))]
print(len(sizes), "imagens,", sum(sizes) // 1024, "KB")
