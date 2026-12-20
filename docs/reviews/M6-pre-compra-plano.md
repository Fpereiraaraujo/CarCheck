# M6 — Pré-compra, auditoria e plano

Base `c891644`, CarCheck AI Android. Fernando autorizou as fases A e B em 19/12/2026, sem contratação de fornecedores externos.

## Auditoria

| Componente existente                                             | Responsabilidade e reuso                                                          | Alteração, risco e teste                                                                                                                                                                   |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `features/purchase/purchaseDraft.ts`                             | Rascunho único salvo em preferências, vínculo com pedido de diagnóstico           | Evoluir para candidatos separados e migrar o rascunho; testar retomada, troca de candidato e isolamento                                                                                    |
| `PurchaseScreen.tsx`, `purchaseReport.ts`, `purchaseDocument.ts` | Roteiro, regras e PDF local                                                       | Oferecer modalidades, identificação opcional, checklist e relatório parcial; corrigir interpretações de reset sem limiares universais                                                      |
| `features/home`, `garage`, `vehicleSetup`, `features/ai`         | Entradas e design system, catálogo de veículos Inmetro                            | Preservar cinco abas; entrada no onboarding e IA, reutilizar o cadastro e componentes                                                                                                      |
| `ObdSession`, `CommandQueue`, `SessionObdService`                | Bluetooth BLE/SPP, fila, timeout, parser e diagnóstico                            | Trava de leitura por sessão de compra, inclusive na fila; impedir Mode 04 e descoberta OEM; só liberar após desconexão explícita. Testar tentativa de escrita e retomar fluxo proprietário |
| `diagnostic/engine.ts`, `freezeFrame.ts`, `ReadinessCard`        | PID 01/01, DTCs 03/07/0A, PID 21/31/4E, freeze frame 02 e monitores 06 existentes | Reutilizar leituras autorizadas e estado de cada consulta, complementar modo 02 na compra. PIDs 30/4D e VIN exigem revisão de allowlist própria; não enviar comandos novos                 |
| `HistoryProvider`, `checkCars`, `alerts/runtime`                 | Histórico e alertas locais                                                        | Separar candidato e veículo próprio, preservar resultado parcial, bloquear polling de proprietário durante a inspeção                                                                      |
| `apps/intelligence-api`, `intelligence/context.ts`               | Gateway com autenticação, consentimento, limites, cache e OpenAI                  | Preparar contrato de evidências de compra; IA explicativa local nesta fase. Contexto generativo dedicado fica na fase C                                                                    |
| `catalog` e `vehicle`                                            | Catálogo local de cadastro, marca/modelo/versão e combustível                     | FIPE é referência de mercado separada, seleção e vínculo explícitos, sem inferir compatibilidade OBD                                                                                       |
| `apps/intelligence-api`                                          | Node/SQLite piloto; não há backend de pagamentos nem histórico licenciado         | Porta para provider histórico, adaptador FIPE com flag desligada até validação de termos, sem consultas pagas ou placa real                                                                |
| CI, `npm run check`, APK Android                                 | Prettier, Expo, lint, tipos, testes de app/core/simulador/gateway                 | Repetir suíte completa e registrar eventuais limitações do hardware                                                                                                                        |

## Decisões

- Entidades locais de candidato e avaliação compartilham o rascunho evoluído. O identificador do candidato é independente da Garagem e a operação OBD conserva o identificador e o pedido capturados antes da execução. Placa é opcional, normalizada localmente e excluída do relatório compartilhado e do contexto IA. Dados de terceiros não entram em telemetria de proprietário nem treinamento.
- A inspeção é somente leitura por construção. A fila do núcleo exige sua allowlist de leitura durante a sessão pré-compra; a porta do app recusa apagar códigos e operações de proprietário. A sessão de compra continua restrita ao navegar. A desconexão explícita encerra o escopo.
- As conclusões locais privilegiam o resultado de cada consulta e as lacunas. Readiness incompleto merece nova verificação. Contadores desde limpeza são observações, sem limiar universal nem acusação de fraude. A avaliação conserva dados parciais, incluindo relatório documental/manual sem scanner.
- FIPEAPI v2 é um serviço de terceiros. A documentação confirma base `https://fipe.parallelum.com.br/api/v2`, GET, referência mensal e autenticação opcional por header. A cota publicada é de 500/dia sem token e 1.000/dia com token gratuito. O fornecedor restringe revenda/redistribuição do acesso sem autorização. Nenhuma chamada de rede nem redistribuição real nesta etapa. [Documentação](https://fipe.api.br/docs/comece-aqui) · [Termos](https://fipe.api.br/termos-de-uso) · [Fundação FIPE](https://fipe.org.br/pt-br/indices/veiculos).

## Sequência

1. Trava de leitura, vínculo de candidato, teste de isolamento e preservação de diagnóstico parcial.
2. Migração e persistência de candidatos, identificação, modalidades, retomada, checklist e entradas.
3. Relatório local com escopo, prontidão, indicadores observados, limitações e comparação de preço em centavos. Reutilizar PDF.
4. Contratos de consulta documental e FIPE, validação, cache limitado e testes com fixtures sintéticas. Fonte oficial manual enquanto integrações estiverem indisponíveis.
5. Testes de regressão, relatório de entrega e instruções de piloto. Fase C (IA contextual online) e consultas comerciais continuam separadas.
