# Relatório do marco M1 — Interface do app com dados de demonstração

Data: 2026-12-15 · Commits: dea7acc (implementação) + ajustes pós-teste no emulador (branch `m1/interface`, criada a partir de `m0/fundacao`) · Autor: Claude

## 1. Objetivo da etapa

Montar todas as telas do fluxo principal com um design system próprio, usando dados fictícios
por trás da mesma porta (`ObdService`) que o núcleo OBD real vai implementar no M2 e no M3.
Nenhum Bluetooth e nenhum comando ao carro neste marco.

## 2. Funcionalidades implementadas

- **Início**: saudação, botão "Verificar meu carro", estado do scanner, última verificação, ajuda.
- **Conexão**: instruções (onde fica a porta OBD2, ignição), tela explicativa antes da permissão de
  Bluetooth, busca, lista de aparelhos (o usuário escolhe; nada conecta sozinho), etapas em ordem
  (encontrado → Bluetooth → scanner respondendo → central respondendo → pronto). Nenhuma etapa
  aparece como concluída antes de acontecer.
- **Verificação**: progresso baseado em consultas concluídas ("3 de 7 consultas"), nome da consulta
  atual em linguagem simples, aviso para manter o carro parado, botão cancelar.
- **Resultado**: os desfechos Sem códigos de falha (sempre com "nos sistemas consultados" e o
  aviso de que não é garantia), Atenção, Leitura parcial e Inconclusivo; luz de injeção; códigos com
  estado (confirmada, pendente, permanente); próximos passos; leituras (temperatura, rotação,
  tensão); o que foi e o que não foi consultado (ABS, airbag, câmbio, carroceria); limitações.
  "Potencialmente grave" tem textos e cores prontos, mas a regra que o aciona fica para o M4.
- **Detalhe da falha**: sistema em português, explicação do estado, o que fazer, e "Detalhes
  técnicos" recolhível (código, onde foi encontrado, módulo).
- **Erros**: 13 mensagens (as 12 situações da seção 11 mais cancelamento), cada uma com título,
  explicação simples e ação.
- **Ajuda**: 5 perguntas frequentes.
- **Cenários de demonstração** (só em build de desenvolvimento, via `Stack.Protected guard={__DEV__}`):
  15 cenários (sem falhas, P0301, vários códigos, pendente, sensores indisponíveis, parcial,
  inconclusivo e 8 erros) e prévia das 13 mensagens de erro.
- **Faixa "Dados simulados. Nenhum carro de verdade foi lido."** em todas as telas com dados,
  comandada pela origem do estado (ADR 0005), não por cada tela.

## 3. Arquivos criados

- `packages/obd-core/src/model/types.ts`: contratos (leituras com estado e origem, conexão, resultado).
- `packages/obd-core/src/diagnostic/outcome.ts` + `test/outcome.test.ts`: regra do desfecho.
- `apps/mobile/src/design-system/`: `tokens.ts`, `contrast.ts`, `format.ts` e componentes
  `AppText`, `Button`, `Card`, `Screen`, `StatusBadge`, `SimulatedDataBanner`, `ErrorState`,
  `StepList`, `ProgressBar`, `ReadingRow`.
- `apps/mobile/src/obd/`: `ObdService.ts` (porta), `ObdProvider.tsx`, `demo/DemoObdService.ts`,
  `demo/scenarios.ts`.
- `apps/mobile/src/features/`: `connection`, `diagnostic`, `result`, `fault`, `help`, `dev`, `shared`.
- Rotas em `apps/mobile/src/app/`: `conexao`, `diagnostico`, `resultado`, `falha/[codigo]`, `ajuda`,
  `dev-cenarios`, `dev-erro`.
- Testes em `apps/mobile/__tests__/`: `components`, `connectionSteps`, `copy`, `format`,
  `navigation`, `design-system/contrast`, `obd/DemoObdService`.

## 4. Arquivos modificados

- `apps/mobile/src/copy/pt-BR.ts` (reescrito com todos os textos do M1).
- `apps/mobile/src/app/_layout.tsx` (provedor do serviço e rotas protegidas de desenvolvimento).
- `apps/mobile/src/features/home/HomeScreen.tsx` (nova tela inicial).
- `apps/mobile/package.json` (dependência de workspace `@carcheck/obd-core`), `package-lock.json`.
- `packages/obd-core/src/index.ts` (exporta tipos e `deriveOutcome`).
- Removido `apps/mobile/__tests__/HomeScreen.test.tsx` (tela provisória do M0), substituído pelos
  testes de navegação.

