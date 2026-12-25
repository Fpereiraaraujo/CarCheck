# ADR 0030 — O Raio-X aponta todo problema que o app encontra

Status: aceita. Pedido do Fernando em 25/12/2026: "no diagnóstico da minha bateria nesse raio-x não apareceu; se isso não apontar realmente o erro, só vira uma vitrine bonita". Muda a regra de cores da ADR 0023.

## Contexto

O Raio-X só acendia peças por código de falha e por alerta crítico. Teste de bateria reprovado, leitura fora do limite, luz marcada pela pessoa e troca vencida ficavam em outras telas. Sem verificação, a tela abria no Explorar e não dizia nada. O mesmo carro tinha histórias diferentes no Início ("Normal"), no teste ("fraca") e no 3D (nada).

## Decisão

- `src/features/xray/findings.ts` junta os **achados** num lugar só, sem React. Início, Diagnóstico, Análise e Raio-X usam a mesma lista (`useFindings`).
- De onde vêm, sem limite novo e sem comando novo no carro:

  | Origem                 | Regra (já existente)                                                      | Peças                                      |
  | ---------------------- | ------------------------------------------------------------------------- | ------------------------------------------ |
  | Teste de bateria       | tom do próprio teste, medida por medida                                   | bateria, motor de partida, alternador      |
  | Leitura da verificação | 112 °C; menos de 12 V ou mais de 15 V; menos de 12,8 V com o motor ligado | arrefecimento, bateria, alternador         |
  | Alertas ativos         | críticos e comuns (menos tanque baixo, que não é defeito)                 | `partsForAlert`                            |
  | Luzes do painel        | marcadas pela pessoa naquela verificação                                  | peça da luz, dizendo quem informou         |
  | Trocas vencidas        | `carStatus` da Manutenção; diz quando o intervalo é genérico              | óleo, filtro, freio, arrefecimento e etc.  |
  | Luz acesa sem código   | `milOnWithoutCodes`                                                       | nenhuma: a linha diz que não dá para saber |

- **Cores:** vermelho para alerta crítico, medida reprovada e luz vermelha; amarelo para código e ponto de atenção. Sempre com texto: "Aviso crítico", "Problema encontrado", "Investigar", "Ponto de atenção".
- **Um achado por assunto.** Alerta e teste falando da mesma carga viram uma linha, a mais grave.
- **Validade:** só dado do mesmo carro e da mesma origem, de até 30 dias. Teste bom mais novo apaga o ruim; "não medido" não apaga. Bateria trocada depois do teste também apaga.
- **Separação:** verificação antiga do histórico e carro em avaliação de compra falam só delas mesmas.
- "Nenhuma falha registrada" não é título da tela quando existe achado.
- A IA recebe o último teste de bateria e as luzes marcadas, só reais e do carro em uso.

## Consequências

O achado indica onde olhar, não a peça a trocar: cada um mostra a medida, a data e a conferência a pedir. As causas são conhecimento geral de oficina e aguardam a revisão de um mecânico. Problema que nenhum teste do app mede continua invisível, e a tela não afirma o contrário.
