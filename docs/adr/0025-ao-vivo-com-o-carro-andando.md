# ADR 0025 — Ao vivo e HUD continuam lendo com o carro andando

**Status:** Pedida pelo Fernando em 22/12/2026 ("quero remover isso do carro parar de ler andando"), implementada na branch `claude/project-thread-yygdhn`. Falta a revisão independente. Nenhum comando novo é enviado ao carro e a allowlist não muda.

Substitui a pausa do Ao vivo por velocidade (achado P1-03 da revisão M2–M4) e o que as ADRs 0016 e 0023 dizem sobre ela.

## Contexto

O Ao vivo parava acima de 3 km/h, e também quando o carro não informava a velocidade. O motivo era a distração do motorista, não o carro: são as mesmas leituras do modo 01 que o diário, o consumo e o monitoramento já fazem com o carro andando. Na prática, quem está no banco do passageiro ficava sem ver nada, e um carro que não informa a velocidade não tinha Ao vivo.

## Decisão

1. **O Ao vivo e o HUD leem e mostram números com o carro parado, andando ou sem velocidade informada.** A velocidade é a primeira leitura de cada rodada. Os estados de pausa por movimento deixam de existir.
2. **Aviso curto no lugar do bloqueio:** "Dirigindo, deixe o celular com o passageiro."
3. **Interações complexas continuam travadas em movimento.** No Raio-X os números seguem, mas girar, abrir peças, trocar de modo e ligar o som esperam o carro parar. Velocidade desconhecida conta como "não sei" e também trava. Depois de sair do Ao vivo com o carro andando, a trava vale por mais 2 minutos.
4. **A conversa com a IA e a pré-compra continuam só com o carro parado.**
5. **O que escreve ou testa não muda.** Apagar códigos (ADRs 0011, 0018 e 0024) e os resultados dos testes (modo 06, ADR 0013) continuam exigindo velocidade 0 lida na hora. Essas conferências ficam na `ObdSession` e não dependiam da pausa do Ao vivo.
6. **Diário, consumo, desempenho e monitoramento ficam como estão**, sem números na tela durante o trajeto.

## Alternativas

- **Manter a pausa:** contraria o pedido e tira o recurso de quem é passageiro.
- **Perguntar "você é o passageiro?":** mais um toque, e a resposta não prova nada. Pode ser reavaliada se a revisão ou uma loja de aplicativos pedir.

## Consequências

- O motorista pode ver números andando. O risco de distração aumenta e fica só com o aviso; é o ponto principal para a revisão.
- O `CLAUDE.md` foi ajustado: a frase que proibia números na tela em movimento agora abre a exceção do Ao vivo, do HUD e do Raio-X.
- A regra dos testes físicos não muda: nós não testamos com o carro em movimento. O comportamento foi conferido no simulador; falta observar num carro real.
