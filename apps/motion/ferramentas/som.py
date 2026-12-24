"""Trilha, efeitos e mixagem da campanha, gerados por código e sempre iguais (semente fixa).
Tudo se ancora nos marcadores da narração: trocou a voz, rode de novo e o som acompanha.
Única gravação externa: motor de um Civic (CC0). Uso: python ferramentas/som.py [pasta de saída]"""
import json, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt, sosfiltfilt

ROOT = Path(__file__).parent.parent
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "public/som"
OUT.mkdir(parents=True, exist_ok=True)
M = json.loads((ROOT / "src/audio/marcadores.json").read_text())
SR, D = 48000, float(M["duracao"])
N = int(D * SR)
t_ = np.arange(N) / SR
rng = np.random.default_rng(7)
bus = {k: np.zeros((N, 2)) for k in ("music", "bass", "drum", "fx", "eng", "send")}


def at(i, w):
    return next(p[1] for p in M["frases"][i]["palavras"] if p[0].lower().startswith(w))


F = [f["inicio"] for f in M["frases"]]
# Mesmos cortes de src/audio/timeline.ts.
CUT = [0, F[1] - 0.05, F[2] - 0.15, F[6] - 0.2, F[7] - 0.15, F[8] - 0.2, F[9] - 0.05, F[10], F[11] - 0.05]
NOME = M["frases"][7]["palavras"][1][1]
SNAP, LOGO, COME = at(7, "transforma") + 0.575, F[12] - 0.04, at(11, "ele") + 0.12
B = 0.575  # duas batidas = distância entre as quatro palavras do motor (104 bpm)


def load(f):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(f), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(float)


def save(f, x):
    x = np.clip(x, -1, 1); ch = 1 if x.ndim == 1 else 2
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "s16le", "-ar", str(SR), "-ac", str(ch), "-i", "-", str(f)], input=(x * 32767).astype("<i2").tobytes(), check=True)


def flt(x, f, kind, o=2):
    return sosfilt(butter(o, f, kind, fs=SR, output="sos"), x, axis=0)


def put(b, x, t, g=1.0, pan=0.0, send=0.0):
    if x.ndim == 1:
        x = np.stack([x * np.cos((pan + 1) * np.pi / 4), x * np.sin((pan + 1) * np.pi / 4)], 1) * 1.2
    i = int(round(t * SR)); a = max(0, -i); n = min(len(x), N - i)
    if n <= a:
        return
    bus[b][i + a : i + n] += x[a:n] * g
    if send:
        bus["send"][i + a : i + n] += x[a:n] * g * send


T = lambda d: np.arange(int(d * SR)) / SR
note = lambda m: 440 * 2 ** ((m - 69) / 12)


def saw(f, t, ph=0):
    y = np.zeros(len(t))
    for h in range(1, min(26, int(9000 / f) + 1)):
        y += np.sin(2 * np.pi * f * h * t + ph * h) / h
    return y * 0.6


def env(t, a, r, d):
    return np.minimum(1, t / a) * np.minimum(1, np.maximum(0, d - t) / r)


def impact(d=2.4, f=92):
    t = T(d); p = 2 * np.pi * np.cumsum(33 + (f - 33) * np.exp(-t * 9)) / SR
    return np.tanh(np.sin(p) * np.exp(-t * 1.9) * 1.5) + flt(rng.standard_normal(len(t)), 900, "low") * np.exp(-t * 9) * 0.6


def whoosh(d=0.9, pk=0.6, lo=300, hi=5200):
    t = T(d); x = rng.standard_normal(len(t)); e = np.where(t < d * pk, (t / (d * pk)) ** 2.4, np.exp(-(t - d * pk) * 7 / d)); y = np.zeros(len(t))
    for i in range(8):
        c = lo * (hi / lo) ** (i / 7); w = np.exp(-(((np.log(lo * (hi / lo) ** e) - np.log(c)) / 0.5) ** 2)); y += flt(x, [c * 0.75, c * 1.3], "band") * w
    return y * e


