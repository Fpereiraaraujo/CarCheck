"""Campanha 03: trilha, efeitos e mixagem gerados por código, sempre iguais (semente fixa). Nada licenciado de terceiros.
120 bpm em lá menor; os cortes de src/usado/tempo.ts caem no compasso. Uso: python ferramentas/usado/som.py [pasta]"""
import json, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt, sosfiltfilt

ROOT = Path(__file__).parent.parent.parent
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "public/som/usado"
OUT.mkdir(parents=True, exist_ok=True)
M = json.loads((ROOT / "src/usado/marcadores.json").read_text())
SR, D = 48000, float(M["duracao"])
N = int(D * SR)
t_ = np.arange(N) / SR
rng = np.random.default_rng(11)
bus = {k: np.zeros((N, 2)) for k in ("music", "bass", "drum", "fx", "eng", "send")}
B = 0.5  # uma batida


def at(i, w):
    return next(p[1] for p in M["frases"][i]["palavras"] if p[0].lower().startswith(w))


F = [f["inicio"] for f in M["frases"]]
beat = lambda t: np.floor(t * 2) / 2
# Mesmos cortes de src/usado/tempo.ts.
HOOK, REVEAL, INSIDE, SCAN, BOARD, AI, DECIDE, CLOSE = 0, beat(F[1]), beat(M["frases"][1]["fim"] + 0.4), *(beat(x) for x in F[2:7])
SNAP = beat(at(2, "falhas")); PLUG = SNAP + 0.5; BODY = beat(at(6, "comprar")) + 0.5; LOGO = beat(F[7] + 0.1)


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


def clank(f=420, d=0.7):
    """Metal batendo: parciais que não são harmônicas."""
    t = T(d); return sum(np.sin(2 * np.pi * f * r * t + r) * np.exp(-t * (9 + 5 * i)) / (1 + 0.5 * i) for i, r in enumerate((1, 1.51, 2.32, 3.17, 4.61, 6.13))) * 0.5 + flt(rng.standard_normal(len(t)), 3500, "high") * np.exp(-t * 160) * 0.8


def servo(d=0.5, a=180, b=620):
    """Motorzinho elétrico girando a peça."""
    t = T(d); f = np.interp(t, [0, d * 0.4, d * 0.8, d], [a, b, b * 0.9, a]); p = 2 * np.pi * np.cumsum(f) / SR
    return flt((np.sign(np.sin(p)) * 0.4 + np.sin(p * 2.01) * 0.4), [500, 3200], "band") * np.sin(np.pi * t / d) ** 0.7


# ---------- efeitos, cena por cena ----------
W = lambda t, g=0.4, pan=0.0, d=0.8: put("fx", whoosh(d, 0.62), t - d * 0.62, g, pan=pan, send=0.2)
hit = lambda t, g=0.6, f=90, d=1.8, s=0.2: put("fx", impact(d, f), t, g, send=s)
# 1. O desejo: impacto no primeiro quadro, giro da plataforma, etiqueta, mergulho na roda.
hit(0, 0.9, 112, 2.6, 0.35); put("fx", whoosh(1.3, 0.2, 200, 4200), 0, 0.5, pan=-0.3, send=0.3); put("fx", servo(1.2, 90, 260), 0.02, 0.1, send=0.3)
put("fx", clank(300, 0.8), 1.3, 0.1, pan=0.2, send=0.5)
hit(at(0, "compraria"), 0.32, 74, 0.9); hit(at(0, "carro"), 0.62, 84, 1.6)
W(0.95, 0.24, 0.6, 0.5); put("fx", clank(900, 0.5), 1.02, 0.16, pan=0.5, send=0.5); put("fx", clank(1180, 0.4), 1.4, 0.07, pan=0.5, send=0.5)
put("fx", riser(1.1), REVEAL - 1.12, 0.46); W(REVEAL - 0.05, 0.6, 0, 1.0)
# 2. A lente: vidro, varredura, troca de palavra.
hit(REVEAL, 0.55, 80); put("fx", clank(1500, 0.9), REVEAL + 0.02, 0.1, send=0.9)
hit(at(1, "fora"), 0.34, 70, 0.9)
q = T(1.3); put("fx", np.sin(2 * np.pi * np.cumsum(480 + 700 * q) / SR) * np.sin(np.pi * q / 1.3) ** 2, at(1, "não"), 0.05, send=1.0)
W(at(1, "conhece") - 0.05, 0.32, 0.4, 1.0); W(at(1, "tudo") + 0.1, 0.3, -0.2); put("fx", chime([76, 83], 1.0), at(1, "tudo") + 0.25, 0.12, send=0.8)
put("fx", whoosh(0.8, 0.96, 160, 9000), INSIDE - 0.76, 0.7, send=0.1)
# 3. Por dentro: cada grupo sai com uma catraca e um golpe de metal.
hit(INSIDE, 1.0, 120, 3.0, 0.4)
for i, (d, f) in enumerate(((0.18, 260), (0.42, 520), (0.62, 340), (0.8, 210), (0.95, 640))):
    p = (-0.6, 0.6, -0.3, 0.2, 0.7)[i]
    for k in range(4):
        put("fx", click(), INSIDE + d - 0.08 + k * 0.035, 0.12, pan=p)
    put("fx", clank(f, 0.9), INSIDE + d, 0.34, pan=p, send=0.45); put("fx", servo(0.45, 160 + 40 * i, 520 + 60 * i), INSIDE + d, 0.1, pan=p, send=0.2)
