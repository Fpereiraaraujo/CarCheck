# Relatório do marco M1 — Interface do app com dados de demonstração

Data: 2026-12-15 · Commits: dea7acc (implementação) + ajustes pós-teste no emulador (branch `m1/interface`, criada a partir de `m0/fundacao`) · Autor: Claude

## Rodada 2 — correções da revisão técnica (ChatGPT, 15/12/2026)

Commit com todas as correções de código: **`5bced70`** (branch `m1/interface`); este relatório vem no commit seguinte, só de documentação. Commits da rodada:
`9d516f9` (código), `8f85ec5` (anexo do relatório do M0, na `m0/fundacao`), `5bced70` (merge do
anexo na `m1/interface`). Diff da rodada: `git diff e37bae5..5bced70`
(https://github.com/Fpereiraaraujo/CarCheck/compare/e37bae5...5bced70).

### P1 — Classificação de diagnósticos parciais e P1 — Gravidade × completude

Resolvido com uma estrutura única, descrita na [ADR 0006](../adr/0006-avaliacao-do-diagnostico.md):

- O campo `outcome` deixou de existir. `DiagnosticResult.assessment` tem três dimensões
  independentes: `severity` (`NO_CODES_DETECTED`, `ATTENTION`, `POTENTIALLY_SERIOUS` reservado,
  `UNKNOWN`), `completeness` (`COMPLETE`, `PARTIAL`, `INCONCLUSIVE`) e `execution` (`COMPLETED`,
  `CANCELLED`, `FAILED`), mais `incomplete` (cada consulta de falha não concluída e o motivo) e
  `milOnWithoutCodes`.
- Cada consulta tem `QueryStatus` com semântica definida: `ANSWERED`, `UNSUPPORTED`, `NO_DATA`,
  `TIMEOUT`, `INVALID`, `NOT_RUN`. Concluída = `ANSWERED`, ou `UNSUPPORTED` só no modo 0A.
  `NO_DATA`/`TIMEOUT`/`INVALID`/`NOT_RUN` nunca viram "sem códigos".
- Código: `packages/obd-core/src/diagnostic/assessment.ts` (`assessDiagnostic`), contratos em
  `packages/obd-core/src/model/types.ts`.
- Na tela, o topo mostra o selo de gravidade e, quando houver, "Leitura incompleta"/"Leitura
  inconclusiva" e "Cancelada"/"Conexão perdida". O cartão "O que não foi concluído" lista cada
  consulta e o motivo. Verde só com leitura completa. Queda de conexão preserva o que foi lido.

Cenários pedidos e onde estão testados (`packages/obd-core/test/assessment.test.ts`, 22 testes):

| Cenário da revisão                          | Resultado                                                                                                 |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Três consultas esperadas, só duas respondem | `PARTIAL`, `incomplete` com a que faltou                                                                  |
| Consulta com `NO DATA`                      | não concluída; se for 03/07, gravidade `UNKNOWN`                                                          |
| Consulta não suportada                      | modo 0A: concluída (`COMPLETE`); modo 03: não concluída                                                   |
| Timeout                                     | não concluída, `PARTIAL`                                                                                  |
| Resposta inválida                           | não concluída, `PARTIAL`                                                                                  |
| Nenhum código, mas consultas incompletas    | `UNKNOWN` + `PARTIAL` (ou `NO_CODES_DETECTED` + `PARTIAL` se 03 e 07 responderam e só 0A/PID 01 faltaram) |
| Cancelamento após identificar código        | `ATTENTION` + `PARTIAL` + `CANCELLED`                                                                     |
| Luz acesa sem códigos disponíveis           | `ATTENTION` + `INCONCLUSIVE`, `milOnWithoutCodes`                                                         |
| Nenhuma consulta de códigos respondida      | `UNKNOWN` + `INCONCLUSIVE`                                                                                |
| Extra: código + consulta sem resposta       | `ATTENTION` + `PARTIAL` (a atenção não esconde a falta)                                                   |
| Extra: queda de conexão                     | `execution: FAILED`, completude nunca `COMPLETE`                                                          |
| Extra: `POTENTIALLY_SERIOUS`                | nenhuma regra o emite antes do catálogo (M4)                                                              |

### P1 — Isolamento da simulação

Resolvido conforme a [ADR 0007](../adr/0007-isolamento-da-demonstracao.md):

- `createObdService` (`apps/mobile/src/obd/createObdService.ts`) é o único ponto de escolha;
  `isDemoAllowed` só libera a demonstração com `__DEV__` (D8).
- Sem demonstração e sem scanner, entra o `UnavailableObdService`: nunca gera resultado e responde
  "Esta versão ainda não conecta a um scanner de verdade. Nenhum carro foi lido."
- O construtor do `DemoObdService` recusa ser criado fora do desenvolvimento (segunda barreira).
- O estado expõe `mode` (`DEMO`/`UNAVAILABLE`/`LIVE`) e `origin`; a faixa agora diz
  "Modo demonstração: dados simulados…". Todo resultado, leitura e luz de injeção da demo é `SIMULATED`.
- As telas de cenário redirecionam para o início sem demonstração, mesmo por link direto, além do
  `Stack.Protected`. A Ajuda só mostra o atalho com demonstração.
- Testes: fábrica nos dois modos, construtor recusando produção, serviço indisponível sem resultado,
  e o app inteiro renderizado como build de produção (sem faixa, sem cenários, mensagem de scanner
  indisponível).

### P2 — Relatório do M0

Consolidado em [M0-fundacao.md](M0-fundacao.md), seção "Anexo — Consolidação para a revisão":
estrutura, workspaces, ferramentas, ADRs, dependências com versões, CI, testes, pendências e commits.
Nenhum merge foi feito.

### P2 — Testes determinísticos

Os testes de navegação usam o relógio falso do Jest e `jest.runAllTimers()`: executam todos os
passos agendados sem esperar tempo real e sem conhecer a duração de cada passo (a demonstração para
sozinha onde espera uma ação do usuário). Os testes do serviço já usavam um agendador manual
injetado. Nenhum timeout foi aumentado.

### P2 — Typecheck e tipos de rota gerados

O `typecheck` do app agora é `expo customize tsconfig.json && tsc --noEmit`: regenera os tipos de
rota a partir de `src/app` antes de compilar (sem rede, cerca de 3 s), em qualquer máquina e no CI.
Tipos velhos são sobrescritos. `src/app-routes.typecheck.ts` prova que a checagem é real: uma rota
inexistente precisa dar erro (`@ts-expect-error`); sem os tipos gerados, o `tsc` falha. Verificado:
sem gerar, falha; gerando, passa.

### P2 — Roadmap e persistência

Erro meu no relatório da rodada 1: o plano técnico aprovado (seção 8.4) coloca "garagem e
histórico local (Expo SQLite)" no **M4**, junto com o catálogo de códigos e a gravidade
conservadora. O M6 é a landing page. O roadmap vigente continua o do plano: M2 simulador e sessão
OBD, M3 Bluetooth e Cerato real, M4 catálogo + gravidade + histórico local + dados ao vivo, M5
backend e IA, M6 landing page. Nada de persistência foi implementado agora.

### Revisão visual

- Capturas da rodada 1: `C:\dev\carcheck-m1-capturas.zip` (25 PNGs) enviado ao Fernando.
- Capturas da rodada 2 (telas novas de resultado, cancelamento, queda de conexão, fonte 2x com
  rodapé): `C:\dev\carcheck-m1-capturas-v2.zip`.
- **Identidade azul (D7):** azul `#1D4ED8` passa confiança técnica, tem contraste 6,7:1 com texto
  branco e não disputa com as cores de estado (verde, âmbar, vermelho). O roxo, alternativa da
  referência, lembra muito marcas de banco digital no Brasil e se confunde com a faixa roxa de
  "demonstração", que precisa ser inconfundível.
- **Navegação inferior:** hoje o app tem um único fluxo; abas vazias violariam a D6. A barra
  inferior entra quando houver ao menos três destinos reais (previsão M4: Início, Histórico,
  Ajuda), usando as abas do Expo Router.
- **Ícones:** os glifos Unicode (✓ ! ? i ◆) dependem da fonte do aparelho e variam entre fabricantes.
  Recomendação: adotar `@expo/vector-icons` (já listado no `bundledNativeModules.json` do SDK 58,
  ^15.0.2, licença MIT, conjunto Material Community Icons) na rodada de acabamento visual, depois do
  parecer visual sobre as capturas, para não refazer duas vezes. Não adicionado ainda: exige
  registrar a dependência e o ChatGPT ainda não avaliou as telas.
- **Rodapé fixo com fonte 2x:** o conteúdo rola por baixo do rodapé e tudo é alcançável; com dois
  botões no rodapé (resultado) ele ocupa cerca de um quarto da tela. Se o parecer visual achar
  excessivo, a opção simples é mover "Voltar ao início" para o fim do conteúdo com fonte ≥ 1,5x.

### Acessibilidade — critérios pendentes antes do beta

- [ ] TalkBack em aparelho Android real, fluxo completo.
- [ ] VoiceOver em iPhone real (quando o iOS entrar, D3).
      Os testes automatizados de rótulos, papéis e contraste não substituem esses testes.

### Resultados atualizados

```
npm run check → código de saída 0
OK: 124 módulos conferidos contra o Expo SDK.
Jest (app):     Tests: 106 passed, 106 total  (9 suítes)
Vitest (núcleo): Test Files 3 passed (3) · Tests 36 passed (36)
gitleaks: no leaks found
CI do commit 5bced70: run 49457102060, sucesso (checks + gitleaks)
https://github.com/Fpereiraaraujo/CarCheck/actions/runs/49457102060
```

### Pendências restantes

- Parecer visual sobre as capturas e decisão sobre ícones vetoriais.
- TalkBack/VoiceOver (acima).
- Catálogo de códigos, gravidade por código e histórico local: M4.
- Do M0: revisão, apagar `ci-prova/*`, merge na `main` (com autorização).
- Node 24 no PC do Fernando.

---

# Rodada 1 (histórico)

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
| 4   | Cenário escolhido e última verificação somem quando o Android recria a tela (mudança de tamanho/densidade)                             | P3     | Esperado no M1: estado em memória. Persistência local no M4 (ver rodada 2)            |
| 5   | Botão de engrenagem do menu de desenvolvimento do Expo cobre o fim da faixa roxa                                                       | —      | Só existe no build de desenvolvimento; não faz parte do app                           |
| 6   | `typecheck` falhou num clone que já tinha rodado o Metro no M0 (tipos de rota gerados e velhos em `apps/mobile/.expo/types`)           | P2     | Documentado no README: apagar a pasta. No CI não acontece                             |

## 11. Limitações

- Tudo é simulado. Nenhum Bluetooth, nenhum comando ao carro.
- Não há catálogo de códigos: o detalhe da falha diz que ainda não temos a explicação (M4).
- O resultado vive só em memória; fechar o app perde a última verificação (persistência no M4).
- A permissão de Bluetooth é só a tela explicativa; o pedido real ao Android vem no M3.
- "Abrir configurações" (Bluetooth desligado, sem permissão) abre as configurações do app pelo
  `Linking.openSettings()`; o atalho direto para a tela de Bluetooth vem no M3.
- TalkBack não foi testado em aparelho; os rótulos de acessibilidade são verificados por teste.
- O estado (cenário e última verificação) se perde quando o Android recria a tela; persistência no M4.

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
