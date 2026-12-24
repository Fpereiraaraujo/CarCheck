"""Do quadro pronto ao pacote final, em qualquer sistema: som, montagem, legendas, capa e conferência.
Uso: python entregar.py <quadros png> <pasta de trabalho> <pasta de saída> [versões, ex.: 15s,capa]
Precisa de numpy, scipy, pillow, ffmpeg (ou imageio-ffmpeg) e de `npm install` em montagem/."""
import shutil, subprocess, sys, time
from pathlib import Path

here = Path(__file__).parent.resolve()
Q, W, OUT = (Path(a).resolve() for a in sys.argv[1:4])
want = sys.argv[4].split(",") if len(sys.argv) > 4 else None
OUT.mkdir(parents=True, exist_ok=True); t0 = time.time()
node = shutil.which("node")


def run(*a, cwd=None):
    r = subprocess.run([str(x) for x in a], cwd=cwd)
    print(f"[{(time.time() - t0) / 60:.1f} min] código {r.returncode}: {Path(str(a[1])).name} {' '.join(str(x) for x in a[2:])}", flush=True)
    if r.returncode:
        sys.exit(r.returncode)


run(sys.executable, here / "som/som.py", W / "som"); run(sys.executable, here / "som/som15.py", W / "som")
run(sys.executable, here / "montagem/preparar.py", Q, W / "som", W / "publico")
JOBS = {
    "capa": ("raiox-motor-capa-reels.png", ["capa"]),
    "35s": ("raiox-motor-comercial-35s.mp4", []),
    "15s": ("raiox-motor-comercial-15s.mp4", ["15s"]),
    "semlegenda": ("raiox-motor-comercial-35s-sem-legendas.mp4", ["semlegenda"]),
    "semvoz": ("raiox-motor-comercial-35s-sem-narracao.mp4", ["semvoz"]),
}
for k, (name, opt) in JOBS.items():
    if want is None or k in want:
        run(node, here / "montagem/render.mjs", W / "publico", OUT / name, "1", *opt, cwd=here / "montagem")
run(sys.executable, here / "montagem/srt.py", OUT / "raiox-motor-comercial-35s.srt"); run(sys.executable, here / "montagem/srt.py", OUT / "raiox-motor-comercial-15s.srt", "15")

# Conferência: tamanho, duração, volume e uma folha com um quadro a cada segundo.
ff = shutil.which("ffmpeg")
if not ff:
    import imageio_ffmpeg
    ff = imageio_ffmpeg.get_ffmpeg_exe()
lines = []
for f in sorted(OUT.glob("*.mp4")):
    r = subprocess.run([ff, "-hide_banner", "-nostats", "-i", str(f), "-vf", "fps=1,scale=216:-1,tile=9x4", "-frames:v", "1", "-y", str(W / f"{f.stem}.jpg"), "-af", "ebur128=peak=true:framelog=quiet", "-f", "null", "-"], capture_output=True, text=True, encoding="utf-8", errors="replace").stderr
    pick = [x.strip() for x in r.splitlines() if any(k in x for k in ("Duration:", "Stream #0", " I: ", "Peak:"))]
    lines += [f.name, *(f"  {x}" for x in dict.fromkeys(pick))]
(W / "conferencia.txt").write_text("\n".join(lines), encoding="utf-8"); print("\n".join(lines))
