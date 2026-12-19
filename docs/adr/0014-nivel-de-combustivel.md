# ADR 0014 — Nível de combustível (PID 0x2F) para a central de alertas

**Status:** Aprovada pelo Fernando em 19/12/2026 (card "Liberar o 012F") e implementada na branch `claude/project-thread-ycz1xw`. Falta a revisão independente antes do merge (ADR 0004).

## Contexto

A central de alertas (pedido de 19/12) precisa avisar quando o combustível está acabando. O app não lê o nível do tanque: o pedido `012F` não está na allowlist. É um pedido do modo 01 do SAE J1979, só de leitura, igual aos que o app já usa.

| Pedido | PID  | O que é                    | Fórmula (A = byte) | Unidade | Faixa   |
| ------ | ---- | -------------------------- | ------------------ | ------- | ------- |
| `012F` | 0x2F | Nível de entrada do tanque | A · 100 / 255      | %       | 0 a 100 |

## Decisão

1. Acrescentar `012F` à allowlist (`CommandPolicy.ecu('FUEL_LEVEL')`, texto exato). Nada mais muda na allowlist.
2. Pedir só quando a tabela de suportados (`0120`) disser que existe. Sem suporte, o app mostra "este carro não informa o nível de combustível" e o alerta de combustível fica indisponível. Nunca vira zero nem "tanque vazio".
3. Entra na verificação completa (uma leitura a mais, ~400 ms no scanner real) e no rodízio das leituras lentas do Ao vivo (`LIVE_SLOW_READINGS`), para a central acompanhar o nível enquanto o Ao vivo estiver aberto. Não muda a gravidade da verificação (ADR 0006).
4. O valor é o que a central informa, sem calibração. A boia oscila em curvas, subidas e logo após abastecer: a central de alertas só dispara com várias leituras válidas seguidas e usa histerese.
5. Autonomia em km não é calculada: exigiria consumo confiável e capacidade do tanque, que o app não tem validados.

## Alternativas consideradas

- **Combustível informado pelo usuário:** não acompanha o nível real; descartado como fonte de alerta.
- **Calcular autonomia com consumo médio:** falsa precisão sem capacidade do tanque e consumo medido. Fica para quando o consumo (km/l) estiver validado.

## Riscos

- Muitos carros mais antigos (possivelmente o Cerato 2011) não informam 0x2F. Tratado pela tabela de suportados; precisa ser conferido no carro real.
- Só leitura: não aciona nada no carro.

## Consequências

- Muda `packages/obd-core/src/policy/commands.ts`, `decoder/obd.ts`, `diagnostic/engine.ts` (plano da verificação), `diagnostic/live.ts` (base e rodízio), o simulador (0x2F nos cenários, cenário "combustivel-baixo") e o teste que compara a allowlist com as ADRs.
