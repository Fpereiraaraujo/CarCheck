# CarCheck Intelligence — diagnóstico e plano inicial

Base: `4d0aee9` (branch integrada de alertas, cadastro e consumo). Desenvolvimento isolado em `codex/carcheck-ai`.

## Diagnóstico

- Expo SDK 58 / React Native / TypeScript, Android. O núcleo OBD já fornece transporte BLE/SPP, fila, allowlist, leituras tipadas e diagnóstico em três dimensões. O serviço da sessão é a única entrada do app para o scanner.
- Os alertas locais já possuem regras, episódios, persistência, histerese, cooldown, deduplicação e vínculo com a garagem. O registro de sensores e de viagens existe. O catálogo de veículos do Inmetro e os DTCs são bases existentes, com escopos distintos.
- SQLite guarda diagnósticos e preferências. O vínculo de diagnóstico com o carro é registrado no término e dados antigos sem vínculo aparecem em todos os filtros do histórico. Isso exige uma seleção mais restrita para a IA e captura do carro no início da operação.
- A tela `AiScreen` é um placeholder. Não existe backend, autenticação de IA ou integração com um provedor no checkout. O backend Java/Spring Boot pertence ao planejamento. O app continua funcional sem cadastro para o diagnóstico local.
- As lacunas P1 da revisão de negativas (ECU sem endereço e PID 01 misto) ainda existem. Precisam ser resolvidas antes de confiar em um resumo de completude. O laudo ainda correlaciona pedidos por horário, questão independente já registrada.

## Plano de entrega

1. Contratos de contexto, evidência e resposta. Corrigir a completude e impedir que dados desconhecidos ou simulados sejam atribuídos a um carro real. Análise local sobre dados já lidos, nenhuma consulta nova ao scanner.
2. Reutilizar a central de alertas e o catálogo. Resumo local de DTC, disponibilidade e qualidade, com regras explicáveis, sem nota de saúde. Não aplicar valores de referência universais como diagnóstico.
3. Backend com autenticação, autorização por veículo, limite de entrada/saída, orçamento, cache, timeout e fallback. Provedor configurável, GPT-6 Luna inicialmente (`gpt-6-luna`), API Responses, saída estruturada e validação de evidências. Credenciais apenas no servidor. Inicialmente, consulta explícita do usuário.
4. Tela IA com contexto, análise local, conversa, estado de conexão e ações. Integrar atalhos e centralizar a aba, aproveitando os componentes existentes.
5. Histórico por veículo, feedback e relatório; pesquisa textual sobre catálogo e fontes versionadas. Coleta para ML exige consentimento independente, dataset e validação, sem estimativas preditivas em produção.

Fonte do modelo e preços: https://developers.openai.com/api/docs/models/gpt-6-luna. Preço padrão consultado: US$0,10/1M entrada e US$0,50/1M saída. 2.000 tokens de entrada + 600 de saída custam US$0,0005 por chamada, sem cache ou taxas adicionais. Avaliar latência, qualidade e custos em testes antes de habilitar pagantes.