def riser(d):
    t = T(d); k = t / d; p = 2 * np.pi * np.cumsum(110 * 2 ** (k * 2)) / SR
    return whoosh(d, 0.985, 200, 9000) * 1.1 + (np.sin(p) + 0.5 * np.sin(p * 1.503)) * k ** 3 * 0.16


def blip(m, d=0.16):
    t = T(d); return (np.sin(2 * np.pi * note(m) * t) + 0.3 * np.sin(4 * np.pi * note(m) * t)) * np.exp(-t * 26) * np.minimum(1, t / 0.002)


def click():
    t = T(0.35); x = rng.standard_normal(len(t)); j = int(0.07 * SR)
    a = flt(x, [1800, 6500], "band") * np.exp(-t * 170); b = np.sin(2 * np.pi * 190 * t) * np.exp(-t * 38); c = np.roll(flt(x, [900, 3800], "band") * np.exp(-t * 120), j); c[:j] = 0
    return a * 1.1 + b * 0.9 + c * 1.6


def chime(ms, d=1.6):
    t = T(d); return sum(np.sin(2 * np.pi * note(m) * t) * np.exp(-t * (3 + i)) * 0.6 + 0.15 * np.sin(2 * np.pi * note(m) * 2.76 * t) * np.exp(-t * 9) for i, m in enumerate(ms)) * np.minimum(1, t / 0.003)



# ---------- efeitos, cena por cena ----------
W = lambda t, g=0.4, pan=0.0, d=0.8: put("fx", whoosh(d, 0.62), t - d * 0.62, g, pan=pan, send=0.2)
# 1. Volante: couro girando, trava, palavras.
put("fx", impact(2.4, 84), 0.0, 0.55, send=0.25); put("fx", whoosh(1.0, 0.25, 180, 2400), 0.0, 0.4, pan=-0.3, send=0.2)
put("fx", click(), 0.6, 0.45, send=0.3)
for w, g in (("você", 0.16), ("seu", 0.2), ("carro", 0.3), ("todos", 0.16)):
    put("fx", click(), at(0, w), g, send=0.3)
for i in range(12):  # letras em volta do aro
    put("fx", blip(62 + i % 5, 0.05), at(0, "todos") + i * 0.045, 0.05, pan=i / 6 - 1, send=0.4)
put("fx", riser(1.0), CUT[1] - 1.0, 0.4); W(CUT[1], 0.5)
# 2. Carro: CONHECE ganha peso; a interrogação desmonta.
put("fx", impact(1.6, 78), CUT[1] + 0.05, 0.4, send=0.2); put("fx", impact(1.0, 64), at(1, "conhece"), 0.38)
put("fx", impact(0.9, 70), at(1, "mesmo"), 0.34); W(at(1, "acontece"), 0.34, 0.4)
for i in range(6):
    put("fx", click(), at(1, "acontece") + 0.1 + i * 0.09, 0.2, pan=(-0.5, 0.5)[i % 2], send=0.3)
put("fx", riser(1.1), CUT[2] - 1.1, 0.42)
# 3. Quatro palavras, quatro batidas diferentes.
TE, RO, SE, FA = F[2], F[3], F[4], F[5]
q = T(1.0)
put("fx", impact(1.8, 110), TE, 0.8, send=0.25); put("fx", flt(rng.standard_normal(len(q)), 5200, "high") * np.interp(q, [0, 0.12, 1], [0, 1, 0]) ** 1.5, TE + 0.05, 0.16, send=0.4)
rev = flt(load(ROOT / "public/som/motor-civic-cc0.mp3"), 45, "high")[int(3.7 * SR) : int(7.7 * SR)]
rate = np.interp(T(1.25), [0, 0.45, 1.25], [1.1, 2.7, 1.5]); pos = np.cumsum(rate); r3 = np.interp(pos, np.arange(len(rev)), rev)
put("eng", r3 * env(T(1.25), 0.06, 0.4, 1.25)[: len(r3)], RO - 0.05, 2.0); put("fx", impact(1.6, 96), RO, 0.72, send=0.2)
put("fx", impact(1.3, 130), SE, 0.6, send=0.2)
for i in range(5):
    put("fx", blip(81 + [0, 3, 7, 10, 14][i], 0.3), SE + 0.12 + i * 0.115, 0.2, pan=(-0.7, 0.6, -0.2, 0.8, 0.0)[i], send=0.8)
