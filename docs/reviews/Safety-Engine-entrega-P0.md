# Safety Engine — entrega da contenção P0

Base: marco M7, revisão local da branch `codex/carcheck-ai`. Autorização de Fernando após a auditoria inicial. Decisão registrada na [ADR 0019](../adr/0019-safety-engine-contencao-p0.md).

## Bloqueios entregues

| Área             | Alteração                                                                                                                                                                                                   | Aceite local                                                                                                                 |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Operações ECU    | `policy/commands.ts`, `elm327/queue.ts`, `session/ObdSession.ts`: modo 04 e descoberta OEM rejeitados, inclusive pelo identificador interno. Validação do texto exato e cópia do valor validado para envio. | Testes de comandos proibidos, injeção, objeto mutável, origem desconhecida, timeout e cancelamento.                          |
| Conexão física   | `createObdService.ts`, `ObdSession.ts`, `transport/types.ts`, `transport/recorder.ts`, BLE, Classic, Dual, drivers e ClassicSerial Kotlin bloqueiam conexão e transmissão real por padrão.                  | Testes de chamadas diretas e do estado não validado; compilação nativa. Não existem perfis físicos homologados nesta versão. |
| Fronteira serial | `CommandPolicy.assertWireLine` valida uma linha completa antes de registrar ou repassar bytes; bloqueia fragmentos, comandos concatenados, 04 e serviços proprietários no caminho offline do app.           | Testes de gravador/transportes.                                                                                              |
| Ciclo de vida    | `ObdProvider.tsx` cancela operações, interrompe ao vivo e viagem, desconecta no background. Retorno ao primeiro plano não reconecta. A fila é fechada quando a sessão falha.                                | Teste de AppState e regressões de conexão, cancelamento e viagem.                                                            |
| Interface        | `ClearCodesScreen.tsx`, `ScannerTestScreen.tsx`, mensagens pt-BR e erro `ADAPTER_NOT_VALIDATED`: esclarecem os bloqueios; preservam os códigos e a foto da falha.                                           | Testes de navegação, pré-compra e limpeza bloqueada.                                                                         |

## Validação automatizada

`npm run check` passou integralmente, incluindo formatação, dependências Expo, lint, TypeScript e todas as suítes.

| Suíte                    | Aprovados |
| ------------------------ | --------: |
| Mobile (61 suítes)       |       451 |
| Núcleo OBD (10 arquivos) |       189 |
| Simulador (9 arquivos)   |       216 |
| Gateway IA               |         7 |
| **Total**                |   **863** |

Foram preservados os testes de leitura simulada e replay e substituídas as expectativas antigas de sucesso para as operações agora proibidas. O gateway foi testado localmente, sem consulta real à OpenAI. A proteção P0 foi verificada nos caminhos identificados na auditoria; a cobertura não equivale à validação física do adaptador.

## Gates

- G0 — bloqueios implementados, inventário na [auditoria](Safety-Engine-auditoria-P0.md), verificação automatizada dos caminhos identificados concluída.
- G1 — regressão local de software e simulador aprovada para a contenção. O backlog P1 de scheduler, perfis e monitor de comunicação avançado permanece pendente.
- G2–G5 — pendentes. Nenhum scanner físico, Cerato ou veículo real foi conectado ou comandado nesta etapa. Ensaios elétricos, corrente de repouso, tráfego CAN, uso em movimento/contínuo e avaliação comercial permanecem condicionados a validação de engenharia.

A comunicação física está indisponível nesta versão. APKs anteriores à contenção não contêm estes bloqueios.

## APK Android

- Release arm64 compilado offline com a ponte Kotlin P0; assinatura idêntica à do piloto anterior. O bundle final foi regenerado e o mapa de fontes confirmou a presença da validação dos bytes e do texto transmitido.
- APK salvo em Downloads como `CarCheck-Safety-Engine-P0.apk`. SHA-256: A5C651883D4EDA8AA7245BCDA0D2109EF7BA0565C235436E61194B0FD400BCD7.
- Instalação por ADB no Galaxy concluída (Success); atividade principal iniciada (Status ok) e processo vivo. O aparelho estava bloqueado, portanto a interface não foi conferida visualmente no aparelho. A interface de bloqueio foi validada pelos testes automatizados. Sem conexão física ao scanner.
