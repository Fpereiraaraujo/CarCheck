# Relatório dos marcos M2, M3 e M4 — app funcional e identidade visual

Data: 2026-12-15 · Commit: 9f59134 (branch `m1/interface`) · Autor: Claude

Este relatório cobre tudo o que entrou depois da rodada 2 de revisão do M1 (commit `fad5fff`): 34 commits, 165 arquivos, +12.558/−1.078 linhas. O revisor pode usar `git diff fad5fff..9f59134`.

## 1. Objetivo da etapa

- **M2:** núcleo OBD real (protocolo ELM327, fila, decodificação, diagnóstico) e simulador ligado ao app, no lugar do serviço de demonstração fixo.
- **M3:** transporte real com o scanner: Bluetooth LE e, depois, Bluetooth clássico (SPP).
- **M4 (fechamento, autorizado pelo Fernando em 15/12):** catálogo de códigos em pt-BR, gravidade, histórico local, dados ao vivo e acabamento. Por pedido do Fernando, entrou também uma identidade visual nova (roxo-índigo, tema escuro padrão) com animações e medidores.

O scanner físico ainda não chegou. Nada aqui foi testado num carro de verdade.

## 2. Funcionalidades implementadas

**Núcleo OBD (`packages/obd-core`)**

- Protocolo ELM327: inicialização, framer de respostas fragmentadas, fila com timeout e cancelamento, detecção de protocolo.
- Decodificação dos PIDs da allowlist, códigos armazenados (modo 03) e pendentes (modo 07), e monitores de prontidão (bytes B a D do PID 01).
- Motor de diagnóstico com avaliação em três eixos (gravidade, completude, execução; ADR 0006) e dados ao vivo com pausa automática acima de 3 km/h.

**Simulador (`packages/obd-sim`, só desenvolvimento)**

- Emulador de ELM327, MockTransport, ReplayTransport, relógio virtual e 26 cenários, incluindo `codigos-apagados`.
- Fica fora do bundle de produção (verificado no item 9).

**Conexão com o scanner (app)**

- Bluetooth LE com `react-native-ble-manager` e perfis GATT conhecidos.
- Bluetooth clássico (SPP) por um módulo Expo local em Kotlin (`modules/classic-serial`): só aparelhos já pareados, conexão segura com fallback inseguro.
- `DualTransport` busca nos dois e conecta pelo prefixo do id (`classic:<MAC>`).
- Lembra o último scanner usado. Em build de desenvolvimento, grava a leitura real como trace no log do Metro.

**Recursos para o usuário**

- Resultado com topo de gravidade, "Status dos sistemas", códigos explicados em pt-BR (catálogo de 119 códigos P0xxx/P2xxx), autotestes da central com anel "x/y" e aviso de códigos apagados há pouco.
- Aviso de códigos apagados: com 2 ou mais monitores não contínuos incompletos, o topo do resultado repete o aviso e usa tom informativo em vez de verde. A gravidade não muda (adendo ao ADR 0006).
- Histórico local em SQLite, com detalhe e comparação com a verificação anterior de mesma origem.
- Dados ao vivo com mostradores de rotação e temperatura, mini-gráficos de linha e congelamento da última leitura ao parar.
- Compartilhar o resultado em texto.
- Boas-vindas na primeira abertura, Ajuda com passo a passo e glossário, e aba "Meu carro" (marca, modelo, ano, motor, câmbio e combustível; sem placa, chassi ou nome).
- Confirmação própria antes de apagar histórico ou carro.

**Visual**

- Temas claro e escuro (escuro é o padrão; escolha em Ajuda), fonte Sora nos títulos e números, ícone e splash novos.
- Animações com Reanimated: entrada dos blocos, toque com mola, radar durante a verificação e ícone do resultado saltando. O carro do Início flutua por alguns segundos e para.
- Tudo respeita "remover animações" do Android.

## 3. Arquivos criados

Principais (lista completa: `git diff --name-status fad5fff..9f59134`):

