# Relatório: Raio-X que aponta o problema e FIPE pela placa

Data: 2026-12-25 · Commits: `2b67f11`, `6045eb1`, `e0cb7a6`, `20381d9` · Autor: Claude

1. **Objetivo.** Pedido do Fernando em 25/12/2026, 00:07: a FIPE deve ser pela placa, e o Raio-X precisa apontar o que o diagnóstico da bateria achou.
2. **Funcionalidades.** Achados do app (teste de bateria, leituras, alertas, luzes do painel, trocas vencidas) no Início, Diagnóstico, Análise, Raio-X e contexto da IA. "Posso rodar?" considera esses achados. Busca da FIPE pela placa, com escolha da versão e volta para a busca por marca.
3. **Arquivos criados.** App: `features/xray/{findings,useFindings,FindingRows}`. Servidor: `plateLookup.mjs`. Testes de cada um.
4. **Arquivos modificados.** Telas citadas, `driveAdvice.ts`, `chatContext.ts`, `PurchaseFipeCard.tsx`, `marketPrice.ts`, `client.ts`, `gateway.mjs`, `fipe.mjs`, textos e política de privacidade.
5. **Decisões.** [ADR 0030](../adr/0030-raio-x-aponta-todo-problema-encontrado.md) e [ADR 0031](../adr/0031-fipe-pela-placa.md).
6. **Dependências.** Nenhuma.
7. **Verificações.** App 817 testes, servidor 33, lint, tipos e formatação. Telas conferidas na versão web, clara e escura, com teste de bateria e placa de exemplo. Preço por código FIPE conferido na fonte real (três códigos, dezembro de 2026).
8. **Corrigido na revisão.** Alerta crítico com código caía em "Só o necessário, até a oficina"; agora manda parar.
9. **Não testado.** Consulta de placa com a chave real, o formato real da resposta do fornecedor (o adaptador segue a documentação dele) e o Raio-X com o teste de bateria feito no Cerato.
10. **Riscos.** 20 consultas de placa servem só para teste. As causas de cada achado são conhecimento geral e aguardam um mecânico.
11. **Débitos.** Declarar placa e IA na ficha de segurança dos dados antes da loja. O teste de bateria não distingue alternador sem carga nenhuma de motor que não pegou: diz "não deu para medir".
