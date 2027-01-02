# ADR 0031 — FIPE pela placa

Status: aceita. Pedido do Fernando em 25/12/2026, 00:07 ("a fipe deve ser por placa") e escolha dele no cartão das 00:18: "Sim, com as 20 consultas grátis" do Consulta de Placa.

## Contexto

Achar a versão certa entre dezenas de nomes parecidos é a parte difícil da FIPE. Nem a FIPE oficial nem a fonte que já usamos (Parallelum, ADR 0021) buscam por placa; é preciso um fornecedor de dados de veículo. A regra do projeto proíbe coletar placa sem necessidade e sem decisão registrada (LGPD): esta ADR registra a decisão.

## Decisão

- **Fornecedor:** Consulta de Placa (CONSULTA DE PLACA LTDA, com CNPJ). Os termos da API permitem uso em aplicativo. 20 consultas grátis e depois R$ 0,07 cada, pré-pago. Placa não achada também conta.
- **Só a versão vem da placa.** O valor e o mês vêm da mesma tabela da busca por marca, pelo código FIPE. O valor do fornecedor é descartado porque chega sem o mês de referência.
- **Mais de uma versão:** a pessoa escolhe antes de ver um preço. O app nunca mostra como certo o valor de uma versão provável.
- **Privacidade:** a placa sai só no toque, com o aviso do destino logo abaixo do botão. Vai no corpo do pedido, passa pelo nosso servidor e não é gravada nem registrada nele. No celular, a tela da FIPE não guarda a placa; no roteiro de compra ela já ficava no rascunho local, e continua só ali. Da resposta ficam só marca, modelo, ano, combustível e versões; cidade, cor, roubo e restrições são descartados no servidor. Dados do dono não são pedidos.
- **Limites:** 5 consultas por aparelho por dia e 20 no total a cada 31 dias, contadas antes de sair. A conta não tem saldo nem cartão: sem crédito, o fornecedor recusa e o app manda procurar por marca e modelo. Aumentar o limite ou colocar saldo depende de novo ok do Fernando.
- **Chave:** segredo `CARCHECK_PLATE_KEY`, digitado por ele na Cloudflare. Sem ela, a rota responde desligada.

## Alternativas

- Placa & FIPE: não cobra placa não achada e informa o mês, mas só 5 grátis e sem CNPJ nem permissão escrita para uso em aplicativo.
- FipePlaca: devolve o chassi completo, que não queremos receber, e não tem consulta grátis.

## Consequências

Um fornecedor a mais recebe a placa e informa guardar o resultado por 30 dias; a política de privacidade diz isso. Antes de publicar na loja, a ficha de segurança dos dados precisa declarar a placa e a conversa com a IA. Vinte consultas servem para teste, não para clientes.

## Atualização (02/01/2027)

O Fernando não quer cobrar pela FIPE, que outros apps dão de graça, e aceitou no chat: as 20 consultas grátis ficam só para teste no celular dele e a busca por placa fica fora da primeira versão pública. A versão da loja (`EXPO_PUBLIC_CARCHECK_STORE=1`) não mostra o campo nem faz o pedido, mesmo com a chave no servidor. A busca por marca e modelo segue grátis.
