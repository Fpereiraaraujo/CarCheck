"""Legendas em SRT, com os mesmos trechos e tempos da tela. Uso: python srt.py <saida.srt> [15]"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "blender"))
import tempo

src = (ROOT / "montagem/src/roteiro.ts").read_text(encoding="utf-8")
caps = [re.findall(r"'([^']*)'", c) for c in re.findall(r"caps: \[(.*?)\]", src)][-8:]
caps[7] = ["RaioX Motor.", "Seu carro fala.", "Agora você entende."]
st = lambda t: f"{int(t // 3600):02d}:{int(t // 60) % 60:02d}:{int(t) % 60:02d},{round(t % 1 * 1000) % 1000:03d}"
out, t0 = [], 0.0
cut = json.loads((ROOT / "montagem/src/corte15.json").read_text(encoding="utf-8")) if "15" in sys.argv[2:] else [{"cena": i, "de": tempo.CUTS[i], "dura": tempo.CUTS[i + 1] - tempo.CUTS[i]} for i in range(8)]
for s in cut:
    i, shift = s["cena"], t0 - s["de"]; t0 += s["dura"]
    if s.get("solto"):
        continue
    cs = caps[i]
    w, k = tempo.words(i), 0
    for j, c in enumerate(cs):
        n = len(c.split()); assert [x[0] for x in w[k : k + n]] == c.replace("*", "").split(), (c, w[k : k + n])
        end = w[k + n][1] - 0.04 if k + n < len(w) else min(w[-1][2] + 0.15, tempo.CUTS[i + 1] - 0.02)
        out.append(f"{len(out) + 1}\n{st(w[k][1] + shift)} --> {st(end + shift)}\n{c.replace('*', '')}\n"); k += n
Path(sys.argv[1]).write_text("\n".join(out), encoding="utf-8")
