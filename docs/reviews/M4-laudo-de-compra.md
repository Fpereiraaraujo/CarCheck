# Relatório — Modo "Vou comprar este carro" e laudo em PDF

Data: 2026-12-15 · Commits: `6c8c1b6`, `9363dc1`, `697eaa6` (branch `m4/laudo-compra`, a partir de `91da312`) · Autor: Claude

Diff: `https://github.com/Fpereiraaraujo/CarCheck/compare/91da312...697eaa6` (30 arquivos, +1.631/−22).

## 1. Objetivo da etapa

Primeiro recurso da análise de concorrentes, escolhido pelo Fernando em 15/12: ajudar quem vai comprar um carro usado, com um laudo em PDF que junta a leitura do scanner e o que o comprador conferiu. Inclui a ADR 0009 (três leituras novas), aprovada pelo Fernando no mesmo dia.

## 2. Funcionalidades implementadas

- **Card no Início** "Vou comprar um carro" → tela `/comprar`.
- **Roteiro do comprador:** 8 conferências sem scanner (motor frio, teste da luz da injeção na chave, outras luzes de alerta, fumaça, barulho, vazamento, vistoria cautelar, recall na Senatran). Sem resposta = "não conferido".
- **Carro avaliado:** marca, modelo, ano e km do painel, opcionais. Sem placa, chassi, VIN ou dono. Rascunho salvo no celular (`purchase.draft`).
- **Vínculo com a verificação:** só vale uma verificação feita depois de começar o laudo; a anterior aparece como "antes de você começar". O resultado oferece "Voltar ao laudo de compra".
- **Regras do laudo** (`purchaseReport.ts`, sem nota):
  - Importante: luz da injeção acesa; código permanente; luz que não acende no teste da chave (com a central dizendo "apagada", texto de suspeita de lâmpada retirada); outra luz de alerta acesa.
  - Atenção: código confirmado ou pendente; autotestes incompletos (heurística existente); memória de falhas zerada há menos de 200 km ou 300 min (ADR 0009); km rodados com a luz acesa > 0; leitura incompleta ou interrompida; respostas ruins do comprador.
  - Informação: memória zerada há muito tempo; recall não consultado.
  - Cada achado diz a origem: `SCANNER` ou `BUYER`. Dado simulado traz faixa "DADOS SIMULADOS" no texto e no PDF.
- **PDF A4** gerado no celular (`expo-print`, HTML sem recursos externos, tudo escapado) e compartilhado (`expo-sharing`). Build sem esses módulos compartilha o texto do laudo.
- **Simulador:** cenário "Velocidade indisponível" e contadores da ADR 0009.

## 3–4. Arquivos

Criados: `apps/mobile/src/features/purchase/{PurchaseScreen.tsx, purchaseReport.ts, purchaseDocument.ts, purchaseDraft.ts, sharePdf.ts}`, `apps/mobile/src/app/comprar.tsx`, `apps/mobile/__tests__/purchase/*` (3 arquivos), `docs/adr/0009-leituras-do-laudo-de-compra.md`.

Modificados: `packages/obd-core/src/{model/types.ts, policy/commands.ts, decoder/obd.ts, diagnostic/engine.ts}`, `packages/obd-sim/{src/Elm327Emulator.ts, scenarios/index.ts}`, testes do núcleo e do simulador, `copy/pt-BR.ts`, `format.ts`, `HomeScreen.tsx`, `ResultScreen.tsx`, `preferences.ts`, README e índice de ADRs.

## 5. Decisões arquiteturais

- [ADR 0009](../adr/0009-leituras-do-laudo-de-compra.md): **allowlist alterada**, com aprovação do Fernando. Allowlist completa agora:
  - Adaptador: `ATZ`, `ATI`, `ATE0`, `ATL0`, `ATS0`, `ATH0`, `ATH1`, `ATSP0`, `ATDP`, `ATRV`.
  - Modo 01: `0100`, `0120`, `0140`, `0101`, `0104`, `0105`, `010C`, `010D`, `0111`, `0142`, **`0121`, `0131`, `014E`**.
  - Códigos: `03`, `07`, `0A`.
  - Continuam proibidos: modo 04, 08, 09, UDS/KWP, `ATSH`, `ATMA`, `ATPP` e demais AT de escrita.
