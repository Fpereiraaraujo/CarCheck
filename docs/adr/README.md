# Decisões arquiteturais (ADRs)

| ADR                                                    | Título                                                | Status                            |
| ------------------------------------------------------ | ----------------------------------------------------- | --------------------------------- |
| [0001](0001-monorepo-npm-workspaces.md)                | Monorepo com npm workspaces                           | Aceita                            |
| [0002](0002-expo-sdk-58-development-build.md)          | Expo SDK 58 com development build, Android primeiro   | Aceita                            |
| [0003](0003-obd-core-typescript-puro.md)               | Núcleo OBD em TypeScript puro e camadas               | Aceita                            |
| [0004](0004-allowlist-somente-leitura.md)              | Allowlist de comandos e modo somente leitura          | Aceita                            |
| [0005](0005-proveniencia-de-dados.md)                  | Proveniência de dados e separação simulado/real       | Aceita                            |
| [0006](0006-avaliacao-do-diagnostico.md)               | Avaliação do diagnóstico em três dimensões            | Proposta                          |
| [0007](0007-isolamento-da-demonstracao.md)             | Isolamento do modo demonstração                       | Proposta                          |
| [0008](0008-bluetooth-classico.md)                     | Módulo próprio de Bluetooth clássico (SPP)            | Proposta                          |
| [0009](0009-leituras-do-laudo-de-compra.md)            | Três leituras novas do modo 01 para o laudo de compra | Aprovada, aguarda revisão         |
| [0010](0010-sensores-extras-ao-vivo.md)                | Sensores extras do modo 01 para o Ao vivo             | Aprovada, aguarda revisão         |
| [0011](0011-apagar-codigos-do-motor.md)                | Apagar os códigos do motor (modo 04) com proteções    | Aprovada, aguarda revisão         |
| [0012](0012-descoberta-de-modulos-kia.md)              | Descoberta de airbag, ABS e câmbio, só leitura        | Proposta                          |
| [0013](0013-foto-da-falha-e-testes-da-central.md)      | Foto da falha (02) e testes da central (06)           | Aprovada, aguarda revisão         |
| [0014](0014-nivel-de-combustivel.md)                   | Nível de combustível (0x2F) para a central de alertas | Aprovada, aguarda revisão         |
| [0015](0015-catalogo-de-veiculos.md)                   | Catálogo de veículos e cadastro em passos             | Aceita                            |
| [0016](0016-consumo-com-o-carro-andando.md)            | Consumo lido com o carro andando, tela sem números    | Aprovada, aguarda revisão         |
| [0017](0017-pre-compra-isolada-somente-leitura.md)     | Inspeção pré-compra e isolamento de candidatos        | Aprovada para MVP local           |
| [0018](0018-referencia-fipe-e-historico-documental.md) | Referência FIPE e histórico documental                | Operação externa desabilitada     |
| [0019](0019-safety-engine-contencao-p0.md)             | Contenção P0 da comunicação automotiva                | Aprovada para implementação       |
| [0020](0020-safety-engine-p1.md)                       | Evolução P1 do Safety Engine                          | Aprovada para implementação       |
| [0021](0021-piloto-cerato-leitura-experimental.md)     | Piloto pessoal Cerato em somente leitura              | Aprovada para piloto experimental |

Formato: contexto, decisão, alternativas, consequências. Uma ADR aceita não é editada; é substituída por outra.
