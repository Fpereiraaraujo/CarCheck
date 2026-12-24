"""Trilha, efeitos e mixagem do comercial, tudo gerado por código (semente fixa).
A única gravação externa é o motor em marcha lenta (Honda Civic, CC0). Uso: python som.py <pasta de saída>
Saídas: com-voz.wav, sem-voz.wav, trilha.wav, efeitos.wav e voz/cena-N.wav (cortadas e no tempo final)."""
import shutil, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt, sosfiltfilt

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "blender"))
import tempo

OUT = Path(sys.argv[1]); (OUT / "voz").mkdir(parents=True, exist_ok=True)
TMP = str(OUT / "medida.wav")
FFMPEG = shutil.which("ffmpeg")
if not FFMPEG:  # Windows sem ffmpeg instalado: pip install imageio-ffmpeg
    import imageio_ffmpeg
    FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
SR, D = 48000, tempo.DUR
N, C = int(D * SR), tempo.CUTS
t_ = np.arange(N) / SR
rng = np.random.default_rng(3)
bus = {k: np.zeros((N, 2)) for k in ("music", "drum", "fx", "eng", "send")}
CLICK, LAND = C[2] + 1.12, C[7] + 0.62
FAULT = C[5] + tempo.when(5, 7)


def load(f):
    raw = subprocess.run([FFMPEG, "-v", "error", "-i", str(f), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(float)


def save(f, x):
    x = np.clip(x, -1, 1); ch = 1 if x.ndim == 1 else 2
    subprocess.run([FFMPEG, "-y", "-v", "error", "-f", "s16le", "-ar", str(SR), "-ac", str(ch), "-i", "-", str(f)], input=(x * 32767).astype("<i2").tobytes(), check=True)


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


# ---------- efeitos ----------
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


# Cena 1: ambiente da cabine, alerta do painel e grave contido.
amb = flt(rng.standard_normal((N, 2)), 170, "low", 3) * np.interp(t_, [0, 0.4, C[1] - 0.3, C[1] + 0.2, D], [0, 1, 1, 0, 0])[:, None]
bus["fx"] += amb * 0.16
put("fx", chime([81], 0.5), 0.1, 0.34, send=0.4); put("fx", chime([81], 0.9), 0.34, 0.26, send=0.5); put("fx", impact(2.2, 74), 0.1, 0.5, send=0.2)
for i in range(4):  # pulso grave, como batimento
    put("fx", impact(0.5, 60), 1.2 + i * 0.62, 0.2 + 0.05 * i)
put("fx", riser(1.3), C[1] - 1.3, 0.42)
# Cena 2: faíscas que sobem de tom e formam o scanner.
put("fx", impact(2.0, 96), C[1] + 0.02, 0.45, send=0.3)
for i in range(22):
    put("fx", blip(74 + (i * 7) % 12 + i // 2, 0.09), C[1] + 0.08 + i * 0.042, 0.055 + 0.002 * i, pan=((i * 37) % 100) / 50 - 1, send=0.5)
put("fx", whoosh(1.5, 0.5, 250, 5500), C[1] + 0.1, 0.34, pan=-0.3, send=0.3); put("fx", chime([74, 81], 1.6), C[1] + 0.98, 0.16, send=0.6)
# Cena 3: encaixe, luzes e pulso de conexão.
put("fx", click(), CLICK - 0.01, 0.95, send=0.25); put("fx", impact(1.4, 120), CLICK, 0.5, send=0.2); put("fx", chime([81, 88], 1.1), CLICK + 0.1, 0.17, send=0.5)
put("fx", whoosh(1.2, 0.5, 350, 4200), C[2] + 1.35, 0.26, send=0.2)
for i in range(5):
    put("fx", blip(76 + [0, 2, 4, 7, 12][i]), C[2] + 1.9 + i * 0.44, 0.12, pan=(-0.4, 0.4)[i % 2], send=0.5)
# Cena 4: um toque para cada bloco da página.
for d, m in ((0.55, 76), (tempo.when(3, 3), 79), (tempo.when(3, 7) + 0.3, 83)):
    put("fx", click(), C[3] + d, 0.13); put("fx", blip(m), C[3] + d + 0.02, 0.13, send=0.5)
# Cena 6: varredura e falha acesa.
put("fx", whoosh(1.9, 0.45, 200, 6500), C[5] - 0.1, 0.42, send=0.35); put("fx", riser(1.1), FAULT - 1.1, 0.2)
q = T(1.7); put("fx", np.sin(2 * np.pi * np.cumsum(500 + 900 * np.sin(np.pi * q / 1.7) ** 2) / SR) * np.sin(np.pi * q / 1.7) ** 2, C[5] + 0.35, 0.035, send=0.9)
put("fx", impact(1.4, 105), FAULT, 0.42, send=0.25)
for i in range(2):
    put("fx", blip(74, 0.22), FAULT + 0.05 + i * 0.3, 0.17, send=0.4)
# Cenas 7 e 8: leque, chegada do scanner e assinatura de duas notas.
put("fx", whoosh(0.9, 0.45, 400, 5000), C[6] + 0.1, 0.3, pan=-0.4); put("fx", whoosh(0.9, 0.45, 400, 5000), C[6] + 0.28, 0.3, pan=0.4)
for k in (3, 8):  # cada giro do carrossel
    put("fx", whoosh(0.7, 0.45, 450, 5000), C[6] + tempo.when(6, k) - 0.2, 0.26, pan=(0.4, -0.4)[k == 3], send=0.2); put("fx", click(), C[6] + tempo.when(6, k) + 0.2, 0.1)
put("fx", impact(2.6, 95), LAND, 0.5, send=0.3); put("fx", click(), LAND, 0.2)
SIGN = tempo.words(7)[0][2] - 0.1
put("fx", chime([81], 1.8), SIGN, 0.26, send=0.8); put("fx", chime([86, 93], 2.6), SIGN + 0.2, 0.26, send=0.8)
for c, g in zip(C[1:-1], (0.0, 0.5, 0.42, 0.46, 0.4, 0.42, 0.42)):
    if g:
        put("fx", whoosh(0.8, 0.62), c - 0.5, g, pan=0.2, send=0.2)

# ---------- trilha: a batida cai no encaixe do scanner e a virada cai no começo da cena 7 ----------
B = (C[6] - CLICK) / 32; bar = 4 * B
chords = [[50, 57, 62, 65, 69], [46, 53, 58, 62, 69], [53, 57, 60, 65, 72], [48, 55, 60, 64, 67]]
bright = [[53, 57, 60, 65, 72], [48, 55, 60, 64, 67], [50, 57, 62, 66, 69]]
END = CLICK + 10 * bar  # último acorde, junto com a cena 8


def section(t):
    return 0 if t < C[1] - 0.01 else 1 if t < CLICK - 0.01 else 2 if t < C[4] - 0.2 else 3 if t < C[6] - 0.05 else 4 if t < END - 0.05 else 5


for n in range(-int(np.ceil(CLICK / bar)), 11):
    t0 = CLICK + n * bar; sec = section(t0 + 0.05)
    ch = bright[min(n - 8, 2)] if n >= 8 else chords[n % 4]
    d = 5.6 if n == 10 else bar + 1.0
    tt = T(d); e = env(tt, 0.35 if n != 10 else 0.02, 1.4, d); p = np.zeros((len(tt), 2))
    for j, m in enumerate(ch):
        for q, dt in ((0, -0.06), (1, 0.06)):
            p[:, q] += saw(note(m + dt), tt, j + q * 2)
    put("music", flt(p, {0: 360, 1: 800, 2: 1500, 3: 1100, 4: 2100, 5: 1900}[sec], "low") * e[:, None], t0, {0: 0.05, 1: 0.065, 2: 0.07, 3: 0.06, 4: 0.085, 5: 0.085}[sec], send=0.35)
    if n == 10:
        break
    for i in range(16):
        ti = t0 + i * B / 4; s = section(ti)
        if s == 0 or ti < C[1] + 0.5 or CLICK - 0.6 < ti < CLICK - 0.02:
            continue
        if s != 1 or i % 2 == 0:
            m = ch[[1, 2, 3, 4, 3, 2, 4, 3][i % 8]] + 12; q = T(0.32)
            put("music", flt(saw(note(m), q) * np.exp(-q * 15) * np.minimum(1, q / 0.003), {1: 1500, 2: 2500, 3: 1700, 4: 3000}[s], "low"), ti, 0.08 if s in (2, 4) else 0.055, pan=0.45 * (-1) ** i, send=0.55)
        if s >= 2:
            if i % 4 and (s != 3 or i % 2 == 0):
                q = T(0.17); put("music", flt(np.tanh((np.sin(2 * np.pi * note(ch[0] - 12) * q) + 0.35 * saw(note(ch[0] - 12), q)) * 1.4) * env(q, 0.005, 0.05, 0.17), 700, "low"), ti, 0.28 if s != 3 else 0.2)
            if i % 4 == 0 and (s != 3 or i % 8 == 0):
                q = T(0.34); put("drum", np.tanh(np.sin(2 * np.pi * np.cumsum(46 + 120 * np.exp(-q * 34)) / SR) * np.exp(-q * 8.5) * 2), ti, 0.55 if s != 3 else 0.42)
            if i in (4, 12):
                q = T(0.3); put("drum", flt(rng.standard_normal(len(q)), [1100, 6500], "band") * np.exp(-q * 17), ti, 0.28 if s != 3 else 0.15, send=0.3)
            if i % 2 == 0 or (s != 3 and i % 4 == 3):
                q = T(0.06); put("drum", flt(rng.standard_normal(len(q)), 7500, "high") * np.exp(-q * 75), ti, 0.12 if i % 4 == 2 else 0.065, pan=0.25)

# ---------- motor de verdade em marcha lenta (cena 5, carro parado) ----------
x = flt(load(ROOT / "assets/som/motor-civic-cc0.mp3"), 45, "high")
d = C[5] - C[4] + 0.9; y = x[int(3.7 * SR) : int((3.7 + d) * SR)] * env(T(d)[: int((3.7 + d) * SR) - int(3.7 * SR)], 0.5, 0.7, d)
put("eng", y, C[4] - 0.3, 1.7)

# ---------- voz ----------
voice = np.zeros(N)
for i, (at, a, b) in enumerate(tempo.VOICE):
    f = OUT / "voz" / f"cena-{i + 1}.wav"
    subprocess.run([FFMPEG, "-y", "-v", "error", "-ss", str(a), "-to", str(b), "-i", str(ROOT / f"assets/voz/cena-{i + 1}.mp3"), "-af", f"atempo={tempo.VOICE_SPEED}", "-ar", str(SR), "-ac", "1", str(f)], check=True)
    y = flt(load(f), 75, "high"); k = int(0.012 * SR); y[:k] *= np.linspace(0, 1, k); y[-k:] *= np.linspace(1, 0, k)
    y *= 0.16 / np.sqrt(np.mean(y[np.abs(y) > 0.02] ** 2)); y = np.tanh(y * 1.25) / 1.25
    save(f, y * 1.6); j = int(at * SR); y = y[: N - j]; voice[j : j + len(y)] += y
duck = np.clip(sosfiltfilt(butter(2, 4, "low", fs=SR, output="sos"), (np.convolve(np.abs(voice), np.ones(2400) / 2400, "same") > 0.008).astype(float)), 0, 1)[:, None]
ir = rng.standard_normal((int(2.2 * SR), 2)) * np.exp(-np.arange(int(2.2 * SR)) / SR * 3)[:, None]; ir = flt(flt(ir, 250, "high"), 5500, "low"); ir /= np.sqrt((ir ** 2).sum(0))
rev = np.stack([fftconvolve(bus["send"][:, c], ir[:, c])[:N] for c in (0, 1)], 1) * 0.5
fade = np.minimum(1, (D - t_) / 0.35).clip(0)[:, None]


def mix(d, v):
    m = (bus["music"] + rev) * (1 - 0.68 * d) + bus["drum"] * (1 - 0.62 * d) * 0.9 + bus["fx"] * (1 - 0.45 * d) * 0.85 + bus["eng"] * (1 - 0.5 * d) + np.stack([v] * 2, 1) * 1.8
    return m * fade


def master(f, x):
    """Leva a -14 LUFS e segura o pico real abaixo de -1 dBTP."""
    g = 1.0
    for _ in range(4):
        y = np.tanh(x * g * 1.05) / 1.05; save(TMP, y * 0.5)
        r = subprocess.run([FFMPEG, "-hide_banner", "-i", TMP, "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True, encoding="utf-8", errors="replace").stderr
        lufs = float(r.split("I:")[-1].split("LUFS")[0]) + 6.02; g *= 10 ** ((-14 - lufs) / 20)
    save(TMP, y * 0.5)
    subprocess.run([FFMPEG, "-y", "-v", "error", "-i", TMP, "-af", "volume=6.02dB,aresample=192000,alimiter=limit=0.84:attack=2:release=60:level=false,aresample=48000", "-ar", str(SR), str(f)], check=True)
    r = subprocess.run([FFMPEG, "-hide_banner", "-i", str(f), "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True, encoding="utf-8", errors="replace").stderr
    print(Path(f).name, "LUFS", r.split("I:")[-1].split("LUFS")[0].strip(), "pico", r.split("Peak:")[-1].split("dBFS")[0].strip())


if __name__ == "__main__":
    zero = np.zeros(N)
    master(OUT / "com-voz.wav", mix(duck, voice)); master(OUT / "sem-voz.wav", mix(duck * 0, zero))
    save(OUT / "trilha.wav", np.tanh((bus["music"] + bus["drum"] * 0.9 + rev * 0.7) * fade * 1.3)); save(OUT / "efeitos.wav", np.tanh((bus["fx"] + bus["eng"]) * fade))
    rms = lambda x: 20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9)
    for i in range(8):  # voz contra o fundo, em cada cena
        a, b = int(C[i] * SR), int(C[i + 1] * SR); v = mix(duck, voice) - mix(duck, zero)
        print("cena", i + 1, "voz", round(rms(v[a:b]), 1), "fundo", round(rms(mix(duck, zero)[a:b]), 1))
