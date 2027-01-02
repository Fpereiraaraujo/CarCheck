# CarCheck

Aplicativo mobile que conversa com um scanner OBD2 (ELM327) por Bluetooth e explica, em português simples, o que está acontecendo com o carro.

> **Status:** M0 — Fundação. Ainda não há telas reais nem comunicação com scanner. Veja o planejamento técnico e os relatórios em [`docs/`](docs/).

## Estrutura

```
apps/mobile          App Expo (SDK 58) + Expo Router — Android e iPhone (ADR 0027)
apps/backend         Backend mínimo Spring Boot (tokens de notificação e avisos FCM), só local (ADR 0019)
apps/site            Site de vendas (Next.js): carro 3D, planos e compra do scanner por Pix
packages/obd-core    Núcleo OBD em TypeScript puro (sem React, React Native ou Expo)
docs/adr             Decisões arquiteturais
docs/reviews         Relatórios de cada marco para revisão
.github/workflows    Integração contínua
```

## Pré-requisitos (Windows)

| Ferramenta     | Versão                          | Observação                                                                                             |
| -------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Node.js        | 24 LTS (ver `.nvmrc`)           | https://nodejs.org — o npm vem junto                                                                   |
| Git            | atual                           | https://git-scm.com                                                                                    |
| JDK            | 17 (Microsoft Build of OpenJDK) | `winget install Microsoft.OpenJDK.17` e marcar `JAVA_HOME`                                             |
| Android Studio | atual, instalação **Standard**  | Em SDK Platforms, instalar **Android SDK Platform 37.0**; em SDK Tools, **Build-Tools** e **Emulator** |

Variáveis de ambiente do usuário:

- `ANDROID_HOME` = pasta do SDK (recomendado `C:\Android\Sdk`, sem espaços)
- Adicionar ao `PATH`: `%ANDROID_HOME%\platform-tools`

**Obrigatório no Windows** (sem isso o build nativo falha):

- Ligar caminhos longos (Terminal como Administrador): `New-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem" -Name LongPathsEnabled -Value 1 -PropertyType DWORD -Force`. Um arquivo gerado pelo `react-native-gesture-handler` passa de 260 caracteres mesmo em pasta curta.
- Android SDK num caminho **sem espaços** (ex.: `C:\Android\Sdk`), apontado por `ANDROID_HOME`.
- Clonar o projeto numa pasta curta, ex.: `C:\dev\CarCheck`.

Confira com `java -version`, `adb --version` e `node -v`.

