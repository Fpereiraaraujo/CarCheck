# Decisões arquiteturais (ADRs)

| ADR                                                      | Título                                                    | Status                                                      |
| -------------------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------- |
| [0001](0001-monorepo-npm-workspaces.md)                  | Monorepo com npm workspaces                               | Aceita                                                      |
| [0002](0002-expo-sdk-58-development-build.md)            | Expo SDK 58 com development build, Android primeiro       | Aceita                                                      |
| [0003](0003-obd-core-typescript-puro.md)                 | Núcleo OBD em TypeScript puro e camadas                   | Aceita                                                      |
| [0004](0004-allowlist-somente-leitura.md)                | Allowlist de comandos e modo somente leitura              | Aceita                                                      |
| [0005](0005-proveniencia-de-dados.md)                    | Proveniência de dados e separação simulado/real           | Aceita                                                      |
| [0006](0006-avaliacao-do-diagnostico.md)                 | Avaliação do diagnóstico em três dimensões                | Proposta                                                    |
| [0007](0007-isolamento-da-demonstracao.md)               | Isolamento do modo demonstração                           | Proposta                                                    |
| [0008](0008-bluetooth-classico.md)                       | Módulo próprio de Bluetooth clássico (SPP)                | Proposta                                                    |
| [0009](0009-leituras-do-laudo-de-compra.md)              | Três leituras novas do modo 01 para o laudo de compra     | Aprovada, aguarda revisão                                   |
| [0010](0010-sensores-extras-ao-vivo.md)                  | Sensores extras do modo 01 para o Ao vivo                 | Aprovada, aguarda revisão                                   |
| [0011](0011-apagar-codigos-do-motor.md)                  | Apagar os códigos do motor (modo 04) com proteções        | Aprovada, aguarda revisão                                   |
| [0012](0012-descoberta-de-modulos-kia.md)                | Descoberta de airbag, ABS e câmbio, só leitura            | Aprovada, aguarda revisão                                   |
| [0013](0013-foto-da-falha-e-testes-da-central.md)        | Foto da falha (02) e testes da central (06)               | Aprovada, aguarda revisão                                   |
| [0014](0014-nivel-de-combustivel.md)                     | Nível de combustível (0x2F) para a central de alertas     | Aprovada, aguarda revisão                                   |
| [0015](0015-catalogo-de-veiculos.md)                     | Catálogo de veículos e cadastro em passos                 | Aceita                                                      |
| [0016](0016-consumo-com-o-carro-andando.md)              | Consumo lido com o carro andando, tela sem números        | Aprovada, aguarda revisão                                   |
| [0017](0017-uso-diario-viagens-e-desempenho.md)          | Diário de viagens, estilo, desempenho, GPS e widget       | Aprovada, aguarda revisão                                   |
| [0018](0018-apagar-airbag-abs-cambio.md)                 | Ler e apagar airbag, ABS e câmbio                         | Aprovada, aguarda revisão                                   |
| [0019](0019-notificacoes-nativas-e-monitoramento.md)     | Notificações nativas, monitoramento e FCM                 | Aprovada, aguarda revisão                                   |
| [0020](0020-pre-compra-isolada-somente-leitura.md)       | Inspeção pré-compra e isolamento de candidatos            | Aprovada para MVP local                                     |
| [0021](0021-referencia-fipe-e-historico-documental.md)   | Referência FIPE e histórico documental                    | Operação externa desabilitada                               |
| [0022](0022-historico-por-placa-em-teste.md)             | Histórico por placa e FIPE ligados em modo de teste       | Aprovada, só teste                                          |
| [0023](0023-raio-x-em-3d.md)                             | Raio-X: carro em 3D ligado às leituras e aos códigos      | Proposta, aguarda revisão                                   |
| [0024](0024-protecao-da-sessao.md)                       | Proteção da sessão com o carro (carro virtual)            | Proposta, aguarda revisão                                   |
| [0025](0025-ao-vivo-com-o-carro-andando.md)              | Ao vivo e HUD leem com o carro andando                    | Pedida, aguarda revisão                                     |
| [0026](0026-travas-de-seguranca-do-scanner.md)           | Travas de segurança do scanner (só restringe)             | Implementada, aguarda revisão                               |
| [0027](0027-iphone.md)                                   | App para iPhone, Bluetooth LE com trava nativa            | Pedida, aguarda teste no aparelho                           |
| [0028](0028-continuar-lendo-ao-dirigir.md)               | Continuar lendo ao dirigir                                | Implementada, aguarda revisão                               |
| [0029](0029-conversa-com-a-ia-e-servidor-na-internet.md) | Conversa com a IA e servidor na internet                  | Implementada e publicada, aguarda revisão                   |
| [0030](0030-raio-x-aponta-todo-problema-encontrado.md)   | O Raio-X aponta todo problema que o app encontra          | Aceita (pedido do Fernando, 25/12)                          |
| [0031](0031-fipe-pela-placa.md)                          | FIPE pela placa                                           | Aceita (escolha do Fernando, 25/12), só as consultas grátis |
| [0032](0032-versao-da-google-play.md)                    | Versão da Google Play: identificador, IA, FIPE e denúncia | Implementada, aguarda revisão                               |
| [0033](0033-momento-da-falha-e-prova-do-conserto.md)     | Momento da falha em 3D e prova do conserto                | Implementada, aguarda revisão                               |
| [0101](0101-diagnostico-expandido-e-compatibilidade.md)  | Diagnóstico expandido e compatibilidade observada         | Laboratório, aguarda revisão                                |
| [0102](0102-cobertura-observada-de-modulos.md)           | Histórico local de cobertura de módulos                   | Implementada, sem novas consultas                           |
| [0103](0103-pre-validacao-leituras-expandidas.md)        | Pré-validação de leituras expandidas                      | Laboratório, aguarda revisão                                |
| [0104](0104-leitura-expandida-no-cerato.md)              | Leitura expandida real, Cerato e Amarok 2012 parados      | Aprovada (Fernando, 25/12), aguarda revisão independente    |

Formato: contexto, decisão, alternativas, consequências. Uma ADR aceita não é editada; é substituída por outra.
