# ADR 0029 — Conversa com a IA e servidor na internet

**Status:** Conversa pedida pelo Fernando em 24/12/2026 ("devemos ter um chat com a ia que fala sobre nosso veículo") e implementada. Publicação na Cloudflare aprovada pelo Fernando no cartão de 24/12/2026, 23:14, e feita às 23:20, com conta e chave dele. Falta a revisão independente. Nenhum comando novo vai ao carro e a allowlist não muda.

## Contexto

- A aba da IA era um formulário: cada pergunta era independente ("e isso é grave?" não fazia sentido para o servidor), a resposta vinha como relatório e a conversa sumia ao sair.
- IA e FIPE só respondem com o S24 ligado por ADB ao notebook, com a janela do servidor aberta. O notebook dorme em 10 minutos.

## Decisão: conversa

1. **Uma conversa por carro**, em balões, com perguntas prontas, até três sugestões do que perguntar em seguida e o detalhe (achados, causas, próximos passos, dados usados) fechado abaixo da resposta.
2. **Memória curta:** o app manda os últimos 6 turnos (pergunta e resumo da resposta). O servidor valida o formato, limita a 6.000 bytes e tira turnos com placa, chassi, e-mail, documento, localização ou chave. O modelo é instruído a usá-los só para entender o assunto: eles não são evidência.
3. **Contexto do carro inteiro** em toda pergunta, com o que a pessoa tocou (código, peça, sensor, alerta) na frente. Entram também quilometragem informada, serviços em dia e consumo pelos tanques cheios. Só leituras reais deste carro; demonstração nunca vai. Se passar do tamanho, o que falta e as referências saem primeiro, e o modelo é avisado do corte.
4. **"O que a IA sabe do seu carro"** mostra na tela cada dado que vai junto, com data e origem.
5. **Guardada só no celular** (40 mensagens por carro, 120 no total). Não entra na cópia de segurança, é apagada com o carro e tem botão de apagar.
6. A conversa espera o carro parar, como antes. A IA não gera comando para o carro. O filtro de resposta passa a recusar também "pode rodar tranquilo", "pode viajar sem problema" e parecidos.
7. **Só carro e aplicativo** (pedido do Fernando em 25/12, 00:00). O modelo classifica o assunto antes de escrever (`VEHICLE`, `APP`, `GREETING`, `OTHER`). Em `OTHER`, o servidor descarta o texto do modelo e devolve uma resposta fixa. Vale mecânica, manutenção, documentos, custos e compra de usado; não vale usar o carro como desculpa para outro pedido. A classificação é do próprio modelo e pode errar. A pergunta recusada conta no limite.
8. O consentimento fica à vista até a primeira resposta e depois junto dos dados enviados.

## Decisão: onde o servidor roda

As regras saíram de `server.mjs` para `gateway.mjs`, que não sabe onde roda. `server.mjs` continua sendo o servidor Node do PC. `worker.mjs` roda o mesmo código na **Cloudflare Workers, com um Durable Object SQLite** para consumo e limites.

| Opção                  | Custo por mês                    | Por que sim ou não                                                                                                          |
| ---------------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **Cloudflare**         | Grátis (100 mil pedidos por dia) | Não dorme, HTTPS incluso, guarda o consumo em SQLite como hoje. Ao passar da cota, recusa em vez de cobrar. **Recomendada** |
| Fly.io                 | ~US$ 2,20 (máquina + 1 GB)       | Roda o servidor atual em São Paulo. Precisa de cartão e cobra pelo uso                                                      |
| Railway                | US$ 5                            | Simples, assinatura fixa mesmo sem uso                                                                                      |
| Render                 | US$ 7 + disco                    | O plano grátis dorme e perde o consumo guardado                                                                             |
| Vercel (já tem o site) | US$ 20 (Pro)                     | O plano grátis é só para uso não comercial e não tem banco junto                                                            |

Preços pesquisados em 24/12/2026 ([Fly.io](https://fly.io/docs/about/pricing/), [Railway](https://docs.railway.com/pricing/plans), [Vercel](https://vercel.com/docs/limits/fair-use-guidelines), [Cloudflare](https://developers.cloudflare.com/durable-objects/platform/limits/)). O custo da OpenAI é à parte e igual em todas: menos de US$ 0,001 por pergunta no teste de 24/12.

### Proteções

- **Sem código para digitar** (pedido do Fernando em 24/12, 23:44). No primeiro uso o app chama `POST /v1/devices` e recebe uma credencial aleatória própria, guardada só no celular, sem nome, placa ou identificador do aparelho. O servidor guarda só o hash. Credencial desconhecida faz o app se registrar de novo, uma vez. Não há segredo fixo no APK.
- Cadastro limitado a 20 por rede e 500 no total por dia. Da rede fica um resumo do IP com a data, apagado em 24 h no cadastro seguinte.
- Pedido sem credencial para na entrada (401) e não chega ao banco. Públicos são só `/health` e o cadastro.
- Tetos: 6 perguntas por minuto, 60 por dia e 300 por mês por instalação, US$ 0,15 por instalação, US$ 0,50 no total por dia e **US$ 5 no total por mês**.
- Risco aceito: qualquer pessoa com o endereço consegue se registrar. Ela não passa dos tetos, mas pode gastar a cota do dia de todos. Antes de abrir a clientes, avaliar a prova de app original (Play Integrity).
- Consulta paga de histórico por placa não aceita aparelho registrado sozinho, só conta. O objeto é único, então pedidos simultâneos não furam o teto.
- `OPENAI_API_KEY` e `CARCHECK_FIPE_TOKEN` são segredos da Cloudflare, digitados pelo Fernando. Não ficam no git, no app nem em mensagem.
- Sem o cadastro ligado (`CARCHECK_DEVICES_ENABLED=1`) nem contas, o servidor responde indisponível, nunca aberto.
- Pergunta, contexto, placa e resposta não são gravados nem registrados no servidor. Ficam só o consumo, o identificador aleatório do carro e a avaliação da resposta.

## Consequências

- O token da OpenAI dado para testes não deve ir para o servidor público: ele pede uma chave própria, com limite de gasto no painel da OpenAI.
- O app muda de servidor na compilação: `EXPO_PUBLIC_CARCHECK_AI_URL` com o endereço HTTPS e sem `EXPO_PUBLIC_CARCHECK_AI_ADB_PILOT`.
- A Cloudflare divide endereços de saída entre clientes. Sem token, a cota grátis da FIPE por endereço pode acabar antes; o token grátis do fipe.api.br resolve.
- Credencial por instalação serve para o piloto. Antes de abrir para clientes ainda faltam conta por pessoa, cobrança e retenção definida. A licença da FIPE para uso comercial continua pendente (ADR 0021).
- Primeiro teste no servidor publicado (24/12, dados de exemplo): 5 de 5 perguntas respondidas em 1 a 3 s, cerca de US$ 0,001 no total. As respostas estavam corretas, mas repetiam ressalvas e fugiam do conselho prático; o prompt `carcheck-ai-6` trata disso. Falta a avaliação técnica automotiva.