put("fx", impact(2.6, 72), FA, 0.95, send=0.35)
for i in range(3):
    put("fx", blip(68, 0.2) + blip(69, 0.2), FA + 0.3 + i * 0.17, 0.13, send=0.4)
for t in (RO, SE, FA):
    W(t, 0.26, 0.3)
W(CUT[3], 0.46, -0.2)
# 4. Enxame: dados soltos por todos os lados; no fim tudo é sugado.
for i in range(46):
    put("fx", blip(70 + (i * 7) % 24, 0.07), CUT[3] + 0.1 + i * 0.066, 0.035 + 0.0006 * i, pan=np.sin(i * 2.4), send=0.6)
put("fx", impact(1.2, 70), at(6, "informações"), 0.42, send=0.2); put("fx", impact(0.8, 80), at(6, "nem"), 0.36); put("fx", impact(0.9, 66), at(6, "imagina"), 0.44)
put("fx", whoosh(1.0, 0.97, 150, 9000), CUT[4] - 0.95, 0.75, send=0.1)
# 5. Scanner: nasce, abre, e o encaixe é o golpe mais forte do filme.
put("fx", impact(2.0, 100), CUT[4] + 0.02, 0.6, send=0.3); W(NOME + 0.1, 0.35, -0.4)
for i in range(4):
    put("fx", click(), NOME + 0.06 + i * 0.07, 0.24, pan=i / 2 - 0.75, send=0.4)
put("fx", riser(0.9), SNAP - 0.92, 0.36)
put("fx", click(), SNAP - 0.01, 1.1, send=0.25); put("fx", impact(2.4, 118), SNAP, 0.9, send=0.25); put("fx", chime([81, 88], 1.4), SNAP + 0.06, 0.16, send=0.6)
for i in range(9):
    put("fx", blip(64 - i, 0.06), SNAP + 0.28 + i * 0.085, 0.08, send=0.2)
for i, m in enumerate((74, 78, 81)):  # cada linha pronta soa afinada
    put("fx", chime([m], 0.9), SNAP + 0.6 + i * 0.16, 0.2, pan=(-0.3, 0, 0.3)[i], send=0.5); W(SNAP + 0.62 + i * 0.16, 0.12)
W(CUT[5], 0.5, 0.0, 1.0)
# 6. Raio-X: peças montam, carroceria pousa, vira vidro.
for i in range(6):
    put("fx", click(), CUT[5] - 0.45 + i * 0.1, 0.18, pan=np.sin(i * 2), send=0.3)
put("fx", impact(1.8, 86), CUT[5] + 0.12, 0.62, send=0.25)
q = T(1.0); put("fx", np.sin(2 * np.pi * np.cumsum(520 + 1100 * q) / SR) * np.sin(np.pi * q) ** 2, F[8] + 0.1, 0.05, send=1.0); put("fx", whoosh(1.1, 0.5, 900, 9000), F[8] + 0.05, 0.22, send=0.5)
put("fx", impact(1.2, 74), at(8, "por"), 0.4); put("fx", impact(1.6, 62), at(8, "dentro"), 0.55, send=0.2)
W(at(8, "dentro") + 0.75, 0.5, 0.1, 1.2); put("fx", chime([69], 0.6), at(8, "dentro") + 0.65, 0.2, send=0.5)
# 7. Telemetria: cada cartão que salta, um toque.
W(CUT[6] + 0.3, 0.4, 0.3)
for i in range(4):
    a = CUT[6] + 0.66 + (0.12, 0.24, 0.32, 0.4)[i]
    put("fx", blip((74, 78, 81, 86)[i], 0.22), a + 0.03, 0.17, pan=(0, -0.6, 0.1, 0.6)[i], send=0.5); put("fx", click(), a, 0.16)
