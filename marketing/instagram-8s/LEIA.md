# Vídeo de 8 s (1080x1920, 30 qps, 240 quadros), sem som
1. `node quadros.js quadros` (Playwright; para usar um Chrome já instalado, defina NAVEGADOR com o caminho dele).
2. `ffmpeg -framerate 30 -i quadros/%04d.jpg -c:v libx264 -crf 16 -pix_fmt yuv420p -movflags +faststart raiox-motor-8s.mp4`
`filme.py` refaz o `filme.html`. Seis quadros já foram conferidos; falta o render completo no PC do Fernando.
