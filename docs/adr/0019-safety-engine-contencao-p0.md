# ADR 0019 — contenção P0 da comunicação automotiva

**Status:** aceita para implementação por Fernando, conforme especificação Safety Engine.

## Decisão

- Nenhum perfil de adaptador, revisão, firmware e veículo recebeu validação física. Toda conexão e transmissão REAL ficam bloqueadas, inclusive pelo núcleo, fila, transportes BLE/SPP, drivers e ponte ClassicSerial. Não existe flag de debug ou remota que libere o bloqueio.
- A fábrica continua permitindo somente simulador em desenvolvimento. O replay continua offline e identificado. No aplicativo, operações de limpeza DTC (04) e descoberta proprietária de ABS, SRS e câmbio ficam suspensas inclusive no simulador. Os identificadores históricos não concedem autorização de transmissão.
- Requisições com origem desconhecida não são aceitas pelo núcleo. A fila mantém serialização, cancelamento e descarte de respostas atrasadas. Falhas encerram a fila. Background cancela operações, encerra a viagem e desconecta a sessão; retorno não reativa a conexão.
- As decisões anteriores 0011, 0012 e 0016 ficam suspensas para transmissão física até validação específica. O modo 04 e a descoberta proprietária ficam bloqueados também na execução offline. A UI explica a indisponibilidade e preserva evidências.
- A reativação exige perfil de compatibilidade, gates G0/G1 para software, G2 para hardware e G3 em veículo parado supervisionado. Movimento e uso contínuo dependem de G4. Nenhuma alegação de proteção elétrica ou saúde veicular decorre desta decisão.

## Escopo

Esta contenção não valida scanner, firmware, automóvel ou rede CAN. A especificação de engenharia e medição física permanece pendente. Fila limitada/deduplicada, registro de compatibilidade detalhado e monitor de comunicação avançado permanecem no backlog P1.