put("fx", impact(1.2, 88), at(9, "real"), 0.6, send=0.2); W(CUT[7], 0.55, -0.1)
# 8. IA: letras soltas se arrumam numa palavra.
for i in range(16):
    put("fx", blip(66 + (i * 5) % 19, 0.05), CUT[7] - 0.05 + i * 0.024, 0.06, pan=np.sin(i * 3), send=0.6)
put("fx", impact(1.6, 80), at(10, "entenda") + 0.24, 0.55, send=0.3); put("fx", blip(70, 0.25), at(10, "possíveis"), 0.18, send=0.5); put("fx", chime([74, 81], 1.0), at(10, "falhas") + 0.1, 0.14, send=0.6)
W(at(10, "inteligência"), 0.36, 0.3); put("fx", chime([78, 85, 90], 1.4), at(10, "inteligência") + 0.12, 0.13, send=0.8)
# 9. Desfile, frase, assinatura.
for i in range(4):
    W(CUT[8] + 0.1 + i * 0.54, 0.42, (0.6, -0.6)[i % 2], 0.7)
put("fx", impact(1.6, 90), CUT[8] + 0.02, 0.5, send=0.2); put("fx", impact(1.4, 78), at(11, "entender"), 0.6, send=0.2); put("fx", impact(1.5, 66), at(11, "acontece") + 0.08, 0.6, send=0.2)
put("fx", riser(0.75), LOGO - 0.75, 0.42); put("fx", impact(3.4, 92), LOGO, 0.65, send=0.4); put("fx", click(), LOGO, 0.3)
put("fx", chime([81], 2.0), F[12] + 0.68, 0.22, send=0.9); put("fx", chime([86, 93], 3.0), F[12] + 0.88, 0.24, send=0.9)
put("fx", click(), at(13, "verdade") + 0.5, 0.2, send=0.3)

# ---------- trilha: ré menor, 104 bpm; a virada cai no encaixe do scanner ----------
chords = [[50, 57, 62, 65, 69], [46, 53, 58, 62, 69], [53, 57, 60, 65, 72], [48, 55, 60, 64, 67]]
SECT = lambda t: "abre" if t < CUT[1] else "anda" if t < CUT[2] - 0.35 else "golpe" if t < CUT[3] + 0.1 else "tensa" if t < CUT[4] - 0.6 else "vazio" if t < SNAP - 0.02 else "cheia" if t < CUT[7] - 0.15 else "filtro" if t < CUT[8] - 0.15 else "cheia" if t < COME - 0.02 else "fim"
CUTOFF = dict(abre=420, anda=900, golpe=500, tensa=1100, vazio=1600, cheia=2600, filtro=850)
pump = np.ones(N)


def pad(ch, t0, d, cut, g, rel=0.8):
    tt = T(d); p = np.zeros((len(tt), 2))
    for j, m in enumerate(ch):
        for k, dt in enumerate((-0.09, -0.03, 0.04, 0.1)):
            p[:, k % 2] += saw(note(m + dt), tt, j * 1.3 + k * 2.1) * 0.6
    put("music", flt(flt(p, cut, "low"), 130, "high") * env(tt, 0.06, rel, d)[:, None], t0, g, send=0.35)


def kick(t, g=0.62):
    q = T(0.36); put("drum", np.tanh(np.sin(2 * np.pi * np.cumsum(45 + 150 * np.exp(-q * 38)) / SR) * np.exp(-q * 8) * 2.2) + flt(rng.standard_normal(len(q)), 3000, "high") * np.exp(-q * 300) * 0.25, t, g)
    i = int(t * SR); n = min(int(0.32 * SR), N - i); pump[i : i + n] = np.minimum(pump[i : i + n], 0.25 + 0.75 * (np.arange(n) / (0.32 * SR)) ** 0.8)


def clap(t, g=0.3):
    q = T(0.3); x = flt(rng.standard_normal((len(q), 2)), [900, 7500], "band"); e = np.exp(-q * 19) + 0.7 * np.exp(-((q - 0.012) % 0.013) * 400) * (q < 0.03); put("drum", x * e[:, None], t, g, send=0.3)


