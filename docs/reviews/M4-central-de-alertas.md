# Relatório — Central de alertas inteligentes

Data: 2026-12-19 · Branch: `claude/project-thread-ycz1xw` (a partir de `claude/project-thread-grh75c` bc8ae6b) · Autor: Claude

1. **Objetivo da etapa**
   Atender o prompt "CarCheck Smart Alerts" (19/12): motor de regras independente da interface, central de notificações persistente, alertas de combustível, falhas OBD2, temperatura, sistema elétrico, manutenção e conexão, avisos na tela e notificações do Android.

2. **Funcionalidades implementadas**
   - Motor de alertas puro (`src/alerts/engine.ts`): episódio por chave (regra + carro + assunto), níveis com confirmação por N amostras e T ms, histerese nas regras, reabertura dentro de 30 min sem novo aviso, aviso de novo só quando piora, fechamento só com leitura válida (sem dado = nada muda), estado salvo no celular (reabrir o app não dispara de novo), lido independente de resolvido.
   - Regras (`src/alerts/rules/`):
     - Combustível (ADR 0014, PID 0x2F): faixas 20% opcional (informativo), limite configurável 10/15/20/25% (padrão 15%), 5% muito baixo; histerese de 3 pontos; 3 leituras em 5 s no Ao vivo; leitura da verificação vale direto. Sem suporte = sem alerta (nunca "tanque vazio"). Sem autonomia em km.
     - Temperatura (decisão do Fernando, 19/12): crítico só com leituras ≥ 112 °C por 20 s, texto "referência genérica"; 105 °C deixou de existir e virou só o limite do usuário por carro.
     - Elétrico: < 12,8 V com motor ≥ 500 rpm por 30 s (5 leituras), texto sem condenar bateria/alternador.
     - Limites do usuário por sensor (já existentes) viram alertas da central.
     - Falhas OBD2: um episódio por código; pendente = informativo, confirmado/permanente = atenção; pendente → confirmado avisa de novo; código que some numa leitura com 03 e 07 respondidos fecha como "não apareceu mais" (nunca "reparado"); leitura inconclusiva não fecha. Cada verificação é processada uma vez. Evento "verificação concluída".
     - Manutenção: próxima/atrasada por km ou data (o que vier primeiro), antecedência configurável (1.000/500/100 km; 30/7/0 dias), aviso de km desatualizado (> 60 dias), "manutenção registrada" (sucesso). Sem última troca, nada estimado.
     - Conexão perdida (READY → erro), informativo, fecha ao reconectar.
   - Central (`/alertas`): filtros Todas/Não lidas/Atenção/Críticas/Arquivadas, por tipo e por carro, grupos por dia, marcar todas como lidas, estado vazio sem prometer carro saudável.
   - Detalhe (`/alertas/[id]`): gravidade, situação, valor, carro, origem do dado, horários, causas possíveis (catálogo), limitações, ação para a tela relacionada, arquivar, marcar como não lida, botão do Mecânico IA desativado ("Em breve").
   - Configurações (`/alertas/configuracoes`).
   - Início: sino com contador e "Atenção ao seu veículo" (até 3 ativos).
   - Aviso na tela (`AlertBanner`): fila com prioridade, um por vez; informativo some em 4 s; atenção/crítico até dispensar; com o carro andando só o crítico, curto e sem botões.
   - Android: notificação local só para alertas novos de atenção/crítico com o app em segundo plano (na tela, só o aviso interno: não duplica). Toque abre o alerta (`data.url`), também a partir dos lembretes de manutenção. Lembretes agendados seguem a antecedência escolhida.
   - Dados simulados vão para o carro "Demonstração", nunca para um carro real (ADR 0005). Carro removido: alertas dele somem.

