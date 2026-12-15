# ADR 0003 — Núcleo OBD em TypeScript puro e camadas

**Status:** Aceita (M0, 15/12/2026)

## Contexto

A comunicação com o scanner precisa ser testável sem hardware, trocar de transporte (simulado, BLE, futuramente outros) e nunca depender da interface.

## Decisão

`packages/obd-core` é TypeScript puro, sem React, React Native ou Expo, organizado em camadas:

1. Transporte (porta `Transport`; implementações ficam fora do núcleo)
2. Protocolo do adaptador (ELM327: enquadramento, fila, timeout, cancelamento)
3. Protocolo automotivo (`ObdSession`, modos SAE J1979)
4. Decodificação (funções puras)
5. Motor de diagnóstico determinístico

A interface consome apenas tipos de resultado; a IA (M5) fica no backend e não acessa a sessão.

Garantias automáticas:

- Regra de lint `no-restricted-imports` bloqueia `react`, `react-native`, `expo*` e `@expo/*` dentro do núcleo.
- `any` explícito proibido no núcleo.
- Teste `packages/obd-core/test/architecture.test.ts` prova que as regras estão ativas.
- Testes do núcleo rodam em Node puro (Vitest).

## Alternativas

- Lógica OBD dentro do app: acopla à UI e ao React Native, dificulta testes.
- Classes com herança para adaptadores: preferimos dados (`AdapterProfile`) + funções.

## Consequências

- Dois executores de teste (Vitest no núcleo, Jest no app).
- O núcleo pode ser reaproveitado numa ferramenta de linha de comando no M3.
