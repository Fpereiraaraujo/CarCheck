# ADR 0020 — Inspeção pré-compra e isolamento de candidatos

Status: aceita para o MVP local (Fase B autorizada pelo Fernando).

## Contexto

A jornada anterior guardava um único rascunho e reaproveitava uma verificação de motor. Uma avaliação de terceiro precisa conservar evidências, sem atribuí-las à Garagem e sem executar o serviço de limpeza de códigos.

## Decisão

- Reutilizar a sessão, o parser, a fila, o histórico e os componentes existentes. O escopo de compra possui identificador do candidato, pedido e confirmação, separado do veículo ativo.
- Travar a allowlist de leitura na fila e recusar Mode 04 e descoberta OEM na sessão. Navegação não encerra a trava. Só a desconexão explícita libera uma nova sessão. A comunicação do adaptador continua utilizando comandos já autorizados.
- Rascunhos migrados e novos candidatos são armazenados localmente em uma área única e limitada. A leitura parcial e a leitura vinculada são preservadas no candidato, com origem e identificação. Limpar o histórico comum não apaga essas leituras. Placa opcional permanece no cadastro local e padrões de identificação são mascarados no relatório.
- Consultar o quadro 00 do modo 02 somente com códigos observados, usando a allowlist aprovada. Nenhum PID novo ou VIN foi adicionado. A UI apresenta contadores de limpeza e prontidão observada, sem limiares universais para inferir fraude.
- A trava vale também para a linha K e para ler ou apagar códigos de airbag, ABS e câmbio (ADRs 0012 e 0018). Durante a inspeção, o diário de viagens, o consumo, o desempenho e o monitoramento em segundo plano não leem o scanner. Depois de encerrar, o conectar sozinho espera a pessoa conectar de novo, para não atribuir o carro avaliado ao carro dela.

## Consequências

A troca entre compra e monitoramento próprio requer encerrar a inspeção. A associação física depende da confirmação da pessoa e do scanner conectado ao candidato certo. A validação em hardware permanece necessária. Esta decisão restringe a allowlist existente, sem adicionar comandos.
