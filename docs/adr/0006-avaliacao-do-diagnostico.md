# ADR 0006 — Avaliação do diagnóstico em três dimensões

**Status:** Proposta (correção da revisão do M1, 15/12/2026). Substitui o campo único `outcome` do plano técnico (seção 7.6).

## Contexto

O M1 tinha um desfecho único (`NO_FAULTS_FOUND`, `ATTENTION`, `PARTIAL`, `INCONCLUSIVE`). Como "Atenção" tinha prioridade, um código encontrado escondia que parte da leitura não foi concluída. A revisão do M1 (P1) pediu separar gravidade de completude e definir o significado de cada resposta.

## Decisão

### Estado de cada consulta (`QueryStatus`)

| Estado        | Significado                                                                 | Conta como concluída?                |
| ------------- | --------------------------------------------------------------------------- | ------------------------------------ |
| `ANSWERED`    | A central respondeu com dados válidos. Lista de códigos vazia = sem códigos | Sim                                  |
| `UNSUPPORTED` | Recusa explícita (`7F xx 11/12`) ou PID fora da tabela de suporte           | Só para falhas permanentes (modo 0A) |
| `NO_DATA`     | O adaptador respondeu `NO DATA`: nenhuma central respondeu                  | Não                                  |
| `TIMEOUT`     | Nem o adaptador respondeu no prazo                                          | Não                                  |
| `INVALID`     | Resposta que não conseguimos interpretar com segurança                      | Não                                  |
| `NOT_RUN`     | Planejada e não executada (cancelamento ou queda)                           | Não                                  |

`NO_DATA`, `TIMEOUT`, `INVALID` e `NOT_RUN` nunca significam "sem códigos". O modo 0A não existe em muitos carros anteriores a 2010, então a recusa explícita é uma resposta válida; os modos 03 e 07 e o PID 01 são obrigatórios no OBD2, então recusa neles deixa a consulta não concluída.

### Dimensões do resultado (`DiagnosticAssessment`)

- **Gravidade** (`severity`), o que foi encontrado:
  - `ATTENTION`: algum código lido, ou luz de injeção acesa. Luz acesa sem código lido tem dois casos distintos: `milOnWithoutCodes` (modos 03 e 07 responderam vazio) e `milOnCodesUnread` (03 ou 07 não concluído, por exemplo cancelado antes; não se sabe se há códigos). O texto nunca diz "o carro não informou códigos" no segundo caso.
  - `NO_CODES_DETECTED`: modos 03 e 07 respondidos sem códigos e luz não acesa.
  - `UNKNOWN`: nada encontrado, mas 03 ou 07 não foram respondidos.
  - `POTENTIALLY_SERIOUS`: reservado; nenhuma regra o emite até o catálogo revisado (M4).
- **Completude** (`completeness`), quanto foi lido. Só considera as consultas de falha (PID 01, modos 03, 07 e 0A); leituras como temperatura não entram:
  - `INCONCLUSIVE`: nem 03 nem 07 respondidos.
  - `PARTIAL`: alguma consulta de falha planejada não concluída, ou execução diferente de `COMPLETED`.
  - `COMPLETE`: todas concluídas e execução normal.
- **Execução** (`execution`): `COMPLETED`, `CANCELLED` ou `FAILED` (queda de conexão). O que já foi lido antes de uma queda é preservado.
- `incomplete` lista cada consulta de falha não concluída com o motivo, para a tela mostrar.

### Apresentação

O topo do resultado mostra sempre o selo de gravidade e, quando não forem normais, os selos de completude e de execução. O verde só aparece com `NO_CODES_DETECTED` e `COMPLETE`.

## Alternativas consideradas

- Manter o desfecho único com mais valores (`ATTENTION_PARTIAL`...): combinações explodem e a UI precisaria decodificar.
- Calcular completude também sobre leituras de sensores: um carro que não informa tensão ficaria sempre "incompleto" sem que isso afete a detecção de falhas. Leituras indisponíveis aparecem na própria linha ("Indisponível", "Sem resposta").

## Consequências

- `assessDiagnostic` (obd-core, TypeScript puro) é a única fonte da regra, com testes para cada cenário da revisão.
- O M2 precisa mapear as respostas brutas do ELM327 para `QueryStatus` (`NO DATA`, `7F`, `?`, timeout).

## Adendo (15/12/2026): autotestes da central

Os monitores de prontidão (bytes B–D do PID 01, já na allowlist; nenhum comando novo) entram no
resultado como `readiness`, com origem e estado como qualquer leitura. Eles **não mudam** a
gravidade, a completude nem a execução: monitor incompleto não é defeito. O app só mostra um aviso
informativo ("pode indicar códigos apagados há pouco") quando 2 ou mais monitores não contínuos
estão incompletos. Verificações antigas do histórico, sem o campo, aparecem como `NOT_REQUESTED`.

Atualização (15/12/2026): com esse aviso ativo, o topo do resultado repete o aviso e usa o tom
informativo (azul) em vez do verde de "Sem códigos de falha". A gravidade registrada continua a
mesma; só a apresentação deixa de sugerir que está tudo verde num carro que pode ter tido os
códigos apagados.

## Adendo (17/12/2026): silêncio no modo 0A

No primeiro teste real (Kia Cerato 2011), as falhas confirmadas (03) e pendentes (07) responderam
sem códigos, mas o modo 0A ficou sem resposta (`NO DATA`) em vez de recusar com `7F 0A 11`. A
regra original marcava a leitura como "incompleta" e o resumo mostrava "Não lidos", embora os
códigos tivessem sido lidos.

Regra nova: `NO_DATA` no modo 0A conta como concluída **somente** quando 03 e 07 foram
`ANSWERED` na mesma verificação (a comunicação estava funcionando). Nesse caso o resultado leva a
limitação `PERMANENT_DTCS_NO_REPLY`, mostrada ao usuário, e nunca afirma que não há falhas
permanentes. `TIMEOUT`, `INVALID` e `BUS_ERROR` no 0A continuam deixando a leitura parcial, e o
silêncio no 0A com 03 ou 07 sem resposta também. Nenhum comando novo.
