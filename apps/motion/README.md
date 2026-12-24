# RaioX Motor: campanha em motion design 3D (35 s)

Vídeo vertical 1080 × 1920, 30 quadros por segundo, feito em código com Remotion, React, TypeScript e Three.js. O mesmo quadro sai sempre igual.

## Rodar

```bash
npm install
npm run previa                                   # abre o Remotion Studio
node ferramentas/render.mjs filme.mp4            # final: 1080 × 1920, 24 amostras por quadro
node ferramentas/render.mjs teste.mp4 escala=0.5 amostras=6 processos=4
node ferramentas/render.mjs filme-sem-voz.mp4 semvoz
node ferramentas/render.mjs filme-limpo.mp4 semlegendas
node ferramentas/quadros.mjs pasta 540 6 t=0.5,16.4   # fotos rápidas, sem o Remotion
```

Com placa de vídeo, defina `GPU=d3d11` (Windows) ou `GPU=metal` (Mac) antes do comando. Sem ela, o processador faz o trabalho, só que bem mais devagar.

Para tirar várias versões sem desenhar o 3D de novo, renderize os quadros uma vez e monte por cima deles. Se parar no meio, o mesmo comando continua de onde estava:

```bash
node ferramentas/quadros.mjs public/quadros 1080 24 0-1050
node ferramentas/render.mjs filme.mp4 prontos
node ferramentas/render.mjs filme-sem-voz.mp4 prontos semvoz
```

Peças derivadas:

```bash
LENTE=34 node ferramentas/quadros.mjs capa 1080 48 t=4.7 && python ferramentas/capa.py capa/0141.jpg capa.png
node ferramentas/render.mjs corte-15s.mp4 prontos corte15
python ferramentas/legendas.py legendas.srt
node ferramentas/modelos.mjs pasta                # modelos 3D em GLB
```

## Trocar a voz

1. Ponha a gravação nova em `public/voz/narracao-bruta.mp3`.
2. `python ferramentas/voz.py` corta nos silêncios e grava `src/audio/marcadores.json`.
3. `python ferramentas/som.py` refaz trilha, efeitos e mixagem em cima dos marcadores novos.

As cenas leem os mesmos marcadores, então imagem e som acompanham a voz. Python precisa de `numpy` e `scipy`, além do `ffmpeg`.

## Trocar o nome do produto

`python ferramentas/marca.py "Nome" "Nome da IA" [simbolo.png]` refaz a estampa do scanner, as letras 3D, a legenda e a capa. As telas em `public/telas` são capturas do app: troque os arquivos e confira os recortes em `LiveTelemetry.ts` e `AIExplanation.ts`. A voz é à parte: grave de novo só as frases que dizem o nome (`public/voz/narracao-nome.mp3`).

Nome atual: RaioX Motor (símbolo em `ferramentas/originais/simbolo-raiox.png`). Quadros em que o nome não aparece, e que não precisam ser refeitos: 0-432, 556-709, 797-808 e 871-898.

## Pastas

| Pasta | O que tem |
| --- | --- |
| `src/motion` | Biblioteca de animação: curvas, molas, coreografia, câmera, tipografia 3D e o `Stage`, que soma amostras por quadro (desfoque de movimento, foco, sombra macia e contorno liso) |
| `src/components` | Modelos 3D: carro, motor, volante, central, scanner, celular, cartões recortados da tela do app |
| `src/scenes` | As nove cenas. Cada uma é uma função pura do tempo e pode mostrar a próxima dentro de uma janela (é assim que as transições nascem da própria imagem) |
| `src/overlay` | Legendas e avisos |
| `src/theme` | Cores, luzes e materiais |
| `src/audio` | Marcadores da narração e linha do tempo |
| `src/models/xray` | Geometria do carro do Raio-X do app (cópia de `packages/car-xray`) |

## Reaproveitar a biblioteca

```ts
import { spring } from './motion/springs';
import { track } from './motion/choreography';
import { settle } from './motion/easing';

const k = spring(t - 1.2, 1.8, 0.6);                       // chega com mola em 1,2 s
const x = track(t, [[0, -4], [1.2, 0, settle], [3, 0.5]]);  // posição por marcos de tempo
```

## Direitos

- Fontes Archivo, Michroma e Exo 2: licença OFL.
- Som do motor: gravação de um Civic, CC0. Trilha e efeitos: gerados por `ferramentas/som.py`.
- Voz: criada para a campanha na ElevenLabs.
- Telas: capturas do próprio app com o simulador. Valores e o código P0301 são de exemplo; o scanner é um modelo conceitual.

A narração cita a inteligência artificial. Publique só quando a IA do app estiver ligada para os clientes.

## Campanha 03: "Bonito por fora. E por dentro?" (compra de usado)

Fica inteira em `src/usado` (cenas, tempos, roteiro, composição `RaioXMotorUsedCar`) e `ferramentas/usado`; usa o palco, os modelos e a biblioteca de movimento da 02 sem alterá-los.

1. Voz: `python ferramentas/usado/voz.py`. Som: `python ferramentas/usado/som.py`. SRT: `python ferramentas/usado/legendas.py <saída.srt>`.
2. Fotos de conferência: `FILME=usado node ferramentas/quadros.mjs <pasta> 360 6 t=2.4,9.9`.
3. Final no PC, com placa: `FILME=usado GPU=d3d11 CHROMIUM=<chrome.exe> node ferramentas/quadros.mjs public/quadros-usado 1080 48 0-975`, depois `node ferramentas/usado/entregar.mjs <pasta>`.

As telas em `public/telas/usado` são capturas do app de 24/12 com o carro simulado. O exemplo é sempre P0301.
