# Carros do Início e da Garagem

Cada carro é modelado aqui, do zero, a partir de perfis e medidas (`cars.py`): não há foto, modelo 3D nem emblema de terceiros. O Cerato (2009 a 2012) e a Amarok (2010 a 2016) seguem as medidas públicas de cada um; as outras carrocerias são genéricas.

- `shape.py`: perfis para malha (campo de distância e marching cubes), lentes e rodas.
- `render.py`: desenho no Blender (Cycles), nas 10 cores. Roda no PC do Fernando (regra dele para renderizar).
- `finish.py`: contraste, sombra e WebP de 720 × 461.
- `xray.py` e `xray.mjs`: o mesmo carro em raio-X, com a mecânica de `packages/car-xray`, na mesma câmera.

```sh
python -m venv .venv && .venv/bin/pip install -r requirements.txt   # Python 3.13
for c in cerato amarok hatch compact sedan suv pickup van; do .venv/bin/python render.py $c out --width 1080 --samples 32 --h 0.006; done
.venv/bin/python finish.py out ../../assets/images/cars

# raio-X, com os .npz que o render.py deixou em out
.venv/bin/python xray.py malha out
(cd ../../../.. && node apps/mobile/scripts/car-art/xray.mjs apps/mobile/scripts/car-art/out)   # playwright com Chromium
.venv/bin/python xray.py juntar out ../../assets/images/cars
```

Carro novo: acrescente em `cars.py`, gere as imagens e registre em `src/vehicle/carArt.ts`.
