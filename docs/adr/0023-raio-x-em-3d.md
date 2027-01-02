# ADR 0023 — Raio-X: carro em 3D ligado às leituras e aos códigos

Status: proposta. O Fernando deu liberdade para criar um recurso novo em 21/12/2026; a escolha técnica aguarda o parecer dele e a revisão.

## Contexto

O código de falha diz pouco para quem não entende de mecânica. A tese do produto é explicar e ajudar a decidir. Faltava mostrar **onde** no carro fica o que a central apontou.

## Decisão

- **Pacote `packages/car-xray`**: `src/` é TypeScript puro (peças, código → peça, ciclo do motor) e é o que o app importa; `web/` desenha com three.js. `npm run build` gera um HTML único, versionado em `apps/mobile/src/features/xray/xrayHtml.generated.ts`. O teste do pacote falha se ele estiver velho.
- **WebView, e não `expo-gl`**: a mesma cena roda no app e no navegador, então dá para testar e demonstrar sem aparelho. A página não acessa a internet (CSP `default-src 'none'`), não navega e só troca mensagens com a tela: recebe números e listas fechadas, devolve a peça tocada.
- **Nenhum comando novo no carro.** Usa o Ao vivo que já existe, com a mesma parada quando o carro anda. Pressão do combustível, sonda lambda e tempo de motor ligado não estão na allowlist; para lê-los é preciso outra ADR.
- **Honestidade do desenho:** carro e posições são ilustrativos. Sem leitura de rotação, a tela diz "Movimento ilustrativo"; com leitura, o motor gira na rotação lida, 20 vezes mais lento. Valor ausente aparece como "—" e em cor neutra, nunca zero.
- **Código → peça:** só faixas genéricas (SAE J2012). Código de montadora, de outro sistema ou de peça que o desenho não tem fica sem peça, e a tela diz isso. O P0300 acende os quatro cilindros, porque a central não disse qual. A letra da bobina (P0351 a P0354) não vira número de cilindro.
- **Quatro modos separados (versão 2.0, pedida pelo Fernando em 22/12/2026):**
  - _Diagnóstico_ mostra a última verificação do carro em uso, ou a escolhida no histórico ou na compra. Não lê o carro.
  - _Ao vivo_ é o único que pede leituras, pela mesma sessão e fila das outras telas (`useLiveWhileFocused`). Sensores extras só entram para a peça aberta ou com o painel expandido. Com o carro andando, somem os números e a troca de modo.
  - _Explorar_ funciona sem scanner e sem internet, e não mostra estado de peça.
  - _Simulação_ mostra a faixa "SIMULAÇÃO — DADOS FICTÍCIOS" o tempo todo (exceção à ADR 0007). `useSimulation` não conhece o `ObdService`, não cria resultado, não gera alerta, não abre a CarCheck AI e não é guardada.
- **Estados de cada região, sempre com texto:** verde só com verificação completa, de até 30 dias, sem luz acesa sem código, e em peça que a central do motor vigia. Câmbio e rodagem nunca ficam verdes. Código é amarelo, porque sozinho não diz a gravidade (ADR 0006). **Vermelho só** com um alerta crítico, ativo e do mesmo carro na central de alertas. O resto é cinza.
- **Carro em avaliação de compra** nunca usa as falhas, os alertas nem a IA do carro da pessoa, e o contrário também vale. As leituras ao vivo ficam guardadas por carro: trocar de carro com o scanner ligado zera o registro.
- **Formato genérico:** cinco carrocerias, 3 ou 4 cilindros em linha e turbo, escolhidos pela pessoa e guardados por carro. V6, V8, híbridos e elétricos ainda não têm desenho.
- **CarCheck AI por peça:** as perguntas rápidas são respondidas no celular, com o catálogo e os dados da tela, sem custo. A IA só é chamada no toque, recebe apenas a peça, os códigos e as leituras ligadas a ela, e nunca recebe simulação. O servidor aceita limite por conta e informa o consumo do mês.
- **Som** de gravações reais em domínio público (CC0), com origem em `packages/car-xray/assets/README.md`. Duas versões sintetizadas foram reprovadas pelo Fernando por soarem robóticas. Seis trechos por rotação se misturam; o cilindro falhando abaixa a vez dele na própria gravação.
- **Qualidade** baixa, média ou alta, animações desligáveis e desenho simples em 2D, que também entra sozinho se o 3D falhar.
- O desenho para com a tela coberta ou o app em segundo plano, e perde resolução em aparelho lento.
- O texto repete que o código indica onde olhar, não o que trocar.

## Alternativas

- `expo-gl` com three.js: sem WebView, mas só testável no aparelho e com mais dependências nativas.
- Imagens prontas por peça: leves, mas sem movimento, sem girar e sem ligação com as leituras.

## Consequências

Exige build nativo novo (`react-native-webview`). Em build antigo ou aparelho sem WebGL, a tela mostra o texto e as peças sem o desenho. Cerca de 870 KB a mais no app. Pendente: revisão das faixas e das frases das peças por um mecânico e teste de desempenho no S24 FE.

## Adendo (02/01/2027): dois lugares em vez de quatro abas

Pedido do Fernando: as quatro abas pareciam a mesma tela. A separação dos dados continua igual; muda só como se chega a cada um.

- _Meu carro_ junta o Diagnóstico (quando há verificação ou achado) e o Explorar (quando ainda não há nada: só as peças, sem estado, e o botão de verificar).
- _Ao vivo_ é um botão por cima do desenho, desligado por padrão. Só ele pede leituras. Ligar ou desligar mantém a peça aberta. Com o carro andando, não muda.
- _Simular defeito_ continua à parte, com a faixa fixa e sem o botão Ao vivo.
- A lista de peças entra na faixa de botões do desenho, com nome embaixo de cada um; no alto fica só a engrenagem dos ajustes. Os painéis fecham por um botão no alto deles, nunca no fim da rolagem.
