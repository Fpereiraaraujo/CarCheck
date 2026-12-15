# Relatório — Manutenção, gastos e garagem (M4, extensão)

Data: 2026-12-15 · Commit: 3b086b9 (branch `m4/manutencao`, a partir de `m4/laudo-compra` ac4d106) · Autor: Claude

1. **Objetivo da etapa**
   Escolha do Fernando na análise de concorrentes ("Manutenção, gastos e garagem"): o app passa a ser útil todo dia, não só quando acende uma luz. Nada disso conversa com a central do carro: **zero comandos novos ao scanner, allowlist intocada**.

2. **Funcionalidades implementadas**
   - **Garagem** (aba Meu carro): até 10 carros, escolha do carro ativo, quilometragem do painel informada pelo usuário (o OBD2 genérico não lê o hodômetro). O carro único da versão anterior migra para a garagem sem perder dados.
   - **Manutenção** (`/manutencao`): 9 itens (óleo, filtros, velas, fluido de freio, arrefecimento, correia dentada, rodízio de pneus, bateria). Vence pelo que vier primeiro, km ou tempo. Sem a última troca registrada o estado é "Sem registro": o app não inventa. Item só por km sem a quilometragem atual também fica "Sem registro", nunca "Em dia".
   - **Detalhe do item** (`/manutencao/[item]`): registrar troca (data, km, valor opcional, observação), ajustar intervalo, voltar ao genérico, histórico com remoção. Valor informado vira um gasto de Manutenção.
   - **Gastos** (`/gastos`, `/gastos/novo`): 8 tipos, resumo do mês ou do ano, total por tipo, custo por km (só com 2 ou mais gastos com km) e consumo médio pelo método do tanque cheio (só com 2 tanques cheios com km; sem isso mostra "—").
   - **Avisos no celular**: notificação local 7 dias antes da data de vencimento, às 9h. Permissão pedida só quando a pessoa liga. Sem push, sem servidor.
   - Início ganhou os atalhos Manutenção e Gastos.

3. **Arquivos criados**
   `src/maintenance/{maintenance,reminders}.ts`, `src/expenses/expenses.ts`, `src/features/maintenance/{MaintenanceScreen,MaintenanceItemScreen}.tsx`, `src/features/maintenance/maintenanceText.ts`, `src/features/expenses/{ExpensesScreen,ExpenseFormScreen}.tsx`, `src/features/expenses/expenseForm.ts`, rotas `src/app/manutencao/{index,[item]}.tsx` e `src/app/gastos/{index,novo}.tsx`, `assets/images/notification-icon.png` (silhueta do ícone monocromático já existente), testes em `__tests__/garage/`.

4. **Arquivos modificados**
   `src/vehicle/vehicle.ts` (garagem), `features/vehicle/VehicleScreen.tsx`, `features/home/HomeScreen.tsx`, `preferences/preferences.ts` (chaves `garage`, `maintenance`, `expenses`, `reminders`), `design-system/format.ts` (`formatDate`, `parseDate`, `parseKm`, `formatThousands`, `nowMs`), `copy/pt-BR.ts`, `app-routes.typecheck.ts`, `app.json` (plugin expo-notifications), `README.md`.

5. **Decisões arquiteturais**
   - Armazenamento em `expo-sqlite/kv-store` como o resto das preferências (JSON validado na leitura, campo estranho é descartado). Volume esperado é pequeno (teto de 1.000 serviços e 3.000 gastos). Se crescer, migrar para tabela SQLite.
   - Dinheiro em centavos inteiros. Valor ausente nunca vira zero (custo por km e consumo ficam `null`).
   - Intervalos genéricos são marcados como "sugestão genérica" e a tela pede para ajustar pelo manual. Não há tabela por modelo (seria preciso fonte confiável por modelo).
   - Ids de carro nunca se repetem, para que dados de um carro removido não grudem num novo.
   - Sem ADR nova: não mexe na allowlist, em dados do veículo vindos do scanner nem em LGPD (sem placa, VIN ou localização).

6. **Dependências adicionadas**
   `expo-notifications ~58.1.11` (versão do `bundledNativeModules.json` do SDK 58): avisos locais agendados. Acrescenta as permissões `POST_NOTIFICATIONS` e `RECEIVE_BOOT_COMPLETED` (reagenda depois de reiniciar o celular). Motivo registrado no README.

7. **Comandos executados**
   `npm run check` (lint, typecheck, testes de todos os pacotes), `gitleaks dir .`.