- `packages/obd-core/src/`: `elm327/{protocol,framer,queue,response}.ts`, `decoder/{obd,frames}.ts`, `diagnostic/{engine,live}.ts`, `policy/commands.ts`, `session/ObdSession.ts`, `transport/types.ts`, mais 5 arquivos de teste.
- `packages/obd-sim/` (pacote novo): emulador, transportes, cenários e 4 arquivos de teste.
- `apps/mobile/src/obd/`: `SessionObdService.ts`, `DualTransport.ts`, `systemClock.ts`, `ble/*`, `classic/*`.
- `apps/mobile/modules/classic-serial/` (módulo Kotlin local).
- `apps/mobile/plugins/withWindowsCmake.js`.
- `apps/mobile/src/history/*`, `vehicle/vehicle.ts`, `preferences/*`.
- `apps/mobile/src/features/`: `history`, `live`, `onboarding`, `vehicle`, e em `result` os arquivos `ReadinessCard`, `readinessView`, `shareText` e `summaryMetrics`.
- `apps/mobile/src/design-system/`: `theme.tsx`, `motion.tsx`, `confirm.tsx`, 11 componentes novos (`Gauge`, `Sparkline`, `HeroCard`, `MetricTile`, etc.).
- `apps/mobile/src/copy/dtcCatalog.ts`.
- `apps/mobile/jest.setup.js`, `apps/mobile/jest/reanimatedMock.js`.
- `apps/mobile/scripts/{make_icons,hero_car}.py` (geram ícone, splash e ilustração).
- 15 arquivos de teste novos em `apps/mobile/__tests__/`.

Removidos: `apps/mobile/src/obd/demo/*` (substituído pelo simulador via `SessionObdService`).

## 4. Arquivos modificados

53 arquivos. Os mais relevantes:

- `apps/mobile/src/copy/pt-BR.ts` (todos os textos novos).
- `design-system/tokens.ts` (paleta, tipografia e status nos dois temas).
- Todas as telas, migradas para `useTheme()`.
- `app.json` (plugins de fonte e BLE, ícones, splash).
- `README.md` (tabela de dependências).
- `docs/adr/0006-avaliacao-do-diagnostico.md` (adendo dos autotestes).
- `.gitignore` e `.prettierignore` (build dos módulos locais).

## 5. Decisões arquiteturais

- [ADR 0004](../adr/0004-allowlist-somente-leitura.md): **allowlist sem mudança**. Os comandos continuam sendo ATZ, ATI, ATE0, ATL0, ATS0, ATH0/1, ATSP0, ATDP, ATRV, 0100, 0120, 0140, 0101, 0104, 0105, 010C, 010D, 0111, 0142, 03, 07 e 0A (códigos permanentes, já previsto na ADR 0004). Os autotestes usam a resposta do 0101, que já estava na lista.
- [ADR 0005](../adr/0005-proveniencia-de-dados.md): todo resultado carrega `origin`. O Início e o histórico marcam "Simulado", e a comparação nunca mistura simulado com real.
- [ADR 0006](../adr/0006-avaliacao-do-diagnostico.md), adendo de 15/12: autotestes são informativos. Com o aviso de códigos apagados, só a apresentação do topo muda (azul em vez de verde).
- [ADR 0007](../adr/0007-isolamento-da-demonstracao.md): o simulador entra só em `__DEV__`, por import dinâmico.
- Bluetooth clássico por módulo próprio, em vez de `react-native-bluetooth-classic` (só em versão RC e sem nova arquitetura declarada). Está registrado no README; não há ADR. **Pergunta ao revisor:** isso merece ADR?
- Fonte embutida no build pelo plugin do `expo-font` (família XML no Android), sem carregamento em tempo de execução.

## 6. Dependências adicionadas

| Pacote                     | Versão   | Onde           | Motivo                                 |
| -------------------------- | -------- | -------------- | -------------------------------------- |
| `@carcheck/obd-sim`        | local    | app (dev)      | Simulador e cenários                   |
| `react-native-ble-manager` | ~14.1.0  | app            | Bluetooth LE (TurboModule, Apache-2.0) |
| `carcheck-classic-serial`  | local    | app            | Bluetooth clássico SPP, Kotlin próprio |
| `expo-sqlite`              | ~58.0.19 | app            | Histórico e preferências locais        |
| `@expo/vector-icons`       | ^15.1.1  | app            | Ícones Ionicons (MIT)                  |
| `expo-font`                | ~58.0.12 | app            | Embutir a fonte no build               |
| `@expo-google-fonts/sora`  | 0.4.2    | app            | Fonte Sora (OFL-1.1)                   |
| `react-native-svg`         | 15.16.0  | app            | Medidores e gráficos de linha          |
| `@vitest/coverage-v8`      | ~5.1.2   | obd-core (dev) | Cobertura                              |
| `fast-check`               | ~4.11.0  | obd-sim (dev)  | Testes de propriedade (fragmentação)   |

