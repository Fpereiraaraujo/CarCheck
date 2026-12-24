"""Campanha 03: corta a narração nos silêncios, distribui as frases no filme e grava os marcadores.
Uso: python ferramentas/usado/voz.py   (numpy e ffmpeg)
Saídas: public/voz/usado.wav e src/usado/marcadores.json."""
import json, subprocess
from pathlib import Path
import numpy as np

R = Path(__file__).parent.parent.parent
SR, DUR = 48000, 32.5
# Palavras com início e fim no áudio bruto (transcrição da ElevenLabs, pontas conferidas nos silêncios).
P = """Você .1 .32|compraria .40 .88|um .96 1.02|carro 1.1 1.52|só 1.60 1.76|pela 1.81 1.92|aparência? 2.00 2.61
Bonito 3.02 3.44|por 3.56 3.68|fora 3.84 4.20|não 4.32 4.48|significa 4.60 5.04|que 5.12 5.16|você 5.20 5.44|conhece 5.48 5.80|tudo 5.94 6.24|sobre 6.32 6.48|ele. 6.56 6.79
Com 7.20 7.28|o 7.32 7.36|RaioX 7.44 7.84|Motor, 8.08 8.33|você 8.42 8.64|consulta 8.88 9.12|falhas 9.28 9.52|registradas, 9.60 10.35
acompanha 10.51 10.96|os 11.04 11.12|dados 11.28 11.44|disponíveis 11.56 12.16|do 12.20 12.24|veículo 12.36 12.76
e 12.95 13|entende 13.04 13.44|o 13.47 13.5|que 13.52 13.58|merece 13.60 13.92|atenção 14.12 14.55|com 14.74 14.86|inteligência 15.01 15.52|artificial. 15.60 16.32
Mais 16.65 16.88|informação 17.04 17.52|para 17.60 17.76|avaliar, 17.80 18.30|negociar 18.51 19.22|e 19.44 19.51|tomar 19.60 19.92|sua 19.96 20.08|decisão. 20.20 20.58
Antes 20.93 21.20|de 21.24 21.3|comprar, 21.36 21.85|conheça. 22.16 22.81
RaioX 23.09 23.68|Motor. 23.76 24.22"""
# Onde cada frase começa no filme (120 bpm: os cortes caem em meio compasso).
INICIO = [0.3, 4.2, 11.15, 14.65, 18.6, 22.55, 27.1, 29.45]

raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(R / "public/voz/usado-bruta.mp3"), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True, check=True).stdout
x = np.frombuffer(raw, np.float32).astype(float)
linhas = [[(w.split()[0], *map(float, w.split()[1:])) for w in l.split("|")] for l in P.splitlines()]
out, frases = np.zeros(int(SR * DUR)), []
for i, (l, t0) in enumerate(zip(linhas, INICIO)):
    a = max(0 if i == 0 else (linhas[i - 1][-1][2] + l[0][1]) / 2, l[0][1] - 0.12)
    b = len(x) / SR if i == len(linhas) - 1 else (l[-1][2] + linhas[i + 1][0][1]) / 2
    s = x[int(a * SR) : int(b * SR)].copy()
    n = int(0.015 * SR); s[:n] *= np.linspace(0, 1, n); s[-n:] *= np.linspace(1, 0, n)
    d = t0 - l[0][1]; p = int((a + d) * SR); s = s[: len(out) - p]; out[p : p + len(s)] += s
    frases.append({"inicio": round(t0, 3), "fim": round(l[-1][2] + d, 3), "palavras": [[w, round(u + d, 3), round(v + d, 3)] for w, u, v in l]})
out *= 0.9 / np.abs(out).max()
subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-", str(R / "public/voz/usado.wav")], input=(out * 32767).astype("<i2").tobytes(), check=True)
(R / "src/usado/marcadores.json").write_text(json.dumps({"duracao": DUR, "frases": frases}, ensure_ascii=False, indent=1) + "\n")
for f in frases: print(f["inicio"], f["fim"], f["palavras"][0][0])
