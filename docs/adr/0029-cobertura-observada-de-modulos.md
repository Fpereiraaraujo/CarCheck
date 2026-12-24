# ADR 0029 - Cobertura observada por fabricante (módulos)

**Status:** Implementação de interface e persistência local. Não habilita consultas novas nem representa revisão da ADR 0028.

## Decisão

- Aproveitar exclusivamente a sondagem já existente da ADR 0012, dirigida ao escopo Kia/Hyundai (ABS, SRS e TCM no teste CAN; ABS e SRS na linha K). A marca do cadastro **não** valida endereços, resultados ou compatibilidade. A rotina de sondagem e a allowlist operacional não são alteradas.
- Após conclusão com restauração confirmada, somente a pessoa pode registrar a observação, com o veículo selecionado e a mesma conexão REAL. Não registrar sessões SIMULATED, REPLAY, de pré-compra, canceladas, sem protocolo, sem ano/motor ou com registro do veículo alterado.
- Guardar a natureza das respostas, separada por tentativa e método, e o protocolo original informado pelo adaptador. Não persistir quadros brutos, endereços, falhas DTC, VIN ou valores. DATA significa dados recebidos **não validados**, não comprova suporte. Recusa, silêncio e falha não provam ausência do módulo.
- Separar pela identidade local e versão exata (marca, modelo, ano, motor, transmissão, combustível, versão), protocolo e método. Limite de 30 observações locais; atualização só da mesma combinação. A tela de diagnóstico expandido exibe histórico, nunca o usa para autorizar comandos. Não há envio a servidores.
- Exibir as lacunas OEM, sem simular presença de sensores ou inventar fórmulas. Para efetivamente adicionar DIDs OEM, será necessária documentação licenciada ou autorizada por ECU/versão, vetores verificados, aprovação da allowlist, revisão independente e teste físico estacionado. Os 17 PIDs padronizados da ADR 0028 continuam bloqueados para transporte REAL.

## Aceite

Testar segregação por versão, origem, protocolo e método, recusa de sondagem não restaurada ou incompleta, ausência de dados brutos e armazenamento inválido. O fluxo existente do scanner deve permanecer funcional. Não realizar sondagem física durante instalação do APK.

Na versão da loja, prevalecem as travas da ADR 0026: a busca de módulos permanece bloqueada e os registros existentes são apresentados apenas como histórico.