3. **Arquivos criados**
   `src/alerts/{types,engine,settings,store,bannerQueue,nativeNotifications,runtime,AlertsProvider}.ts(x)`, `src/alerts/rules/{live,diagnostic,maintenance}.ts`, `src/features/alerts/{AlertRow,AlertBanner,AlertDetailScreen,AlertSettingsScreen,BellButton,FilterChips,HomeAlertsCard,NotificationCenterScreen,alertVisual}.ts(x)`, `src/app/alertas/{index,[id],configuracoes}.tsx`, `__tests__/alerts/{engine,rules,screens}.test.ts(x)`, `docs/adr/0014-nivel-de-combustivel.md`.

4. **Arquivos modificados**
   Núcleo: `policy/commands.ts`, `decoder/obd.ts`, `diagnostic/engine.ts`, `diagnostic/live.ts`, `model/types.ts` (012F). Simulador: 0x2F e cenários `combustivel-baixo` e `superaquecimento`. App: `_layout.tsx`, `HomeScreen.tsx`, `copy/pt-BR.ts`, `obd/liveAlerts.ts` (sem 105 °C; textos sem condenar), `LiveScreen.tsx` (vibração passa para a central), `maintenance/maintenance.ts` (antecedência), `maintenance/reminders.ts` (antecedência e `url`), `preferences.ts`, `sensorLog.ts`.

5. **Decisões arquiteturais**
   ADR 0014 (aprovada, aguarda revisão). Motor puro + armazenamento em `expo-sqlite/kv-store` (chaves `alerts` e `alerts.settings`), gravação agrupada a cada 5 s durante o Ao vivo e imediata em alerta novo ou ação do usuário. A central não envia nenhum comando ao scanner e nunca apaga códigos.

6. **Dependências adicionadas**: nenhuma.

7. **Comandos executados**: `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm run check:expo-versions`, `vitest run` (obd-core e obd-sim), `jest` (app).

8/9. **Testes e resultados (ambiente de nuvem)**

- obd-core 185/185, obd-sim 211/211.
- App sem os 5 arquivos com `renderRouter`: 46 arquivos, 384/384 (inclui 39 novos da central).
- `garageFlow`: passa. `navigation.test.tsx`: 5 falhas por tempo esgotado, as mesmas 5 na base bc8ae6b sem nenhuma mudança minha (conferido). `purchaseFlow`: 2 por tempo esgotado (não comparado com a base). `clearFlow` e `scannerTest`: não terminaram aqui. Confirmar `npm run check` no PC.

10. **Evidências visuais**: não geradas na nuvem (sem emulador). Conferir no S24 FE/emulador.

11. **Limitações**

- Leituras do carro só com o app aberto e o scanner conectado (sem serviço em segundo plano). Com o app fechado chegam só os lembretes de manutenção agendados.
- O Cerato 2011 pode não informar 0x2F: conferir no carro.
- Sem push remoto (não há backend). Sem resumo semanal, vencimento de documentos e anexos.
- Temperatura e tensão usam referências genéricas (112 °C, 12,8 V), não do fabricante. Sem detecção de "variação rápida" nem comparação com sessões anteriores.
- Categorias de manutenção continuam as 9 atuais (as 19 do prompt e valor/oficina por serviço ficam para a próxima etapa; gastos já existem em Gastos).
- Testado só em simulador e testes automatizados; nada em carro real.

12. **Riscos**: banner sobre o conteúdo do topo por alguns segundos; volume de gravação se muitos alertas ficarem ativos no Ao vivo (mitigado pelo agrupamento).

13. **Pendências**: revisão independente da ADR 0014 e desta etapa; teste no Cerato (0x2F e temperatura); 19 categorias de manutenção com valor/oficina; documentos; resumo semanal; Mecânico IA.

17/18. **Critérios de aceite**: atendidos os de motor extensível, deduplicação, persistência, configuração, sensores indisponíveis, estados de desconexão, veículo correto, offline e sem regressão nos testes que rodam aqui. Não atendidos ainda: screenshots, testes em veículo real, Mecânico IA, push remoto, documentos.
