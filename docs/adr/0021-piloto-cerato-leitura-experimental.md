# ADR 0021 — piloto pessoal de leitura no Cerato 2011

**Status:** autorizado por Fernando para o ELM327 Bluetooth genérico. Exceção de desenvolvimento experimental à desativação física das ADRs 0019/0020, sem declarar validação G2/G3.

## Escopo

- Somente APK construído com `EXPO_PUBLIC_CARCHECK_CERATO_EXPERIMENTAL=1` e propriedade Gradle `carcheckCeratoExperimental=true`, no perfil local Kia Cerato 2011 e após confirmação de veículo parado a cada nova busca. A permissão é revogada no encerramento e quando o perfil deixa de corresponder. O aplicativo não comprova identidade física do carro ou autenticidade do adaptador.
- O aplicativo envia comandos exatos de configuração do adaptador e pedidos OBD de leitura da lista fechada existente (modos 01, 02 quadro 00, 03, 06 MIDs autorizados, 07 e 0A). Modo 04, escrita, reset de ECU, codificação, comandos de atuador, UDS/KWP proprietários e comandos livres permanecem proibidos. O reset ATZ é do adaptador, não serviço de reset de ECU.
- A linha serial completa é validada pelo núcleo, transportes e drivers. A ponte Kotlin possui entrada experimental separada, com allowlist independente e teste de paridade. Os métodos nativos genéricos continuam bloqueados.
- A sessão deve confirmar velocidade zero antes de estar pronta e antes das leituras avulsas. O Ao vivo consulta velocidade a cada rodada e encerra diante de movimento ou indisponibilidade. O diagnóstico interrompe ao observar velocidade diferente de zero. Viagem e pré-compra de terceiros ficam bloqueadas no piloto. O limite de 120 s por sessão e 30 s de inatividade são limites operacionais do piloto; não definem taxa segura validada.
- Falhas de comunicação impeditivas encerram a fila e o acesso. O ciclo de vida P1 continua vigente, inclusive cancelamento no background, backpressure e buffers limitados. O usuário deve estacionar antes da conexão e retirar o adaptador ao terminar, conforme orientação profissional.
- Nenhum perfil físico foi adicionado ao registro de compatibilidade. O scanner continua não validado em hardware e o software não pode garantir o comportamento autônomo do firmware genérico, proteção elétrica ou ausência de efeitos na rede veicular. Ensaios de bancada e veículo continuam pendentes.

## Aceite

Testar no simulador e na arquitetura Android, sem enviar comandos a veículo real por automação. Build normal sem a opção experimental mantém o bloqueio P0.
