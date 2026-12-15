# Relatório do marco M0 — Fundação do projeto

Data: 2026-12-15 · Branch: `m0/fundacao` · Commit da implementação: `3185972` · Autor: Claude

Plano de referência: "CarCheck — Planejamento técnico inicial (M0 a M2)", seção 9.1.

## 1. Objetivo da etapa

Repositório que qualquer pessoa clona, instala e executa seguindo o README, com CI bloqueando código quebrado. Sem telas reais e sem lógica OBD além de um teste de exemplo.

## 2. Funcionalidades implementadas

- Monorepo com npm workspaces: `apps/mobile` e `packages/obd-core`.
- App Expo SDK 58 (React Native 0.88.2, React 19.3.0) a partir do template oficial `default@sdk-58`, com as telas de exemplo removidas, Expo Router, `expo-dev-client`, somente Android, tema claro e uma tela inicial provisória.
- TypeScript strict com `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride` e `noFallthroughCasesInSwitch`.
- ESLint 9 (`eslint-config-expo`) e Prettier. Regras do `obd-core`: proibido importar `react`, `react-native`, `expo*` e `@expo/*`; proibido `any` explícito.
- `obd-core`: `parseHexBytes`, `decodeEngineRpm` (PID 0C) e `decodeCoolantTemperature` (PID 05), que retornam `null` em vez de inventar valor.
- Testes: Vitest no núcleo (15 testes) e Jest + Testing Library no app (2 testes).
- CI no GitHub Actions: formatação, lint, tipos, testes e gitleaks 8.30.1 com checksum verificado. Actions fixadas por SHA.
- Documentação: README (passo a passo para Windows), CLAUDE.md, ADRs 0001–0005 e template de relatório.

## 3. Arquivos criados

```
.editorconfig  .gitattributes  .gitignore  .nvmrc  .prettierignore  .prettierrc.json
.github/workflows/ci.yml
CLAUDE.md  README.md  eslint.config.js  package.json  package-lock.json  tsconfig.base.json
apps/mobile/{app.json, package.json, tsconfig.json, jest.config.js}
apps/mobile/assets/images/{icon, splash-icon, android-icon-*}.png   (placeholders do template Expo)
apps/mobile/src/app/{_layout.tsx, index.tsx}
apps/mobile/src/features/home/HomeScreen.tsx
apps/mobile/src/copy/pt-BR.ts
apps/mobile/__tests__/HomeScreen.test.tsx
packages/obd-core/{package.json, tsconfig.json, vitest.config.ts}
packages/obd-core/src/{index.ts, decoder/hex.ts, decoder/pids.ts}
packages/obd-core/test/{pids.test.ts, architecture.test.ts}
docs/adr/{README.md, 0001..0005-*.md}
docs/reviews/{TEMPLATE.md, M0-fundacao.md}
```

## 4. Arquivos modificados

Nenhum arquivo preexistente: o repositório estava vazio. Do template Expo foram removidos as telas e componentes de exemplo, `AGENTS.md`, `LICENSE` (MIT do template), `.claude/`, `.vscode/`, o script `reset-project`, o ícone iOS e o favicon web.

## 5. Decisões arquiteturais

[ADR 0001](../adr/0001-monorepo-npm-workspaces.md) monorepo npm · [0002](../adr/0002-expo-sdk-58-development-build.md) Expo SDK 58 + development build, Android · [0003](../adr/0003-obd-core-typescript-puro.md) núcleo TS puro · [0004](../adr/0004-allowlist-somente-leitura.md) allowlist somente leitura · [0005](../adr/0005-proveniencia-de-dados.md) proveniência de dados.

Decisões menores tomadas no M0:

