# Comercial de lançamento (Reels, 35 s)

Estado: direção de arte aprovada em 22/12; storyboard entregue, aguardando aprovação. O vídeo ainda não existe.

- `blender/estudio.py`: scanner conceitual, smartphone genérico, materiais, luz e câmera.
- `blender/carro.py`: carro (o sedã do Raio-X do app), painel e porta OBD2.
- `blender/folha.py`: imagens da folha. `folha/gerar.cjs`: monta o PDF.
- `assets/telas`: capturas do app real com o simulador (branch `claude/project-thread-smuch4`, 959774a).
- `captura/`: como abrir o app no navegador (`app-no-navegador.patch`, só para captura, nunca para o app) e fotografar as telas. Os caminhos são os da máquina de nuvem usada.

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
