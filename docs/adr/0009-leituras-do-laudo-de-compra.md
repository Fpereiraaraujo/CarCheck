# ADR 0009 — Três leituras novas do modo 01 para o laudo de compra

**Status:** Aprovada pelo Fernando em 15/12/2026 e implementada na branch `m4/laudo-compra`. Falta a revisão independente antes do merge (ADR 0004).

## Contexto

O Fernando escolheu começar pelo modo "Vou comprar este carro" com laudo em PDF (análise de concorrentes, 15/12). O maior risco para quem compra um usado é o vendedor apagar os códigos de falha pouco antes da visita. Hoje o app só percebe isso de forma indireta: muitos autotestes da central incompletos (heurística da ADR 0006, adendo dos monitores de prontidão).

O padrão SAE J1979 tem três leituras do modo 01, só de leitura, que respondem a pergunta de forma direta. Elas são as mesmas que FIXD, Car Scanner e outros já leem:

| Pedido | PID  | O que é                                                      | Fórmula (A, B = bytes) | Unidade | Faixa      |
| ------ | ---- | ------------------------------------------------------------ | ---------------------- | ------- | ---------- |
| `0121` | 0x21 | Distância percorrida com a luz da injeção acesa              | 256·A + B              | km      | 0 a 65.535 |
| `0131` | 0x31 | Distância percorrida desde que os códigos foram apagados     | 256·A + B              | km      | 0 a 65.535 |
| `014E` | 0x4E | Tempo com o motor ligado desde que os códigos foram apagados | 256·A + B              | minutos | 0 a 65.535 |

## Decisão proposta

1. Acrescentar `0121`, `0131` e `014E` à allowlist do modo 01, pelo mesmo caminho dos PIDs atuais (`CommandPolicy.ecu`, texto exato conferido pela fila). Nenhum outro comando muda.
2. Pedir cada uma só quando a tabela de PIDs suportados (`0120`, `0140`) disser que existe. Sem suporte, a leitura fica `UNSUPPORTED`, nunca zero (ADR 0005).
3. Ler só na verificação completa, não em dados ao vivo (são valores que mudam devagar).
4. No laudo de compra e no resultado:
   - `0131` e `014E` abaixo de um limite (`RECENT_CLEAR_MAX_KM = 200` **ou** `RECENT_CLEAR_MAX_MINUTES = 300`, em `apps/mobile/src/features/purchase/purchaseReport.ts`) viram ponto de atenção: "os códigos foram apagados há pouco (X km atrás)". O texto lembra que trocar ou desligar a bateria também zera esses contadores em alguns carros.
   - `0121` acima de zero vira ponto de atenção: "o carro rodou X km com a luz da injeção acesa".
   - Valor em 65.535 é mostrado como "65.535 km ou mais" (o contador para no máximo).
   - Nada disso muda a gravidade da verificação (ADR 0006): é informação para quem compra.
5. A heurística dos autotestes continua: ela funciona em carros que não informam esses PIDs.

## Alternativas consideradas

- **Só a heurística dos autotestes (hoje):** indireta e sem número. Um vendedor pode rodar alguns dias até os autotestes fecharem. Rejeitada como única fonte.
- **Hodômetro pela central (PID 0xA6):** só existe em carros mais novos (a partir de cerca de 2019) e pouco usado no Brasil; o Cerato 2011 não deve ter. Fica para outra ADR se fizer falta.
- **Quilometragem gravada em módulos (painel, ABS) para detectar adulteração:** exige UDS/KWP por marca, proibido (CLAUDE.md). Rejeitada.
- **Modo 02 (freeze frame) e modo 06 (resultados dos testes):** úteis para o mecânico, mas não para esta pergunta. Ficam para a ADR seguinte.

## Riscos

- Leituras novas são só leitura e do mesmo modo 01 já usado: não acionam nada no carro.
- Carro antigo ou clone de ELM327 pode não responder: tratado como `UNSUPPORTED`/`TIMEOUT`, com o laudo dizendo que não deu para conferir.
- Os limites (200 km, 300 min) são proposta sem validação com dados reais. Ficam como constantes nomeadas e vão para o relatório do marco; revisar depois do teste no Cerato.

## Consequências

- Muda `packages/obd-core/src/policy/commands.ts`, o decodificador de PIDs, o simulador (cenário "códigos apagados" passa a informar 0x31 e 0x4E baixos) e o teste que compara a allowlist com a ADR.
- O relatório do marco precisa listar a allowlist nova inteira, para o revisor conferir.
- Até a aprovação, o laudo de compra funciona sem essas leituras, usando só os autotestes.