- `RULES_VERSION` passou de `m2-1` para `m4-2` (o plano da verificação mudou).

## 6. Dependências adicionadas

| Pacote         | Versão   | Motivo                                                |
| -------------- | -------- | ----------------------------------------------------- |
| `expo-print`   | ~58.0.9  | HTML → PDF no celular, sem internet                   |
| `expo-sharing` | ~58.0.24 | Compartilhar arquivo (o `Share` do RN só envia texto) |

Versões do `bundledNativeModules.json` do SDK 58; `check:expo-versions` passou. Exigem rebuild nativo.

## 7–9. Comandos, testes e resultados

```
npm run check  → código 0
obd-core        159 testes (novos: allowlist com 0121/0131/014E; decodificação dos 3 PIDs, saturação e resposta curta)
obd-sim         167 testes (novos: lê os 3 PIDs quando anunciados; não envia sem suporte; gravidade inalterada)
app (jest-expo) 233 testes (novos: 17 do laudo, 2 de fluxo de tela, 3 do PDF)
gitleaks        no leaks found
```

## 10. Evidências visuais

PDF de exemplo (cenário simulado "permanente") gerado pelo mesmo HTML: `/mnt/project-files/laudo/exemplo-laudo-simulado.pdf`. Teste no S24 FE pendente do rebuild.

## 11. Limitações

- O PDF só foi conferido renderizando o HTML no Chromium; o `expo-print` usa o WebView do Android e pode diferir um pouco.
- Os limites 200 km / 300 min não foram validados com carro real.
- Em alguns carros, trocar a bateria zera os contadores: o texto avisa, mas o app não distingue.

## 12. Riscos

- O laudo pode ser lido como "aprovação" do carro. Mitigação: nenhum texto conclui que o carro está bom; aviso fixo de que não substitui vistoria cautelar nem mecânico; testes impedem as frases proibidas.
- Respostas do comprador são declarações, não leituras: marcadas como "informado pelo comprador".

## 13. Pendências

- Revisão independente da ADR 0009 antes do merge.
- Teste real no Cerato quando o scanner chegar.

## 14. Débitos técnicos

- `PurchaseScreen` regrava o rascunho a cada tecla (pequeno, mas síncrono no armazenamento).

## 15. Execução

`git checkout m4/laudo-compra && npm install && npm run check`; no app: Início → "Vou comprar um carro".

## 16. Ajustes depois do teste no S24 FE (commit `565006a`)

- PDF gerado no aparelho (2 páginas, faixa de dado simulado) e folha de compartilhar aberta, sem envio.
- Corrigido: "Voltar ao laudo" duplicava a tela na pilha; agora usa `dismissTo`.
- Corrigido: uma verificação posterior do próprio carro entrava no laudo. Agora só entra a verificação pedida pelo roteiro (`checkRequestedAt`) e ligada pelo comprador (`resultId`).
- Aviso dos autotestes não se repete quando os contadores já dizem "zerada há pouco"; contadores com o mesmo formato no resumo e na tabela; PDF evita quebrar linha entre páginas.

## 17. Critérios de aceite atendidos

- [x] Só leitura; allowlist alterada apenas pela ADR 0009, aprovada pelo Fernando.
- [x] Sem nota, sem "carro bom/seguro"; aviso de vistoria cautelar.
- [x] Sem placa, chassi, VIN ou nome; texto do usuário escapado no PDF.
- [x] Dado simulado marcado no texto e no PDF; ausência nunca vira zero.
- [x] `npm run check` verde (app 236 testes).
- [x] PDF gerado no S24 FE.

## 18. Critérios ainda não atendidos

- [ ] Revisão independente.

**Classificação proposta pelo autor:** nenhum P0 ou P1 conhecido.
