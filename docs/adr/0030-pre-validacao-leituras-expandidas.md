# ADR 0030 - Pré-validação conservadora de leituras expandidas

**Status:** Proposta de homologação e reforço do laboratório. **Nenhuma ativação real autorizada por este documento.** Complementa ADR 0028; a allowlist e os bloqueios REAL/REPLAY permanecem iguais.

## Achados da revisão técnica

- A união de mapas de PIDs é útil para cobertura, mas não identifica a ECU que poderá ser consultada. Uma resposta negativa/misturada ou duplicada e contraditória não é prova de suporte. A velocidade zero proveniente de outra central não comprova a condição requerida pelo piloto.
- Fórmulas dos 17 candidatos conferidas contra as tabelas públicas de referência de SAE J1979 ([CSS Electronics](https://www.csselectronics.com/pages/obd2-pid-table-on-board-diagnostics-j1979), e fontes da ADR 0028). A indicação de vida restante híbrida não é medição de SOH/SOC. Não alterar nenhuma fórmula com base em conjectura.

## Decisão

1. Manter o levantamento genérico de compatibilidade, mas descartar mapas de evidência misturados ou contraditórios. Adicionar uma pré-validação **efêmera**, separada: somente CAN identificado, cabeçalhos ativos, uma única central convencional do motor, mapas válidos encadeados da mesma origem, velocidade anunciada. Outros veículos podem continuar usando diagnóstico genérico; o piloto conservador não é uma afirmação de incompatibilidade.
2. Não pedir mapas ou comandos novos durante a conexão. Mostrar os candidatos que satisfazem pré-requisitos na tela, sem afirmar que foram lidos. Não gravar o endereço da ECU em perfil local, nem liberar leituras com base em histórico.
3. No laboratório SIMULATED, uma leitura explicitamente acionada: verificar velocidade zero em resposta exclusiva da central identificada; ler PID cunhado; aceitar somente uma resposta da mesma central com comprimento correto; verificar novamente velocidade zero antes de publicar o valor. Se houver falha, divergência, velocidade desconhecida, movimento, cancelamento ou perda de link, abortar; nenhuma repetição do PID adicional. Sessões de compra continuam bloqueadas.
4. Não estender para linha K, várias ECUs, OEM, diesel específico, TPMS, BMS, ou transporte real antes de revisão independente. O app instalado é de pré-validação, não uma versão de leitura real.

## Homologação física posterior (pendente)

- Obter revisão independente do diff e autorização explícita de ativação piloto. Identificar carro e adaptador, ambiente ventilado, veículo estacionado com freio de estacionamento e transmissão em P ou neutro conforme instruções do fabricante. Não executar enquanto veículo estiver em movimento. Nenhuma escrita/apagamento.
- Comparar, em condições equivalentes, os PIDs declarados com scanner de referência e documentação aplicável. Registrar somente resultados efetivamente observados, unidade, protocolo, versão de ECU/veículo (sem VIN ou dados pessoais), incompatibilidades e falhas. Não provocar defeitos. Interromper diante de perda de comunicação, comportamento inesperado do veículo ou aviso no painel.
- Começar com poucos candidatos de leitura padronizada em um veículo autorizado; não extrapolar para o restante da frota. Aprovação e resultados físicos devem preceder liberação real ao público. A condição de velocidade zero não substitui imobilização física.

## Aceite automatizado

Vetores dos 17 PIDs; recusa de todos em REAL/REPLAY; mapas ambíguos e misturados, cabeçalhos ausentes, troca de ECU, movimento antes/depois, dados malformados e verificação de ausência de comandos quando bloqueado. Rodar testes do núcleo/simulador e campanha virtual antes de instalar pré-validação.
