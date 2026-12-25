# Relatório: conversa com a IA sobre o carro e servidor pronto para a internet

Data: 2026-12-24 · Base: `30cb0b6` · Autor: Claude

1. **Objetivo.** Pedido do Fernando em 24/12/2026, 22:57: um chat com a IA que fala do veículo dele, sem depender do notebook.
2. **Funcionalidades.** Conversa por carro com memória curta, sugestões do que perguntar em seguida, detalhes recolhidos, avaliação e compartilhamento da resposta, "O que a IA sabe do seu carro", tentar de novo e parar. A pré-compra usa a mesma conversa. Servidor com histórico de turnos, `/health` e versão para a Cloudflare.
3. **Arquivos criados.** App: `intelligence/chat.ts`, `intelligence/chatContext.ts`, `features/ai/{useChat,ChatThread,ChatComposer,Conversation}`. Servidor: `gateway.mjs`, `config.mjs`, `worker.mjs`, `wrangler.jsonc`. Testes de cada um.
4. **Arquivos modificados.** `AiScreen`, `client.ts`, `context.ts`, `Screen` (rolar até a mensagem nova), textos, `provider.mjs` (prompt `carcheck-ai-6`), `server.mjs`, `fipe.mjs` e `zapcarHistory.mjs` (redirecionamento recusado de um jeito que a Cloudflare aceita).
5. **Decisões.** [ADR 0029](../adr/0029-conversa-com-a-ia-e-servidor-na-internet.md).
6. **Dependências.** Nenhuma. O `wrangler` só é usado por quem publica.
7. **Verificações.** Testes do app, dos pacotes e do servidor, lint, tipos e formatação. O servidor também rodou no ambiente local da Cloudflare (`wrangler dev`): código errado recusado, veículo e consumo gravados e a lista de meses da FIPE real respondida. Telas conferidas na versão web, clara e escura, com respostas de exemplo.
8. **Servidor publicado (24/12, 23:31).** `https://raiox-servidor.raiox-motor.workers.dev`, conta do Fernando, plano grátis. Pela internet: IA com 11 de 11 perguntas respondidas em 1 a 3 s (US$ 0,002 nas 10 primeiras) e FIPE completa do Cerato 1.6 16V Aut. 2011, R$ 42.254,00 (dezembro de 2026). Sem o token gratuito, a FIPE recusava a lista de modelos por limite.
9. **Não testado.** Conversa no S24 com o servidor novo e avaliação das respostas por um mecânico.
10. **Riscos.** O filtro de dado pessoal não garante pegar tudo. Licença da FIPE para uso comercial segue pendente (ADR 0021).
11. **Débitos.** Credencial por instalação, sem login (o código de acesso saiu em 24/12). Conta por pessoa e cobrança ficam para antes de abrir a clientes.
