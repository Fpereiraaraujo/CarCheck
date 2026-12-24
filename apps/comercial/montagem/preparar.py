"""Junta o que a montagem lê: quadros com brilho, fontes, áudio e tempos.
Uso: python preparar.py <quadros png> <som> <pasta publica>   (quadro que faltar repete o anterior)"""
import json, shutil, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from PIL import Image, ImageChops, ImageFilter

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "blender"))
import tempo

Q, S, P = map(Path, sys.argv[1:4])


def bloom(f, src=None, out=None):
    src = src or Q / f"q-{f:04d}.png"; out = out or P / f"q/{f:04d}.jpg"
    if out.exists() and out.stat().st_mtime > src.stat().st_mtime:
        return
    im = Image.open(src).convert("RGB"); k = im.width / 1080; dash = f < tempo.CUTS[1] * tempo.FPS
    small = im.resize((im.width // 4, im.height // 4)); cut = 120 if dash else 170
    hot = small.point(lambda v: max(0, v - cut) * (2 if dash else 3))
    near = hot.filter(ImageFilter.GaussianBlur(4 * k)).point(lambda v: v * 0.45); far = hot.filter(ImageFilter.GaussianBlur((22 if dash else 14) * k)).point(lambda v: v * (0.9 if dash else 0.3))
    ImageChops.screen(im, ImageChops.add(near, far).resize(im.size, Image.BICUBIC)).save(out, quality=95, subsampling=0)


if __name__ == "__main__":
    (P / "q").mkdir(parents=True, exist_ok=True)
    have = [f for f in range(round(tempo.DUR * tempo.FPS)) if (Q / f"q-{f:04d}.png").exists()]
    with ProcessPoolExecutor(4) as e:
        list(e.map(bloom, have, chunksize=8))
    hero = Q / "capa-1010.png"  # opcional: quadro da capa com mais qualidade
    if hero.exists():
        bloom(1010, hero, P / "q/capa.jpg")
    last, frames = have[0], []
    for f in range(round(tempo.DUR * tempo.FPS)):
        last = f if (Q / f"q-{f:04d}.png").exists() else last; frames.append(last)
    for f in (ROOT / "assets/fontes").glob("*.ttf"):
        shutil.copy(f, P / f.name)
    shutil.copy(ROOT / "assets/marca/logo-branco.png", P / "logo-branco.png")
    for f in S.glob("*-voz*.wav"):
        shutil.copy(f, P / f.name)
    mark = Q / "marcador.json"
    data = {"fps": tempo.FPS, "dur": tempo.DUR, "cuts": tempo.CUTS, "words": [tempo.words(i) for i in range(8)], "frames": frames, "capa": "capa" if hero.exists() else f"{frames[1010]:04d}", "mark": json.loads(mark.read_text()) if mark.exists() else {}}
    (P / "tempo.json").write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8"); print(len(have), "quadros prontos")
