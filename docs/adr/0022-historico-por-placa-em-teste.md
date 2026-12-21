# ADR 0022 — Histórico por placa e FIPE ligados em modo de teste

Status: aprovada pelo Fernando em 20/12/2026 ("FIPE grátis + sandbox do histórico"). Complementa a ADR 0021, sem substituí-la.

## Contexto

A ADR 0021 deixou a FIPE pronta e desligada, e o histórico documental como contrato vazio. Não existe API oficial gratuita de histórico por placa. Fornecedores pesquisados (preço por consulta, 20/12/2026): Direct Data (roubo R$ 1,45, gravame R$ 1,80, Renajud R$ 1,90, leilão R$ 12,00), getByte (R$ 2,90 cada, leilão R$ 14,90), ZapCar (leilão R$ 26,10, completa R$ 36,00) e AnyCar (sem preço público). A ZapCar é a única com ambiente de teste gratuito e placas fictícias documentadas, o que permite construir e testar a integração inteira sem cobrança.

A Fundação FIPE não oferece API e reserva os direitos da tabela. Toda API de FIPE é de terceiros, sem vínculo com a FIPE. Para o piloto isso é aceitável; para venda do app, a licença precisa ser resolvida (contato com a FIPE ou FIPE fornecida por um fornecedor com contrato).

## Decisão

- **Histórico:** adaptador `apps/intelligence-api/src/zapcarHistory.mjs` no servidor. Pacote padrão, conferido no sandbox em 21/12/2026: `consulta` (gravame, Renajud e restrições, R$ 5,80), `roubo-furto` (inclui ocorrências encerradas, R$ 5,81), `leilao` (R$ 25,32) e `historico-km` (queda de quilometragem entre registros, R$ 2,90), total de R$ 39,83 a preço de tabela. Sinistro só vem na consulta completa (R$ 34,92) e fica fora. Débitos aparecem só quando a base informa. Histórico de proprietários e qualquer consulta por CPF ficam fora.
- **Formato real:** só `consulta`, `gravame` e `renajud` trazem o bloco `veiculo`; roubo/furto, leilão e km vêm em `dados`. O sandbox preenche `sinistro` e `leilao` no `veiculo` da consulta simples, que não os consulta de verdade, então esses campos são ignorados. Roubo ou furto encerrado (recuperado) é apontamento, não "nada consta".
- **Só teste por padrão:** o servidor recusa a chave real (`zc_live_`) sem `CARCHECK_HISTORY_LIVE_AUTHORIZED=1`, e mesmo com ela o limite mensal real padrão é 0 (`CARCHECK_HISTORY_MONTHLY_LIVE`). O script do PC só aceita a chave de teste. Resposta que não venha marcada como teste, com chave de teste, é descartada.
- **Placa (LGPD):** a placa já ficava no rascunho local (ADR 0020). Agora ela é enviada ao servidor CarCheck e dele ao fornecedor, só quando a pessoa liga o consentimento na tela e toca em consultar. O servidor não grava a placa: guarda só conta, horário e ambiente, para o limite diário. A chave de idempotência é um hash (conta, placa, serviço, dia), para que repetir no mesmo dia não cobre de novo.
- **Resultado:** só categorias, situação, tipos de apontamento (lista fechada) e quantidade de leilões. Nome, documento, fotos, lote e payload bruto nunca saem do servidor. "Nada consta" só quando a fonte respondeu de forma explícita; erro, demora ou campo ausente viram "inconclusivo". Trocar a placa no rascunho apaga o resultado anterior.
- **Dado de teste nunca parece real** (ADR 0005): o cartão, o laudo e o PDF mostram "Ambiente de teste: resultado fictício". O contexto da CarCheck AI recebe só esse aviso, não os itens.
- **FIPE:** o script do PC liga a FIPE no plano grátis do fipe.api.br (token opcional). Guardar e exportar a referência no laudo ficam ligados só na build de piloto (`apps/mobile/.env.example`).

## Alternativas

- Direct Data já em produção: mais barata, mas cobra desde a primeira consulta e não tem teste documentado. Fica como candidata para produção.
- Consulta oficial (Sinesp/Senatran): gratuita, mas sem API; os links continuam no cartão.

## Consequências

Para ligar o histórico real é preciso: nova autorização do Fernando, escolher o fornecedor de produção, definir quem paga a consulta (usuário ou plano) e revisar os termos e a política de privacidade. A integração com outro fornecedor reaproveita o contrato normalizado (`vehicleHistory.mjs`) e a tela.
