# ADR 0010 — Sensores extras do modo 01 para o Ao vivo (Esportivo e Avançado)

**Status:** Aprovada pelo Fernando em 17/12/2026 (card) e implementada na branch `m4/redesign`. Falta a revisão independente antes do merge (ADR 0004).

## Contexto

O guia visual de 17/12 (telas 03 e 04) pede, no Esportivo e no Avançado, temperatura de admissão, pressão no coletor (MAP), fluxo de ar (MAF), um filtro "Emissões" e a escolha de outros indicadores compatíveis. Hoje o Ao vivo só tem 6 sensores (0C, 0D, 05, 04, 11, 42). Ficou combinado em 17/12 que os modos novos usam só esses 6 até uma ADR de novos PIDs ser aprovada.

Todos os pedidos abaixo são do modo 01 do SAE J1979, só de leitura, iguais aos que o app já usa. Nenhum aciona nada no carro.

| Pedido | PID  | O que é                                 | Fórmula (A, B = bytes) | Unidade | Faixa       | Filtro   |
| ------ | ---- | --------------------------------------- | ---------------------- | ------- | ----------- | -------- |
| `010B` | 0x0B | Pressão absoluta no coletor de admissão | A                      | kPa     | 0 a 255     | Motor    |
| `010F` | 0x0F | Temperatura do ar de admissão           | A − 40                 | °C      | −40 a 215   | Motor    |
| `0110` | 0x10 | Fluxo de ar (MAF)                       | (256·A + B) / 100      | g/s     | 0 a 655,35  | Motor    |
| `010E` | 0x0E | Avanço da ignição (cilindro 1)          | A / 2 − 64             | °       | −64 a 63,5  | Motor    |
| `0106` | 0x06 | Correção de combustível curta, banco 1  | (A − 128) · 100 / 128  | %       | −100 a 99,2 | Emissões |
| `0107` | 0x07 | Correção de combustível longa, banco 1  | (A − 128) · 100 / 128  | %       | −100 a 99,2 | Emissões |
| `0133` | 0x33 | Pressão barométrica                     | A                      | kPa     | 0 a 255     | Motor    |

## Decisão proposta

1. Acrescentar os 7 pedidos acima à allowlist do modo 01, pelo mesmo caminho dos atuais (`CommandPolicy.ecu`, texto exato). Nenhum outro comando muda; continuam proibidos modo 04, 08, 09, UDS/KWP, `ATSH`, `ATMA`, `ATPP`.
2. Pedir cada um só quando a tabela de PIDs suportados (`0100`, `0120`, já na allowlist) disser que existe. Sem suporte, o sensor não aparece como cartão vazio; fica na lista do Avançado como "não informado por este carro" (ADR 0005, valor ausente nunca vira zero).
3. Só no Ao vivo, e só quando o sensor está na tela (Esportivo ou Avançado, ou no detalhe/comparação). Entram no rodízio das leituras lentas (`LIVE_SLOW_READINGS`): a rotação e a velocidade continuam a cada ~1 s. Um pedido que não responder 3 vezes seguidas sai do rodízio até a próxima conexão (limite de tentativas pedido no guia).
4. Não entram na verificação completa nem no laudo (não mudam a gravidade, ADR 0006).
5. Sem "turbo" ou "pressão do turbo": calcular MAP − barométrica só faria sentido em carro com turbo confirmado, e o app não sabe isso. Fica fora.
6. Textos: correção de combustível explicada em linguagem simples ("quanto a central está ajustando a mistura"), sem dizer que um valor é "bom" ou "ruim" (varia por carro); nenhuma promessa de diagnóstico.
7. Novas unidades no núcleo: `kpa`, `g/s` e `degree`.

## Alternativas consideradas

- **Ficar só com os 6 atuais (hoje):** Esportivo e Avançado ficam repetitivos e o filtro "Emissões" não tem o que mostrar.
- **Ler todos os PIDs que o carro declara:** cada pedido custa ~400 ms no scanner real (medido no Cerato em 16/12). Dezenas de PIDs deixariam o Ao vivo lento. Rejeitada; a lista fica curta e explícita.
- **Sonda lambda (0x14–0x1B, 0x24–0x2B) e catalisador (0x3C):** úteis para o mecânico, mas confusos para leigos e caros no rodízio. Ficam para outra ADR se fizer falta.

## Riscos

- Leituras novas são só leitura e do mesmo modo 01 já usado: não acionam nada no carro.
- Scanner clone pode demorar mais: o rodízio mede a frequência real e mostra na tela (detalhe do sensor), sem prometer taxa.
- MAF e MAP: alguns carros têm um e não o outro. Tratado pela tabela de suportados.

## Consequências

- Muda `packages/obd-core/src/policy/commands.ts`, `decoder/obd.ts` (7 specs e 3 unidades), `diagnostic/live.ts` (rodízio com os extras pedidos pela tela e descarte após 3 falhas), o simulador (cenários informam os PIDs novos) e o teste que compara a allowlist com as ADRs.
- O app ganha os cartões e as linhas do Avançado, o filtro "Emissões" e a escolha de indicadores no Esportivo.
- O relatório do marco precisa listar a allowlist nova inteira para o revisor conferir.