Fonte: [Expo — Set up your environment (Android, development build, local)](https://docs.expo.dev/get-started/set-up-your-environment/?platform=android&device=physical&mode=development-build&buildEnv=local).

## Instalação e verificação

```bash
git clone https://github.com/Fpereiraaraujo/CarCheck.git
cd CarCheck
npm ci
npm run check        # formatação + lint + tipos + testes (o mesmo que o CI roda)
```

## Rodar no celular Android (development build)

1. No celular: **Configurações › Sobre o telefone › Informações do software**, tocar 7 vezes em **Número da versão**. Depois, em **Opções do desenvolvedor**, ligar **Depuração USB**.
2. Conectar o celular por USB e conferir com `adb devices` (deve aparecer `device`).
3. Rodar:

```bash
cd apps/mobile
npx expo run:android
```

O primeiro build demora (Gradle baixa dependências). Ao terminar, o app **CarCheck** abre no celular com dados de demonstração (faixa roxa "Dados simulados"). Para trocar o cenário: Ajuda → "Cenários de demonstração". Depois disso, basta `npm start` em `apps/mobile` para recarregar o código sem novo build, até que uma dependência nativa mude.

A pasta `apps/mobile/android/` é gerada pelo build e **não** é versionada.

## Versão da Google Play

`scripts/build-store.ps1` gera o `.aab` assinado no PC. O build para se faltar algum dado em `apps/mobile/store/publisher.json` ou se houver variável de piloto ligada. O identificador na loja é `br.com.raioxmotor.app`, em `apps/mobile/store/release.json`; os APKs de teste seguem com `br.carcheck.app` (ADR 0032). A versão da loja sai com IA e FIPE e sem o traçado por GPS (`apps/mobile/plugins/withStoreRelease.js`). A cada envio, aumente `versionCode` em `apps/mobile/app.json`.

A política de privacidade tem uma fonte só, `apps/mobile/src/copy/privacy.ts`. Mudou o texto ou os dados da empresa, gere a página do site com `node apps/mobile/scripts/store/privacy.mjs`.

## Comandos

| Comando (na raiz)                         | O que faz                                    |
| ----------------------------------------- | -------------------------------------------- |
| `npm run check`                           | Tudo abaixo, em sequência                    |
| `npm run format:check` / `npm run format` | Verifica / aplica Prettier                   |
| `npm run lint`                            | ESLint em todos os workspaces                |
| `npm run typecheck`                       | TypeScript `--noEmit` em todos os workspaces |
| `npm test`                                | Vitest no `obd-core` e Jest no app           |

O `typecheck` do app primeiro regenera os tipos de rota do Expo Router (`expo customize tsconfig.json`, sem rede) e só depois roda o `tsc`. Assim, local e CI conferem as rotas contra o que existe em `src/app`, e tipos velhos de outra branch nunca são usados. O arquivo `src/app-routes.typecheck.ts` garante isso: uma rota inexistente precisa dar erro de compilação.

## Dependências diretas

As do site ficam em [`apps/site/README.md`](apps/site/README.md#dependências).

| Pacote                                                                             | Versão                  | Onde         | Motivo                                                                                                                                                                                                                                                                      |
| ---------------------------------------------------------------------------------- | ----------------------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `expo`                                                                             | ~58.1.3                 | app          | SDK estável atual                                                                                                                                                                                                                                                           |
| `react` / `react-native`                                                           | 19.3.0 / 0.88.2         | app          | Versões fixadas pelo SDK 58                                                                                                                                                                                                                                                 |
| `expo-router`                                                                      | ~58.1.0                 | app          | Navegação por arquivos                                                                                                                                                                                                                                                      |
| `expo-linking`, `expo-constants`                                                   | ~58                     | app          | Dependências obrigatórias do Expo Router                                                                                                                                                                                                                                    |
| `react-native-screens`, `react-native-safe-area-context`                           | ~4.31.0 / ~5.11.1       | app          | Navegação nativa e áreas seguras (exigidas pelo Expo Router)                                                                                                                                                                                                                |
| `expo-status-bar`, `expo-splash-screen`, `expo-system-ui`                          | ~58                     | app          | Barra de status, splash e tema claro no Android                                                                                                                                                                                                                             |
| `react-native-gesture-handler`, `react-native-reanimated`, `react-native-worklets` | ~3.3.0 / 4.7.1 / 0.13.0 | app          | Exigidos pelo Expo Router (via `react-native-drawer-layout`). Precisam estar declarados com a versão do SDK; sem isso o npm instala versões mais novas e incompatíveis                                                                                                      |
| `expo-dev-client`                                                                  | ~58.0.23                | app          | Development build (necessário para Bluetooth no M3)                                                                                                                                                                                                                         |
| `typescript`                                                                       | ~6.0.3                  | app, core    | Versão fixada pelo template do SDK 58                                                                                                                                                                                                                                       |
| `jest`, `jest-expo`                                                                | ~30.5 / ~58.0.16        | app (dev)    | Testes no padrão suportado pelo Expo                                                                                                                                                                                                                                        |
| `@testing-library/react-native`, `test-renderer`                                   | ~14.1 / ~1.3            | app (dev)    | Testes de componente e acessibilidade                                                                                                                                                                                                                                       |
| `@types/jest`, `@types/react`                                                      | ~30.0 / ~19.3           | app (dev)    | Tipos                                                                                                                                                                                                                                                                       |
| `vitest`                                                                           | ~5.1.2                  | core (dev)   | Testes do núcleo em Node puro                                                                                                                                                                                                                                               |
| `react-native-ble-manager`                                                         | ~14.1.0                 | app          | Bluetooth LE com o scanner ELM327 (M3). Módulo nativo (TurboModule), Apache-2.0, com plugin do Expo; escolhido no lugar do `react-native-ble-plx`, que ainda usa a ponte antiga                                                                                             |
| `carcheck-classic-serial` (local, `apps/mobile/modules/classic-serial`)            | —                       | app          | Bluetooth clássico (SPP/RFCOMM) para ELM327 que pedem senha no pareamento, só Android. Módulo Expo próprio em Kotlin (~150 linhas), sem dependência de terceiros: a `react-native-bluetooth-classic` está só em versão RC e sem suporte claro à nova arquitetura (ADR 0008) |
| `carcheck-ble-serial` (local, `apps/mobile/modules/ble-serial`)                    | —                       | app          | Bluetooth LE no iPhone (Swift, CoreBluetooth) com a trava de comandos no lado nativo (ADR 0027). Teste: `docs/ios/testar-no-iphone.md`                                                                                                                                      |
| `expo-font`                                                                        | ~58.0.12                | app          | Embute a fonte de marca no build pelo plugin (família XML no Android); sem carregamento em tempo de execução                                                                                                                                                                |
| `@expo-google-fonts/exo-2`                                                         | 0.4.2                   | app          | Fonte Exo 2 (OFL-1.1; pacote MIT) do estilo aprovado em 21/12: texto e números com dígitos tabulares. Só os pesos 400, 600 e 700 entram no build (substitui a Inter)                                                                                                        |
| `@expo-google-fonts/michroma`                                                      | 0.4.2                   | app          | Fonte Michroma (OFL-1.1; pacote MIT) dos títulos em maiúsculas do estilo de 21/12. Um peso só (400)                                                                                                                                                                         |
| `react-native-reanimated` (uso direto)                                             | 4.7.1                   | app          | Já instalado pelo Expo Router; agora também anima entrada de blocos, toque e o radar da verificação (`src/design-system/motion.tsx`). Respeita "remover animações" do Android                                                                                               |
| `react-native-svg`                                                                 | 15.16.0                 | app          | Medidores circulares (dados ao vivo e autotestes). Módulo nativo, MIT, versão do SDK 58; o mini-gráfico de barras continua sem SVG                                                                                                                                          |
| `expo-sqlite`                                                                      | ~58.0.19                | app          | Histórico das verificações guardado só no celular, sem internet (M4)                                                                                                                                                                                                        |
| `expo-print`                                                                       | ~58.0.9                 | app          | Gera o PDF do laudo de compra no próprio celular, sem internet (HTML → PDF). Versão do `bundledNativeModules.json` do SDK 58                                                                                                                                                |
| `expo-sharing`                                                                     | ~58.0.24                | app          | Abre o compartilhar do Android com o PDF do laudo (WhatsApp, e-mail, Drive). O `Share` do React Native só envia texto                                                                                                                                                       |
| `expo-notifications`                                                               | ~58.1.11                | app          | Avisos de manutenção agendados no próprio celular (sem servidor nem push). Pede a permissão só quando a pessoa liga os avisos. Adiciona POST_NOTIFICATIONS e RECEIVE_BOOT_COMPLETED                                                                                         |
| `expo-file-system`                                                                 | ~58.0.18                | app          | Grava a conversa com o scanner num .txt para compartilhar (teste do scanner). Já vinha com o `expo`; agora está declarado porque o app usa direto                                                                                                                           |
| `expo-keep-awake`                                                                  | ~58.0.4                 | app          | Mantém a tela acesa no modo HUD (reflexo no para-brisa). Já vinha com o `expo`; agora está declarado porque o app usa direto                                                                                                                                                |
| `expo-location`                                                                    | ~58.0.24                | app          | Traçado opcional do diário de viagens pelo GPS do celular, só com o app aberto e só no aparelho (ADR 0017)                                                                                                                                                                  |
| `react-native-android-widget`                                                      | 0.26.1                  | app          | Widget da tela inicial do Android (MIT): carro, último diagnóstico, próxima manutenção e alertas (ADR 0017)                                                                                                                                                                 |
| `carcheck-monitor` (módulo local)                                                  | 0.1.0                   | app          | Serviço em primeiro plano connectedDevice do monitoramento em segundo plano; sem dependência externa nova (ADR 0019)                                                                                                                                                        |
| `react-native-webview`                                                             | 14.0.1                  | app          | Mostra o Raio-X em 3D (ADR 0023). A página vem de dentro do app: sem internet, sem navegação. Módulo nativo, MIT, versão do SDK 58                                                                                                                                          |
| `three` / `esbuild`                                                                | 0.188.0 / 0.28.2        | xray (dev)   | Desenho 3D do Raio-X (MIT) e o empacotador que gera o HTML único dentro do app. Nenhum dos dois é instalado no app em separado                                                                                                                                              |
| `@expo/vector-icons`                                                               | ^15.1.1                 | app          | Ícones das abas e das listas (Ionicons, MIT)                                                                                                                                                                                                                                |
| `@vitest/coverage-v8`                                                              | ~5.1.2                  | core (dev)   | Cobertura mínima de 90% em allowlist, ELM327 e decodificadores (M2)                                                                                                                                                                                                         |
| `fast-check`                                                                       | ~4.11.0                 | sim (dev)    | Testes de propriedade: respostas do scanner cortadas em pedaços aleatórios (M2)                                                                                                                                                                                             |
| `@carcheck/obd-sim`                                                                | workspace               | app (só dev) | Simulador ELM327 com cenários; carregado só em `__DEV__`, fora do bundle de produção (ADR 0007)                                                                                                                                                                             |
| `eslint`, `eslint-config-expo`                                                     | ~9.39 / ~58.0.4         | raiz (dev)   | Lint padrão do Expo. ESLint fixado no 9 porque os plugins do `eslint-config-expo` ainda declaram suporte ao 9                                                                                                                                                               |
| `prettier`                                                                         | ~3.10.3                 | raiz (dev)   | Formatação                                                                                                                                                                                                                                                                  |

### Ferramenta fora do app: catálogo de veículos

`apps/mobile/scripts/catalog/pbe_extract.py` usa **pdfplumber** (Python, MIT) para ler as tabelas do Inmetro e gerar o catálogo embutido (ADR 0015). Roda só no computador de quem atualiza o catálogo; não entra no app nem no `npm install`.

## Regras do projeto

Leia [`CLAUDE.md`](CLAUDE.md). Em resumo: somente leitura na ECU, nada de segredos no repositório, nenhum marco avança sem autorização.
