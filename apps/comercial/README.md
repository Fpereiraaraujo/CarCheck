# Comercial de lançamento (Reels, 35 s)

Estado: versão com a marca RaioX Motor pronta para o render final (24/12). A versão antiga, com o nome CarCheck, foi aprovada em 23/12 e não deve ser publicada.

- `blender/estudio.py`: scanner conceitual, smartphone genérico, materiais, luz e câmera.
- `blender/carro.py`: carro (o sedã do Raio-X do app), painel e porta OBD2.
- `blender/folha.py`: imagens da folha. `folha/gerar.cjs`: monta o PDF.
- `assets/telas`: capturas do app real com o simulador (branch `claude/project-thread-jp1fy8`, efef29b, com o título "Detalhes da falha").
- `captura/`: como abrir o app no navegador (`app-no-navegador.patch`, só para captura, nunca para o app) e fotografar as telas. Os caminhos são os da máquina de nuvem usada. O app é exportado com `npx expo export --platform web --dev` (sem `--dev` o scanner simulado não aparece); `PORTA` e `SAIDA`/`OUT` escolhem o servidor e a pasta.

## Refazer a folha

```
uv venv -p 3.13 bl && uv pip install -p bl/bin/python bpy==5.3.1 pillow
bl/bin/python blender/marca.py
bl/bin/python blender/folha.py saida 100 26     # escala %, amostras, [nomes]
node folha/gerar.cjs <jpgs> <pasta de saída>    # depois de folha/brilho.py
```

Cycles na CPU: cerca de 45 s por imagem de 1080x1350 com 26 amostras em 4 núcleos.

## Storyboard

`blender/storyboard.py` renderiza um quadro 9:16 por cena; `folha/brilho.py` finaliza; `folha/storyboard.cjs` monta o PDF com tempos, textos e narração.

## Animação, som e montagem

- `blender/tempo.py`: fonte única dos tempos (cortes, falas e palavras). A voz é da ElevenLabs ("CarCheck Narrador 1", a mesma da campanha, `eleven_v4`), uma fala por cena em `assets/voz`; a anterior está em `assets/voz-adam-borges`.
- `blender/animacao.py`: as 8 cenas em função do quadro. `blender/tudo.sh <quadros> <escala%> <amostras>` renderiza tudo e pode ser retomado.
- `som/som.py`: trilha e efeitos por código, voz cortada, mixagem em -14 LUFS. O motor é gravação real de um Civic (CC0).
- `montagem/`: títulos, legendas, marcador e chamada em Remotion.

```
python blender/tudo.py quadros 40 8 2               # prévia; final: 100 e 32 amostras, passo 1 (usa a placa de vídeo, se houver)
python som/som.py som-pronto                       # precisa de numpy, scipy e ffmpeg
python montagem/preparar.py quadros som-pronto publico
cd montagem && npm install && node render.mjs ../publico ../comercial.mp4 1 [semvoz] [semlegenda]
python montagem/srt.py legendas.srt
```

Mudou uma cena? Apague os quadros dela antes de rodar `tudo.sh` de novo: quadro pronto não é refeito.

Remotion é gratuito para pessoas e empresas de até 3 funcionários; acima disso exige licença.

`python entregar.py <quadros> <trabalho> <saída>` faz som, montagem, legendas, capa, corte de 15 s e conferência de uma vez (também no Windows, com `pip install numpy scipy pillow imageio-ffmpeg`). Renderizado no Dell do projeto: vídeo Intel integrado, 75% e 16 amostras, 2 horas.