hat = lambda t, g, d=75: put("drum", flt(rng.standard_normal(int(0.12 * SR)), 7800, "high") * np.exp(-T(0.12) * d), t, g, pan=0.25)


def pluck(m, t, g, cut, pan):
    q = T(0.4); x = saw(note(m), q) + saw(note(m + 0.08), q, 1); put("music", flt(x * np.exp(-q * 13) * np.minimum(1, q / 0.002), cut, "low"), t, g, pan=pan, send=0.5)


def bass(m, t, g, d=0.22):
    q = T(d); x = np.sin(2 * np.pi * note(m) * q) + 0.5 * saw(note(m), q) + 0.3 * saw(note(m + 12.05), q); put("bass", flt(np.tanh(x * 1.3) * env(q, 0.004, 0.06, d), 900, "low"), t, g)


for g0, t0, t1 in ((TE - 12 * B, 0.0, CUT[4]), (SNAP - 4 * B, CUT[4], COME)):
    n = 0
    while (ta := g0 + n * B / 4) < t1 - 0.03:
        i, n = n, n + 1
        if ta < t0 - 1e-6:
            continue
        s, ch, st = SECT(ta), chords[(i // 16) % 4], i % 16
        if st == 0 or ta - B / 4 < t0:
            pad(ch, ta, min(4 * B * (1 - st / 16) + 0.3, t1 - ta + 0.15), CUTOFF[s], dict(abre=0.05, anda=0.055, golpe=0.035, tensa=0.055, vazio=0.03, cheia=0.07, filtro=0.055)[s])
        m = ch[[1, 3, 2, 4, 3, 1, 4, 2, 1, 3, 4, 2, 3, 4, 2, 4][st]] + 12
        if s == "abre" and st % 2 == 0:
            hat(ta, 0.07, 120); bass(38, ta, 0.16)
        if s == "anda":
            if st in (0, 6, 10): kick(ta, 0.45)
            if st % 2 == 0: bass(ch[0] - 12, ta, 0.24); hat(ta, 0.09)
            pluck(m, ta, 0.035, 1500, 0.5 * (-1) ** i)
        if s == "golpe" and st % 2:
            hat(ta, 0.08)
        if s == "tensa":
            k = (ta - CUT[3]) / (CUT[4] - CUT[3])
            if st % 8 == 0: kick(ta, 0.45)
            pluck(m + (12 if st % 4 == 3 else 0), ta, 0.04 + 0.03 * k, 1200 + 2800 * k, 0.6 * (-1) ** i)
            if st % 2 == 0: bass(ch[0] - 12, ta, 0.2)
            if k > 0.5: hat(ta, 0.05 + 0.07 * k)
        if s in ("cheia", "filtro"):
            full = s == "cheia"
            if st % 4 == 0 and (full or st % 8 == 0): kick(ta, 0.66 if full else 0.42)
            if st in (4, 12): clap(ta, 0.3 if full else 0.13)
            if st % 4 == 2: hat(ta, 0.15, 32) if full else hat(ta, 0.07)
            elif full: hat(ta, 0.06)
            if st in (0, 3, 6, 8, 11, 14) or (full and st == 10): bass(ch[0] - 12 + (12 if st in (6, 14) else 0), ta, 0.34 if full else 0.22)
            pluck(m, ta, 0.06 if full else 0.045, 3400 if full else 1600, 0.55 * (-1) ** i)
for t in (TE, RO, SE, FA):
    bass(38 if t != FA else 34, t, 0.45, 0.9)
fin = [50, 57, 62, 66, 69, 74]  # termina em ré maior
pad(fin, LOGO, D - LOGO, 2400, 0.12, 0.9); bass(38, LOGO, 0.4, 2.2); bass(26, LOGO, 0.3, 2.2)
for i in range(18):
    pluck(fin[(i * 2) % 6] + 12, LOGO + i * B / 2, 0.09 * (1 - i / 34), 2800, 0.5 * (-1) ** i)
for i in range(3):  # pulso leve segura o ritmo até o fim
    kick(LOGO + 2 * B * (i + 1), 0.3); bass(38, LOGO + 2 * B * (i + 1), 0.25, 0.5)

# ---------- voz ----------
voice = flt(load(ROOT / "public/voz/narracao.wav"), 75, "high"); voice = np.pad(voice, (0, max(0, N - len(voice))))[:N]
voice *= 0.16 / np.sqrt(np.mean(voice[np.abs(voice) > 0.02] ** 2)); voice = np.tanh(voice * 1.25) / 1.25
duck = np.clip(sosfiltfilt(butter(2, 4, "low", fs=SR, output="sos"), (np.convolve(np.abs(voice), np.ones(2400) / 2400, "same") > 0.008).astype(float)), 0, 1)[:, None]
ir = rng.standard_normal((int(2.2 * SR), 2)) * np.exp(-np.arange(int(2.2 * SR)) / SR * 3)[:, None]; ir = flt(flt(ir, 250, "high"), 5500, "low"); ir /= np.sqrt((ir ** 2).sum(0))
rvb = np.stack([fftconvolve(bus["send"][:, c], ir[:, c])[:N] for c in (0, 1)], 1) * 0.5
fade = np.minimum(1, (D - t_) / 0.3).clip(0)[:, None]; pump = pump[:, None]


def tilt(x):
    """Menos subgrave e mais brilho: a maioria vai ouvir no alto-falante do celular."""
    return x - 0.5 * flt(x, 110, "low", 1) + 0.9 * flt(x, 1500, "high", 1)


bus["music"] *= 1.75
bed = {k: tilt(bus[k]) for k in ("music", "bass", "drum", "fx", "eng")}


def mix(d, v):
    tune = (bed["music"] * pump + rvb) * (1 - 0.6 * d) + bed["bass"] * pump * (1 - 0.45 * d) + bed["drum"] * (1 - 0.5 * d) * 0.9
    return (tune + bed["fx"] * (1 - 0.6 * d) * 0.85 + bed["eng"] * (1 - 0.5 * d) + np.stack([v] * 2, 1) * 1.8) * fade


def master(f, x):
    """Leva a -14 LUFS e segura o pico real abaixo de -1 dBTP."""
    g = 1.0
    for _ in range(4):
        y = np.tanh(x * g * 1.05) / 1.05; save("/tmp/som-tmp.wav", y * 0.5)
        r = subprocess.run(["ffmpeg", "-hide_banner", "-i", "/tmp/som-tmp.wav", "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
        lufs = float(r.split("I:")[-1].split("LUFS")[0]) + 6.02; g *= 10 ** ((-14 - lufs) / 20)
    save("/tmp/som-tmp.wav", y * 0.5)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", "/tmp/som-tmp.wav", "-af", "volume=6.02dB,aresample=192000,alimiter=limit=0.84:attack=2:release=60:level=false,aresample=48000", "-ar", str(SR), str(f)], check=True)
    r = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(f), "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True).stderr
    print(Path(f).name, "LUFS", r.split("I:")[-1].split("LUFS")[0].strip(), "pico", r.split("Peak:")[-1].split("dBFS")[0].strip())


if __name__ == "__main__":
    zero = np.zeros(N)
    master(OUT / "com-voz.wav", mix(duck, voice)); master(OUT / "sem-voz.wav", mix(duck * 0, zero))
    save(OUT / "trilha.wav", np.tanh((bed["music"] * pump + bed["bass"] * pump + bed["drum"] * 0.9 + rvb * 0.7) * fade * 1.2)); save(OUT / "efeitos.wav", np.tanh((bed["fx"] + bed["eng"]) * fade))
    rms = lambda x: 20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9)
    fundo = mix(duck, zero); v = mix(duck, voice) - fundo
    for i, f in enumerate(M["frases"]):  # voz contra o fundo, frase por frase
        a, b = int(f["inicio"] * SR), int(f["fim"] * SR); print(i, "voz", round(rms(v[a:b]), 1), "fundo", round(rms(fundo[a:b]), 1))
