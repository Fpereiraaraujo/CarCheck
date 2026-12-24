"""Tempos do comercial: cortes das cenas, fala e palavras. Tudo em segundos."""
FPS = 30
DUR = 35.0
CUTS = [0.0, 3.8, 7.6, 12.1, 16.7, 21.0, 26.0, 30.4, DUR]
VOICE_SPEED = 1.10
# Início da fala no vídeo e trecho útil do áudio bruto (pelo silêncio real, não pelo tempo do texto).
VOICE = [(0.62, 0.05, 3.2), (3.88, 0.05, 4.15), (7.82, 0.0, 4.51), (12.4, 0.06, 4.43), (17.1, 0.08, 4.12), (21.45, 0.0, 4.44), (26.25, 0.08, 4.39), (30.68, 0.0, 4.49)]
WORDS = [
    [("Seu", 0.09), ("carro", 0.47), ("pode", 0.85), ("estar", 1.04), ("tentando", 1.38), ("te", 1.76), ("avisar", 1.90), ("de", 2.28), ("alguma", 2.36), ("coisa.", 2.72)],
    [("Com", 0.09), ("o", 0.20), ("RaioX", 0.30), ("Motor,", 1.00), ("você", 1.50), ("finalmente", 1.95), ("entende", 2.70), ("o", 3.16), ("que", 3.22), ("ele", 3.28), ("tem", 3.45), ("a", 3.60), ("dizer.", 3.70)],
    [("Conecte", 0.04), ("o", 0.45), ("dispositivo", 0.52), ("ao", 1.12), ("carro", 1.36), ("e", 1.72), ("tenha", 1.85), ("informações", 2.10), ("diretamente", 2.76), ("no", 3.66), ("seu", 3.78), ("celular.", 4.00)],
    [("Identifique", 0.10), ("falhas", 0.85), ("e", 1.46), ("entenda", 1.60), ("o", 2.10), ("que", 2.18), ("elas", 2.30), ("significam,", 2.55), ("sem", 3.40), ("complicação.", 3.72)],
    [("Acompanhe", 0.12), ("informações", 0.63), ("importantes", 1.50), ("do", 2.14), ("seu", 2.26), ("veículo", 2.50), ("em", 3.04), ("tempo", 3.22), ("real.", 3.55)],
    [("E", 0.03), ("veja,", 0.13), ("no", 0.78), ("Raio-X", 0.92), ("em", 1.50), ("3D,", 1.69), ("a", 2.42), ("região", 2.54), ("do", 2.94), ("carro", 3.14), ("ligada", 3.50), ("à", 3.85), ("falha.", 3.98)],
    [("Mais", 0.12), ("conhecimento", 0.37), ("para", 1.08), ("cuidar", 1.33), ("do", 1.74), ("seu", 1.86), ("carro", 2.05), ("e", 2.60), ("tomar", 2.76), ("melhores", 3.10), ("decisões.", 3.66)],
    [("RaioX", 0.05), ("Motor.", 0.78), ("Seu", 1.59), ("carro", 1.88), ("fala.", 2.28), ("Agora", 3.05), ("você", 3.62), ("entende.", 3.90)],
]


def words(i):
    """Palavras da cena i com início e fim no vídeo."""
    at, a, b = VOICE[i]
    t = [at + (w[1] - a) / VOICE_SPEED for w in WORDS[i]] + [at + (b - a) / VOICE_SPEED]
    return [(w[0], round(t[k], 3), round(t[k + 1], 3)) for k, w in enumerate(WORDS[i])]


def when(i, k):
    """Momento da palavra k, contado do começo da cena i."""
    return words(i)[k][1] - CUTS[i]


if __name__ == "__main__":
    import json, sys
    out = {"fps": FPS, "dur": DUR, "cuts": CUTS, "words": [words(i) for i in range(8)]}
    json.dump(out, open(sys.argv[1], "w"), ensure_ascii=False)
    for i in range(8):
        print(i + 1, CUTS[i], words(i)[0][1], words(i)[-1][2], CUTS[i + 1])
