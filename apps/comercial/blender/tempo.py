"""Tempos do comercial: cortes das cenas, fala e palavras. Tudo em segundos."""
FPS = 30
DUR = 35.0
CUTS = [0.0, 3.8, 7.6, 12.1, 16.7, 21.0, 26.0, 30.4, DUR]
VOICE_SPEED = 1.08
# Início da fala no vídeo e trecho útil do áudio bruto (pelo silêncio real, não pelo tempo do texto).
VOICE = [(0.62, 0.05, 3.18), (4.05, 0.02, 3.60), (7.82, 0.01, 4.45), (12.42, 0.02, 4.40), (17.10, 0.01, 3.83), (21.50, 0.02, 4.32), (26.25, 0.01, 4.32), (30.72, 0.02, 4.22)]
WORDS = [
    [("Seu", 0.09), ("carro", 0.48), ("pode", 0.84), ("estar", 1.16), ("tentando", 1.40), ("te", 1.76), ("avisar", 1.84), ("de", 2.28), ("alguma", 2.36), ("coisa.", 2.72)],
    [("Com", 0.05), ("o", 0.20), ("CarCheck,", 0.32), ("você", 1.02), ("finalmente", 1.44), ("entende", 2.12), ("o", 2.60), ("que", 2.68), ("ele", 2.80), ("tem", 2.96), ("a", 3.08), ("dizer.", 3.16)],
    [("Conecte", 0.04), ("o", 0.43), ("dispositivo", 0.48), ("ao", 1.12), ("carro", 1.28), ("e", 1.68), ("tenha", 1.80), ("informações", 2.04), ("diretamente", 2.72), ("no", 3.60), ("seu", 3.72), ("celular.", 3.96)],
    [("Identifique", 0.05), ("falhas", 0.80), ("e", 1.36), ("entenda", 1.60), ("o", 2.08), ("que", 2.20), ("elas", 2.36), ("significam,", 2.58), ("sem", 3.40), ("complicação.", 3.72)],
    [("Acompanhe", 0.04), ("informações", 0.62), ("importantes", 1.40), ("do", 1.92), ("seu", 2.08), ("veículo", 2.32), ("em", 2.84), ("tempo", 3.02), ("real.", 3.34)],
    [("E", 0.05), ("veja,", 0.14), ("no", 0.77), ("Raio-X", 0.90), ("em", 1.48), ("3D,", 1.66), ("a", 2.36), ("região", 2.46), ("do", 2.96), ("carro", 3.09), ("ligada", 3.46), ("à", 3.76), ("falha.", 3.92)],
    [("Mais", 0.04), ("conhecimento", 0.30), ("para", 1.04), ("cuidar", 1.24), ("do", 1.60), ("seu", 1.72), ("carro", 2.00), ("e", 2.46), ("tomar", 2.62), ("melhores", 2.98), ("decisões.", 3.50)],
    [("CarCheck.", 0.05), ("Seu", 1.23), ("carro", 1.50), ("fala.", 1.90), ("Agora", 2.87), ("você", 3.34), ("entende.", 3.70)],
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
