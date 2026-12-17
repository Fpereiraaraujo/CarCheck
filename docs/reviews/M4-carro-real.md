# Relatório do marco M4 — Melhorias do 1º teste no carro real

Data: 2026-12-17 · Commit: ver `git log m4/carro-real` · Autor: Claude

1. **Objetivo da etapa**
   Corrigir o que o 1º teste com scanner real (Kia Cerato 2011, ELM327 v1.5 Bluetooth clássico) mostrou: ao vivo lento e com cara de "foto", visual fraco do ao vivo e do resultado, leitura marcada como incompleta sem motivo real, luz do airbag acesa sem nenhum aviso e lista do Bluetooth misturando outros aparelhos.

2. **Funcionalidades implementadas**
   - Ao vivo: rodadas curtas (velocidade + rotação + uma leitura lenta em rodízio) depois de uma rodada completa; intervalo de 100 ms entre rodadas; últimos valores mantidos (falha depois de valor vira "valor antigo", nunca zero).
   - Ao vivo com o carro andando: continua pausado (segurança), lê só a velocidade a cada 1 s e retoma sozinho após 2 leituras paradas. "Parar" encerra também essa conferência.
   - Ao vivo em desenho do carro visto de cima (rotação no capô, temperatura, tensão, velocidade, acelerador e carga em volta), com os gráficos de cada leitura abaixo.
   - Resultado: resumo em blocos no topo (códigos, luz de injeção, autotestes, bateria); códigos só quando existem; "Ver detalhes da leitura" recolhe status dos sistemas, comparação, autotestes, leituras e limitações.
   - Luzes do painel: painel desenhado com 9 luzes (airbag, freio, óleo, temperatura, bateria, injeção, ABS, direção, pneus). A pessoa marca as acesas; o resultado mostra aviso destacado (vermelho para as graves), o topo deixa de ficar verde, o status do sistema (airbag/ABS) muda, e o texto compartilhado e o laudo de compra incluem as luzes como "informado pelo comprador".
   - Silêncio no modo 0A (falhas permanentes) com 03 e 07 respondidos não deixa mais a leitura incompleta; vira limitação explicada (adendo da ADR 0006).
   - Bluetooth: prováveis scanners primeiro (nomes como OBD, ELM327, V-LINK, Vgate); demais em "Outros aparelhos pareados".

3. **Arquivos criados**
   `apps/mobile/src/dashboard/dashboardLights.ts`, `apps/mobile/src/features/dashboard/{DashboardLightIcon,DashboardLights}.tsx`, `apps/mobile/src/features/live/CarLiveView.tsx`, `apps/mobile/__tests__/dashboard/dashboardLights.test.tsx`, este relatório.

4. **Arquivos modificados**
   obd-core: `diagnostic/live.ts` (planos de rodada), `diagnostic/assessment.ts` e `diagnostic/engine.ts` (0A silencioso), `model/types.ts`, `session/ObdSession.ts`, `index.ts`. obd-sim: cenário `legado-iso9141` (agora completo) e testes. App: `SessionObdService.ts`, `ObdService.ts`, `LiveScreen.tsx`, `ResultScreen.tsx`, `summaryMetrics.ts`, `shareText.ts`, `purchaseReport.ts`, `PurchaseScreen.tsx`, `ConnectionScreen.tsx`, `preferences.ts` (chave `dashboard.lights`), `copy/pt-BR.ts`. ADR 0006 (adendo).

5. **Decisões arquiteturais**
   - ADR 0006, adendo de 17/12: `NO_DATA` no 0A conta como concluída só quando 03 e 07 foram respondidos na mesma verificação; o resultado leva `PERMANENT_DTCS_NO_REPLY` e nunca afirma "sem falhas permanentes".
   - Luzes do painel são dado informado pela pessoa, guardado à parte (por id da verificação), nunca misturado ao que o scanner leu. Não mudam a gravidade registrada; só a apresentação (como no adendo dos autotestes).
   - Leitura do airbag/ABS pelo scanner fica para uma ADR futura (exige UDS/`ATSH`, hoje proibidos).

6. **Dependências adicionadas**: nenhuma.

7. **Comandos executados**: `npm run check` (exit 0), `gitleaks dir .` (sem vazamentos).

8. **Testes executados**: Jest do app, Vitest do obd-core e do obd-sim, via `npm run check`.

9. **Resultados dos testes**: app 304 passaram (36 suítes); obd-core 166 passaram; obd-sim 169 passaram. Nenhum pulado ou falhando.

10. **Evidências visuais**: pendente (teste no S24 FE com a nova versão).

11. **Limitações**
    - O tempo por pedido (~400 ms no scanner do teste) continua limitando: a rotação atualiza a cada ~1 s; as leituras lentas, a cada ~4–5 s.
    - A causa do "incompleto" no Cerato foi deduzida pelo código e pela tela do vídeo; a gravação da conversa confirmaria.
    - As luzes dependem da pessoa marcar; o app não lê airbag nem ABS.

12. **Riscos**
    - Regra do 0A: um carro com falha permanente real e resposta intermitente no 0A poderia ficar "completa". Mitigado pela exigência de 03 e 07 respondidos e pela limitação visível.

13. **Pendências**: teste no carro; ADR de leitura do airbag/ABS (somente leitura) para aprovação.

14. **Possíveis débitos técnicos**: nenhum novo.

15. **Instruções de execução**: `npm run check`; app em release no Android (`expo run:android --variant release`).

16. **Diff ou referência do commit**: branch `m4/carro-real`, a partir de `63fce70`.

17. **Critérios de aceite atendidos**: itens do item 2.

18. **Critérios ainda não atendidos**: confirmação no Cerato.

Nenhum comando novo ao scanner: a allowlist (ADR 0004/0009) não mudou.
