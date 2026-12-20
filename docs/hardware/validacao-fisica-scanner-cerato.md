# Plano de validação física do scanner — Kia Cerato 2011 1.6 AT

**Responsável pelo produto:** Fernando Pereira

**Escopo proposto:** um exemplar identificado de adaptador, uma revisão/lote/firmware, o Cerato 2011 1.6 automático de Fernando, veículo parado e diagnóstico somente leitura.

**Situação:** hardware não validado; G2 e G3 pendentes. O CarCheck P0/P1 mantém a comunicação física bloqueada. Este plano substitui o roteiro histórico de primeiro teste.

## Etapa 0 — identificação e preparação (Fernando)

Preencher os dados abaixo sem conectar o scanner ao Cerato.

| Item                                                                    | Registro                                                      |
| ----------------------------------------------------------------------- | ------------------------------------------------------------- |
| Marca/modelo anunciado                                                  |                                                               |
| Fabricante ou fornecedor identificável                                  |                                                               |
| Revisão da carcaça e placa, lote e número de série técnico (se houver)  |                                                               |
| Tipo Bluetooth (BLE ou clássico)                                        |                                                               |
| Nota fiscal/fornecedor e especificação elétrica do dispositivo completo |                                                               |
| Firmware declarado e método para comprovar a versão efetiva na bancada  |                                                               |
| Fotografias do scanner, embalagem e identificação do lote               |                                                               |
| Veículo confirmado                                                      | Kia Cerato 2011, 1.6 AT (confirmar motorização e transmissão) |
| Protocolo efetivo                                                       | A confirmar pelo profissional com equipamento de referência   |
| Responsável técnico pela bancada                                        |                                                               |
| Data / código do ensaio / versão do plano                               |                                                               |

A identificação Bluetooth ou uma resposta de versão ELM327 é apenas evidência declarada. A identidade para o cadastro exige revisão, lote e firmware identificáveis e escopo veicular, vinculados ao laudo da bancada.

Se o fornecedor não disponibilizar especificações suficientes, registrar a limitação. A unidade continua não validada até ser possível demonstrar proteção elétrica, comportamento e rastreabilidade.

## G2 — bancada independente (profissional qualificado em eletrônica automotiva)

A bancada deve ficar separada do veículo. O profissional define e assina os limites e condições de aprovação antes da energização, com base na documentação do dispositivo completo, requisitos automotivos aplicáveis e instrumentos calibrados. A ficha técnica do chip ELM327L ajuda a entender o funcionamento, mas não certifica o scanner genérico montado.

### Recursos

- Fonte de bancada adequada com proteção e limitação, sistema de medição de tensão e corrente e registro temporal.
- Interface de diagnóstico/barramento de teste com isolamento adequado, analisador CAN e simulador ou ECU de bancada própria.
- Instrumentação de temperatura e inspeção mecânica/ergonômica.
- Dispositivo de referência validado para comparação e computador para registrar evidências.
- Equipamento e procedimento profissional de avaliação de transientes, proteção elétrica e compatibilidade eletromagnética, quando aplicável. Não realizar ensaio de sobretensão ou curto no veículo.

### Matriz de ensaio