`react-native-reanimated` 4.7.1 já estava declarado (exigido pelo Expo Router) e passou a ser usado diretamente. `npm run check:expo-versions` confere 124 módulos contra o SDK 58.

## 7. Comandos executados

```
npm run check            # format:check, check:expo-versions, lint, typecheck, test
npx expo export --platform android --output-dir /tmp/exp
gitleaks git . / gitleaks dir apps/mobile/src
```

No PC Windows do Fernando: `npx expo prebuild --platform android --clean` e `npx expo run:android --device` (S24 FE por Wi-Fi), além de builds para o emulador `CarCheck_Pixel`.

## 8. Testes executados

- **App (jest-expo, RNTL 14), 206 testes:** componentes, contraste nos dois temas, navegação completa com o simulador (conexão, verificação, resultado, ao vivo, erro, build sem demonstração, primeira abertura), histórico, comparação, catálogo, autotestes, transportes BLE, clássico e duplo, Meu carro, aparência, medidores e confirmação.
- **obd-core (Vitest), 150 testes:** protocolo, framer, fila, decodificação e política (allowlist).
- **obd-sim (Vitest), 135 testes:** integração por cenário, fragmentação com testes de propriedade, replay e ao vivo.
- **Bundle de produção:** busca por textos que não podem estar no bundle.

## 9. Resultados dos testes

Rodado na nuvem em 15/12/2026, commit 9f59134:

```
OK: 124 módulos conferidos contra o Expo SDK.
Test Suites: 23 passed, 23 total
Tests:       206 passed, 206 total          (app)
 Test Files  8 passed (8)
      Tests  150 passed (150)               (obd-core)
Statements   : 63.45% ( 474/747 )
Branches     : 59.22% ( 289/488 )
Functions    : 80.28% ( 114/142 )
Lines        : 62.56% ( 381/609 )            (cobertura do obd-core)
 Test Files  4 passed (4)
      Tests  135 passed (135)               (obd-sim)
npm run check → saída 0
```

Bundle de produção Android (`expo export`, Hermes): `Elm327Emulator`, `TraceRecorder`, `carcheck-trace`, `ATSH`, `ATMA`, `ATPP` e `sim-obdii` aparecem 0 vezes. Como controle, "Verificar meu carro" e `ATZ` aparecem.

CI do GitHub verde em todos os commits de `b3e129f` a `9f59134` (por exemplo, a execução 49571386176). O gitleaks não encontrou vazamentos.

Falhas encontradas no caminho, todas corrigidas:

- No PC ocupado com build, 2 testes de tela passaram de 5 s. Sozinhos, passaram. O limite do Jest subiu para 30 s (`jest.config.js`).
- O mock oficial do Reanimated 4.7.1 quebra no jest-expo (`setCSSEventHandler is not available in JSReanimated`). Foi trocado por um mock mínimo próprio (`jest/reanimatedMock.js`).

## 10. Evidências visuais

Prints feitos no PC do Fernando (não versionados):