8. **Testes executados** (novos)
   - `__tests__/garage/maintenance.test.ts`: soma de meses, UNKNOWN sem registro, OK/SOON/OVERDUE por km e por data, só por km sem odômetro, intervalo próprio, ordenação, leitura que descarta lixo, registro antigo não sobrescreve o novo, remoção recalcula, carro removido.
   - `__tests__/garage/expenses.test.ts`: formatação e leitura de valores em reais, litros, consumo pelo tanque cheio com parciais, sem dados → null, resumo e custo por km, filtro por mês e carro, validação do formulário, leitura que descarta lixo.
   - `__tests__/garage/garage.test.ts`: migração da chave antiga, leitura defensiva, vários carros, ids não reaproveitados, teto de 10, km só aumenta.
   - `__tests__/garage/reminders.test.ts`: aviso 7 dias antes às 9h, vencendo em menos de uma semana avisa logo, vencido não gera aviso, cancela só os avisos do CarCheck, permissão negada não liga.
   - `__tests__/garage/garageFlow.test.tsx` (expo-router): km → troca de óleo com valor → manutenção e gastos; abastecimentos → total, consumo 12,5 km/l, custo por km, km do painel; dois carros e remoção levando os dados.

9. **Resultados dos testes**
   `npm run check` verde: app 33 suítes, 271 testes; obd-core 159; obd-sim 167. Gitleaks sem vazamentos. CI do commit: run 49606266093.

10. **Evidências visuais**
    Pendentes: build no PC e conferência no S24 FE em andamento.

11. **Limitações**
    - Avisos só por data. Por km depende de o usuário atualizar a quilometragem (o app não lê o hodômetro).
    - Intervalos genéricos não substituem o manual do modelo.
    - Consumo depende de o usuário marcar tanque cheio corretamente.

12. **Riscos**
    - Notificações agendadas podem atrasar em aparelhos com economia de bateria agressiva (Samsung). Aviso é conveniência; a tela de manutenção é a fonte.
    - Primeiro build com expo-notifications ainda não confirmado no Windows.

13. **Pendências**
    Conferência no S24 FE; revisão independente; autorização de merge.

14. **Possíveis débitos técnicos**
    - Formulários com data em texto (dd/mm/aaaa); um seletor de data nativo seria melhor.
    - `parseOdometer` do laudo e `parseKm` têm a mesma regra; unificar depois.

15. **Instruções de execução**
    `git checkout m4/manutencao && npm install`, depois `npx expo prebuild --clean --platform android` em `apps/mobile` (plugin novo) e o build nativo de sempre.

16. **Diff ou referência do commit**
    `git diff ac4d106..3b086b9`

17. **Critérios de aceite atendidos**
    Garagem com vários carros, manutenção com estado e intervalos ajustáveis, registro de troca, gastos com resumo e consumo, avisos locais, tudo offline e só no celular, sem comandos novos ao scanner, check verde.

18. **Critérios ainda não atendidos**
    Evidência no aparelho físico.

## Ajustes do teste no aparelho (S24 FE, 15/12)

Teste no celular: garagem migrou o Cerato, troca de óleo "Em dia", valor entrou em Gastos, abastecimento lançado e removido, avisos ligados (permissão concedida pelo Fernando), alarme agendado para 7 dias antes, às 9h. Build com expo-notifications sem problemas no Windows. Correções:

- Teclado fecha ao salvar quilometragem, troca, intervalo e gasto (cobria a barra de abas).
- Custo por km só aparece com pelo menos 500 km entre os gastos com km (dava R$ 2,90/km com 100 km).
- Itens podem ser marcados como "não acompanhar" (ex.: correia dentada em motor com corrente); saem da lista, do resumo e dos avisos, e podem voltar.
- Dias que faltam contados por calendário (registrar hoje com 12 meses mostrava "faltam 364 dias").
- Textos: "a cada 24 meses"; "tanque cheio" na lista; litros sem zeros sobrando; depois de registrar, a situação nova aparece junto do botão.
- Avisos: item que vence em menos de 7 dias é agendado para o próximo 9h (horário fixo, reagendar não dispara de novo), e o título diz quantos dias faltam de verdade.
- APK: bloqueadas as permissões de push (`c2dm.RECEIVE`) e de contador no ícone (ShortcutBadger), que o app não usa. Conferir no próximo build.
- Decisão mantida: remover um gasto não volta a quilometragem do painel. A quilometragem é "a última informada" e só aumenta; corrigir é pelo campo em Meu carro.

Check: app 276 testes, obd-core 159, obd-sim 167. Gitleaks sem vazamentos.
