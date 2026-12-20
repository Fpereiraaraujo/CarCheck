# ADR 0020 — evolução P1 do Safety Engine

**Status:** aprovada para implementação por Fernando. Complementa a ADR 0019, cujos bloqueios físicos continuam vigentes.

## Decisão

- A fila offline tem uma transmissão ativa e até oito solicitações em espera, priorização interativa, deduplicação de pedidos pendentes com os mesmos parâmetros e token, prazo de espera de 15 s e rejeição por saturação. O protocolo interpreta saturação como cancelamento da operação que não foi transmitida.
- O enquadramento recebe no máximo 16.384 bytes por resposta e 64 quadros por evento. Timeout inicia um dreno com prazo próprio mesmo sem outro pedido. Escrita com resultado incerto, overflow, perda de sincronia ou falhas persistentes encerram a fila. Nenhum comando é retransmitido automaticamente. Três falhas consecutivas de comunicação bloqueiam; erros de barramento ou conteúdo inválido anteriores recebem espera de 100/200 ms em ambiente offline. Esses números são limites de software, não critérios de tráfego seguro físico.
- A sessão registra a etapa de segurança (desconectado, conexão, verificação de adaptador, capacidades, ativo somente leitura, encerramento e falha bloqueada). Resultados de uma geração anterior não são aceitos depois de encerramento; a sessão offline ociosa desconecta após 60 segundos, sem comando de repouso e sem inferir ignição por RPM.
- O registro de compatibilidade exige correspondência de fabricante, modelo, revisão, lote, firmware efetivo, veículo, motorização, transmissão e protocolo, mais referência da evidência. A lista física e imutável permanece vazia. Nomes Bluetooth e versões declaradas não autorizam I/O; perfis duplicados ou não identificados permanecem não validados. A consulta ao registro informa a UI, não habilita transporte.
- A exibição offline mantém origem, unidade e instante de coleta. Leituras omitidas no rodízio tornam-se antigas depois de 5 s; falhas nunca viram zero. A interface apresenta a fase e a qualidade da evidência. Logs técnicos de replay são limitados e metadados de dispositivo são anonimizados.
- A validação de hardware, critérios veiculares de polling/repouso, homologação de firmware, G2/G3 e qualquer futura ativação física permanecem condicionados ao plano [Cerato](../hardware/validacao-fisica-scanner-cerato.md).

## Consequências

O aplicativo de produção continua sem comunicação física. Testes do P1 utilizam núcleo, simulador, replay e interfaces de teste. O scheduler e o registro não constituem um certificado de segurança do veículo ou scanner.
