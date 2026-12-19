# ADR 0018 — Referência FIPE e histórico documental

Status: contrato e teste de integração preparados. Operação externa desabilitada.

## Contexto

O catálogo local Inmetro oferece dados técnicos de cadastro. A referência financeira FIPE tem competência mensal e origem distinta. O serviço Parallelum é um provedor de terceiros sujeito a limites e termos. Histórico documental por placa depende de contratação e autorização de uso.

## Decisão

- Usar o gateway Node existente com autenticação, rotas fechadas de seleção, validação de códigos e referências, timeout, limite de consulta persistido em SQLite, controle de 429 e deduplicação concorrente.
- Resolver preço em centavos inteiros, manter código e ano/combustível como strings e confirmar a correspondência antes de vincular. Cache e persistência/exportação só entram em uso real mediante autorização apropriada.
- Manter adaptador documental indisponível e estados normalizados por categoria. Oferecer links oficiais do Sinesp e Senatran sem preencher dados automaticamente.
- Nenhum token de provedor no APK. Nenhuma consulta de placa ou cobrança real. O MVP funciona sem serviços externos, com preço declarado e relatório local.

## Consequências

A referência mostrada preserva competência e data de consulta. O histórico mensal, integração transversal na garagem, comparação avançada e validação comercial ficam para etapas seguintes. Os termos do provedor precisam ser confirmados antes de habilitar uso real.

Referências: [FipeAPI v2](https://fipe.api.br/docs/comece-aqui), [termos](https://fipe.api.br/termos-de-uso), [FIPE](https://fipe.org.br/pt-br/indices/veiculos).
