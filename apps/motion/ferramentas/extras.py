"""Peças derivadas do filme pronto. Uso: python ferramentas/extras.py <filme.mp4> <pasta de saída>
Gera a legenda SRT (narração inteira) e o corte de 15 segundos. Os trechos do corte saem dos marcadores da voz."""
import json, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).parent.parent
film, out = Path(sys.argv[1]), Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
F = json.loads((ROOT / "src/audio/marcadores.json").read_text())["frases"]

# ---------- legendas ----------
BREAK = {1: [5], 6: [4], 7: [4], 8: [], 10: [4], 11: [5, 8]}  # em que palavra cada frase vira outra linha
stamp = lambda t: f"{int(t // 3600):02d}:{int(t // 60) % 60:02d}:{int(t) % 60:02d},{round(t % 1 * 1000) % 1000:03d}"
cues = []
for i, f in enumerate(F):
    w = f["palavras"]; cuts = [0, *BREAK.get(i, []), len(w)]
    for a, b in zip(cuts, cuts[1:]):
        nxt = w[b][1] - 0.03 if b < len(w) else min(f["fim"] + 0.25, F[i + 1]["inicio"] - 0.03 if i + 1 < len(F) else f["fim"] + 0.9)
        cues.append((w[a][1], nxt, " ".join(x[0] for x in w[a:b])))
(out / "legendas-pt-BR.srt").write_text("\n".join(f"{n}\n{stamp(a)} --> {stamp(b)}\n{t}\n" for n, (a, b, t) in enumerate(cues, 1)), encoding="utf-8")

# ---------- 15 segundos: gancho, FALHAS, scanner + Raio-X, assinatura ----------
fr = lambda t: round(t * 30) / 30
parts = [(0, fr(F[0]["fim"] + 0.03)), (fr(F[5]["inicio"] - 0.1), fr(F[6]["inicio"] - 0.2)), (fr(F[7]["inicio"] - 0.15), fr(F[9]["inicio"] - 0.05)), (fr(F[12]["inicio"] - 0.6), 35.0)]
print("corte:", [(round(a, 2), round(b, 2)) for a, b in parts], "=", round(sum(b - a for a, b in parts), 2), "s")
g = "".join(f"[0:v]trim={a}:{b},setpts=PTS-STARTPTS[v{i}];[0:a]atrim={a}:{b},asetpts=PTS-STARTPTS,afade=t=in:d=0.012,afade=t=out:st={b - a - 0.02}:d=0.02[a{i}];" for i, (a, b) in enumerate(parts))
g += "".join(f"[v{i}][a{i}]" for i in range(len(parts))) + f"concat=n={len(parts)}:v=1:a=1[v][a]"
subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(film), "-filter_complex", g, "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-crf", "16", "-preset", "slow", "-pix_fmt", "yuv420p", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-r", "30", "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-movflags", "+faststart", str(out / "carcheck-motion-15s.mp4")], check=True)
