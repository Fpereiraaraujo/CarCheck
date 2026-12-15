# ADR 0007 — Isolamento do modo demonstração

**Status:** Proposta (correção da revisão do M1, 15/12/2026). Complementa a ADR 0005 e a decisão D8.

## Contexto

O M1 usa um serviço de demonstração com dados fictícios. A revisão pediu garantir que nenhum resultado simulado possa ser tomado como real e que a demonstração não chegue a um build de produção por descuido, sem depender só das rotas protegidas.

## Decisão

1. **Uma regra, um lugar:** `isDemoAllowed({ isDev })` em `apps/mobile/src/obd/createObdService.ts`. Até o M7 (D8), demonstração só com `__DEV__`.
2. **Fábrica única:** `createObdService` é o único ponto que escolhe o serviço. Sem demonstração e sem scanner (antes do M3), devolve `UnavailableObdService`, que nunca produz resultado e responde a qualquer tentativa com `TRANSPORT_UNAVAILABLE` ("Esta versão ainda não conecta a um scanner de verdade").
3. **Segunda barreira:** o construtor de `DemoObdService` lança erro fora do desenvolvimento.
4. **Identificação explícita:** o estado tem `mode: 'DEMO' | 'UNAVAILABLE' | 'LIVE'` e `origin`. A demonstração é sempre `DEMO`/`SIMULATED`, e cada resultado e leitura carrega `origin: 'SIMULATED'`. A faixa diz "Modo demonstração: dados simulados".
5. **Telas de cenário:** além de `Stack.Protected guard={__DEV__}`, as telas redirecionam para o início quando `useDemoScenario()` é `null`, e a Ajuda só mostra o atalho quando há demonstração.

## Consequências

- Testes cobrem: fábrica nos dois modos; construtor recusando produção; serviço indisponível sem resultado; app inteiro renderizado como produção (sem faixa, sem cenários nem por link direto, mensagem de scanner indisponível); todos os resultados da demonstração marcados como `SIMULATED`.
- No M2 a fábrica passa a montar a sessão do obd-core sobre o simulador (ainda `SIMULATED`); no M3, sobre o Bluetooth (`REAL`).