| ID  | Estado/ensaio                                            | Medir/registrar                                                                   | Critério de aceite a formalizar                                                                                                               |
| --- | -------------------------------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| B01 | Inspeção desenergizada                                   | Identificação de placa, conector, componentes, proteção e integridade             | Correspondência com exemplar/lote; ausência de dano; documentação de requisitos elétricos                                                     |
| B02 | Energização da bancada sem Bluetooth                     | Corrente inicial e estabilizada, sinais, temperatura, tráfego autônomo            | Dentro dos limites aprovados; sem tráfego inesperado, reinício ou aquecimento anormal                                                         |
| B03 | Bluetooth ligado sem requisição                          | Corrente, atividade no barramento e comportamento após pareamento                 | Ocioso conforme especificação e sem mensagens autônomas não autorizadas                                                                       |
| B04 | Sessão somente leitura com simulador                     | Sequência AT/OBD capturada, destinatários, taxa, latência, origem e qualidade     | Todos os quadros correspondem à lista e ao escopo autorizados; nenhum serviço de escrita, reset de ECU, atuador ou endereçamento proprietário |
| B05 | Timeout, resposta inválida, perda do link e encerramento | Tráfego após cada evento, fila, desconexão, resultados incompletos                | Bloqueio em falha impeditiva, nenhuma repetição agressiva, sem reinicializar ECU; dados indisponíveis claramente indicados                    |
| B06 | Sem Bluetooth, app encerrado e segundo plano             | Corrente em cada fase e tráfego após desconexão                                   | Comportamento autônomo e consumo medidos no dispositivo completo; ausência de wakeup não aprovado                                             |
| B07 | Reconexão deliberada, repouso e wakeup                   | Corrente ao longo do tempo, mensagens, tempo de retorno a repouso                 | Reconexão somente sob procedimento aprovado; valores dentro de critérios assinados                                                            |
| B08 | Proteção, alimentação, temperatura e EMC                 | Comportamento sob condições definidas pelo laboratório, relatório de instrumentos | Conformidade demonstrada no escopo dos requisitos escolhidos, sem anomalias                                                                   |
| B09 | Repetição controlada e comparação                        | Variabilidade entre ciclos e unidades do lote, se disponíveis                     | Reprodutibilidade e rastreabilidade suficientes para o escopo aprovado                                                                        |

Nenhum limite universal de corrente, tensão, duração de repouso ou frequência de consulta é assumido. Cada resultado deve conter unidade, valor, instrumento, condições, duração, arquivo de evidência, limite de aprovação e assinatura técnica. Se o carro ou o adaptador tiver documentação insuficiente, o responsável técnico deve determinar se é possível aprovar o escopo.

**Cálculo de consumo adicional:** corrente média adicional (mA) × horas / 1000 = Ah. Exemplo matemático: 30 mA por 7 dias equivalem a 5,04 Ah adicionais. O cálculo não prevê reserva de partida nem duração segura. Medir consumo real de repouso do veículo e do dispositivo.

### Registro de resultado de bancada (preencher)

| Ensaio | Condição e duração | Valor/unidade | Limite e fonte | Evidência | Aprovado/pendente/reprovado | Assinatura |
| ------ | ------------------ | ------------- | -------------- | --------- | --------------------------- | ---------- |
| B01    |                    |               |                |           |                             |            |
| B02    |                    |               |                |           |                             |            |
| B03    |                    |               |                |           |                             |            |
| B04    |                    |               |                |           |                             |            |
| B05    |                    |               |                |           |                             |            |
| B06    |                    |               |                |           |                             |            |
| B07    |                    |               |                |           |                             |            |
| B08    |                    |               |                |           |                             |            |
| B09    |                    |               |                |           |                             |            |

**Decisão G2:** [ ] aprovado no escopo [ ] limitado [ ] incompatível [ ] bloqueado [ ] pendente

Referência do laudo: __________. Responsável técnico: __________. Data: __________.

## G3 — Cerato parado (somente após aprovação documentada G2)

A execução com o CarCheck exige uma futura versão de teste que autorize exclusivamente o perfil aprovado no escopo acima, com lista de comandos, protocolo, limites e critérios revisados. O APK atual não envia comandos físicos. Não contornar o bloqueio usando terminal genérico ou versões antigas.

### Pré-condições

- Autorização de Fernando e supervisão presencial de profissional qualificado.
- Veículo sem falhas elétricas impeditivas na inspeção prévia; bateria e sistema de alimentação avaliados pelo profissional.
- Local plano, carro imobilizado, freio de estacionamento aplicado e câmbio em P. Motor ligado somente em local aberto e ventilado, se o procedimento exigir. Ninguém dirige durante o teste.
- Scanner identificado conforme o laudo G2 e cabo/conector sem interferência com pedais ou controles.
- Instrumento de referência e procedimento de parada preparados. Limites de corrente, repouso, tráfego e duração definidos para aquele veículo antes do teste.
- Sem serviços de alteração, limpeza de códigos, reset de módulos, descoberta de ABS/airbag/câmbio, desconexão de sensores ou indução de falha.

### Sequência supervisionada

