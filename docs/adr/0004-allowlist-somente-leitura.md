# ADR 0004 — Allowlist de comandos e modo somente leitura

**Status:** Aceita (M0, 15/12/2026). Implementação: M2. Exceção do modo 04 na [ADR 0011](0011-apagar-codigos-do-motor.md) (18/12/2026).

## Contexto

Enviar comandos errados à central do veículo pode apagar códigos, acionar componentes ou interferir no barramento. Durante o MVP, o app só pode ler.

## Decisão

- Comandos são valores tipados (`AdapterCommand`, `EcuRequest`) criados só por `CommandPolicy`. Nenhuma função pública aceita texto livre.
- O `CommandQueue` confere, antes de cada escrita, o texto exato contra a allowlist.
- Allowlist inicial (M2):
  - Adaptador: `ATZ`, `ATI`, `ATE0`, `ATL0`, `ATS0`, `ATH0`, `ATH1`, `ATSP0`, `ATDP`, `ATRV`.
  - ECU, modo 01: `0100`, `0120`, `0140`, `0101`, `0104`, `0105`, `010C`, `010D`, `0111`, `0142`.
  - ECU, códigos: `03`, `07`, `0A`.
- Proibidos: modo `04`, `08`, `09` (VIN), serviços UDS/KWP, `ATSH`, `ATCRA`, `ATCF`, `ATCM`, `ATMA`, `ATPP`, `ATWM`, texto do usuário ou da IA, terminal genérico.
- Em todo teste de integração, o transporte simulado registra as escritas e o teste falha se alguma estiver fora da allowlist.
- Qualquer mudança na allowlist exige nova ADR, aprovação do Fernando e revisão.

## Consequências

- Recursos como apagar códigos ou testes de atuadores ficam fora do produto até decisão explícita.
- Clones lentos podem exigir comandos extras (ex.: `ATST`), cada um por ADR.
