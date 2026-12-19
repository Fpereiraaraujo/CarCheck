# ADR 0013 — Foto da falha (modo 02) e testes da central (modo 06), só leitura

**Status:** Proposta (19/12/2026). Item 2 do plano "Car Scanner x CarCheck". Aguarda aprovação do Fernando; depois, revisão independente antes do merge (ADR 0004). Nenhum código desta ADR foi escrito ainda.

## Contexto

Hoje o app diz **qual** código está gravado (modo 03/07), mas não **em que situação** ele apareceu nem **o quanto perto do limite** a central está. Car Scanner, BlueDriver e OBDeleven mostram as duas coisas, e é o que um mecânico olha primeiro:

- **Modo 02 (freeze frame / "foto da falha"):** a central guarda os valores dos sensores no instante em que acendeu a luz (rotação, velocidade, temperatura, carga, correção de mistura). Ajuda a separar "falhou frio, em marcha lenta" de "falhou quente, na estrada".
- **Modo 06 (resultados dos autotestes):** o resultado numérico, com mínimo e máximo, dos testes que a central roda sozinha (catalisador, sondas lambda, EVAP, falha de ignição por cilindro). Mostra um problema **antes** de virar código, e é o jeito mais honesto de dizer "perto do limite" sem inventar nota.

Os dois são serviços padronizados de **leitura** da SAE J1979, iguais ao modo 01 em risco: não mudam nada na central.

## Decisão

1. Entram na allowlist de leitura (`READ_REQUESTS`), com o mesmo tipo `AllowedCommand` de hoje, sem texto livre:
   - `020200` — qual código gerou a foto (quadro 0).
   - `02xx00` para a lista fechada dos PIDs que o app já lê no modo 01 e que a central disser suportar (`020000`, `022000`, `024000` para os mapas de suporte do quadro 0). Só quadro `00`.
   - `0600` e os mapas de suporte `0620`, `0640`, `0660`, `0680`, `06A0`, `06C0`, `06E0`.
   - `06xx` só para MIDs da lista fechada: sondas `01`–`10`, catalisador `21`–`24`, EGR e VVT `31`–`38`, EVAP `39`–`3D`, falha de ignição `A1`–`A8` (cilindros 1–8).
2. Modo 06 é decodificado só no formato CAN (resposta `46 MID TID UASID valor mín máx`), com a tabela de unidades (Unit and Scaling ID) da J1979. Fora do CAN, ou UASID desconhecido, a tela mostra "não deu para interpretar" e o bruto vai só para a gravação.
3. Quando rodar:
   - modo 02: na verificação, **só se** houver código gravado (`03` com resposta) e a central disser suportar; uma rodada só.
   - modo 06: botão "Ver testes da central" no Diagnóstico, com o carro parado (mesma conferência de velocidade do Ao vivo). Não roda no Ao vivo.
4. Texto: a foto mostra valores e a hora relativa ("quando a luz acendeu"), sem julgar. Nos testes, "Dentro do limite / Fora do limite / Sem resultado" por teste, com o mín/máx da própria central; **nada de nota 0–100 nem "carro saudável"**. Valor ausente continua "—".
5. Laudo de compra (ADR 0009): a foto da falha entra como dado técnico; teste do modo 06 "fora do limite" entra como achado de atenção. Apagar códigos (ADR 0011) apaga também a foto e os resultados; o laudo já avisa quando o app apagou.

## Alternativas

- **Ler todos os PIDs do modo 02 e todos os MIDs do 06 (como o Car Scanner):** mais dados, mas lista aberta e mais tempo de conversa com um scanner lento (~400 ms por pedido). Rejeitada; dá para ampliar a lista depois.
- **Só modo 02:** mais simples, mas o 06 é o que antecipa problema (catalisador, falha de ignição) sem código. Mantidos os dois.

## Consequências

- Testes: política (comandos novos aceitos, `02` com quadro diferente de `00` e `06` com MID fora da lista recusados), parser do 02 e do 06 (incluindo UASID desconhecido e resposta não CAN), simulador com foto e testes no cenário `apagar-codigos` e num novo cenário de catalisador no limite.
- Tempo extra: modo 02 ≈ 8 pedidos só quando há código; modo 06 ≈ 10–25 pedidos, só quando a pessoa pede.
- O Cerato 2011 pode não responder ao 06 ou responder fora do padrão: a tela diz "a central não respondeu" e a gravação ajuda a ajustar.