| ID  | Passo                                                                                                                | Registro e decisão                                                                                                                                                                                          |
| --- | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V01 | Registrar condição inicial sem scanner                                                                               | Estado da ignição e bateria, sinais de alerta, comunicação observada, consumo base em estados aprovados. Preservar códigos existentes; profissional define referência.                                      |
| V02 | Avaliar conector e instalar o exemplar aprovado com veículo parado, seguindo procedimento específico do profissional | Confirmar conexão mecânica, corrente e tráfego sem aplicativo. Encerrar diante de divergência ou alerta.                                                                                                    |
| V03 | Usar somente a versão de teste com perfil aprovado, ignição conforme procedimento, motor desligado inicialmente      | Confirmar identidade efetiva e protocolo observado. Se diferente do laudo, bloquear e encerrar.                                                                                                             |
| V04 | Realizar uma sessão curta e supervisionada de leitura autorizada de motor/emissões                                   | Comparar sequência capturada e resultados com instrumento de referência. Confirmar unidades, timestamps, origem, indisponibilidade e ausência de comandos de alteração.                                     |
| V05 | Se aprovado e necessário, medir condição de motor em marcha lenta, em local aberto                                   | Leituras autorizadas dentro dos limites definidos. Sem polling contínuo e sem movimento.                                                                                                                    |
| V06 | Encerrar aplicativo e desconectar conforme procedimento                                                              | Registrar cessação das transmissões do aplicativo, atividade autônoma, corrente e evolução até repouso. Verificar ausência de novo sintoma, alerta ou código de comunicação em comparação com a referência. |
| V07 | Retirar o dispositivo conforme orientação do profissional e registrar condição final                                 | Comparar com V01; verificar se há diferença pendente e preservar evidências.                                                                                                                                |

### Interrupção imediata

Encerrar o ensaio, suspender transmissão e solicitar avaliação do responsável técnico diante de qualquer alerta novo no painel, desconexão repetida, protocolo/ECU divergente, tráfego inesperado, reinício ou comunicação anormal, aquecimento, cheiro, fumaça, dano mecânico, corrente/tensão fora dos limites aprovados ou comportamento inesperado. Se houver risco elétrico, não manusear a conexão energizada; deixar o profissional isolar o equipamento com segurança. Registrar ocorrência e reabrir o gate pertinente.

### Registro de resultado do Cerato (preencher)

| Ensaio | Estado e duração | Medidas/resultados | Evidência/referência | Aceite do responsável |
| ------ | ---------------- | ------------------ | -------------------- | --------------------- |
| V01    |                  |                    |                      |                       |
| V02    |                  |                    |                      |                       |
| V03    |                  |                    |                      |                       |
| V04    |                  |                    |                      |                       |
| V05    |                  |                    |                      |                       |
| V06    |                  |                    |                      |                       |
| V07    |                  |                    |                      |                       |

**Decisão G3:** [ ] aprovado no escopo [ ] limitado [ ] bloqueado [ ] reprovado [ ] pendente

Responsável: __________. Data: __________. Versão do aplicativo: __________.

A aprovação G3 autoriza apenas o procedimento parado expressamente validado. Avaliação de movimento/uso contínuo (G4) e comercialização (G5) requerem avaliação independente, rastreabilidade e requisitos aplicáveis. Reabrir os gates se mudar hardware, lote, firmware, veículo, protocolo, versão/política de comandos ou se ocorrer falha relevante.

## Referências e limites

- [GM — boletim técnico 13-08-116-001H](https://static.nhtsa.gov/odi/tsbs/2022/MC-10222776-0001.pdf). Documenta associação entre dispositivos conectados ao DLC e sintomas de comunicação, descarga e outros problemas nos veículos GM abrangidos. É referência de risco, não homologação do Cerato.
- [Elm Electronics — ficha ELM327L](https://www.elmelectronics.com/wp-content/uploads/2017/04/ELM327L_DSB.pdf). Descreve comandos, procura de protocolo, mensagens periódicas e recursos de baixo consumo do circuito integrado; os resultados do dispositivo completo precisam ser medidos.
- Para confirmação de protocolo, pinagem, condições do veículo e procedimentos, consultar a documentação técnica Kia correspondente ao Cerato 2011 1.6 AT da unidade examinada. A especificação elétrica exata do scanner e a documentação de serviço da unidade ainda não foram fornecidas.

**Próximo passo de Fernando:** preencher a identificação (Etapa 0), reunir as fotos e especificações e encaminhar o scanner a um profissional de eletrônica automotiva para a bancada G2. O teste no Cerato permanece condicionado ao laudo e à versão de teste de escopo restrito.