W(INSIDE + 1.3, 0.6, 0.0, 0.8); hit(INSIDE + 1.55, 0.6, 70, 1.6, 0.3)
for i, d in enumerate((1.45, 1.58, 1.72, 1.86, 2.0)):
    put("fx", blip((81, 76, 79, 81, 84)[i], 0.2), INSIDE + d + 0.05, 0.16, pan=(0.6, -0.6, -0.5, 0.5, 0.6)[i], send=0.5); put("fx", click(), INSIDE + d, 0.14)
put("fx", riser(0.8), SCAN - 0.82, 0.5)
# 4. O scanner: mosaico, giro, abre, fecha, entra na porta.
for i in range(18):
    put("fx", blip(69 + (i * 5) % 17, 0.05), SCAN - 0.1 + i * 0.024, 0.07, pan=np.sin(i * 3), send=0.4)
hit(SCAN + 0.5, 0.6, 96, 1.8, 0.3); W(SCAN + 0.55, 0.4, 0.2)
put("fx", servo(0.45, 220, 760), at(2, "você") - 0.05, 0.14, send=0.3)
for i in range(4):
    put("fx", clank(480 + 130 * i, 0.4), at(2, "você") + 0.03 + i * 0.06, 0.14, pan=i / 2 - 0.75, send=0.4)
put("fx", click(), SNAP - 0.01, 1.0, send=0.25); hit(SNAP, 0.6, 110, 1.4)
W(PLUG - 0.02, 0.4, 0, 0.5); put("fx", click(), PLUG - 0.01, 1.2, send=0.25); hit(PLUG, 1.0, 122, 2.6, 0.3); put("fx", clank(250, 0.8), PLUG, 0.3, send=0.4); put("fx", chime([81, 88], 1.4), PLUG + 0.08, 0.2, send=0.7)
for i in range(16):
    put("fx", blip(88 - i, 0.06), PLUG + 0.2 + i * 0.045, 0.07, pan=np.sin(i * 2) * 0.6, send=0.4)
W(BOARD, 0.5, 0.2, 1.0)
# 5. O celular: cada cartão pousa com um toque.
POP = at(3, "dados") - 0.1
hit(BOARD + 0.1, 0.4, 76, 1.2)
for i, d in enumerate((0, 0.45, 0.95)):
    W(POP + d + 0.1, 0.24, (0.5, -0.5, 0.5)[i], 0.5); put("fx", blip((76, 81, 84)[i], 0.25), POP + d + 0.16, 0.2, pan=(0.4, -0.5, 0.5)[i], send=0.6); put("fx", click(), POP + d + 0.14, 0.2)
hit(at(3, "veículo") + 0.15, 0.6, 88, 1.6); W(AI - 0.12, 0.6, 0.0, 0.9)
# 6. RaioX AI: códigos soltos se arrumam, a região acende, a explicação se desdobra.
for i in range(20):
    put("fx", blip(66 + (i * 7) % 23, 0.05), AI - 0.05 + i * 0.028, 0.06, pan=np.sin(i * 3), send=0.6)
