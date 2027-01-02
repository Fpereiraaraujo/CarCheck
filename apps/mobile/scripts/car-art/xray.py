"""Passa a malha e a câmera do render.py (npz) para o xray.mjs e junta o resultado em WebP.

Uso: python xray.py malha <pasta>            grava <carro>.bin e <carro>.json
     python xray.py juntar <pasta> <saída>   grava <carro>-raiox.webp
"""

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

from cars import CARS

SIZE = (720, 461)


def export(src: Path) -> None:
    for path in sorted(src.glob("*.npz")):
        d, spec = np.load(path), CARS[path.stem]
        glass = (d["m_glass"][d["f"]] < 0).all(1)
        parts = {
            "paint": (d["v"], d["n"], d["f"][~glass]),
            "glass": (d["v"], d["n"], d["f"][glass]),
            **{k: (d[f"{k}_v"], d[f"{k}_n"], d[f"{k}_f"]) for k in ("tyre", "rim")},
        }
        blob, index = bytearray(), {}
        for name, (v, n, f) in parts.items():
            index[name] = []
            for a, kind in ((v, "<f4"), (n, "<f4"), (f, "<u4")):
                raw = np.ascontiguousarray(a).astype(kind).tobytes()
                index[name].append([len(blob), a.size])
                blob += raw
        path.with_suffix(".bin").write_bytes(blob)
        wheel = {"front": spec["axles"][0], "rear": spec["axles"][1], "y": spec["wheel_r"], "z": spec["track"], "radius": spec["wheel_r"]}
        info = {"parts": index, "eye": d["eye"].tolist(), "target": d["target"].tolist(), "fov": float(d["fov"]), "wheel": wheel}
        path.with_suffix(".json").write_text(json.dumps(info))


def join(src: Path, out: Path) -> None:
    for path in sorted(src.glob("*.npz")):
        black, white = (
            np.asarray(Image.open(src / f"{path.stem}_{bg}.png").convert("RGB")).astype(np.int32)
            for bg in ("black", "white")
        )
        alpha = np.clip(255 - (white - black).min(axis=2), 0, 255)
        alpha[alpha < 5] = 0
        rgb = np.clip(black * 255 / np.maximum(alpha, 1)[..., None], 0, 255) * (alpha > 0)[..., None]
        image = Image.fromarray(np.dstack([rgb, alpha]).astype("uint8"), "RGBA")
        image.resize(SIZE, Image.LANCZOS).save(out / f"{path.stem}-raiox.webp", quality=84, method=6)


if sys.argv[1] == "malha":
    export(Path(sys.argv[2]))
else:
    join(Path(sys.argv[2]), Path(sys.argv[3]))
