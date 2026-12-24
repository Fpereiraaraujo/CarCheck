"""Som do corte de 15 s, com os mesmos elementos do filme de 35 s. Uso: python som15.py <pasta de saída>
A trilha dos últimos 7,4 s do filme entra logo depois da cena 2; os efeitos seguem cada imagem."""
import json, sys
from pathlib import Path
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import som as S
from som import SR, butter, sosfiltfilt

CUT = json.loads((S.ROOT / "montagem/src/corte15.json").read_text(encoding="utf-8"))
D = sum(c["dura"] for c in CUT); N = int(round(D * SR))


def lay(x, spans, fade):
    """Copia trechos (destino, origem, duração) com emenda suave."""
    out = np.zeros((N, 2)); k = int(fade * SR)
    for dst, src, n in spans:
        a, s, m = int((dst - fade / 2) * SR), int((src - fade / 2) * SR), int((n + fade) * SR)
        if dst == 0:
            a, s, m = 0, 0, int((n + fade / 2) * SR)
        m = min(m, N - a, len(x) - s); y = x[s : s + m].copy()
        if dst:
            y[:k] *= np.sin(np.linspace(0, np.pi / 2, k))[:, None]
        if a + m < N:
            y[-k:] *= np.cos(np.linspace(0, np.pi / 2, k))[:, None]
        out[a : a + m] += y
    return out


t, fx, voice = 0.0, [], np.zeros(N)
for c in CUT:
    fx.append((t, c["de"], c["dura"]))
    if not c.get("solto"):
        a, b, j = int(c["de"] * SR), int((c["de"] + c["dura"]) * SR), int(t * SR); y = S.voice[a:b][: N - j]; voice[j : j + len(y)] += y
    t += c["dura"]
music = [(0.0, 0.0, 7.6), (7.6, 27.6, 7.4)]
B = {k: lay(S.bus[k], music if k in ("music", "drum") else fx, 0.05) for k in ("music", "drum", "fx", "eng")}
rev = lay(S.rev, music, 0.3)
duck = np.clip(sosfiltfilt(butter(2, 4, "low", fs=SR, output="sos"), (np.convolve(np.abs(voice), np.ones(2400) / 2400, "same") > 0.008).astype(float)), 0, 1)[:, None]
for i in range(2, len(fx)):  # transições próprias deste corte
    y = S.whoosh(0.8, 0.62); y = np.stack([y, y], 1) * 0.4; a = int((fx[i][0] - 0.5) * SR); B["fx"][a : a + len(y)] += y
fade = np.minimum(1, (D - np.arange(N) / SR) / 0.35).clip(0)[:, None]


def mix(d, v):
    return ((B["music"] + rev) * (1 - 0.68 * d) + B["drum"] * (1 - 0.62 * d) * 0.9 + B["fx"] * (1 - 0.45 * d) * 0.85 + B["eng"] * (1 - 0.5 * d) + np.stack([v] * 2, 1) * 1.8) * fade


if __name__ == "__main__":
    S.master(S.OUT / "com-voz-15.wav", mix(duck, voice)); S.master(S.OUT / "sem-voz-15.wav", mix(duck * 0, voice * 0))
