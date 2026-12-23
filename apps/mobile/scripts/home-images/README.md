# Imagens do carro na tela inicial

`car-solid.webp`, `car-xray.webp` e `engine-xray.webp` saem do modelo 3D do próprio projeto (`packages/car-xray`). Não há imagem de terceiros.

Para gerar de novo, trabalhe numa cópia do pacote, porque o `render.patch` só serve para estas imagens (fundo transparente e lataria opaca) e não deve entrar no app:

```sh
cp -r packages/car-xray /tmp/car && cp apps/mobile/scripts/home-images/* /tmp/car
ln -s "$PWD/node_modules" /tmp/car/node_modules
cd /tmp/car && patch -p1 < render.patch
node render.mjs                      # precisa do playwright com Chromium
python3 images.py <repo>/apps/mobile/assets/images   # precisa de pillow e numpy
```
