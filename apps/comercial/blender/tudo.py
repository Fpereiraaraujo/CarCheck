"""Renderiza as 8 cenas em qualquer sistema. Pode parar e rodar de novo: quadro pronto é pulado.
Uso: python tudo.py <saida> <escala%> <amostras> [passo] [cenas, ex.: c1,c6]"""
import subprocess, sys, time
from pathlib import Path

out, pct, spp = sys.argv[1:4]
step = sys.argv[4] if len(sys.argv) > 4 else "1"
scenes = sys.argv[5].split(",") if len(sys.argv) > 5 else [f"c{i}" for i in range(1, 9)]
here = Path(__file__).parent
t0 = time.time()
for c in scenes:
    for attempt in range(3):  # se a placa cair no meio, continua de onde parou
        r = subprocess.run([sys.executable, str(here / "animacao.py"), str(Path(out).resolve()), pct, spp, step, c], cwd=here)
        if r.returncode == 0:
            break
    print(f"cena {c}: codigo {r.returncode}, {len(list(Path(out).glob('q-*.png')))} quadros, {(time.time() - t0) / 60:.1f} min", flush=True)
