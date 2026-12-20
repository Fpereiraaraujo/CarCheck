# CarCheck AI — entrega incremental

Base de desenvolvimento `4d0aee9`, branch `codex/carcheck-ai`. O diagnóstico e o plano estão em [M5-inteligencia-plano.md](M5-inteligencia-plano.md). A entrega é uma versão de desenvolvimento com integração online preparada para teste controlado.

## Etapas implementadas

| Etapa                        | Resultado                                                                                                                                                                                                                       | Arquivos principais                                                                                                                                                   |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Contratos e proteção      | Contexto com origem e disponibilidade, gateway autenticado, autorização por conta e veículo, consentimento por consulta, limites e orçamento                                                                                    | `apps/mobile/src/intelligence/context.ts`, `apps/intelligence-api/src/server.mjs`                                                                                     |
| 2. Motor local               | Associação da verificação ao veículo selecionado antes de iniciar, correção da agregação de negativas e prontidão, seleção do histórico real, resumos de DTC, alertas, manutenção e consumo                                     | `packages/obd-core/src/decoder/obd.ts`, `packages/obd-core/src/diagnostic/engine.ts`, `apps/mobile/src/obd/SessionObdService.ts`, `apps/mobile/src/alerts/runtime.ts` |
| 3. Provedor                  | Adaptador com prompt versionado, GPT-6 Luna configurável, saída estruturada, referência a evidências, timeout, cache e circuito de indisponibilidade                                                                            | `apps/intelligence-api/src/provider.mjs`, `apps/mobile/src/intelligence/client.ts`                                                                                    |
| 4. Aplicativo                | Aba central IA, destaque na página inicial, análise de dados disponíveis, conversa, ações rápidas, atalhos de falha, sensor e alerta                                                                                            | `AiScreen.tsx`, `HomeScreen.tsx`, `(tabs)/_layout.tsx`, telas de diagnóstico e telemetria                                                                             |
| 5. Relatórios e conhecimento | Relatórios locais e respostas compartilháveis em texto, histórico no celular por veículo e consentimento explícito para salvar, catálogo de DTC e recuperação estruturada de dados do pacote de veículos, feedback por resposta | `apps/mobile/src/intelligence/history.ts`, `context.ts`, `AiScreen.tsx`, `apps/intelligence-api/src/server.mjs`                                                       |
| 6. Avaliação                 | Cenários sintéticos revisáveis iniciais com critérios esperados e proibidos                                                                                                                                                     | `apps/intelligence-api/test/evaluation-cases.json`                                                                                                                    |

## Decisões

- Reutilizar o motor de regras e alertas, o histórico do diagnóstico, o catálogo, o registro de manutenção e as estimativas de viagem existentes. A IA não executa comandos OBD nem atua sobre a central.
- Usar Node 24 e SQLite para o gateway experimental, já que não havia backend implementado na base. O planejamento anterior citava Java/Spring Boot. A escolha do backend definitivo continua aberta. Os contratos HTTP permitem migrar a implementação.
- Restringir as consultas externas a ações explícitas e consentidas. O resumo enviado exclui campos adicionais, identificadores locais e credenciais. Há filtragem de padrões de dados pessoais e aviso para não digitá-los. O filtro tem limitações com texto livre. O estado do veículo é baseado no cadastro e nas leituras atribuídas pelo app, sem comprovação automática da identidade física.
- Usar leituras diagnósticas salvas, com timestamp, estado de disponibilidade e origem. Sem dado válido, a ferramenta indica a falta de evidência. Dados simulados e resultados de compra não alimentam o contexto de um veículo cadastrado.
- Salvar somente relatórios escolhidos expressamente pelo usuário, no dispositivo, com limite de 20 por veículo e 100 no total e exclusão por veículo. A conversa corrente fica em memória.
- As chamadas ao modelo ocorrem apenas no backend e não foram realizadas nesta entrega. O preço e a qualidade do modelo precisam de avaliação supervisionada antes do uso comercial.

## Testes

A validação inclui o comando oficial `npm run check`, que verifica Prettier, compatibilidade do Expo, ESLint, TypeScript e testes dos workspaces. Os testes novos exercitam negativas de mais de uma ECU, leitura parcial do PID 01, vínculo do laudo, exclusão de dados de outro carro, limites de contexto, histórico local, navegação da IA, autorização, consentimento, cota, cache, resposta inválida e indisponibilidade no gateway.

Resultado da última execução completa — 843 testes aprovados: 440 no aplicativo, 185 no núcleo OBD, 215 no simulador e 3 no gateway. O filtro adicional de credenciais também foi verificado em uma execução final do gateway, com os três testes aprovados.

O provedor externo é substituído por um provedor de teste nos testes do gateway. O teste de gravação do Ao vivo passou a aceitar seis ou mais leituras porque uma rodada pode entregar vários sensores de uma vez. O fluxo de gravação, abertura e exclusão continua exercitado.

## Pendências para piloto e evolução

- Testar a IA com chamadas reais autorizadas, medir qualidade, latência e custo, revisar conteúdo com especialista automotivo e validar em veículos com ELM327 e Android reais.
- Implementar autenticação comercial, cadastro e revogação de acesso, HTTPS de produção, política de retenção/exclusão e métricas operacionais. Atualmente a autenticação utiliza códigos de acesso provisionados no servidor e o SQLite registra consultas, tokens, custo estimado e feedback.
- Ampliar análise contextual de telemetria ao vivo com isolamento por sessão, condições operacionais, janelas de tendência, freeze frame, monitores de prontidão e correlação entre sensores. A análise atual usa leituras do diagnóstico e os resumos existentes.
- Aprofundar a base de conhecimento por veículo, revisão técnica de DTC, pesquisa textual e identificação de documentação aplicável. A recuperação inicial é por chave estruturada no catálogo já existente.
- Adicionar histórico persistente de conversa e continuidade semântica entre perguntas, UX de autenticação e relatório PDF inteligente. O relatório atual pode ser compartilhado em texto.
- Projetar consentimento específico para a coleta de treinamento, pipeline de normalização e deduplicação, dataset real licenciado e versionado, divisão por veículo e experimentos offline. Nenhuma funcionalidade de previsão foi apresentada como disponível.

As instruções de desenvolvimento e de configuração do servidor estão em [apps/intelligence-api/README.md](../../apps/intelligence-api/README.md).
