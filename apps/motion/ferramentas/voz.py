"""Corta a narração bruta nos silêncios, distribui as frases nos tempos do vídeo e grava os marcadores.
Uso: python ferramentas/voz.py   (precisa de numpy e ffmpeg)
Saídas: public/voz/narracao.wav e src/audio/marcadores.json (tempo de cada palavra no vídeo)."""
import json, subprocess
from pathlib import Path
import numpy as np

R = Path(__file__).parent.parent
SR, DUR = 48000, 35.0
# Palavras com início e fim no áudio bruto (transcrição da ElevenLabs).
P = """Você .08 .24|dirige .32 .64|seu .72 .88|carro 1 1.36|todos 1.52 1.68|os 1.76 1.84|dias. 1.88 2.3
Mas 2.62 2.88|será 2.96 3.16|que 3.2 3.36|conhece 3.44 3.92|mesmo 4.08 4.6|o 4.667 4.72|que 4.76 4.8|acontece 4.88 5.52|dentro 5.6 5.84|dele? 5.92 6.13
Temperatura. 6.55 7.28
Rotação. 7.66 8.31
Sensores. 8.68 9.48
Falhas. 9.82 10.47
Seu 10.9 11.12|carro 11.2 11.52|tem 11.56 11.6|informações 11.76 12.32|que 12.36 12.4|você 12.48 12.88|nem 12.96 13.04|imagina. 13.2 13.73
O 14.14 14.24|CarCheck 14.32 14.88|transforma 14.96 15.467|esses 15.573 15.68|dados 15.88 16.08|em 16.16 16.24|conhecimento. 16.32 17.09
Veja 17.52 17.76|seu 17.84 18|veículo 18.08 18.4|por 18.48 18.56|dentro, 18.64 19.01
acompanhe 19.24 19.707|informações 19.813 20.24|em 20.32 20.4|tempo 20.48 20.72|real, 20.8 21.05
e 21.25 21.34|entenda 21.36 21.76|possíveis 21.92 22.32|falhas 22.4 22.72|com 22.8 22.88|inteligência 22.96 23.52|artificial. 23.6 24.23
Porque 24.66 24.88|cuidar 24.92 25.28|do 25.36 25.44|seu 25.48 25.6|carro 25.68 26.08|começa 26.2 26.48|por 26.52 26.56|entender 26.64 27.2|o 27.24 27.28|que 27.32 27.36|acontece 27.48 27.84|com 27.92 28|ele. 28.08 28.23
CarCheck. 28.6 29.24
Conheça 29.52 30|seu 30.04 30.24|carro 30.36 30.64|de 30.72 30.8|verdade. 30.88 31.4"""
# Onde cada frase começa no vídeo.
INICIO = [0.12, 2.75, 6.75, 7.9, 9.05, 10.2, 11.4, 14.95, 18.6, 20.95, 23.05, 26.6, 30.85, 32.0]
# Frases que dizem o nome do produto: gravação à parte, com a mesma voz. (arquivo, velocidade, corte, palavras)
NOME = {
    7: ("narracao-nome.mp3", 1.07, 3.2, 6.87, "O 3.415 3.45|RaioX 3.52 3.92|Motor 4 4.4|transforma 4.48 5.067|esses 5.173 5.28|dados 5.48 5.68|em 5.76 5.84|conhecimento. 5.92 6.69"),
    12: ("narracao-nome.mp3", 1.04, 10.7, 12.12, "RaioX 10.88 11.44|Motor. 11.52 11.94"),
}



def ler(arquivo, *extra):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(R / "public/voz" / arquivo), *extra, "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(float)


palavras = lambda l: [(w.split()[0], *map(float, w.split()[1:])) for w in l.split("|")]
x = ler("narracao-bruta.mp3")
out, frases = np.zeros(int(SR * DUR)), []
linhas = [palavras(l) for l in P.splitlines()]
for i, (l, t0) in enumerate(zip(linhas, INICIO)):
    a = 0 if i == 0 else (linhas[i - 1][-1][2] + l[0][1]) / 2
    b = len(x) / SR if i == len(linhas) - 1 else (l[-1][2] + linhas[i + 1][0][1]) / 2
    a = max(a, l[0][1] - 0.12)
    s = x[int(a * SR) : int(b * SR)].copy()
    if i in NOME:
        nivel = np.sqrt(np.mean(s[np.abs(s) > 0.02] ** 2))
        arq, v, a, b, p = NOME[i]; s = ler(arq, "-af", f"atrim={a}:{b},asetpts=PTS-STARTPTS,atempo={v}")
        s *= nivel / np.sqrt(np.mean(s[np.abs(s) > 0.02] ** 2))
        l = [(w, t / v, u / v) for w, t, u in palavras(p)]; a /= v
    n = int(0.02 * SR); s[:n] *= np.linspace(0, 1, n); s[-n:] *= np.linspace(1, 0, n)
    p = int((t0 - (l[0][1] - a)) * SR); q = max(0, -p); s = s[q:]; p += q
    s = s[: len(out) - p]; out[p : p + len(s)] += s
    d = t0 - l[0][1]
    frases.append({"inicio": round(t0, 3), "fim": round(l[-1][2] + d, 3), "palavras": [[w, round(u + d, 3), round(v + d, 3)] for w, u, v in l]})
out *= 0.9 / np.abs(out).max()
subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-", str(R / "public/voz/narracao.wav")], input=(out * 32767).astype("<i2").tobytes(), check=True)
(R / "src/audio/marcadores.json").write_text(json.dumps({"duracao": DUR, "frases": frases}, ensure_ascii=False, indent=1))
for f in frases: print(f["inicio"], f["fim"], f["palavras"][0][0])
