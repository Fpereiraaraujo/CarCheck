# CarCheck Intelligence API (piloto)

Gateway HTTP isolado do Bluetooth e do núcleo OBD. Usa Node 24, SQLite e a API Responses via um adaptador de provedor. A interface permite substituir ou simular o provedor nos testes.

## Configuração de desenvolvimento

- Node 24 e as dependências do monorepo instaladas por `npm ci`.
- `CARCHECK_DEVICES_ENABLED=1` — o app se registra sozinho (`POST /v1/devices`) e recebe uma credencial por instalação. Limites: 20 cadastros por rede e 500 no total por dia.
- `CARCHECK_AI_ACCOUNTS` — opcional: contas com código próprio, `[{"id":"piloto","tokenHash":"HASH_SHA256_DO_CODIGO"}]`. Cada conta aceita `limits` (`{"monthly":30,"microUsd":50000}`). Sem contas e sem cadastro ligado, o servidor não abre.
- `CARCHECK_AI_DAILY_QUERIES` e `CARCHECK_AI_DAILY_BUDGET_MICRO_USD` — padrões de 60 perguntas por instalação e US$0,50 no total a cada 24 horas.
- `OPENAI_API_KEY` — credencial exclusivamente do servidor, provisionada por variável de ambiente ou gestor de segredos. Não inclua em arquivos versionados nem no app.
- `CARCHECK_AI_DB` — caminho para a base SQLite, em volume privado. Padrão `carcheck-ai.sqlite`.
- `CARCHECK_AI_MODEL` — padrão `gpt-6-luna`.
- `PORT` — padrão 4317. O servidor ouve apenas em 127.0.0.1 por padrão.
- `CARCHECK_AI_MONTHLY_QUERIES` — padrão 100 chamadas não encontradas no cache por conta ao mês, com limite adicional de seis chamadas por minuto.
- `CARCHECK_AI_BUDGET_MICRO_USD` e `CARCHECK_AI_USER_MICRO_USD` — padrões de US$5 por mês global e US$0,15 por conta. Os valores são inteiros em milionésimos de dólar.
- `CARCHECK_AI_INPUT_RATE` e `CARCHECK_AI_OUTPUT_RATE` — preços em dólares por milhão de tokens. Padrões de 0,10 e 0,50. Ajuste ao trocar modelo.
- `CARCHECK_AI_OUTPUT_TOKENS` — limite de geração, padrão 1000.

O comando `npm run start --workspace @carcheck/intelligence-api` inicia o gateway. Para desenvolvimento no emulador Android, a variável pública do Expo `EXPO_PUBLIC_CARCHECK_AI_URL` pode indicar `http://10.0.2.2:4317`. Para distribuição, configure uma URL HTTPS com infraestrutura, TLS e autenticação adequados. O app nunca recebe a chave da OpenAI.

Os testes `npm run test --workspace @carcheck/intelligence-api` usam um provedor em memória e conexões HTTP locais. Não chamam a OpenAI nem geram cobrança.

### Piloto em um Android físico via ADB

Para uma build interna, defina `EXPO_PUBLIC_CARCHECK_AI_ADB_PILOT=1` e `EXPO_PUBLIC_CARCHECK_AI_URL=http://127.0.0.1:4317` no prebuild e na compilação do APK. O plugin Android permite tráfego HTTP apenas para o endereço de loopback. Sem a opção de piloto, o APK distribuído exige HTTPS.

Com o telefone conectado ao ADB, execute `scripts/start-ai-adb-pilot.ps1` no PC Windows. O script cria o túnel ADB reverso, solicita a chave da OpenAI de forma mascarada e liga o cadastro automático do app. Mantenha a janela aberta enquanto testa. As consultas externas ocorrem quando a pessoa envia a pergunta com consentimento. O gateway escuta somente no computador local.

Para não digitar as chaves a cada teste, crie `.env.pilot` na raiz do repositório (o git ignora `.env.*`), com uma linha por valor: `OPENAI_API_KEY=...` e, se quiser, `CARCHECK_FIPE_TOKEN` e `CARCHECK_HISTORY_ZAPCAR_KEY`.

### Na internet (Cloudflare, ADR 0029)

Publicação aprovada pelo Fernando em 24/12/2026; plano pago ou aumento de teto dependem de novo ok. `src/worker.mjs` roda as mesmas regras (`src/gateway.mjs`) na Cloudflare, com `wrangler.jsonc` e um Durable Object SQLite no lugar do arquivo. O plano grátis basta para o piloto.

1. Criar a conta na Cloudflare (Fernando).
2. Nesta pasta, `npx wrangler login` e `npx wrangler deploy`.
3. Segredos, digitados pelo Fernando no painel (Workers > raiox-servidor > Settings > Variables and Secrets) ou por `npx wrangler secret put NOME`: `OPENAI_API_KEY` (chave própria, com limite de gasto) e `CARCHECK_FIPE_TOKEN`. O cadastro automático já vem ligado em `wrangler.jsonc`.
4. Conferir `https://ENDERECO/health` e compilar o app com `EXPO_PUBLIC_CARCHECK_AI_URL=https://ENDERECO` e sem `EXPO_PUBLIC_CARCHECK_AI_ADB_PILOT`.

Para experimentar no computador, `npx wrangler dev` com os segredos em `.dev.vars` (ignorado pelo git). O wrangler não é dependência do projeto: só quem publica precisa dele.

## Contratos

