# ADR 0005 — Proveniência de dados e separação simulado/real

**Status:** Aceita (M0, 15/12/2026). Implementação: M1/M2.

## Contexto

Vamos desenvolver com simulador antes do scanner chegar. Dado simulado não pode ser confundido com diagnóstico real, nem em tela, nem em histórico, nem em marketing.

## Decisão

- Todo dado tem `origin: 'SIMULATED' | 'REPLAY' | 'REAL'`, definido pelo transporte e copiado para cada leitura e resultado. Nenhum chamador escolhe a origem.
- A UI mostra a faixa "Dados simulados" sempre que `origin !== 'REAL'`, a partir desse campo.
- O simulador fica num pacote separado (`packages/obd-sim`, M2) e só entra no app pela raiz de composição.
- Toda leitura tem estado obrigatório (`OK`, `UNSUPPORTED`, `TIMEOUT`, `INVALID`, `STALE`, `NOT_REQUESTED`); valor ausente nunca vira zero.

## Consequências

- Testes automatizados verificam a faixa em cada tela com dado simulado.
- No histórico (M4), resultados simulados ficam fora da garagem ou separados.