- `C:\dev\carcheck-visual\` (e1 a e10, tema escuro).
- `C:\dev\carcheck-prints\punch\`, `punch2\` e `punch3\` (fonte, medidores, radar, confirmação, aviso de códigos apagados).

O Fernando aprovou o visual no S24 FE em 15/12, chamando-o de "pra um MVP ficou muito bom".

## 11. Limitações

- **Sem teste com carro e scanner reais.** BLE e clássico foram testados só até "Não encontramos o scanner", sem travar.
- O catálogo de 119 códigos não foi revisado por mecânico.
- A heurística de códigos apagados (2 ou mais monitores não contínuos incompletos) não foi validada com carros reais.
- O cenário "Sensores variando" só varia rotação e tensão.
- Só Android. O módulo clássico não existe no iOS.
- No emulador lento, a digitação por adb no formulário saiu trocada ("Kia" virou "KKii"). No S24 FE o cadastro saiu correto. O rascunho passou a usar atualização funcional, mas a causa não foi confirmada.

## 12. Riscos

- **Corrigido depois da primeira versão deste relatório (P1, privacidade):** o manifesto gerado tinha `allowBackup="true"`. O backup automático do Android podia copiar o histórico e o carro cadastrado para a conta Google, contradizendo o texto "Nada é enviado para a internet". Agora `android.allowBackup` é `false` e as permissões `READ/WRITE_EXTERNAL_STORAGE` e `SYSTEM_ALERT_WINDOW` foram bloqueadas no build principal (a de sobreposição continua só no build de debug, para o menu de desenvolvimento). Conferido no `expo prebuild`; exige build nativo novo.

- **P1 potencial:** comportamento real dos adaptadores ELM327 clones (eco, prompts, latência) só aparece com o scanner. Mitigação: trace em dev e ReplayTransport para reproduzir.
- **Bluetooth clássico com fallback inseguro:** necessário para clones que pedem senha, mas aceita conexão sem criptografia. Só conecta a aparelhos que o usuário já pareou.
- **Mock próprio do Reanimated:** os testes não exercitam as animações (viram estado final).
- **Texto de saúde:** revisei os textos contra "100% saudável", "seguro para dirigir" e "tudo certo". Os testes `copy.test.ts`, `shareText.test.ts` e `dtcCatalog.test.ts` barram essas frases.

## 13. Pendências

- Teste físico no Cerato 2011 quando o scanner chegar (carro parado, freio de mão, câmbio em P, local ventilado).
- Revisão do catálogo por mecânico.
- Merge de `m0/fundacao` e `m1/interface` (precisa de autorização), e apagar as branches `ci-prova/*` (Fernando).
- Documentação adiada pelo Fernando: `docs/hardware/elm327-comandos.md` e relatórios separados de M2 e M3. Este relatório cobre os três.
- Análise de concorrentes e próximos recursos: [documento](https://claude.ai/artifact/6prwJnRQfk2LT6GuPks9La), aguardando a decisão do Fernando sobre o próximo marco.

## 14. Possíveis débitos técnicos

- `ResultScreen.tsx` (367 linhas) e `LiveScreen.tsx` (310 linhas) merecem ser quebrados em componentes.
- A cobertura do obd-core está em 62,56% de linhas (63,45% de instruções). Faltam ramos de erro do protocolo.
- O `confirmDestructive` cai no `Alert` nativo quando não há provedor (só em testes isolados).
- Faixas dos mostradores (rotação 0–7000, temperatura 40–120 °C) são fixas e só servem para desenhar, sem julgar o valor.
- O logcat registra "Unsupported type for radius property: Null" duas vezes ao abrir o Início, sem efeito visível. Suspeita: `radial-gradient` do fundo.

## 15. Instruções de execução

```
git checkout m1/interface && npm install
npm run check
cd apps/mobile
npx expo prebuild --platform android --clean   # fonte, SVG e Bluetooth são nativos
npx expo run:android --device
```

Em desenvolvimento, a tela "Cenários de demonstração" escolhe o simulador ou "Scanner real (Bluetooth)". Scanners clássicos precisam ser pareados antes nas configurações do Android (senha 1234 ou 0000). No Windows, use um caminho curto (`C:\dev\CarCheck`).

## 16. Diff ou referência do commit

`https://github.com/Fpereiraaraujo/CarCheck/compare/fad5fff...9f59134`

## 17. Critérios de aceite atendidos

- [x] Leitura somente pela allowlist; nenhum comando novo; modos 04, 08 e 09, UDS e KWP ausentes.
- [x] Dado simulado sempre marcado e fora do bundle de produção.
- [x] Valor ausente nunca vira zero (mostradores mostram só o trilho, gráficos quebram a linha).
- [x] Histórico local, catálogo pt-BR, dados ao vivo só parado, compartilhar, comparação.
- [x] Sem VIN, placa, localização ou nome.
- [x] `npm run check` e CI verdes; gitleaks sem vazamentos.

## 18. Critérios ainda não atendidos

- [ ] Leitura real no Cerato com scanner ELM327 (bloqueado: scanner não chegou).
- [ ] Revisão do catálogo por mecânico.
- [ ] Validação da heurística de códigos apagados com dados reais.

**Classificação proposta pelo autor:** nenhum P0 conhecido. O teste físico ausente é P1 até ser feito. Os débitos dos itens 11 e 14 são P2 e P3.
