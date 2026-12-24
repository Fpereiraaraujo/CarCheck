"""Legenda SRT com a narração inteira. Uso: python ferramentas/legendas.py <saída.srt>"""
import json, sys
from pathlib import Path

ROOT = Path(__file__).parent.parent
F = json.loads((ROOT / "src/audio/marcadores.json").read_text())["frases"]

BREAK = {1: [5], 6: [4], 7: [3], 8: [], 10: [4], 11: [5, 8]}  # em que palavra cada frase vira outra linha
stamp = lambda t: f"{int(t // 3600):02d}:{int(t // 60) % 60:02d}:{int(t) % 60:02d},{round(t % 1 * 1000) % 1000:03d}"
cues = []
for i, f in enumerate(F):
    w = f["palavras"]; cuts = [0, *BREAK.get(i, []), len(w)]
    for a, b in zip(cuts, cuts[1:]):
        nxt = w[b][1] - 0.03 if b < len(w) else min(f["fim"] + 0.25, F[i + 1]["inicio"] - 0.03 if i + 1 < len(F) else f["fim"] + 0.9)
        cues.append((w[a][1], nxt, " ".join(x[0] for x in w[a:b])))
Path(sys.argv[1]).write_text("\n".join(f"{n}\n{stamp(a)} --> {stamp(b)}\n{t}\n" for n, (a, b, t) in enumerate(cues, 1)), encoding="utf-8")