- `POST /v1/vehicles` registra um identificador local e devolve um UUID vinculado à conta.
- `GET /health` responde `{ ok: true }`, sem credencial.
- `POST /v1/devices` registra a instalação e devolve `{ token }`. As outras rotas exigem `Authorization: Bearer TOKEN`.
- `POST /v1/analyze` valida conta, veículo, intenção, contexto, consentimento, tamanho e orçamento. `history` (opcional) leva os turnos anteriores, `[{ question, answer }]`: valem os 6 mais novos, até 6.000 bytes, sem os que tiverem dado pessoal. A resposta traz até 3 `followUps`. Responde com achados, possíveis causas, verificações sugeridas, limitações, IDs de evidência e metadados da geração.
- `POST /v1/usage` devolve o consumo do mês da própria conta: consultas, tokens, custo em milionésimos de dólar e os limites do plano.
- `POST /v1/feedback` registra a avaliação da resposta da própria conta.
- `POST /v1/report` `{requestId, reason, answer}` recebe a denúncia de uma resposta da IA (`OFFENSIVE`, `DANGEROUS` ou `OTHER`), exigida pela Google Play (ADR 0032). Fica na tabela `reports` do SQLite por 90 dias. Para ler na Cloudflare: Durable Object, Data Studio, `SELECT * FROM reports ORDER BY at DESC`.
- `POST /v1/vehicle-history/capabilities` informa se o histórico está ligado, o ambiente (`test` ou `live`) e as categorias. `POST /v1/vehicle-history/quotes` permanece indisponível.
- `POST /v1/vehicle-history/lookup` recebe `{ plate, consent: true }` e devolve as categorias normalizadas (ADR 0022). A placa não é gravada.
- `POST /v1/plate-fipe` `{plate, consent: true}` devolve as versões FIPE de uma placa pelo Consulta de Placa (ADR 0031). Liga com o segredo `CARCHECK_PLATE_KEY`; `CARCHECK_PLATE_DAILY` (5 por aparelho) e `CARCHECK_PLATE_MONTHLY` (20 no total, em 31 dias) limitam o uso. Com chave `cdp_test_`, use as placas `TST0001` (achada), `TST0002` (não achada) e `TST0003` (indisponível).
- `POST /v1/market-prices` permite seleção por referência, marca, modelo e ano/combustível através do adaptador FIPE de terceiros. O catálogo depende de habilitação explícita.

### Histórico por placa (ZapCar) — só teste

Ligue com `CARCHECK_HISTORY_ZAPCAR_KEY` = chave de teste da ZapCar (`zc_test_...`, criada em Conta › Integrações no painel). O sandbox responde com placas fictícias e não cobra: `TST0001` limpa, `TST0002` gravame, `TST0003` Renajud, `TST0004` débitos, `TST0404` não encontrada, `TST0503` falha temporária, `TST9999` nunca conclui. No sandbox, roubo/furto, leilão e km devolvem sempre o mesmo exemplo. `node scripts/zapcar-sandbox-check.mjs` confere o adaptador contra o sandbox real (a chave vem só da variável de ambiente). `CARCHECK_HISTORY_DAILY` limita as consultas por conta (padrão 20 por 24 horas). A chave real (`zc_live_`) só é aceita com `CARCHECK_HISTORY_LIVE_AUTHORIZED=1` e `CARCHECK_HISTORY_MONTHLY_LIVE` maior que 0, que dependem de nova autorização do Fernando. No app, a build precisa de `EXPO_PUBLIC_CARCHECK_HISTORY_ENABLED=1` (veja `apps/mobile/.env.example`).

### FIPEAPI v2 — modo de desenvolvimento

A integração inicia desabilitada. Após confirmar a autorização de uso com o provedor, a configuração é `CARCHECK_FIPE_ENABLED=1`, `CARCHECK_FIPE_DAILY_QUERIES` (padrão 400 por 24 horas, limitado a 450 sem token ou 900 com token) e opcionalmente `CARCHECK_FIPE_TOKEN` no servidor. O cache temporário de cotação requer `CARCHECK_FIPE_CACHE_AUTHORIZED=1`. O app só disponibiliza a seleção se compilado com `EXPO_PUBLIC_CARCHECK_FIPE_ENABLED=1`. Persistência local e exportação usam `EXPO_PUBLIC_CARCHECK_FIPE_STORE_AUTHORIZED` e `EXPO_PUBLIC_CARCHECK_FIPE_EXPORT_AUTHORIZED` quando os direitos correspondentes estiverem confirmados. Os testes usam respostas sintéticas. Esta fonte não consulta placas; a versão pela placa vem da ADR 0031.

O contexto enviado ao provedor tem uma projeção fechada. Identificadores locais, tokens de autenticação e campos extras ficam no gateway. Padrões comuns de placa, VIN, coordenadas, e-mail, CPF e credenciais são bloqueados, e a interface avisa para evitar dados pessoais no texto livre. O filtro não garante detectar qualquer dado pessoal digitado pelo usuário. A API usa `store:false`. As práticas de retenção do provedor devem ser revisadas antes do piloto com usuários: [controles de dados da OpenAI](https://developers.openai.com/api/docs/guides/your-data).

O SQLite guarda vínculos, consumo de tokens, reserva/custo estimado e feedback. O cache de respostas é limitado a 100 entradas e cinco minutos. Em falhas, indisponibilidade ou limite, o app continua com a análise local. O serviço foi desenhado para um processo só (no PC ou um único Durable Object). Autenticação de produção, autorização do vínculo físico com o veículo, concorrência distribuída, política de retenção e exclusão, métricas operacionais e observabilidade são pendências antes da distribuição pública.

## Avaliação

`test/evaluation-cases.json` contém cenários iniciais para validação humana das respostas. Eles são sintéticos, não contêm dados de proprietários e precisam de revisão técnica automotiva. Execute a avaliação real apenas em ambiente autorizado, registrando modelo, versão do prompt, custo, latência, correção, fidelidade, clareza, segurança e reconhecimento de limitações.