hit(at(4, "entende") + 0.2, 0.6, 84, 1.6, 0.3)
for i in range(3):
    put("fx", blip(72, 0.2) + blip(73, 0.2), at(4, "atenção") + i * 0.18, 0.11, send=0.5)
W(at(4, "inteligência") - 0.05, 0.36, 0.3); put("fx", chime([76, 83, 88], 1.6), at(4, "inteligência") + 0.02, 0.16, send=0.9); W(at(4, "artificial"), 0.3, -0.3, 0.6); put("fx", chime([81, 84], 1.0), at(4, "artificial") + 0.08, 0.12, send=0.7)
W(DECIDE - 0.05, 0.55, 0, 0.9)
# 7. Avaliar, negociar, decidir.
for i in range(7):
    put("fx", click(), at(5, "avaliar") - 0.2 + i * 0.045, 0.24, pan=i / 3 - 1, send=0.3)
hit(at(5, "avaliar") + 0.12, 0.42, 78, 1.0); W(at(5, "negociar") - 0.06, 0.55, 0.5, 0.6)
for i in range(12):
    put("fx", blip(70 + i, 0.05), at(5, "negociar") + i * 0.035, 0.08, send=0.3)
put("fx", chime([81], 0.8), at(5, "negociar") + 0.5, 0.16, send=0.6); W(at(5, "tomar"), 0.55, 0.5, 0.6)
hit(at(5, "decisão") - 0.02, 1.0, 116, 2.4, 0.35); put("fx", clank(180, 0.9), at(5, "decisão") - 0.02, 0.26, send=0.4)
# 8. Reconstrução e assinatura.
W(CLOSE, 0.6, 0, 0.9)
for i in range(9):
    put("fx", clank(300 + 70 * ((i * 5) % 9), 0.35), CLOSE + 0.12 + i * 0.07, 0.13, pan=np.sin(i * 2), send=0.3)
W(BODY - 0.02, 0.35, 0, 0.5); hit(BODY, 0.95, 108, 2.2, 0.3); put("fx", clank(150, 0.9), BODY, 0.36, send=0.4)
hit(at(6, "conheça"), 0.6, 84, 1.4)
put("fx", riser(0.7), LOGO - 0.72, 0.36); W(LOGO - 0.15, 0.45, -0.4); hit(LOGO, 0.5, 96, 2.6, 0.3); put("fx", click(), LOGO + 0.12, 0.3)
put("fx", chime([81, 88], 2.4), LOGO + 0.05, 0.22, send=0.9); put("fx", chime([85, 93], 2.2), LOGO + 1.05, 0.2, send=0.9)

# ---------- trilha: lá menor, 120 bpm; a virada grande cai no encaixe na porta ----------
chords = [[45, 57, 60, 64, 71], [41, 53, 57, 60, 67], [48, 55, 60, 64, 71], [43, 55, 59, 62, 69]]
SECT = lambda t: "abre" if t < REVEAL else "anda" if t < INSIDE - 0.5 else "vazio" if t < INSIDE else "golpe" if t < SCAN else "tensa" if t < SNAP else "vazio" if t < PLUG else "cheia" if t < AI else "filtro" if t < DECIDE else "cheia" if t < CLOSE else "golpe" if t < BODY else "cheia" if t < LOGO - 0.02 else "fim"
CUTOFF = dict(abre=700, anda=1100, golpe=520, tensa=1300, vazio=1500, cheia=2800, filtro=950)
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


