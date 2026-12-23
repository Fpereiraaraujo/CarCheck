#!/bin/bash
# Renderiza as 8 cenas em duas passadas: primeiro 15 quadros por segundo, depois os que faltam. Pode ser retomado.
# Uso: tudo.sh <saida> <escala%> <amostras> [python com bpy]
cd "$(dirname "$0")"; PY=${4:-/home/user/bl/bin/python}
for passo in 2 1; do for c in 2 4 1 3 5 6 7 8; do $PY animacao.py "$1" "$2" "$3" $passo c$c 2>&1 | grep -E "^ok|Error"; done; done
