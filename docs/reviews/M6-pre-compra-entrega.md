# Relatório M6 — Pré-compra (fases A e B)

Autor: Codex. Base `c891644`, branch `codex/carcheck-ai`. Escopo autorizado pelo Fernando: auditoria e MVP local, incluindo preparação da FIPE, sem contratação externa.

## Objetivo e funcionalidades

- Entrada na experiência durante o onboarding, na página inicial, na Garagem e na CarCheck AI. Mantidas as cinco abas principais.
- Área local de candidatos separada da propriedade na Garagem. Até 20 avaliações, migração do rascunho anterior, retomada, troca, exclusão, modalidades documental, eletrônica e integrada, cadastro manual ou seleção no catálogo local.
- Identificação opcional, quilometragem e preço declarados, placa validada e armazenada localmente, checklist com itens não aplicáveis, observações e relatório parcial sem scanner.
- Confirmação da autorização e do veículo parado para iniciar uma inspeção. Bloqueio de Mode 04 e descoberta OEM no núcleo e na fila, bloqueio de telemetria de proprietário no serviço e nas telas durante o escopo. Desconexão explícita para encerrar a inspeção. Vínculo de candidato registrado antes da coleta.
- Diagnóstico OBD existente, DTCs por classe, prontidão, contadores já autorizados e modo 02 para códigos observados. Preservação de leitura interrompida e cópia local do resultado por candidato, independente da retenção do histórico comum.
- Análise local CarCheck AI, regras conservadoras sem limiares universais de km/tempo desde limpeza, dados não realizados e fonte, data e disponibilidade das leituras. Exportação por PDF e texto com origem da avaliação e mascaramento de padrões de identificadores.
- Contratos de histórico e FIPE, fonte e competência de preço, valores em centavos, comparação percentual, seleção hierárquica, validação e deduplicação. UI de consulta oficial manual e informações de indisponibilidade. Integração online desabilitada por padrão.

## Arquivos e decisões

| Área             | Arquivos principais                                                                                                                                                                              |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Projeto          | [Plano](M6-pre-compra-plano.md), [ADR 0019](../adr/0019-pre-compra-isolada-somente-leitura.md), [ADR 0020](../adr/0020-referencia-fipe-e-historico-documental.md)                                |
| Candidatos e UI  | `apps/mobile/src/features/purchase/purchaseDraft.ts`, `PurchaseScreen.tsx`, `PurchaseCatalogPicker.tsx`, `PurchaseFipeCard.tsx`, preferências e atalhos existentes                               |
| Segurança        | `packages/obd-core/src/session/ObdSession.ts`, `elm327/queue.ts`, `model/types.ts`, `apps/mobile/src/obd/SessionObdService.ts`, telas de conexão, diagnóstico, limpeza, Ao vivo, testes e viagem |
| Evidências e PDF | `purchaseReport.ts`, `purchaseDocument.ts`, `HistoryProvider.tsx`, `checkCars.ts`, `history/compare.ts`                                                                                          |
| FIPE/histórico   | `apps/intelligence-api/src/fipe.mjs`, `vehicleHistory.mjs`, `server.mjs`, `apps/mobile/src/features/purchase/marketPrice.ts`, `intelligence/client.ts`                                           |
| Testes           | `packages/obd-core/test/queue.test.ts`, `packages/obd-sim/test/clear.test.ts`, `apps/mobile/__tests__/purchase/`, `apps/intelligence-api/test/fipe.test.mjs`                                     |

Nenhuma dependência nova. Foi reutilizado o gateway Node/SQLite, as preferências locais, o PDF e o design system existentes. O contrato FIPE guarda a fonte de terceiros e a competência. A consulta externa requer configuração e autorização próprias.

## Instruções de teste

Em uma build Android desta branch, abra **Vou comprar um carro** na aba Início ou Garagem ou escolha **Quero comprar um veículo** durante o cadastro. Crie um candidato, selecione modalidade documental e verifique o relatório sem scanner. Crie outro candidato e confirme que os dados permanecem separados.

Para a prova com ELM327, conecte o leitor ao veículo autorizado e parado, confirme as condições na tela e execute a verificação. Confira o resultado, a prontidão, a disponibilidade e a associação ao candidato. A ação **Encerrar inspeção e desconectar** libera uma nova sessão do proprietário. Nunca provoque falhas nem apague códigos durante essa prova.

Para FIPE, a seleção automática e a persistência/exportação da cotação têm controles de habilitação separados, descritos no [README do gateway](../../apps/intelligence-api/README.md). Os links oficiais de consulta podem ser abertos independentemente do gateway.

## Limitações e critérios pendentes

- Teste físico de M6 com ELM327, diferentes ecus e tamanhos de tela ainda precisa ser realizado. Este marco entrega código e teste automatizado, sem APK Android novo.
- O modo 02 reutiliza o quadro 00 e o parser já aprovado. A identificação de ECU do freeze frame e as ausências por PID são limitadas pelo contrato existente. PIDs 30/4D, VIN e serviços OEM não foram acrescentados, pois dependem de avaliação e aprovação específicas da allowlist.
- A análise pré-compra usa o motor local. Conversa generativa específica, snapshot estruturado para o provedor e relatórios de IA enriquecidos pertencem à Fase C. A IA de veículos próprios permanece disponível.
- Nenhum provedor de histórico documental foi contratado. As categorias são apresentadas como não consultadas, e o contrato está preparado para a Fase D.
- FIPEAPI v2 é um serviço de terceiros. Nenhuma consulta externa real foi efetuada. Validação de correspondência com casos reais, condições de cache e redistribuição, e liberação da integração permanecem pendentes. Vínculo transversal na Garagem e histórico de valores, comparação avançada entre candidatos e conversão em veículo próprio ficam para os marcos posteriores.
- O armazenamento local utiliza o modelo preexistente sem sincronização comercial. A política de retenção, revogação de acesso e exclusão no eventual backend de produção depende da evolução da infraestrutura.

## Testes

Comando oficial `npm run check` concluído com sucesso. Prettier, compatibilidade de 124 módulos do SDK Expo, ESLint, TypeScript e os workspaces passaram.

| Suíte                     | Aprovados |
| ------------------------- | --------: |
| Aplicativo Android (Jest) |       448 |
| Núcleo OBD (Vitest)       |       186 |
| Simulador ELM327 (Vitest) |       216 |
| Gateway (Node test)       |         7 |
| **Total**                 |   **857** |

Foram exercitados o bloqueio na fila de comandos de serviço previamente enfileirados, a recusa de iniciar a trava durante uma operação em curso, a desconexão e retomada do proprietário, a migração de rascunhos, associação de candidato, relatório PDF simulado e relatório sem scanner, mascaramento de placa, competência FIPE, parsing monetário, cache autorizado, limites e indisponibilidade do fornecedor. Os testes existentes de Bluetooth, alertas, diagnóstico, histórico e IA passaram novamente.

Durante a implementação, o teste de reconexão inicialmente buscava o scanner pelo rótulo anterior ao primeiro uso. O seletor foi corrigido para contemplar a indicação de último scanner utilizado. Ao ampliar as linhas de evidência, um teste antigo rejeitava a velocidade zero válida. O teste agora distingue o estado OK dos estados indisponíveis e verifica o zero medido. A última suíte passou integralmente.

Não houve chamada à OpenAI, FipeAPI ou fornecedor de histórico. Os testes de gateway usaram dados sintéticos e HTTP local. A validação física e evidências visuais do APK M6 ficam para o piloto Android.