## 5. Decisões arquiteturais

- As telas falam só com a porta `ObdService`. O único lugar que escolhe a implementação é o
  `ObdProvider`. No M2 entra a sessão do obd-core sobre o simulador de bytes; as telas não mudam.
- A regra de desfecho (`deriveOutcome`) já vive no obd-core, em TypeScript puro e testada.
  Ordem: algum código ou luz acesa → Atenção; nenhuma consulta de códigos respondeu → Inconclusivo;
  só uma respondeu ou houve cancelamento → Parcial; senão → Nenhuma falha encontrada.
- Navegação só em pilha (sem abas): fluxo linear, mais simples para quem não entende de carro.
- Ícones são glifos Unicode dentro de selos coloridos: sem biblioteca de ícones nova.
- D6 aplicada: itens não implementados ficam escondidos (sem histórico, sem IA, sem conta).
- D7 aplicada: azul `#1D4ED8` como cor de ação (roxo lembrava muito o Nubank).

## 6. Dependências adicionadas

Nenhuma dependência externa. Só o link de workspace `@carcheck/obd-core` no app.

## 7. Comandos executados

`npm install` (link do workspace), `npx tsc --noEmit -p apps/mobile`, `npx prettier --write`,
`npm run check`, `npx jest`, `npx expo export --platform android`, `gitleaks dir --redact .`.

## 8. Testes executados

