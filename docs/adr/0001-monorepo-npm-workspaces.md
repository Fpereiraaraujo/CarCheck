# ADR 0001 — Monorepo com npm workspaces

**Status:** Aceita (M0, 15/12/2026)

## Contexto

O produto terá app mobile, núcleo OBD compartilhável e, mais tarde, backend Java e site. Precisamos de um único repositório com ferramentas simples.

## Decisão

- Monorepo com **npm workspaces** (`apps/*`, `packages/*`), usando o npm que acompanha o Node 24 LTS.
- Só existem os workspaces usados no marco atual: `apps/mobile` e `packages/obd-core`.
- Backend (`apps/api`), site (`apps/web`) e contratos (`packages/contracts`, em OpenAPI/JSON Schema) entram nos marcos em que forem usados (M5/M6).
- Uma configuração de ESLint, Prettier e TypeScript base na raiz.

## Alternativas

- **pnpm:** suportado pelo Expo desde o SDK 54, mas adiciona uma ferramenta e possíveis ajustes de `node-linker`. Sem ganho relevante no tamanho atual.
- **Yarn / Bun:** mesmos motivos.
- **Turborepo/Nx:** cache de tarefas desnecessário com dois workspaces.

## Consequências

- Instalação com `npm ci` e um único `package-lock.json`.
- O Expo detecta workspaces e configura o Metro automaticamente (SDK 52+), sem `metro.config.js` manual.