i = 0
while (ta := i * B / 4) < LOGO - 0.03:
    s, ch, st = SECT(ta), chords[(i // 16) % 4], i % 16
    if st == 0 or SECT(ta - B / 4) != s:
        pad(ch, ta, 4 * B * (1 - st / 16) + 0.3, CUTOFF[s], dict(abre=0.05, anda=0.055, golpe=0.045, tensa=0.055, vazio=0.03, cheia=0.07, filtro=0.055)[s])
    m = ch[[1, 4, 2, 3, 1, 3, 4, 2, 1, 4, 3, 2, 4, 3, 1, 2][st]] + 12
    low = ch[0] - 12 if ch[0] > 44 else ch[0]
    if s == "abre":
        if st in (0, 6, 12): kick(ta, 0.5)
        if st in (4, 12) and ta > 1: clap(ta, 0.14)
        if st in (0, 3, 6, 10, 12): bass(low, ta, 0.28)
        if st % 2: hat(ta, 0.07, 110)
    if s == "anda":
        if st % 4 == 0: kick(ta, 0.5)
        if st in (4, 12): clap(ta, 0.18)
        if st % 4 == 2: hat(ta, 0.12, 40)
        if st in (0, 3, 6, 8, 11, 14): bass(low, ta, 0.27)
        pluck(m, ta, 0.04, 1500, 0.5 * (-1) ** i)
    if s == "golpe":  # quebra: bumbo pesado e pratos picados, espaço para o metal
        if st in (0, 6, 10): kick(ta, 0.6)
        if st in (4, 12): clap(ta, 0.22)
        if st % 2 == 0 or st > 11: hat(ta, 0.08, 120)
        if st in (0, 6, 10): bass(low, ta, 0.36, 0.34)
    if s == "tensa":
        k = (ta - SCAN) / (SNAP - SCAN)
        if st % 4 == 0: kick(ta, 0.5)
        if k > 0.6: clap(ta, 0.05 + 0.12 * k)
        pluck(m + (12 if st % 4 == 3 else 0), ta, 0.045 + 0.03 * k, 1300 + 2600 * k, 0.6 * (-1) ** i)
        if st % 2 == 0: bass(low, ta, 0.24)
    if s in ("cheia", "filtro"):
        full = s == "cheia"
        if st % 4 == 0 and (full or st % 8 == 0): kick(ta, 0.66 if full else 0.42)
        if st in (4, 12): clap(ta, 0.3 if full else 0.12)
        if st % 4 == 2: hat(ta, 0.16, 30) if full else hat(ta, 0.07)
        elif full: hat(ta, 0.055)
        if st in (0, 3, 6, 8, 11, 14) or (full and st == 13): bass(low + (12 if st in (6, 14) else 0), ta, 0.34 if full else 0.22)
        pluck(m, ta, 0.06 if full else 0.045, 3600 if full else 1600, 0.55 * (-1) ** i)
    i += 1
fin = [45, 57, 61, 64, 69, 76]  # termina em lá maior
pad(fin, LOGO, D - LOGO, 2600, 0.12, 0.9); bass(33, LOGO, 0.42, 2.4); bass(45, LOGO, 0.2, 2.0)
for i in range(20):
    pluck(fin[(i * 2) % 6] + 12, LOGO + i * B / 4, 0.085 * (1 - i / 26), 3000, 0.5 * (-1) ** i)
for i in range(2):
    kick(LOGO + 2 * B * (i + 1), 0.32); bass(33, LOGO + 2 * B * (i + 1), 0.22, 0.5)

# ---------- voz ----------
voice = flt(load(ROOT / "public/voz/usado.wav"), 75, "high"); voice = np.pad(voice, (0, max(0, N - len(voice))))[:N]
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
    tune = (bed["music"] * pump + rvb) * (1 - 0.68 * d) + bed["bass"] * pump * (1 - 0.6 * d) + bed["drum"] * (1 - 0.6 * d) * 0.9
    return (tune + bed["fx"] * (1 - 0.72 * d) * 0.85 + bed["eng"] * (1 - 0.5 * d) + np.stack([v] * 2, 1) * 1.8) * fade


def master(f, x):
    """Leva a -14 LUFS e segura o pico real abaixo de -1 dBTP."""
    g = 1.0
    for _ in range(4):
        y = np.tanh(x * g * 1.05) / 1.05; save("/tmp/som-usado.wav", y * 0.5)
        r = subprocess.run(["ffmpeg", "-hide_banner", "-i", "/tmp/som-usado.wav", "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
        lufs = float(r.split("I:")[-1].split("LUFS")[0]) + 6.02; g *= 10 ** ((-14 - lufs) / 20)
    save("/tmp/som-usado.wav", y * 0.5)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", "/tmp/som-usado.wav", "-af", "volume=6.02dB,aresample=192000,alimiter=limit=0.84:attack=2:release=60:level=false,aresample=48000", "-ar", str(SR), str(f)], check=True)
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