- O CI roda em `push` de qualquer branch e por acionamento manual. Não há gatilho de `pull_request`, para não duplicar execuções. Revisar se o fluxo passar a usar PRs de forks.
- ESLint fixado em `~9.39`: os plugins do `eslint-config-expo` 58 resolvem para o ESLint 9.
- Identificador Android provisório `br.carcheck.app`, a confirmar antes de publicar na loja.
- Removidos do template os pacotes que o M0 não usa: `@expo/ui`, `expo-device`, `expo-font`, `expo-glass-effect`, `expo-image`, `expo-symbols`, `expo-web-browser`, `react-dom` e `react-native-web`.
- **Correção pós-entrega (15/12/2026):** a primeira versão também removia `react-native-gesture-handler`, `react-native-reanimated` e `react-native-worklets`. Como o Expo Router os exige (via `react-native-drawer-layout`), o npm instalou versões mais novas e incompatíveis com o SDK 58 (3.5.1 / 4.8.1 / 0.14.1), além de uma segunda cópia do React (19.3.1). Isso só apareceu no build nativo no Windows. Corrigido declarando as versões do SDK, fixando `react` 19.3.0 com `overrides` e adicionando `npm run check:expo-versions` ao `check` e ao CI. Classificação: P1 (funcionamento), resolvido.

## 6. Dependências adicionadas

