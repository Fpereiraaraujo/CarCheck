# ADR 0026 — Diagnóstico expandido e compatibilidade observada

**Status:** Escopo aprovado pelo Fernando em 22/12/2026. Implementação de laboratório proposta; **ativação em transporte real bloqueada até revisão independente e validação.** Nenhuma autorização OEM.

## Contexto

Os 14 sensores do Ao vivo e os resultados de autotestes existentes não cobrem toda a variedade do OBD-II. PIDs padronizados e parâmetros de fabricante são escopos distintos. Suporte depende da central, do protocolo e do que efetivamente responde; marca/modelo/ano não são prova.

## Decisão

1. Aproveitar os mapas 0100/0120/0140 já consultados na conexão. Registrar mapas obtidos e PIDs anunciados, sem sondar novos endereços, sem alterar a negociação de protocolo. Ausência de mapa = desconhecido; bit anunciado = declaração da central, não validação do valor.
2. Catálogo adicional de 17 PIDs do serviço 01, sem inclusão na allowlist operacional. A tabela exclusivamente simulada, cunhada por ID fechado, é verificada no ponto de envio da fila: qualquer transporte REAL ou REPLAY é recusado, mesmo com objeto cunhado. Não há configuração, entrada de texto ou comando de IA que libere.
3. Fluxo de laboratório explícito, um PID por vez, após comprovar velocidade zero na hora; aborta se velocidade desconhecida, cancelamento, conexão perdida, resposta inválida ou suporte ausente. SessionGuard permanece em vigor. Sessões de compra não têm acesso. Nada entra em rodízio de Ao vivo, HUD, motor de alertas ou segundo plano.
4. Guardar localmente evidência de compatibilidade somente em sessão REAL, por ação explícita do usuário confirmando veículo cadastrado, marca, modelo, ano, motor e protocolo. Não usar histórico para liberar consultas. Nenhum dado de simulação/replay, VIN, placa, localização, nome ou envio ao backend.
5. Validação em carro real apenas depois de revisão independente, aprovação da ativação e testes físicos estacionados conforme CLAUDE.md. A próxima ADR deverá tratar dos perfis de fabricante e dos PIDs acima de 0x60, caso sejam necessários.

## Proposta de leituras (SAE J1979 / ISO 15031-5)

| PID   | Valor apresentado                                            | Comprimento | Fórmula      |
| ----- | ------------------------------------------------------------ | ----------: | ------------ |
| 5C    | Temperatura do óleo, °C (pode ser inferida pela ECU)         |           1 | A - 40       |
| 0A    | Pressão manométrica do combustível, kPa                      |           1 | 3A           |
| 22    | Pressão da flauta relativa ao coletor, kPa                   |           2 | AB × 0,079   |
| 23    | Pressão manométrica da flauta, kPa                           |           2 | AB × 10      |
| 14/15 | Tensão da sonda convencional 1/2, V                          |           2 | A / 200      |
| 24/25 | Razão de equivalência da sonda larga 1/2 (variante tensão)   |           4 | AB / 32768   |
| 34/35 | Razão de equivalência da sonda larga 1/2 (variante corrente) |           4 | AB / 32768   |
| 3C–3F | Temperatura do catalisador (bancos 1/2, sensores 1/2), °C    |           2 | AB / 10 - 40 |
| 52    | Percentual de etanol                                         |           1 | 100A / 255   |
| 5B    | Indicação de vida restante do conjunto híbrido, %            |           1 | 100A / 255   |
| 5E    | Vazão de combustível, L/h                                    |           2 | AB × 0,05    |

AB = 256A + B. Validação estrita do comprimento, PID, bytes e respostas divergentes entre centrais. Campos secundários de sondas não são apresentados. PID 5B não mede diretamente SOC, SOH, células ou capacidade utilizável. Não inferir estado de saúde.

Fontes consultadas para fórmulas e distinção de escopo:

- SAE J1979, revisão de maio de 2007, anexos/tabelas B: https://old.autonerdz.com/yabbfiles/Attachments/1979v3.pdf
- Tabela de referência CSS Electronics: https://www.csselectronics.com/pages/obd2-pid-table-on-board-diagnostics-j1979
- OBDLink, distinção diagnósticos padronizados e de fabricante: https://support.obdlink.com/support/solutions/articles/43000713278

## Limites e aceite

- Temperatura de câmbio, pressão individual de pneus, dados diesel avançados e BMS de elétricos: **não implementados**; exigem documentação e testes por veículo/ECU. Pressão do coletor/barométrica existentes não certificam pressão do turbo. O modo 06 existente mostra resultados de autotestes, não contagem de misfires em tempo real.
- Sem comandos UDS/KWP adicionais, sem escrita, sem headers novos, sem alteração da allowlist real.
- Testes: vetores dos 17 decodificadores, comprimentos malformados, centrais divergentes, mapear desconhecido, recusa de transporte REAL/REPLAY e comando falsificado; integração simulação parada/em movimento; isolamento de perfis.
- Campanha do carro virtual e CI integral obrigatórios. Revisão independente pendente; não ativar nas centrais reais com base apenas nos testes automatizados.