- obd-core (Vitest): decodificadores (8), arquitetura sem React/Expo (7), desfecho (7).
- App (Jest): contraste WCAG AA de 16 pares de cores; textos proibidos ("100% saudável", "seguro
  para dirigir", "tudo certo", nota x/100, "apagar códigos" etc.) e siglas técnicas fora dos
  detalhes; cobertura das 13 mensagens; formatação (valor ausente nunca vira número); serviço de
  demonstração (ordem dos estados, progresso real, desfechos dos 7 cenários, origem SIMULATED,
  sensor sem suporte não vira zero, cancelamento, 8 cenários de erro, dispose); componentes
  (botão ≥ 56, selo com ícone e texto, faixa de simulação, etapas com texto); etapas da conexão;
  navegação ponta a ponta com `expo-router/testing-library` (início → conexão → verificação →
  resultado → detalhe da falha, faixa presente em todas; erro de conexão com ação).

## 9. Resultados dos testes

```
OK: 124 módulos conferidos contra o Expo SDK.
Jest:   Tests: 88 passed, 88 total
Vitest: Test Files 3 passed (3) · Tests 22 passed (22)
npm run check → código de saída 0
gitleaks: no leaks found
expo export --platform android → bundle Hermes de 2,6 MB gerado
```

## 10. Evidências visuais

Rodado no emulador `CarCheck_Pixel` (Android, PC Windows do Fernando) a partir de um clone limpo da
branch, depois de `npm ci` e `npm run check` (88/88 Jest, 22/22 Vitest). 25 capturas em
`C:\dev\carcheck-m1-prints\` (não versionadas, o repositório é público e as imagens não têm valor de código):

- Fluxo: `01-inicio`, `02-instrucoes-conexao`, `03a-permissao-bluetooth`, `03-lista-dispositivos`,
  `04-conectando-etapas`, `05-pronto`, `06-diagnostico-progresso`, `07-resultado-sem-falhas`,
  `08a-ajuda`, `08b-cenarios`, `09-resultado-varios-codigos`, `10-detalhe-falha-tecnico`,
  `11-erro-scanner-nao-encontrado`.
- Tela pequena 360×640 dp: `12-pequena-360x640-inicio`, `12-pequena-360x640-resultado`.
- Tablet 800×1280 dp: `13-tablet-800x1280-inicio`, `13-tablet-800x1280-resultado`.
- Fonte 2x: `14-fonte2x-inicio`, `-instrucoes`, `-conectando`, `-pronto`, `-pronto-rolado`,
  `-resultado`, `-resultado-rolado`, `-resultado-rolado2`.

Resultado: nenhum texto cortado, nenhum botão fora da tela, nada sobreposto, nos três tamanhos e com
fonte 2x. Com fonte 2x o conteúdo passa por baixo do rodapé fixo, mas a tela rola e tudo é legível.

Achados do teste visual e o que foi feito:

| #   | Achado                                                                                                                                 | Classe | Ação                                                                                  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------- |
| 1   | Resultado sem falhas repetia "Nenhuma falha encontrada" no selo e no título; o cartão se chamava "Falhas encontradas" mesmo sem falhas | P2     | Corrigido: selo "Sem códigos de falha", cartão "Códigos de falha"                     |
| 2   | P0300 (muito comum) sem explicação no detalhe                                                                                          | P3     | Mantido: catálogo de códigos é escopo do M4 (precisa de fonte com licença verificada) |
| 3   | Com fonte 2x, as leituras quebravam de forma diferente entre si                                                                        | P3     | Corrigido: com fonte ≥ 1,5x, rótulo e valor ficam sempre empilhados                   |
| 4   | Cenário escolhido e última verificação somem quando o Android recria a tela (mudança de tamanho/densidade)                             | P3     | Esperado no M1: estado em memória. Persistência local no M6                           |
| 5   | Botão de engrenagem do menu de desenvolvimento do Expo cobre o fim da faixa roxa                                                       | —      | Só existe no build de desenvolvimento; não faz parte do app                           |
| 6   | `typecheck` falhou num clone que já tinha rodado o Metro no M0 (tipos de rota gerados e velhos em `apps/mobile/.expo/types`)           | P2     | Documentado no README: apagar a pasta. No CI não acontece                             |

## 11. Limitações

- Tudo é simulado. Nenhum Bluetooth, nenhum comando ao carro.
- Não há catálogo de códigos: o detalhe da falha diz que ainda não temos a explicação (M4).
- O resultado vive só em memória; fechar o app perde a última verificação (persistência no M6).
- A permissão de Bluetooth é só a tela explicativa; o pedido real ao Android vem no M3.
- "Abrir configurações" (Bluetooth desligado, sem permissão) abre as configurações do app pelo
  `Linking.openSettings()`; o atalho direto para a tela de Bluetooth vem no M3.
- TalkBack não foi testado em aparelho; os rótulos de acessibilidade são verificados por teste.
- O estado (cenário e última verificação) se perde quando o Android recria a tela; persistência no M6.

## 12. Riscos

- P2: os testes de navegação dependem do tempo fixo de 700 ms por passo da demonstração; se o
  passo mudar, os testes precisam ser ajustados.
- P2: `useObd` usa `useSyncExternalStore`; quando o serviço real emitir muitos eventos por segundo
  (M2/M3), pode ser preciso agrupar atualizações.

## 13. Pendências

- Revisão do ChatGPT deste relatório.
- Do M0: apagar as branches `ci-prova/*`, revisão do ChatGPT do M0 e merge em `main`.
- Instalar Node 24 no PC (hoje v26), já aprovado.

## 14. Possíveis débitos técnicos

- `copy` ainda é um objeto único grande; se crescer muito, dividir por tela.
- Rotas tipadas do Expo Router estão ligadas, mas o `tsc` do CI roda sem os tipos gerados; as
  rotas com parâmetro usam a forma `{ pathname, params }`, que funciona nos dois casos.

## 15. Instruções de execução

```
git checkout m1/interface
npm ci
npm run check
cd apps/mobile && npx expo start --dev-client   # com o emulador aberto
```

Para trocar o cenário: Ajuda → "Cenários de demonstração (desenvolvimento)".

## 16. Diff ou referência do commit

`git diff m0/fundacao..m1/interface` · commit `dea7acc`.

## 17. Critérios de aceite atendidos

- Todas as telas do fluxo principal navegáveis com dados de demonstração.
- Os 5 estados de conexão aparecem em ordem e nenhum é marcado antes da hora.
- Os desfechos com textos aprovados pelas regras; nenhum texto proibido (testado).
- Faixa de dados simulados em todas as telas com dados (testado na navegação).
- Valor ausente nunca vira zero (testado no serviço, no formatador e no componente).
- Contraste AA em todos os pares de cor (testado); botões ≥ 56 dp; estado com ícone + texto + cor.
- Telas roláveis para fonte grande; conteúdo limitado a 640 dp em tablet (verificado no emulador em
  360×640, tablet e fonte 2x).
- `npm run check` verde; sem dependência nova.

## 18. Critérios ainda não atendidos

- TalkBack em aparelho real: não testado.
- Nenhum outro. CI da branch `m1/interface` verde (run 49451365371, commit dea7acc).
