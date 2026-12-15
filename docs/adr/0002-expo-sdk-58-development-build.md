# ADR 0002 — Expo SDK 58 com development build, Android primeiro

**Status:** Aceita (M0, 15/12/2026)

## Contexto

O app precisará de Bluetooth Low Energy (M3), que exige módulo nativo e não roda no Expo Go. O Expo SDK 58 (15/10/2026) é o SDK estável atual. O Fernando usa Windows e decidiu começar só com Android.

## Decisão

- Expo SDK 58 (`expo` ~58.1.3, React Native 0.88.2, React 19.3.0), com as versões do template oficial `default@sdk-58`.
- TypeScript ~6.0.3, a versão que o template fixa, mesmo com o TypeScript 7 já publicado no npm.
- `expo-dev-client` desde o M0; o app roda como **development build**, gerado localmente com `npx expo run:android` (Android Studio + JDK 17). EAS Build não é usado.
- Plataforma única: Android (`"platforms": ["android"]`). iOS e web ficam fora até decisão futura.
- Pastas nativas (`android/`) são geradas e não versionadas (Continuous Native Generation).
- Identificador provisório do pacote Android: `br.carcheck.app`, a confirmar antes de qualquer publicação em loja (M8).

## Alternativas

- **Expo Go:** não suporta BLE; o Expo Go do SDK 58 também saiu depois do SDK.
- **EAS Build:** serviço externo com limites no plano gratuito; exige conta e decisão de custo.
- **React Native sem Expo:** mais configuração nativa manual sem benefício para o MVP.

## Consequências

- O primeiro build depende do ambiente Android do Fernando (README).
- Atualizar o SDK do Expo é uma tarefa explícita, com nova verificação de versões.
