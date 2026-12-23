"""Junta os desenhos em fundo preto e branco num WebP com transparência.

Uso: python3 images.py <pasta de saída>
"""

import sys

import numpy as np
from PIL import Image

# Mesmo recorte nos dois carros: na tela um fica exatamente em cima do outro.
CAR = (315, 236, 1201, 803)
ENGINE = (240, 180, 1440, 930)
JOBS = [
    ("solid", CAR, (720, 461), "car-solid", 86),
    ("xray", CAR, (720, 461), "car-xray", 86),
    ("engine", ENGINE, (880, 550), "engine-xray", 82),
]


def cutout(name: str) -> Image.Image:
    black, white = (
        np.asarray(Image.open(f"{name}_{bg}.png").convert("RGB")).astype(np.int32)
        for bg in ("black", "white")
    )
    alpha = np.clip(255 - (white - black).min(axis=2), 0, 255)
    alpha[alpha < 5] = 0
    full = np.clip(black * 255 / np.maximum(alpha, 1)[..., None], 0, 255)
    color = np.where(alpha[..., None] > 0, full, 0)
    return Image.fromarray(np.dstack([color, alpha]).astype("uint8"), "RGBA")


for name, box, size, output, quality in JOBS:
    image = cutout(name).crop(box).resize(size, Image.LANCZOS)
    image.save(f"{sys.argv[1]}/{output}.webp", quality=quality, method=6)
