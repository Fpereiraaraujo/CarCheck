# Safety Engine — entrega P1

**Base:** P0, commit `093b298`. Implementação autorizada por Fernando. Decisão em [ADR 0020](../adr/0020-safety-engine-p1.md).

## Alterações

| Área                      | Implementação                                                                                                                                                                                                                | Evidência                                                                                                              |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Scheduler                 | `elm327/queue.ts`: uma transmissão ativa, oito pendências, prazo de espera, prioridade interativa, deduplicação da mesma operação, cancelamento e backpressure.                                                              | Testes de saturação, prioridade, deduplicação, expiração, cancelamento, escrita atrasada e fila fechada.               |
| Comunicação               | `elm327/framer.ts`, `protocol.ts`, `decoder/frames.ts`: limite de resposta/quadros, dreno independente, bloqueio por falhas persistentes, espera limitada sem retransmissão, serviço/PID esperado e sequência por ECU.       | Testes de overflow, resposta tardia e incorreta, escrita incerta, falhas consecutivas e múltiplas ECUs.                |
| Ciclo de vida e bateria   | `session/ObdSession.ts`, `obd/SessionObdService.ts`, `MockTransport.ts`: estados de segurança, geração de sessão, encerramento, cancelamento de busca/conexão e desligamento de sessão offline ociosa.                       | Testes de resultado tardio, cancelamento, reconexão deliberada e ausência de transmissão após inatividade.             |
| Compatibilidade           | `policy/compatibility.ts`: registro por revisão/lote/firmware, veículo, motor, câmbio, protocolo e referência de evidência. Nenhum perfil físico cadastrado; resolução informativa, sem autorização de I/O.                  | Testes de identidade incompleta, revisão/firmware divergentes, escopo diferente, registros ambíguos e bloqueio físico. |
| Integridade e privacidade | `SessionObdService.ts`, `transport/recorder.ts`, `conversationStore.ts`: expiração de valores, preservação de origem e timestamp, rejeição de mistura entre origens, anonimização do nome do dispositivo e limites de trace. | Testes de STALE, ausência, persistência e reprodução de trace.                                                         |
| UI                        | `ConnectionScreen.tsx`, `ScannerTestScreen.tsx`, cópia PT-BR: status da sessão, compatibilidade, nível de evidência e orientação de bloqueio antes de conectar.                                                              | Testes de navegação, conexão e regressão.                                                                              |

Os limites de fila, tempo, memória e expiração são parâmetros de software para o ambiente offline. Nenhum limite de tráfego, corrente ou duração segura no veículo foi presumido. Respostas sem evidência permanecem indisponíveis.

## Validação

`npm run check` passou integralmente na versão final, incluindo formatação, compatibilidade Expo, lint, TypeScript e testes.

| Suíte                          | Aprovados |
| ------------------------------ | --------: |
| Mobile (61 suítes)             |       452 |
| Núcleo OBD (11 arquivos)       |       201 |
| Simulador/replay (10 arquivos) |       219 |
| Gateway IA                     |         7 |
| **Total**                      |   **879** |

Testes locais de software; nenhuma chamada real ao scanner, veículo ou OpenAI. Foi gerado APK release arm64 offline com assinatura do piloto anterior e bundle final conferido pelos mapas de fontes.

APK: `CarCheck-Safety-Engine-P1.apk` em Downloads. SHA-256: CC39F0D667AC8BDEEF5EDD33DA1DA2E0CA303404619150697460CA264AC6E43D.

Instalação ADB no Galaxy concluída (Success), atividade principal iniciada (Status ok) e processo ativo. Aparelho bloqueado, portanto não houve conferência visual no celular. Não foi acionada conexão com scanner.

## Gates e pendências

- G0: contenção P0 preservada. A versão P1 não tem nenhum caminho autorizado de transmissão física.
- G1: testes automatizados do P1 aprovados no escopo offline; o comportamento físico de protocolo, firmware, tráfego e alimentação continua sem validação.
- G2/G3: [plano de validação do scanner e Cerato](../hardware/validacao-fisica-scanner-cerato.md) entregue com identificação, matriz de bancada, critérios e registro de aceite. G3 necessita de G2 documentado e de uma futura versão restrita ao perfil aprovado.
- G4/G5: pendentes de avaliação independente, sem autorização de uso em movimento, contínuo ou comercial.

Permanecem como riscos residuais a falta de comprovação do hardware, a necessidade de critérios específicos de comunicação por perfil e a ausência de medições de repouso do dispositivo e veículo. O código offline não demonstra segurança elétrica.