Tabela completa, com versões e motivos, no [README](../../README.md#dependências-diretas).

## 7. Comandos executados

```bash
npx create-expo-app@5.0.0 mobile --template default@sdk-58 --no-install
npm install (dependências com versões do bundledNativeModules.json do expo 58.1.3)
npx expo export --platform android      # bundle JS do Android: OK (2,5 MB Hermes)
npx expo prebuild --platform android    # gera o projeto nativo: OK (pasta descartada depois)
npm ci && npm run check                 # em cópia limpa, Node 24.24.0
gitleaks dir . / gitleaks git .          # sem vazamentos
```

## 8. Testes executados

| Suíte                                  | Testes                                                                                        | Onde       |
| -------------------------------------- | --------------------------------------------------------------------------------------------- | ---------- |
| `obd-core/test/pids.test.ts`           | 8: RPM 1726, sem espaços, PID errado, resposta incompleta, 92 °C, `NO DATA`, hex ímpar, vazio | local + CI |
| `obd-core/test/architecture.test.ts`   | 7: bloqueio de 5 imports, `any` explícito, código puro aceito                                 | local + CI |
| `mobile/__tests__/HomeScreen.test.tsx` | 2: título acessível, aviso do M1                                                              | local + CI |

## 9. Resultados dos testes

- Local (cópia limpa, Node 24.24.0, npm 11.21.3): `npm run check` terminou com código 0. Vitest: 15/15. Jest: 2/2.
- CI na branch `m0/fundacao`: [run 49436808678](https://github.com/Fpereiraaraujo/CarCheck/actions/runs/49436808678), os dois jobs com sucesso.
- Prova de que o CI bloqueia erros (branches temporárias, um erro cada):

| Erro introduzido                   | Passo que falhou    | Run                                                                                |
| ---------------------------------- | ------------------- | ---------------------------------------------------------------------------------- |
| Teste esperando 1727 rpm           | `npm test`          | [49436945572](https://github.com/Fpereiraaraujo/CarCheck/actions/runs/49436945572) |
| Erro de tipo no núcleo             | `npm run typecheck` | [49436948863](https://github.com/Fpereiraaraujo/CarCheck/actions/runs/49436948863) |
| `react-native` importado no núcleo | `npm run lint`      | [49436953141](https://github.com/Fpereiraaraujo/CarCheck/actions/runs/49436953141) |

## 10. Evidências visuais

Captura da tela inicial no emulador: `C:\dev\carcheck-tela-inicial.png` no PC do Fernando (a anexar). Histórico anterior: nenhuma. O ambiente de desenvolvimento do Claude não tem Android SDK nem dispositivo, então o development build não foi gerado nem aberto. Validado até onde o ambiente permite: o bundle JS do Android compila e o `prebuild` gera o projeto nativo. A captura de tela depende da execução do README pelo Fernando.

## 11. Limitações

- `npx expo install` e `expo-doctor` não rodaram porque o ambiente não alcança `api.expo.dev`. As versões vieram do `bundledNativeModules.json` do `expo` 58.1.3 e do template oficial.
- O npm 11 bloqueou o script de instalação de `@parcel/watcher` (política `allowScripts`). Nenhum efeito observado em testes, lint, bundle ou prebuild.
- Ícones e splash ainda são os placeholders do template Expo.

## 12. Riscos

- **P2 —** O `npm audit` aponta 22 vulnerabilidades moderadas, todas em `minimatch`, usado de forma transitiva por ferramentas de desenvolvimento (Jest, `@expo/fingerprint`). A correção sugerida rebaixaria o Expo para o SDK 52, por isso não foi aplicada. Não há código dessas ferramentas no app distribuído. Reavaliar quando o Expo publicar patch.
- **P2 —** O repositório é público por decisão do Fernando. O gitleaks no CI e o `.gitignore` reduzem o risco de vazar segredos, mas não substituem cuidado.
- **P3 —** Ficaram três branches temporárias (`ci-prova/teste`, `ci-prova/tipo`, `ci-prova/lint`). O ambiente do Claude não tem permissão para apagá-las.

## 13. Pendências

1. O Fernando executar o README no Windows e gerar o development build (`npx expo run:android`), com captura de tela.
2. Apagar as três branches `ci-prova/*` no GitHub.
3. Integrar `m0/fundacao` na `main` depois da revisão.
4. Decisões D4–D8 do plano (nenhuma bloqueia o M1, exceto D6 e D7 no início do M1).

## 14. Possíveis débitos técnicos

- Dois executores de teste (Vitest e Jest), por decisão da ADR 0003.
- O teste de arquitetura usa a API do ESLint dentro do Vitest e acopla o teste do núcleo à configuração da raiz. Isso é intencional, mas deixa o teste mais lento (cerca de 1 s).
- O `obd-core` é consumido como fonte TypeScript (`main: src/index.ts`), sem etapa de build. Funciona com Metro e Vitest; se o núcleo precisar ser publicado separadamente, isso será revisto.

## 15. Instruções de execução

Seção "Instalação e verificação" e "Rodar no celular Android" do [README](../../README.md).

## 16. Diff ou referência do commit

Branch [`m0/fundacao`](https://github.com/Fpereiraaraujo/CarCheck/tree/m0/fundacao): commit base `a83b03c` (também na `main`) e implementação `3185972`. Comparação: https://github.com/Fpereiraaraujo/CarCheck/compare/main...m0/fundacao

## 17. Critérios de aceite atendidos

- [x] Clone limpo com Node 24: `npm ci`, lint, typecheck e testes com código 0.
- [x] CI roda os quatro passos em todo push; último run da branch do M0 verde.
- [x] CI falha com erro de lint, de tipo e de teste (três runs acima).
- [x] Varredura de segredos (gitleaks, MIT) no CI, passando.
- [x] `strict: true`; `any` explícito proibido no `obd-core`.
- [x] Lint falha se o `obd-core` importar React/React Native/Expo (teste automatizado).
- [x] Toda dependência direta listada no README com versão e motivo.
- [x] ADRs 0001–0005 e CLAUDE.md commitados.
- [x] Development build aberto no emulador Android (CarCheck_Pixel) no PC Windows do Fernando em 15/12/2026: `BUILD SUCCESSFUL` em 2m35s, tela inicial exibida. Captura salva no PC do Fernando em `C:\dev\carcheck-tela-inicial.png` (a anexar em `docs/reviews/`).
- [x] Projeto clonado, instalado e verificado (`npm run check`) no PC do Fernando. Ajustes de ambiente necessários foram documentados no README (caminhos longos, SDK sem espaços, pasta curta).

## 18. Critérios ainda não atendidos

- [ ] Critério "último run da `main` verde": a `main` ainda só tem o commit base, sem workflow. Será atendido quando `m0/fundacao` for integrada.

## Anexo — Consolidação para a revisão (15/12/2026)

Pedido da revisão do M1 (P2): reunir num só lugar o que o M0 entrega. Nada de código mudou neste anexo.

### Estrutura do repositório

```
.github/workflows/ci.yml     CI (dois jobs)
apps/mobile/                 app Expo (rotas em src/app, textos em src/copy/pt-BR.ts)
packages/obd-core/           núcleo OBD em TypeScript puro (sem React/Expo)
docs/adr/                    decisões arquiteturais 0001–0005
docs/reviews/                template e relatórios de marco
scripts/check-expo-versions.mjs
CLAUDE.md  README.md  package.json  tsconfig.base.json  eslint.config.js  .prettierrc.json  .nvmrc
```

### Estratégia de workspaces

npm workspaces (`apps/*`, `packages/*`), um único `package-lock.json`, `npm ci` na raiz. Os scripts da raiz (`lint`, `typecheck`, `test`) rodam em todos os workspaces. O app consome o núcleo como fonte TypeScript (`@carcheck/obd-core`, sem build). `overrides` na raiz fixa `react`/`react-dom` em 19.3.0 para não haver duas cópias do React. Detalhes e alternativas: [ADR 0001](../adr/0001-monorepo-npm-workspaces.md).

### Configuração das ferramentas

| Ferramenta      | Configuração                                                                                                                                            |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Node            | 24 LTS (`.nvmrc`, `engines: >=24.3.0 <25`)                                                                                                              |
| TypeScript      | ~6.0.3; `tsconfig.base.json` com `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noFallthroughCasesInSwitch` |
| ESLint          | 9.39, `eslint-config-expo/flat`; no `obd-core`, `no-restricted-imports` para `react`, `react-native`, `expo*`, `@expo/*` e `no-explicit-any: error`     |
| Prettier        | 3.10; aspas simples, vírgula final, 100 colunas                                                                                                         |
| Testes          | Vitest 5.1 no núcleo; Jest 30.5 + jest-expo 58 + Testing Library RN 14.1 no app                                                                         |
| Versões do Expo | `npm run check:expo-versions` compara 124 módulos instalados com o `bundledNativeModules.json` do SDK                                                   |

### Dependências e versões

| Pacote                                                                            | Versão                  | Onde         |
| --------------------------------------------------------------------------------- | ----------------------- | ------------ |
| expo                                                                              | ~58.1.3                 | app          |
| react / react-native                                                              | 19.3.0 / 0.88.2         | app          |
| expo-router                                                                       | ~58.1.0                 | app          |
| expo-dev-client                                                                   | ~58.0.23                | app          |
| expo-linking, expo-constants, expo-status-bar, expo-splash-screen, expo-system-ui | ~58                     | app          |
| react-native-screens / react-native-safe-area-context                             | ~4.31.0 / ~5.11.1       | app          |
| react-native-gesture-handler / reanimated / worklets                              | ~3.3.0 / 4.7.1 / 0.13.0 | app          |
| typescript                                                                        | ~6.0.3                  | app, núcleo  |
| jest / jest-expo                                                                  | ~30.5 / ~58.0.16        | app (dev)    |
| @testing-library/react-native / test-renderer                                     | ~14.1 / ~1.3            | app (dev)    |
| vitest                                                                            | ~5.1                    | núcleo (dev) |
| eslint / eslint-config-expo / prettier                                            | ~9.39 / ~58 / ~3.10     | raiz (dev)   |

O motivo de cada uma está no [README](../../README.md#dependências-diretas).

### Configuração do CI

`.github/workflows/ci.yml`, disparado em todo `push` e manualmente; permissão só de leitura; execuções antigas da mesma branch são canceladas.

- Job `checks` (20 min): `npm ci`, `format:check`, `check:expo-versions`, `lint`, `typecheck`, `test`.
- Job `secrets` (10 min): gitleaks 8.30.1 baixado com checksum SHA-256 conferido, varre todo o histórico com `--redact`.
- Actions fixadas por SHA: `actions/checkout` v7.0.1 (`3d3c42e`), `actions/setup-node` v7.2.0 (`8fccf15`).

### Commits do M0

| Commit    | Conteúdo                                                                    |
| --------- | --------------------------------------------------------------------------- |
| `a83b03c` | Configuração base (também na `main`)                                        |
| `3185972` | Implementação do M0                                                         |
| `da4199a` | Este relatório                                                              |
| `21f72bb` | Correção P1: dependências nativas alinhadas ao SDK 58 e checagem de versões |
| `73464d2` | Requisitos do build no Windows e evidência no emulador                      |

### Pendências do M0 (atualizadas)

1. Revisão do ChatGPT deste relatório.
2. Apagar as branches `ci-prova/*` (o ambiente do Claude não tem permissão).
3. Merge de `m0/fundacao` na `main`, só com autorização do Fernando.
4. Instalar o Node 24 no PC do Fernando (hoje v26, que o projeto não suporta oficialmente).
