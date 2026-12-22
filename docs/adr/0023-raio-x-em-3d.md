# ADR 0023 — Raio-X: carro em 3D ligado às leituras e aos códigos

Status: proposta. O Fernando deu liberdade para criar um recurso novo em 21/12/2026; a escolha técnica aguarda o parecer dele e a revisão.

## Contexto

O código de falha diz pouco para quem não entende de mecânica. A tese do produto é explicar e ajudar a decidir. Faltava mostrar **onde** no carro fica o que a central apontou.

## Decisão

- **Pacote `packages/car-xray`**: `src/` é TypeScript puro (peças, código → peça, ciclo do motor) e é o que o app importa; `web/` desenha com three.js. `npm run build` gera um HTML único, versionado em `apps/mobile/src/features/xray/xrayHtml.generated.ts`. O teste do pacote falha se ele estiver velho.
- **WebView, e não `expo-gl`**: a mesma cena roda no app e no navegador, então dá para testar e demonstrar sem aparelho. A página não acessa a internet (CSP `default-src 'none'`), não navega e só troca mensagens com a tela: recebe números e listas fechadas, devolve a peça tocada.
- **Nenhum comando novo no carro.** Usa o Ao vivo que já existe, com a mesma parada quando o carro anda. A verificação antiga mostra só os códigos dela.
- **Honestidade do desenho:** carro e posições são ilustrativos. Sem leitura de rotação, a tela diz "Movimento ilustrativo"; com leitura, o motor gira na rotação lida, 20 vezes mais lento. Valor ausente aparece como "—" e em cor neutra, nunca zero.
- **Código → peça:** só faixas genéricas (SAE J2012). Código de montadora, de outro sistema ou de peça que o desenho não tem fica sem peça, e a tela diz isso. O P0300 acende os quatro cilindros, porque a central não disse qual. A letra da bobina (P0351 a P0354) não vira número de cilindro.
- **Exemplos no app instalado (exceção à ADR 0007):** sem scanner, a tela oferece cinco defeitos de exemplo. Eles só movem o desenho: não passam pelo `ObdService`, não criam resultado, não entram no histórico e mostram a faixa "Exemplo com dados inventados. Não é o seu carro." o tempo todo. O simulador continua fora do build.
- O desenho para com a tela coberta ou o app em segundo plano, e perde resolução em aparelho lento.
- O texto repete que o código indica onde olhar, não o que trocar.

## Alternativas

- `expo-gl` com three.js: sem WebView, mas só testável no aparelho e com mais dependências nativas.
- Imagens prontas por peça: leves, mas sem movimento, sem girar e sem ligação com as leituras.

## Consequências

Exige build nativo novo (`react-native-webview`). Em build antigo ou aparelho sem WebGL, a tela mostra o texto e as peças sem o desenho. Cerca de 620 KB a mais no app. Pendente: revisão das faixas e das frases das peças por um mecânico e teste de desempenho no S24 FE.
