# CarCheck: auditoria de segurança do scanner OBD2 e do app

**Data:** 20/12/2026 · **Código auditado:** branch `claude/project-thread-xieoew`, commit `ab39c63` (junção de grh75c + pré-compra do Codex + monitoramento moqttz). A reorganização de telas (ads1ao) não muda a comunicação.
**Escopo:** `packages/obd-core` (núcleo inteiro, ~4.200 linhas), `apps/mobile/src/obd`, `monitor`, `autoConnect`, `drives`, `trip`, `performance`, `alerts`, `intelligence`, módulos nativos `classic-serial` e `carcheck-monitor` (Kotlin), `apps/backend` e `apps/intelligence-api`.
**Regras desta etapa:** nenhum código de produção foi alterado e nenhum comando foi enviado a um carro.

**Como ler as marcações de evidência:**
- **[DOC]** documentado em fonte oficial ou técnica verificável (link na seção 14).
- **[CÓDIGO]** verificado por mim no repositório, com arquivo e linha.
- **[HIP]** hipótese técnica plausível, ainda sem medição.
- **[RELATO]** relato de usuário não comprovado.

---

## 1. Relatório executivo

**Conclusão curta:** o software do CarCheck está melhor protegido que a média dos apps de OBD. Ele usa uma allowlist com tipos, uma fila serial com um comando por vez, nenhum terminal livre, e a IA não tem caminho até o scanner. Mesmo assim, o conjunto atual (app + ELM327 clone "v2.1") **não está pronto para ficar ligado no carro o tempo todo nem para venda**. O motivo principal está no hardware e no ciclo de vida da conexão, não na lista de comandos.

**Os cinco achados que mais importam:**

1. **Nada desconecta nem para o polling quando o carro é desligado** [CÓDIGO]. Com o app aberto e o scanner pareado, o diário de viagens pede leituras a cada 3 s sem fim. O app nunca fecha o Bluetooth sozinho. Com o carro desligado, cada pedido vira um quadro CAN no barramento, e isso pode impedir os módulos de dormir [HIP, mecanismo documentado pela GM: "bus traffic stays active, causing battery drain"]. É o risco mais concreto de bateria descarregada causado **pelo nosso software**.
2. **O adaptador atual não tem modo de economia comprovado e fica alimentado pelo pino 16 o tempo todo** [DOC + HIP]. Um ELM327 genuíno gasta ~12 mA só no chip e até 0,15 mA em `AT LP`, mas o rádio Bluetooth, o regulador e o transceptor CAN do clone não obedecem ao chip [DOC: datasheet ELM327]. Clones "v2.1" já foram encontrados com um único chip sem marcação e CAN provavelmente feito em software [DOC: CNX Software]. **Nenhum software consegue garantir que esse adaptador não descarrega a bateria.**
3. **Não existe disjuntor (circuit breaker) para erros de barramento** [CÓDIGO]. Respostas `CAN ERROR`, `BUS ERROR`, `BUFFER FULL` e `LV RESET` são reconhecidas, mas viram só "leitura inválida", e os laços continuam pedindo. Era exatamente nesse cenário que o app deveria parar e pedir para desconectar.
4. **Existem caminhos que mudam o estado de módulos e ainda não foram homologados**: modo 04 (motor), `14 FF FF FF`/`14 FF 00` (airbag/ABS/câmbio, só no núcleo e sem tela hoje) e a varredura da linha K com endereços **não confirmados** (`ATSH8158F1`, `ATSH8128F1`) [CÓDIGO]. As conferências usam **só rotação = 0** como prova de motor desligado, e a varredura de módulos não confere se o carro está parado.
5. **A allowlist é aplicada só na fila TypeScript** [CÓDIGO]. O módulo nativo escreve qualquer byte, as funções `mint*` são exportadas pelo arquivo `policy/commands.ts`, e o pacote não tem `exports`. Isso não é uma vulnerabilidade remota, mas é uma fragilidade de arquitetura: um erro de programação futuro contorna a proteção sem que o lint ou os testes avisem.

**Sobre os relatos de câmbio em emergência, 20 km/h e RPM travado:** são **tecnicamente plausíveis** com adaptadores defeituosos (ligação incompleta no CAN, transceptor ruim, firmware que trava o barramento). A GM documenta exatamente esses sintomas para aparelhos ligados ao conector: TCM em modo padrão por um ciclo de chave, "Reduced Power", códigos U0100/U0101 [DOC: GM 13-08-116-001H]. Um estudo acadêmico com 5 dongles ELM327 observou de luzes piscando a motor apagando ao inundar o carro com mensagens de diagnóstico [DOC: Cheah et al. 2017]. **Não encontrei evidência de que leituras OBD normais, no ritmo que nosso app usa, causem isso num carro com hardware íntegro.** A carga estimada da nossa telemetria é menor que 1% do barramento CAN de 500 kbit/s (seção 7).

**Recomendação sobre o hardware:** manter o clone atual **só para desenvolvimento supervisionado** (carro parado, conectado durante o teste e retirado depois) e **substituir para qualquer uso contínuo ou comercial** por um adaptador com chip identificável (STN11xx/STN21xx ou equivalente), modo de economia especificado pelo fabricante e medido por nós em bancada, e pareamento protegido (seção 15).

---

## 2. Auditoria do código atual

### 2.1 Mapa: todos os caminhos de um comando até o adaptador

```
Telas / serviços do app
  ├─ Conexão, Conectar sozinho (autoConnect.ts) ─┐
  ├─ Verificação (runDiagnostic)                 │
  ├─ Ao vivo (liveLoop, 100 ms entre rodadas)    │
  ├─ Diário de viagens (driveRecorder, 300 ms / 3 s)
  ├─ Consumo (tripRecorder, 300 ms)              │   SessionObdService (apps/mobile/src/obd)
  ├─ Desempenho (performanceMeter, sem pausa)    ├─▶  "porta" das telas, checa estado
  ├─ Monitoramento 2º plano (monitor.ts, 4 s)    │
  ├─ Bateria (readVoltage → ATRV)                │
  ├─ Apagar códigos (clearTroubleCodes → 04)     │
  └─ Testar o scanner (probeModules, probeKLine) ┘
                         │
                         ▼
     ObdSession (packages/obd-core/src/session) ── flag busy: uma operação por vez
                         │
                         ▼
     diagnostic/*.ts ── cria comandos por CommandPolicy.* ou mint*Command (internos)
                         │
                         ▼
     Elm327Protocol.request ─▶ CommandQueue.send ── assertSendable (allowlist + WeakSet)
                         │                          um por vez, timeout, dreno, LOST_SYNC
                         ▼
     ConversationRecorder (envolve o transporte, grava)
                         │
                         ▼
     DualTransport ─▶ ClassicTransport / BleTransport ─▶ módulo nativo (escreve QUALQUER byte)
                         │
                         ▼
                 ELM327 clone ─▶ barramento do carro
```

**Caminhos que NÃO chegam ao adaptador** [CÓDIGO]: a IA (`intelligence/client.ts` só faz POST de texto para o gateway e valida a resposta como texto; `intelligence/context.ts` importa apenas *tipos* do núcleo); o backend (`apps/backend` só guarda tokens e envia avisos; o campo `url` do aviso é validado por regex e só abre uma tela, e nenhuma tela executa comando sem toque da pessoa e confirmação); `apps/intelligence-api` não tem nenhuma referência a OBD.

### 2.2 Inventário dos componentes pedidos

| Responsabilidade | Onde está |
|---|---|
| Comunicação Bluetooth | `modules/classic-serial/.../ClassicSerialModule.kt`, `src/obd/classic/*`, `src/obd/ble/*`, `src/obd/DualTransport.ts` |
| Inicialização do adaptador | `obd-core/src/elm327/protocol.ts` → `initialize()` (ATZ, ATE0, ATL0, ATS0, ATH1, ATSP0, ATI, ATRV) |
| Comandos AT e OBD | `obd-core/src/policy/commands.ts` (allowlist), `elm327/queue.ts` |
| PIDs | `decoder/obd.ts` (`PID_SPECS`, `decodePid`), `decoder/frames.ts` |
| Ler e apagar DTCs | `diagnostic/engine.ts` (03/07/0A), `diagnostic/clear.ts` (04), `diagnostic/moduleCodes.ts` (19/18/14) |
| Identificação de protocolo | `ObdSession.connect` (0100 com busca automática, ATDP), `familyFromDescription` |
| Reconexão automática | `src/autoConnect/autoConnect.ts` (20 s, 60 s, 180 s, depois desiste) |
| Segundo plano | `src/monitor/monitor.ts` + `MonitorService.kt` (FGS connectedDevice, wake lock até 6 h) |
| Telemetria | `diagnostic/live.ts`, `watch.ts`, `trip.ts` e os laços em `SessionObdService`, `driveRecorder`, `tripRecorder`, `performanceMeter` |
| Filas | `CommandQueue` (serial, por promessa encadeada) + `ObdSession.busy` + `scannerLoops.ts` (reivindicação informal) |
| Timeouts | `DEFAULT_TIMEOUTS` (ATZ 3 s, comando 1,5 s, busca 10 s), dreno 1 s, apagar 5 s, linha K 5 s/15 s |
| Exceções | resultados tipados (CANCELLED, DISCONNECTED, TIMEOUT); `LOST_SYNC` encerra a fila |
| IA | `src/intelligence/*`, `apps/intelligence-api` |
| Persistência | `preferences` (scanner.last, conversation.last, histórico), gravação da conversa (teto de 3.000 passos) |
| Encerramento | `ObdSession.disconnect/close`, `SessionObdService.disconnect/dispose` |

### 2.3 O que está bem feito (e deve ser mantido)

- A allowlist tem tipo de marca (`AllowedCommand`): texto livre não compila, e a fila confere o texto exato antes de escrever (`queue.ts:385-386`).
- Os comandos de serviço só passam se o **mesmo objeto** foi criado por `mint*` (`WeakSet`, `commands.ts:203, 249-260`).
- A fila envia um comando por vez, descarta a resposta atrasada e, se perder a sincronia, se encerra em vez de entregar resposta errada (`queue.ts:443-464`). Esse é um cuidado raro.
- Valor ausente nunca vira zero (`Reading` com status). O dado carrega a origem (REAL/SIMULATED/REPLAY).
- Ao vivo para com o carro andando e para de vez se não conseguir ler a velocidade (`live.ts:166-178`, `SessionObdService.ts:479-483`).
- A sessão de pré-compra trava a fila em somente leitura de forma irreversível (`queue.ts:363`).
- Modo 08, 09, `ATMA`, `ATPP`, `ATWM`, `ATCF/ATCM` não existem no código.

---

## 3. Lista de vulnerabilidades e problemas encontrados

Severidade: **Crítica** (pode danificar o carro, deixar a pessoa sem partida ou contornar a proteção), **Alta**, **Média**, **Baixa**. Não atribuo probabilidade numérica sem dados; uso "provável", "possível" ou "remota", com a evidência que existe.

### V-01 · Polling sem fim com o carro desligado e Bluetooth nunca encerrado · Crítica

- **Arquivos:** `apps/mobile/src/drives/driveRecorder.ts` (`DriveRecorder.loop`, linhas ~135-176; `WATCH_GAP_MS = 3_000`); `SessionObdService.ts` (`disconnect` só por toque); `ObdSession.ts:457` (`fail` não fecha o transporte).
- **Trecho:**
  ```ts
  const out = await this.service.readTripSample();
  ...
  await this.deps.wait(this.active ? RECORD_GAP_MS : WATCH_GAP_MS);
  ```
- **Problema:** com o modo automático do diário ligado (é o padrão: `DEFAULT_DRIVE_SETTINGS.auto = true`, e o `DriveProvider` sempre inicia o laço) e a sessão pronta, o laço lê 010D, 010C e MAF a cada 3 s **para sempre**. `readTripSample` devolve `OK` com valores vazios quando o carro não responde (`trip.ts:333-338`), então o laço nunca percebe que o carro foi desligado. Nenhum código fecha o Bluetooth quando o carro desliga, quando o app vai para o fundo ou quando a sessão cai em `ERROR`.
- **Cenário:** a pessoa estaciona e desliga o carro com o app aberto (ou com o monitoramento, que mantém o JavaScript vivo em segundo plano). O ELM327 continua alimentado pelo pino 16 e o link continua aberto.
- **Impacto potencial:** cada pedido vira um quadro CAN ou uma nova busca de protocolo. Isso pode manter acordados os módulos que acordam com atividade no barramento [HIP; o mecanismo "bus traffic stays active, causing battery drain" está no boletim GM, DOC]. Uma rede acordada costuma consumir dezenas a centenas de mA [HIP, ordem de grandeza a medir], o que leva a bateria à falha de partida em poucos dias (seção 11).
- **Probabilidade:** provável no uso comum enquanto o app estiver aberto; o tempo de exposição depende do Android suspender o JavaScript.
- **Correção:** criar um `VehicleStateDetector` (seção 6) e uma regra de encerramento: N rodadas sem resposta da central (por exemplo 3 rodadas, ou 20 s) → para todos os laços, envia no máximo um `ATLP` (só se validado) e **fecha o Bluetooth**. Reconectar só por ação da pessoa ou ao abrir o app.
- **Limitações:** fechar o link não desliga o adaptador; o consumo próprio dele continua (V-02).
- **Testes:** simulador com o cenário "carro desligou" (só `NO DATA`/`CAN ERROR`), conferindo que nenhum comando sai depois do limite e que o transporte foi fechado; teste de integração com o diário e o monitoramento ligados ao mesmo tempo.

### V-02 · Proteção de bateria inexistente no adaptador atual · Crítica (hardware)

- **Onde:** não existe no código: nenhum `ATLP`, nenhuma leitura periódica de tensão para decidir dormir, nenhum aviso. `ADAPTER_COMMANDS` não tem `ATLP` (`commands.ts:13-24`).
- **Problema:** o adaptador recebe energia o tempo todo. A economia, se existir, depende do firmware do clone e de o resto da placa obedecer.
- **Impacto:** consumo contínuo desconhecido. Em lojas, os adaptadores de marca declaram 51-68 mA ligados e 2-3 mA dormindo [DOC: Vgate vLinker MC+, OBDLink MX+]; o clone não declara nada.
- **Correção:** só por hardware validado em bancada (seções 8 e 10). No software: avisar que o modo econômico não foi comprovado e orientar a retirar o adaptador.
- **Testes:** medição com amperímetro em série no pino 16 (seção 9, fase 3).

### V-03 · Nenhum disjuntor para erros de barramento ou sessões instáveis · Alta

- **Arquivos:** `obd-core/src/elm327/response.ts:408-434` (`classifyReply` reconhece `CAN ERROR`, `BUS ERROR`, `BUS BUSY`, `BUFFER FULL`, `FB ERROR`, `LV RESET`, `<RX ERROR`); `live.ts:113-122`, `readHelpers.ts:384`, `watch.ts`, `trip.ts`.
- **Problema:** um `BUS_ERROR` vira só `INVALID`/`NONE` e o laço segue. Não existe contagem de erros, nem janela de taxa de erro, nem parada. `LV RESET` (o adaptador reiniciou por tensão baixa) também não encerra a sessão, embora signifique que as configurações (`ATH1`, cabeçalho) se perderam.
- **Cenário:** fio CAN mal encostado, adaptador defeituoso, protocolo errado ou rede em erro. O app continua transmitindo a cada 100 ms (ao vivo) ou 0 ms (desempenho).
- **Impacto:** se o adaptador estiver gerando ou piorando erros na rede, continuar transmitindo agrava o problema. É o cenário em que módulos registram códigos U e entram em modo de emergência [DOC: GM].
- **Correção:** `SafetyCircuitBreaker` no núcleo, entre `Elm327Protocol` e a fila: abre na primeira `CAN ERROR`/`BUS ERROR`/`LV RESET`/`FB ERROR`, ou quando ≥ 3 de 10 respostas forem erro ou timeout. Aberto = nenhum comando, sessão em `SAFETY_STOP` e mensagem pedindo para desconectar com o carro parado em local seguro. Só fecha com nova conexão (ATZ) feita pela pessoa.
- **Limitações:** o adaptador pode gerar erro no barramento sem nunca relatar ao app (firmware ruim ou CAN em software). O disjuntor não enxerga isso.
- **Testes:** emulador devolvendo cada tipo de erro; propriedade "depois de abrir, nenhuma escrita chega ao transporte".

### V-04 · Allowlist aplicada só na fila; transporte e `mint*` alcançáveis · Alta (arquitetura)

- **Arquivos:** `obd-core/src/policy/commands.ts:270-288` (`export function mintServiceCommand / mintProbeCommand / mintModuleServiceCommand`); `obd-core/package.json` (sem campo `exports`, então `@carcheck/obd-core/src/policy/commands` pode ser importado); `ClassicSerialModule.kt:71-80` (`write` aceita qualquer lista de bytes); `createObdService.ts:44-51` (o transporte real fica acessível na raiz de composição); `eslint.config.js` (não proíbe importar esses caminhos).
- **Problema:** a proteção depende de disciplina. Um desenvolvedor (ou um agente de IA programando) pode importar `mintModuleServiceCommand` ou chamar `transport.write` direto, e nada no lint, no typecheck ou nos testes avisa.
- **Impacto:** escrita fora da política. Não é explorável remotamente hoje.
- **Correção:** (a) `exports` no `package.json` do núcleo, expondo só `index.ts`; (b) mover os `mint*` para um arquivo interno não exportado, ou dar a eles um token privado que só `ObdSession` possui; (c) regra de lint proibindo `obd-core/src/**` fora do pacote e proibindo importar `*Transport`/drivers fora de `createObdService.ts`; (d) **segundo validador no módulo nativo**: o Kotlin só escreve linhas ASCII `[0-9A-Z ]+\r` com no máximo 20 caracteres e com prefixo de uma lista curta (AT, 01, 02, 03, 04, 06, 07, 0A, e 14/18/19 só se uma flag de serviço tiver sido ligada pelo núcleo). Isso cria defesa em profundidade fora do JavaScript.
- **Testes:** teste de arquitetura (dependency-cruiser ou lint) que falha se algum arquivo do app importar esses caminhos; teste do módulo nativo recusando bytes fora do formato.

### V-05 · "Motor desligado" decidido só por rotação = 0 · Alta

- **Arquivo:** `obd-core/src/diagnostic/clear.ts:47-81` (`checkEngineOffAndStopped`).
- **Trecho:**
  ```ts
  if (rpm.value > 0) return { status: 'ENGINE_RUNNING', rpm: rpm.value };
  const speed = await read('VEHICLE_SPEED');
  ...
  if (speed.kind === 'VALUE' && speed.value > 0) return { status: 'MOVING', ... };
  return null;
  ```
- **Problema:** rotação 0 não prova veículo imobilizado. Num carro com Start-Stop parado no semáforo, ou num híbrido em "READY", a rotação é 0 e o carro pode sair a qualquer momento. Se o carro não informar velocidade (`UNSUPPORTED`), a conferência passa só com a rotação.
- **Cenário:** apagar códigos (04, ou 14 nos módulos) com o veículo "pronto para andar".
- **Impacto:** o modo 04 também apaga monitores de prontidão e dados de adaptação em algumas centrais; num híbrido ou com Start-Stop, isso pode mexer com o estado do motor enquanto o carro está pronto para andar [HIP]. No Cerato 2011 (sem Start-Stop) o risco é menor.
- **Correção:** exigir **todos**: rotação = 0 **e** velocidade suportada e = 0 **e** tensão do ATRV < 13,0 V (alternador parado) **e** confirmação explícita da pessoa de que o carro está em P/neutro com freio de mão. Se o catálogo indicar híbrido ou Start-Stop, bloquear a função. Sem velocidade suportada = bloqueado.
- **Testes:** cenários de simulador com rotação 0 e tensão 14,2 V, velocidade não suportada e híbrido do catálogo.

### V-06 · Varredura de módulos e linha K sem conferência de carro parado; endereços não confirmados · Alta

- **Arquivos:** `diagnostic/probe.ts:419-455` (`probeModules`), `probe.ts:481-532` (`probeKLine`), `commands.ts:170-187` (`ATSH8158F1`, `ATSH8128F1`, `ATSP5`, `ATFI`), `SessionObdService.ts:257-278`, `ScannerTestScreen.tsx:61-74`.
- **Problema:** nenhuma das duas confere rotação ou velocidade antes de trocar cabeçalho ou protocolo. A linha K usa endereços KWP **marcados como não confirmados** na própria memória do projeto. `ATSP5` + `ATFI` gera um pulso de inicialização rápida na linha K, que em alguns carros é compartilhada com outros módulos (em alguns projetos, com o imobilizador) [HIP; não confirmado para o Cerato]. Durante a varredura, o app fica sem falar com a central do motor por vários segundos.
- **Cenário:** a pessoa toca em "Procurar airbag e ABS na linha K" com o carro ligado ou em movimento (o botão está na tela "Testar o scanner").
- **Impacto:** com o motor parado, o risco é baixo. Com o motor ligado ou dando partida, tráfego não previsto na linha K pode atrapalhar uma comunicação que use a mesma linha [HIP].
- **Correção:** classificar essas funções como **"diagnóstico avançado"** com política própria: só com motor desligado, ignição ligada e carro parado (mesma checagem reforçada da V-05), só em build interno até homologação, e nunca automaticamente. Remover os endereços KWP não confirmados até haver documentação ou gravação de uma ferramenta de referência no mesmo carro.
- **Testes:** simulador com carro andando (a função deve recusar); bancada com analisador na linha K.

### V-07 · Apagar airbag/ABS/câmbio (`14 FF FF FF`, `14 FF 00`) existe no núcleo sem homologação · Alta (latente)

- **Arquivos:** `diagnostic/moduleCodes.ts:312-359` (`clearModuleCodes`), `ObdSession.ts:342-351`, `commands.ts:196-199`.
- **Situação:** **não há tela nem método em `SessionObdService` que chame isso hoje** [CÓDIGO; verificado por busca]. O caminho existe e está coberto por testes do núcleo.
- **Problema:** apagar o código do airbag apaga a única evidência de uma falha no sistema de retenção. Se o defeito estiver presente, o código volta; se for intermitente, a luz apaga e a pessoa dirige sem saber se o airbag vai disparar. O ABS é parecido. O câmbio (TCM) pode guardar adaptações. Além disso, o `14` é enviado sem conferir que a resposta à leitura anterior veio **do módulo esperado** (o filtro `ATCRA` ajuda, mas clones às vezes ignoram `ATCRA` [DOC: fórum FORScan lista comandos que faltam em clones]).
- **Correção:** bloquear por padrão com uma flag de build (`SERVICE_FUNCTIONS_ENABLED=false`) fora do build interno. Antes de liberar: (1) homologação com ferramenta de referência no mesmo carro; (2) exigir que o módulo tenha respondido à leitura nesta mesma sessão, pelo mesmo endereço, e que a resposta do `14` venha desse endereço; (3) para o airbag, mostrar antes da confirmação que o app **não** verifica se o defeito foi consertado. Recomendo nem liberar o airbag no produto comercial, só leitura.
- **Testes:** simulador com resposta vinda de outro endereço (deve recusar), clone que ignora ATCRA.

### V-08 · Taxa de pedidos sem teto central; laços concorrentes coordenados por convenção · Média

- **Arquivos:** `SessionObdService.ts:31` (`LIVE_INTERVAL_MS = 100`), `performanceMeter.ts:134` (`await wait(0)`, "sem pausa"), `tripRecorder.ts:38` e `driveRecorder.ts:30` (300 ms), `monitor.ts:18` (4 s), `scannerLoops.ts` (reivindicação por `Set` global).
- **Problema:** cada laço escolhe o próprio ritmo. A serialização real existe (fila + `busy`), então **não há dois comandos ao mesmo tempo no adaptador** [CÓDIGO], mas não existe um teto de pedidos por segundo nem prioridade, e laços que recebem `null` (ocupado) tentam de novo em 100 ms a 2 s. O desempenho roda "o mais rápido que o scanner deixar".
- **Impacto:** com hardware íntegro, a carga no CAN é baixa (seção 7). O risco é um adaptador ruim ou uma central lenta, em que pedidos colados uns nos outros causam respostas cortadas, `BUFFER FULL` e reinícios.
- **Correção:** `AdaptivePollingScheduler` (seção 6) com teto inicial conservador (por exemplo 5 pedidos/s no CAN, 2/s na linha K), intervalo mínimo entre pedidos de 50 ms, redução automática quando o tempo de resposta passa de 200 ms ou aparecem erros, e prioridade (segurança > tela visível > segundo plano).
- **Testes:** contagem de pedidos por segundo no gravador com todos os laços ligados.

### V-09 · Busca automática de protocolo a cada conexão (`ATSP0` depois de `ATZ`) · Média

- **Arquivo:** `elm327/protocol.ts:542-584` (`initialize`), `ObdSession.connect:147-151` (0100 com 10 s de busca).
- **Problema:** depois de `ATZ` com `ATSP0`, o adaptador percorre os protocolos até achar um. Num carro CAN 11/500 como o Cerato, isso inclui inicializações na linha K (ISO 9141 e KWP, protocolos 3 a 5) antes do CAN [HIP, pela ordem de busca do ELM327]. Num clone, a busca pode incluir CAN em taxa errada; o datasheet avisa que transmitir com a taxa errada "perturba o fluxo de dados" da rede [DOC: datasheet ELM327, seção de monitoramento silencioso].
- **Correção:** guardar o protocolo descoberto por veículo (`ATSP6` para o Cerato, ou `ATSPA6`: tenta o 6 primeiro, busca só se falhar) e ir direto a ele nas próximas conexões. Fazer a busca completa só na primeira conexão, com motor desligado e ignição ligada.
- **Testes:** gravação comparando o tráfego da primeira e da segunda conexão.

### V-10 · Pedidos para o endereço funcional 7DF acordam várias centrais · Baixa/Média

- **Arquivos:** nenhum `ATSH` no modo normal: as leituras vão para 7DF (todas as centrais de emissões).
- **Problema:** no Cerato automático, motor e câmbio (7E8 e 7E9) respondem cada pedido. Isso é o comportamento padrão de qualquer scanner [DOC: ISO 15765-4], mas dobra o trabalho das centrais e o tráfego.
- **Correção:** depois de descobrir a central do motor, usar endereço físico (`ATSH7E0` + `ATCRA7E8`) para a telemetria contínua. Isso exige ADR e entra na política de "configuração do adaptador".
- **Testes:** gravação conferindo uma resposta por pedido.

### V-11 · Monitoramento em segundo plano lê com o carro andando e segura o processador até 6 h · Média

- **Arquivos:** `monitor.ts:18-23` (4 s entre rodadas, para só após 90 s sem dado válido), `MonitorService.kt` (`MAX_SESSION_MS = 6 h`, `PARTIAL_WAKE_LOCK`, `START_NOT_STICKY`).
- **Pontos bons:** começa só por toque, para se a pessoa fechar o app, não reinicia sozinho.
- **Problemas:** (a) "90 s sem leitura válida" é o único sinal de carro desligado; um `ATRV` válido não conta, mas um `0142` em cache poderia; (b) em 90 s, a 4 s por rodada, são cerca de 22 rodadas (~66 pedidos) com o carro desligado; (c) quando para por `NO_DATA`, **não desconecta o Bluetooth** (V-01); (d) com o carro andando, uma falha do adaptador causada pelo tráfego aconteceria sem ninguém olhando a tela.
- **Correção:** usar o `VehicleStateDetector`; ao detectar desligado → encerrar e desconectar em até 15 s; mostrar o motivo na notificação final.

### V-12 · Reconexão automática e "checagem rápida" sem a pessoa pedir · Média

- **Arquivo:** `autoConnect.ts:24` (`DEFAULT_AUTO_SETTINGS = { enabled: true, quickCheck: true }`), `:247-273`.
- **Problema:** ligado por padrão. Ao abrir o app, conecta e roda a verificação completa (14 pedidos + DTCs) sem toque. Os intervalos (20 s, 60 s, 180 s, depois desiste) são razoáveis. O risco é conectar num carro em movimento: a verificação roda mesmo com o carro andando, porque `runDiagnostic` não para por velocidade.
- **Correção:** padrão desligado até homologação; checagem rápida só com velocidade = 0 confirmada.

### V-13 · Bluetooth clássico cai para conexão sem criptografia; PIN fixo · Média (cibersegurança)

- **Arquivo:** `ClassicSerialModule.kt:109-111` (`createInsecureRfcommSocketToServiceRecord` como segunda tentativa).
- **Problema:** clones costumam ter PIN fixo (1234/0000) e aceitam qualquer celular por perto. Existe CVE para o ELM327 clone com PIN fixo: permite "enviar comandos arbitrários ao barramento OBD-II" [DOC: CVE-2019-12797]. O app não pode corrigir o adaptador: qualquer pessoa ao alcance do Bluetooth, com o carro estacionado, pode parear e mandar `04`, `ATMA` ou qualquer outra coisa com outro app.
- **Correção no app:** avisar que o adaptador fica aberto a terceiros enquanto estiver no carro; recomendar retirar. **Correção real:** hardware com pareamento por botão físico ou PIN único por unidade e BLE com Secure Connections (seção 10).

### V-14 · Integridade dos dados: faixas e frescor · Baixa/Média

- **Arquivos:** `decoder/obd.ts:25-120`. As fórmulas conferem com o SAE J1979 (rotação `(256A+B)/4`, temperatura `A-40`, tensão `(256A+B)/1000`, MAF `/100`, ajustes `(A-128)·100/128`, avanço `A/2-64`) [CÓDIGO]. A ordem dos bytes está correta (big-endian). Com várias centrais, `preferEngine` escolhe a do motor.
- **Problemas:** (a) não há checagem de faixa plausível: uma resposta corrompida que passe no formato (por exemplo `41 05 00` = −40 °C com motor quente) é mostrada como medida; (b) a tabela de PIDs suportados é a **união** de todas as centrais (`decodeSupportedPids`), então um PID que só o câmbio tem é lido do câmbio sem dizer isso; (c) o consumo usa estimativas (VE 0,85, densidade fixa), o que já está na ADR 0016, mas precisa aparecer na tela como "estimado".
- **Correção:** `DataIntegrityValidator` com faixas por PID e taxa máxima de variação (por exemplo, temperatura do líquido não muda 30 °C em 1 s); marcar `kind: 'ESTIMATED'` nas contas; guardar o `ecu` de cada leitura e mostrar quando não for 7E8.

### V-15 · Buffer de recepção sem limite · Baixa

- **Arquivo:** `elm327/framer.ts:445-457`. Se o adaptador mandar bytes sem nunca enviar `>`, o `buffer` cresce sem teto até o timeout e o dreno. É improvável, mas um clone travado ou `ATMA` acidental poderiam encher a memória.
- **Correção:** teto de 4 KB por resposta; passou disso → `LOST_SYNC`.

### V-16 · `LV RESET` e reinício do adaptador não reinicializam a sessão · Média

- **Arquivo:** `response.ts:418`, sem tratamento nos chamadores.
- **Problema:** se o adaptador reinicia (tensão baixa na partida é comum), volta com eco ligado, sem cabeçalhos e com o protocolo padrão. O cabeçalho de módulo de uma varredura em curso também volta ao padrão, o que é bom, mas a sessão continua "READY" com um perfil errado.
- **Correção:** `LV RESET`, `ELM327 v...` inesperado ou `?` a um comando que já funcionou → sessão em `ERROR` e reconexão com ATZ.

---

## 4. Segurança dos comandos OBD2

### 4.1 Classificação de todos os comandos que o código pode enviar

| Comando | Classe | Onde | Observação |
|---|---|---|---|
| `ATZ` | Configuração interna do adaptador | conexão | reinicia o chip; não vai ao carro |
| `ATI`, `ATE0`, `ATL0`, `ATS0`, `ATH0`, `ATH1`, `ATDP` | Configuração interna | conexão | não vai ao carro |
| `ATSP0` | Configuração interna, **gera tráfego indireto** | conexão, restauração | provoca busca de protocolo no próximo pedido (V-09) |
| `ATRV` | Configuração interna (medição) | conexão, bateria | lê a tensão no pino do próprio adaptador; **não gera tráfego no barramento** [DOC: datasheet] |
| `0100`, `0120`, `0140` | Leitura convencional | conexão | mapa de PIDs |
| `0101`, `0104`, `0105`, `0106`, `0107`, `010B`, `010C`, `010D`, `010E`, `010F`, `0110`, `0111`, `0121`, `012F`, `0131`, `0133`, `0142`, `014E` | Leitura convencional (SAE J1979 serviço 01) | verificação, ao vivo, viagem, monitoramento | lista fechada |
| `03`, `07`, `0A` | Leitura convencional (DTCs) | verificação | |
| `020000`, `020200`, `0204..021100` (quadro 00) | Leitura convencional (serviço 02) | foto da falha | |
| `0600..06E0`, MIDs fechados | Leitura convencional (serviço 06) | testes da central | só parado |
| `04` | **Alteração de estado do veículo** | apagar códigos do motor | apaga DTCs, foto da falha, prontidão e, em algumas centrais, adaptações |
| `ATSH7D1/7D2/7E1`, `ATCRA7D9/7DA/7E9`, `ATSH7DF`, `ATCRA` | Configuração interna que **muda o destino** | varredura de módulos | endereço físico |
| `1902FF` (UDS ReadDTCInformation) | Diagnóstico avançado (leitura) | varredura | ISO 14229 |
| `1800FF00`, `1802FF00` (KWP ReadDTCByStatus) | Diagnóstico avançado (leitura) | varredura | ISO 14230 |
| `ATSP5`, `ATFI`, `ATSH8158F1`, `ATSH8128F1` | Configuração + **inicialização de linha K com endereço não validado** | linha K | **Comando não validado** para o Cerato |
| `14FFFFFF` (UDS ClearDiagnosticInformation), `14FF00` (KWP) | **Alteração de estado / escrita em memória de módulo** (airbag, ABS, câmbio) | só núcleo | **Potencialmente perigoso** (airbag) |

**O que NÃO existe no código** [CÓDIGO]: `10` (troca de sessão de diagnóstico), `11` (ECU reset), `27` (acesso de segurança), `2E`/`3B` (escrita de dados), `2F`/`30` (controle de atuadores), `31` (rotinas), `34-37` (programação), `3E` (tester present), `85`/`28` (controle de DTC e comunicação), modo 08, modo 09, `ATMA`, `ATPP`, `ATWM`, `ATCF`, `ATCM`, `ATBRD`. **Não existe como mandar comando arbitrário, malformado ou simultâneo pelo app**, nem como trocar a sessão, reiniciar uma central ou acionar atuador.

### 4.2 Respostas às possibilidades pedidas

| Possibilidade | Resposta |
|---|---|
| Comandos arbitrários | Não pelo app (tipo de marca + fila). Sim por erro de programação (V-04) ou por outro celular, pelo PIN fixo do adaptador (V-13). |
| Comandos malformados | Não: os textos são constantes. |
| Vários comandos ao mesmo tempo | Não: fila serial + `busy`. |
| Alterar configuração de módulos | Não existe serviço de escrita (2E/3B). |
| Reiniciar uma central | Não existe `11`. **Ressalva:** apagar DTCs (04/14) reinicia monitores e, em algumas centrais, adaptações; não é um "reset", mas muda o estado. |
| Testar atuadores | Não existe `2F`/`30`/`31`. |
| Apagar informação indevidamente | Possível: 04 com conferência fraca (V-05); 14 no airbag (V-07, sem tela hoje). |
| Mudar sessão de diagnóstico | Não existe `10`. |
| Mensagem para endereço errado | Possível na linha K (endereços não confirmados, V-06). No CAN, os endereços 7D1/7D2/7E1 são os usados pela Hyundai/Kia nas ferramentas de mercado, mas não foram confirmados por documento oficial. |
| Resposta da IA virar comando | **Não** [CÓDIGO]: a IA devolve só texto validado; nenhum campo é interpretado como comando ou rota de ação. |

### 4.3 Arquitetura de whitelist estrita proposta

Três políticas separadas, cada uma com o próprio portão:

1. **`READ_STANDARD`** (padrão, sempre disponível): serviços 01, 02 (quadro 00), 03, 06 (lista fechada, parado), 07, 0A, e `AT` de configuração sem destino. Teto de taxa, disjuntor ligado.
2. **`READ_ADVANCED`** (bloqueado por padrão; liberado por modelo de carro homologado): troca de cabeçalho, UDS 19, KWP 18, linha K. Só com o carro parado e o motor desligado, e sempre com restauração.
3. **`SERVICE_WRITE`** (bloqueado por padrão; liberado só por flag de build interno e por veículo homologado): 04, 14. Conferência reforçada (V-05), confirmação da pessoa, registro no log de segurança e nunca durante pré-compra.

Regras gerais: o comando é validado **duas vezes** (TypeScript e nativo); cada política tem um token de capacidade não exportado; nada vindo da IA, da rede, de notificação ou de deep link pode criar um comando; ação de serviço exige um toque da pessoa na tela de confirmação, nunca um evento.

---

## 5. Controle de tráfego e proteção da rede CAN

### 5.1 Tráfego atual medido no código

| Laço | Intervalo | Pedidos por rodada | Taxa aproximada | Para sozinho? |
|---|---|---|---|---|
| Ao vivo | 100 ms entre rodadas | 2 a 3 (+ velocidade conferida) | limitada pelo adaptador: ~2,5 pedidos/s com o clone (~400 ms/pedido, gravação de 16/12); até ~10/s num adaptador rápido | sim, sem velocidade ou com conexão perdida |
| Desempenho | 0 ms | 1 (010D) | o máximo do adaptador | sim, 5 min ou 10 rodadas sem velocidade |
| Consumo | 300 ms | até 5 | ~2-5/s | só pela pessoa |
| Diário (gravando) | 300 ms | até 5 | ~2-5/s | motor 0 por 15 s ou 5 min parado |
| Diário (vigiando) | 3 s | até 5 | ~1,7/s | **nunca** (V-01) |
| Monitoramento | 4 s | 2-3 | ~0,7/s | 90 s sem dado |
| Verificação | — | ~14 + 3 DTC | rajada única | sim |

**Carga estimada no barramento:** um quadro CAN 2.0A com 8 bytes a 500 kbit/s ocupa cerca de 0,25 ms (com bit stuffing). A 10 pedidos/s com duas centrais respondendo, são ~30 quadros/s = ~7,5 ms por segundo = **~0,75% da capacidade** [cálculo; a carga normal de um carro costuma estar entre 30% e 60%, HIP]. Conclusão: **a frequência da telemetria, sozinha, dificilmente sobrecarrega o CAN de um carro saudável.** O risco está em (a) hardware que gera erros, (b) tráfego com o carro desligado e (c) centrais que tratam mal pedidos colados. Não há base para declarar uma frequência "segura" universal; por isso a proposta é um teto conservador, ajustado pelo tempo de resposta.

### 5.2 Scheduler centralizado proposto (`AdaptivePollingScheduler`)

Fica **dentro do `obd-core`**, entre as funções de diagnóstico e `Elm327Protocol`, e substitui a combinação `busy` + `scannerLoops`:

- **Fila única com prioridades:** P0 segurança (restaurar cabeçalho, conferir parado), P1 ação da pessoa (verificação, apagar), P2 tela visível (ao vivo), P3 segundo plano (diário, monitoramento).
- **Rate limiting adaptativo:** token bucket por protocolo; começa em 5 pedidos/s (CAN) ou 2/s (linha K); intervalo mínimo de 50 ms entre o `>` e o próximo pedido; reduz pela metade se a mediana de resposta passar de 250 ms ou se houver 1 erro em 20; sobe devagar (+1/s a cada 30 s sem erro) até o teto do perfil do adaptador.
- **Backpressure:** a fila tem limite (por exemplo 8 itens); laço de prioridade baixa recebe "ocupado" e espera o próximo ciclo, em vez de empilhar.
- **Deduplicação e cache:** um PID lido há menos de X ms (por PID: velocidade 200 ms, temperatura 2 s, combustível 30 s) é servido do cache para qualquer laço; vários laços pedindo a mesma coisa viram um pedido.
- **Circuit breaker:** V-03.
- **Backoff exponencial com teto:** timeouts seguidos → 1 s, 2 s, 4 s, no máximo 3 vezes, depois encerra a sessão.
- **Sem repetir comandos de serviço:** 04/14 nunca são repetidos automaticamente depois de timeout (já é assim hoje: `NO_REPLY`).
- **Cancelamento:** tokens já existem; o scheduler descarta os pedidos pendentes de um laço cancelado.
- **Encerramento automático:** carro desligado (seção 6), disjuntor aberto, app em segundo plano sem monitoramento → fecha o Bluetooth.

---

## 6. Arquitetura proposta: CarCheck Safety Engine

O núcleo atual já é uma boa base. A proposta **evita criar 14 classes**: são 6 componentes, adaptados ao código existente.

| Componente proposto | Junta os nomes sugeridos | Onde fica | Base atual |
|---|---|---|---|
| `CommandGateway` | ObdCommandGateway, CommandSafetyValidator | `obd-core/src/safety/gateway.ts` | `CommandPolicy` + `CommandQueue` |
| `Scheduler` | AdaptivePollingScheduler, CommunicationHealthMonitor, SafetyCircuitBreaker | `obd-core/src/safety/scheduler.ts` | `busy`, `scannerLoops` |
| `SessionStateMachine` | ConnectionLifecycleManager, EmergencySessionStop | `obd-core/src/session/` | `ConnectionState` de `ObdSession` |
| `VehicleStateDetector` | VehicleStateDetector, BatteryProtectionManager (parte de software) | `obd-core/src/safety/vehicleState.ts` | nenhuma |
| `AdapterCapabilities` | HardwareCapabilityManager, ProtocolCompatibilityManager, HardwareCompatibilityRegistry | `obd-core/src/adapter/` + registro no app | `AdapterProfile` |
| `SafetyLog` + `DataIntegrityValidator` | SafetyEventLogger, DataIntegrityValidator | `obd-core/src/safety/` | `ConversationRecorder` |

**Regra de ouro:** telas e serviços do app falam só com `SessionObdService`; ele fala só com `ObdSession`; e `ObdSession` só envia por `CommandGateway → Scheduler → fila`. O transporte e os `mint*` deixam de ser alcançáveis de fora (V-04). Diante de estado desconhecido: **bloqueia** (fail-closed).

### 6.1 Máquina de estados explícita

```
IDLE ─scan─▶ SCANNING ─▶ DEVICE_FOUND ─connect─▶ LINK_CONNECTED ─init─▶ ADAPTER_READY
  ▲                                                                       │ 0100 ok
  │                                                                       ▼
  │◀──────── disconnect (sempre fecha o Bluetooth) ───────────── READY(READ_STANDARD)
  │                                                                │   │      │
  │                                       pessoa + parado + motor off   │      │ erro de barramento,
  │                                                                ▼   │      │ LV RESET, 3/10 erros
  │                                          ADVANCED / SERVICE (escopo │      ▼
  │                                          temporário, volta sempre)  │  SAFETY_STOP (não envia nada;
  │                                                                     │   orienta a desconectar)
  │                                          carro desligado detectado  ▼
  └──────────────────────────────────── VEHICLE_OFF → encerra laços → (ATLP se validado) → fecha link
```

Transições proibidas: `SAFETY_STOP → READY` sem nova conexão; `SERVICE` com o carro em estado `UNKNOWN`; `READY` com perfil do adaptador marcado como "Bloqueado".

### 6.2 Detecção do estado do veículo (múltiplos sinais e confiança)

| Sinal | Custo no barramento | O que indica |
|---|---|---|
| `ATRV` (tensão no pino 16) | **nenhum** | > 13,2 V: alternador carregando (motor ligado, alta confiança). 12,0–12,9 V: motor parado. Queda brusca: partida. |
| Resposta a qualquer pedido OBD | gera tráfego | central acordada (ignição ligada) |
| `NO DATA`/`UNABLE TO CONNECT` repetidos | gera tráfego | central dormindo ou ignição desligada |
| Rotação (010C) | gera tráfego | motor girando; 0 **não** prova desligado (Start-Stop, híbrido) |
| Velocidade (010D) | gera tráfego | movimento |
| Silêncio do Bluetooth | nenhum | adaptador sem energia ou longe |

Estados: `ENGINE_RUNNING`, `IGNITION_ON_ENGINE_OFF`, `VEHICLE_OFF`, `UNKNOWN`, cada um com confiança `HIGH`/`MEDIUM`/`LOW`. Exemplo de regra: `VEHICLE_OFF/HIGH` = 3 pedidos seguidos sem resposta **e** `ATRV` < 12,9 V e estável por 20 s. `UNKNOWN` sempre bloqueia apagar e varredura. Para Start-Stop e híbridos (pelo catálogo), rotação 0 nunca reduz a confiança de "ligado".

**Importante:** depois que o carro foi detectado como desligado, o app **não deve continuar lendo `ATRV` periodicamente pelo Bluetooth** só para vigiar a bateria: o `ATRV` não acorda o barramento, mas mantém o Bluetooth e o processador do adaptador ativos (consumo do próprio adaptador). A vigilância da bateria com o carro desligado é função de um hardware próprio com modo de repouso medido, não deste conjunto.

---

## 7. Estratégia de proteção da bateria (Battery Protection Manager)

### 7.1 As cinco fontes de consumo, separadas

| Fonte | Quem controla | Estado no conjunto atual |
|---|---|---|
| 1. Consumo do próprio adaptador | **Só o hardware** | Desconhecido. Adaptadores de marca declaram 51-68 mA ativo e 2-3 mA dormindo [DOC]. Clones: sem especificação; há relatos de consumo e quedas de conexão [RELATO: fórum FORScan]. |
| 2. Módulos do carro que não dormem por causa do tráfego | **Software (parcial) + hardware** | Risco real hoje (V-01). Documentado pela GM como sintoma de aparelhos no conector [DOC]. |
| 3. Consultas periódicas do app | **Software** | Sem regra de parada no diário (V-01). Corrigível. |
| 4. Reconexões Bluetooth | **Software** | Só com o app aberto e com limite (20/60/180 s). Aceitável; o link aberto sem uso é que pesa (V-01). |
| 5. Firmware transmitindo sozinho | **Só o hardware** | Não verificável por software. Um estudo encontrou 4 de 5 dongles transmitindo Bluetooth sem parar, inclusive com a ignição desligada [DOC: Cheah et al. 2017]. |

### 7.2 Modos de economia: o que existe de verdade

- **ELM327 genuíno:** `AT LP` desliga "tudo menos os serviços essenciais" do chip; consumo médio 12 mA normal e 0,15 mA em LP; acorda com um caractere na serial ou com o pino IgnMon [DOC: datasheet]. O chip **não desliga o resto da placa**: o fabricante do adaptador precisa usar o pino PwrCtrl para cortar Bluetooth, regulador e transceptor [DOC: datasheet; STN1110 descreve o mesmo papel do PWR_CTRL].
- **STN11xx (OBDLink):** consumo de 30 µA típico do chip em repouso, sem contar as cargas [DOC: datasheet STN1110]; o produto OBDLink MX+ declara < 2 mA em BatterySaver [DOC].
- **Clone "v2.1":** o "v2.1" é um número que não corresponde ao firmware do ELM327 genuíno [DOC: Wikipédia, CNX]. Há relatos de clones que respondem `OK` a comandos que não implementam [RELATO]. **Uma resposta `OK` ao `AT LP` não prova nada.** Só um amperímetro prova.
- **Auto Sleep / Auto Wake / detecção de ignição:** dependem de firmware com monitoramento de tensão (por exemplo, dormir abaixo de 13,0 V por N minutos e acordar com subida de tensão). O ELM327 v1.x/clone não tem isso documentado.

### 7.3 Regras do Battery Protection Manager

1. Ao detectar `VEHICLE_OFF` (alta confiança): para todos os laços em até 15 s, envia `ATLP` **só se** o modelo do adaptador estiver no registro com "LP validado em bancada", e fecha o Bluetooth.
2. Sessão sem tela ativa e sem monitoramento por 2 min → encerra.
3. Monitoramento em segundo plano: encerra no máximo 30 s depois de `VEHICLE_OFF`, além do teto de 6 h que já existe.
4. Nunca reconecta sozinho em segundo plano (hoje já não reconecta).
5. Nunca usa só rotação = 0 para decidir.
6. Mostra o status "Modo econômico: não comprovado para este adaptador" e a recomendação "retire o adaptador quando estacionar por mais de X horas", em linguagem calma.
7. Não promete "não descarrega a bateria". O texto permitido é: "O CarCheck para de conversar com o carro quando percebe que ele foi desligado. O consumo do próprio adaptador depende do aparelho."

---

## 8. Especificação de validação de adaptadores (Hardware Capability Test)

### 8.1 O que o teste faz (somente com comandos inofensivos)

Roda **no simulador e em bancada** com a lista completa. **No carro real**, roda só a parte "observação passiva" abaixo, com motor desligado e ignição ligada, sem varreduras.

| Item | Como | Classe de evidência |
|---|---|---|
| Fabricante e versão declarados | `ATI`, `AT@1` (descrição), `STI`/`STDI` se for STN | **Declarado** (não confiar) |
| Comandos suportados | `ATS0`, `ATH1`, `ATAT1`, `ATST`, `ATCRA`, `ATCAF`, `ATLP`, `ATRV`, `ATDP`, `ATDPN`: resposta `OK` vs `?` | **Observado** (OK ≠ implementado) |
| Implementação real de comandos | conferir efeito: `ATS0` tira espaços? `ATH1` mostra cabeçalho? `ATCRA` filtra de fato (no simulador com duas centrais)? | **Observado** |
| Protocolos | só o descoberto no carro; o resto em simulador | **Observado/Bancada** |
| Estabilidade | 500 pedidos 010C/010D no simulador e 200 no carro parado: latência (mediana, p95), timeouts, respostas cortadas, `BUFFER FULL` | **Observado** |
| Taxa de erro | erros por 100 pedidos, `LV RESET` em partida | **Observado** |
| Respostas inconsistentes | mesma pergunta 20 vezes com o motor desligado: o valor deve ser idêntico | **Observado** |
| Gerenciamento de energia | corrente em repouso, com Bluetooth conectado, desconectado e após `ATLP`, por 1 h | **Validado em bancada** (amperímetro, não software) |
| Comportamento após desconexão | consumo e tráfego CAN 5 min depois de fechar o Bluetooth | **Bancada** (analisador CAN) |
| Comportamento após perda de comunicação | puxar o conector com o Bluetooth ligado; ver se o adaptador transmite sozinho ao reconectar | **Bancada** |
| Transmissão espontânea | analisador CAN com o celular desligado: o adaptador nunca pode transmitir sem pedido | **Bancada** |
| Qualidade elétrica, transceptor, proteção | abrir, identificar chips, medir | **Não verificável por software** |

### 8.2 Classificação de compatibilidade

| Classe | Critérios objetivos (todos) | O que o app libera |
|---|---|---|
| **Validado** | modelo e lote identificados; chip conhecido; passou na bancada (repouso ≤ limite definido na seção 10, nenhuma transmissão espontânea, nenhum erro CAN em 1.000 pedidos, `ATCRA` e `ATH1` com efeito real); ≥ 3 unidades do mesmo lote testadas; ≥ 1 carro de cada protocolo suportado | todas as funções homologadas, inclusive monitoramento em segundo plano |
| **Compatibilidade limitada** | passou nos testes de software e no carro parado; bancada incompleta ou repouso acima do limite | leitura padrão com a pessoa presente; sem segundo plano; aviso para retirar ao estacionar |
| **Não validado** (padrão de qualquer adaptador novo, inclusive o atual) | conectou e respondeu 0100 | leitura padrão com teto de taxa reduzido; sem varredura, sem apagar, sem segundo plano; aviso visível |
| **Incompatível** | falta comando essencial (`ATH1`, `ATE0`, `ATS0` sem efeito) ou a busca de protocolo falha | conexão recusada com explicação |
| **Bloqueado por risco** | qualquer `CAN ERROR`/`LV RESET` repetido, transmissão espontânea vista em bancada, aquecimento, relato confirmado | conexão recusada; orientação para retirar |

"Conectou e leu a rotação" nunca passa de **Não validado**. A identificação é pelo nome Bluetooth + `ATI` + `AT@1` + o comportamento observado, nunca só pelo texto do `ATI`, que clones copiam.

---

## 9. Plano completo de testes

**Fase 1, software (cloud e PC):** testes unitários do gateway (todo texto fora das políticas é recusado; `mint*` não importável); propriedade "nenhuma escrita depois de `SAFETY_STOP`"; disjuntor com cada erro do ELM; timeout e dreno (já existem: manter); desconexão no meio de 04/14; concorrência (todos os laços ligados, conferindo 1 comando por vez e o teto de pedidos por segundo); fila com backpressure; cancelamento; segundo plano (headless task termina quando o carro desliga); detector de estado do veículo com Start-Stop/híbrido simulados; teste de arquitetura de imports.

**Fase 2, simulador (`obd-sim`):** cenários novos: "carro desligou" (só NO DATA), "barramento com erro" (CAN ERROR intermitente), "LV RESET na partida", "clone que responde OK a ATLP e ATCRA sem efeito", "duas centrais respondendo, uma corrompida", "resposta cortada", "linha K sem resposta", "velocidade não suportada", "híbrido em READY (rotação 0, tensão 14 V)". Critério: o app entra no estado seguro esperado em 100% dos cenários.

**Fase 3, bancada eletrônica (com profissional qualificado):** fonte de 12-14,4 V com limitação de corrente; amperímetro de resolução ≤ 0,1 mA no pino 16; conector OBD fêmea de bancada; analisador CAN (por exemplo, um adaptador USB-CAN em modo só escuta) e terminação de 120 Ω nas duas pontas; central de teste ou simulador de ECU. Medir: corrente ativa, com Bluetooth conectado sem pedidos, desconectado, após `ATLP`, após 1 h e 24 h; temperatura (termopar) em 1 h de polling contínuo; tráfego CAN do adaptador sozinho (deve ser zero); comportamento com tensão de 6-16 V e na queda de partida; teste de tensão invertida e curto **só em amostras descartáveis**, por eletrônico, nunca no carro.

**Fase 4, veículo real (só depois das fases 1-3):** carro parado, freio de mão, P, local ventilado; começar com ignição ligada e motor desligado; adaptador classificado pelo menos como "Compatibilidade limitada"; sessões curtas e supervisionadas; ler os DTCs do carro **antes e depois** com uma ferramenta de referência (para provar que o app não gerou códigos U); medir corrente de repouso do carro com o adaptador **retirado** e **conectado e desconectado do celular** (alicate amperímetro no cabo negativo, esperando o carro dormir, em geral 20-60 min). Nada de escrita, atuador, injeção de falha ou varredura agressiva. Testes em movimento só depois de avaliação específica, com outra pessoa dirigindo. Nunca em carro de cliente.

---

## 10. Requisitos mínimos para o futuro hardware CarCheck

### 10.1 Especificação para fornecedores

| Área | Requisito |
|---|---|
| Transceptor CAN | grau automotivo (AEC-Q100), conforme ISO 11898-2, com proteção de barramento ±40 V ou mais, timeout de transmissão dominante (TXD dominant timeout) e modo só escuta. Exemplos de categoria: TJA1051/TCAN1042 ou equivalente (o fornecedor indica e prova). |
| Proteção do barramento | diodo TVS para CAN e linha K; nenhum terminador de 120 Ω no adaptador; capacitância baixa por linha (o fornecedor declara pF). |
| Alimentação | proteção contra inversão de polaridade; fusível rearmável ou limitador de corrente; TVS para transientes (pulsos da ISO 7637-2) e para queda de carga (load dump, ISO 16750-2); faixa de operação 9-16 V e sobrevivência a 24 V por 1 min. |
| ESD | ±8 kV contato / ±15 kV ar no conector (IEC 61000-4-2 ou ISO 10605). |
| Temperatura | operação de −20 a +70 °C no mínimo; proteção térmica; ensaio de 4 h de polling contínuo a 60 °C ambiente. |
| Watchdog | watchdog de hardware; se o firmware travar, o transceptor vai para modo silencioso **antes** de reiniciar. |
| Transmissão indevida | o firmware nunca transmite no barramento sem pedido do app; transmissão dominante contínua é cortada pelo transceptor. |
| Energia | repouso (Bluetooth desligado ou em anúncio lento) **≤ 1 mA** como meta e ≤ 3 mA como limite aceitável, medido por nós; dormir automático abaixo de 13,0 V após X min sem pedidos; acordar por subida de tensão ou por conexão. O limite final sai das medições de repouso do carro (seção 11). |
| Repouso verificável | um comando que devolve o estado de energia real e a tensão; a corrente de repouso medida em bancada por amostra de lote. |
| Firmware | atualizável e assinado (o adaptador recusa firmware sem assinatura); rollback protegido; versão consultável. |
| Bluetooth | BLE 5.x com LE Secure Connections; pareamento por botão físico ou código único por unidade; sem PIN fixo; homologado pela Anatel. |
| Documentação | esquema, lista de componentes, datasheet do firmware com todos os comandos, relatório de ensaios. |
| Rastreabilidade | número de série por unidade, lote de componentes, data de fabricação. |

### 10.2 Normas: o que se aplica

| Norma | Aplicabilidade ao CarCheck |
|---|---|
| **Homologação Anatel** | **Obrigatória** para vender no Brasil um produto com rádio Bluetooth [DOC: gov.br]. Um adaptador importado sem selo não pode ser comercializado. |
| ISO 15765-4 / ISO 15765-2 | **Obrigatória na prática** (protocolo do OBD sobre CAN e do ISO-TP); o adaptador e o app precisam seguir. |
| SAE J1979 / ISO 15031-5 | **Obrigatória na prática** (serviços e PIDs do OBD). |
| SAE J1962 / ISO 15031-3 | **Requisito de engenharia** (conector e pinagem; o plugue precisa respeitar dimensões e não forçar o conector do carro). |
| ISO 11898-1/-2 | **Requisito de engenharia** (camada física CAN; escolha do transceptor). |
| ISO 14229 (UDS) / ISO 14230 (KWP) | **Aplicável só às funções avançadas** (leitura/apagar de módulos). |
| ISO 7637-2 e ISO 16750-2 | **Recomendação forte de engenharia**: não são obrigatórias para acessório de pós-venda no Brasil, mas são a referência para sobreviver ao ambiente elétrico do carro. |
| CISPR 25 | **Recomendação**: emissões de rádio dentro do veículo; importante para não interferir em rádio e sensores. |
| UNECE R10 (EMC) | **Exigência para componentes eletrônicos aprovados para veículos** em países que adotam o regulamento; para um acessório de pós-venda vendido no varejo brasileiro, é recomendação comercial (montadoras e frotistas podem exigir). |
| ISO 26262 | **Não se aplica diretamente** (é para sistemas E/E de série do veículo). Usar como referência de método (FMEA, análise de perigos), sem reivindicar conformidade. |
| ISO/SAE 21434 | **Recomendação**: cibersegurança; útil para vender a frotas e montadoras; o regulamento UNECE R155 se aplica à montadora, não ao acessório. |

---

## 11. Estimativa de consumo elétrico

### 11.1 Modelo

Reserva útil antes de falhar a partida, em Ah:

`R = C × SoH × f_temp × (SoC_inicial − SoC_mínimo_para_partir)`

Dias até a falha: `R × 1000 / (I_carro + I_extra) / 24`.

- `C`: capacidade nominal (C20). Não é a reserva útil: abaixo de ~50-60% de carga, uma bateria de chumbo-ácido comum pode não ter corrente para dar partida, sobretudo no frio [HIP de engenharia, a confirmar com o fabricante da bateria].
- `SoH` (saúde), `f_temp` (perda de capacidade no frio) e os níveis de carga são premissas declaradas em cada cenário, não medições.
- `I_carro`: consumo original do carro dormindo (premissa de 20-50 mA; precisa ser medido no Cerato).
- O modelo ignora autodescarga (~0,1%/dia, pequena) e trata a corrente como constante. Uma rede CAN que não dorme não é "+X mA fixo": pode ser de dezenas de mA a mais de 1 A [HIP]; a linha de 200 mA ilustra esse caso.

### 11.2 Tabelas

### Tabela A — carga retirada só pelo consumo extra (Ah)

| Extra | 8 h | 24 h | 3 d | 7 d | 15 d | 30 d |
|---|---|---|---|---|---|---|
| 0,5 mA | 0,004 | 0,012 | 0,036 | 0,084 | 0,180 | 0,360 |
| 1 mA | 0,008 | 0,024 | 0,072 | 0,168 | 0,360 | 0,720 |
| 2 mA | 0,016 | 0,048 | 0,144 | 0,336 | 0,720 | 1,440 |
| 5 mA | 0,040 | 0,120 | 0,360 | 0,840 | 1,800 | 3,600 |
| 10 mA | 0,080 | 0,240 | 0,720 | 1,680 | 3,600 | 7,200 |
| 20 mA | 0,160 | 0,480 | 1,440 | 3,360 | 7,200 | 14,400 |
| 30 mA | 0,240 | 0,720 | 2,160 | 5,040 | 10,800 | 21,600 |
| 50 mA | 0,400 | 1,200 | 3,600 | 8,400 | 18,000 | 36,000 |
| 100 mA | 0,800 | 2,400 | 7,200 | 16,800 | 36,000 | 72,000 |
| 200 mA | 1,600 | 4,800 | 14,400 | 33,600 | 72,000 | 144,000 |

### Dias até provável falha de partida — cenário favorável (SoH 90%, fator temperatura 1.0, carga inicial 90%, mínimo para partir 50%, consumo original do carro 20 mA)

| Bateria | Reserva útil (Ah) | Só o carro | +0,5 mA | +1 mA | +2 mA | +5 mA | +10 mA | +20 mA | +30 mA | +50 mA | +100 mA | +200 mA |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 40 Ah | 14,4 | 30,0 | 29,3 | 28,6 | 27,3 | 24,0 | 20,0 | 15,0 | 12,0 | 8,6 | 5,0 | 2,7 |
| 45 Ah | 16,2 | 33,8 | 32,9 | 32,1 | 30,7 | 27,0 | 22,5 | 16,9 | 13,5 | 9,6 | 5,6 | 3,1 |
| 50 Ah | 18,0 | 37,5 | 36,6 | 35,7 | 34,1 | 30,0 | 25,0 | 18,8 | 15,0 | 10,7 | 6,2 | 3,4 |
| 60 Ah | 21,6 | 45,0 | 43,9 | 42,9 | 40,9 | 36,0 | 30,0 | 22,5 | 18,0 | 12,9 | 7,5 | 4,1 |
| 70 Ah | 25,2 | 52,5 | 51,2 | 50,0 | 47,7 | 42,0 | 35,0 | 26,3 | 21,0 | 15,0 | 8,8 | 4,8 |
| 80 Ah | 28,8 | 60,0 | 58,5 | 57,1 | 54,5 | 48,0 | 40,0 | 30,0 | 24,0 | 17,1 | 10,0 | 5,5 |

### Dias até provável falha de partida — cenário típico (SoH 80%, fator temperatura 0.9, carga inicial 80%, mínimo para partir 55%, consumo original do carro 30 mA)

| Bateria | Reserva útil (Ah) | Só o carro | +0,5 mA | +1 mA | +2 mA | +5 mA | +10 mA | +20 mA | +30 mA | +50 mA | +100 mA | +200 mA |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 40 Ah | 7,2 | 10,0 | 9,8 | 9,7 | 9,4 | 8,6 | 7,5 | 6,0 | 5,0 | 3,8 | 2,3 | 1,3 |
| 45 Ah | 8,1 | 11,2 | 11,1 | 10,9 | 10,5 | 9,6 | 8,4 | 6,8 | 5,6 | 4,2 | 2,6 | 1,5 |
| 50 Ah | 9,0 | 12,5 | 12,3 | 12,1 | 11,7 | 10,7 | 9,4 | 7,5 | 6,2 | 4,7 | 2,9 | 1,6 |
| 60 Ah | 10,8 | 15,0 | 14,8 | 14,5 | 14,1 | 12,9 | 11,2 | 9,0 | 7,5 | 5,6 | 3,5 | 2,0 |
| 70 Ah | 12,6 | 17,5 | 17,2 | 16,9 | 16,4 | 15,0 | 13,1 | 10,5 | 8,8 | 6,6 | 4,0 | 2,3 |
| 80 Ah | 14,4 | 20,0 | 19,7 | 19,4 | 18,8 | 17,1 | 15,0 | 12,0 | 10,0 | 7,5 | 4,6 | 2,6 |

### Dias até provável falha de partida — cenário adverso (SoH 65%, fator temperatura 0.75, carga inicial 70%, mínimo para partir 60%, consumo original do carro 50 mA)

| Bateria | Reserva útil (Ah) | Só o carro | +0,5 mA | +1 mA | +2 mA | +5 mA | +10 mA | +20 mA | +30 mA | +50 mA | +100 mA | +200 mA |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 40 Ah | 1,9 | 1,6 | 1,6 | 1,6 | 1,6 | 1,5 | 1,4 | 1,2 | 1,0 | 0,8 | 0,5 | 0,3 |
| 45 Ah | 2,2 | 1,8 | 1,8 | 1,8 | 1,8 | 1,7 | 1,5 | 1,3 | 1,1 | 0,9 | 0,6 | 0,4 |
| 50 Ah | 2,4 | 2,0 | 2,0 | 2,0 | 2,0 | 1,8 | 1,7 | 1,5 | 1,3 | 1,0 | 0,7 | 0,4 |
| 60 Ah | 2,9 | 2,4 | 2,4 | 2,4 | 2,3 | 2,2 | 2,0 | 1,7 | 1,5 | 1,2 | 0,8 | 0,5 |
| 70 Ah | 3,4 | 2,8 | 2,8 | 2,8 | 2,7 | 2,6 | 2,4 | 2,0 | 1,8 | 1,4 | 0,9 | 0,6 |
| 80 Ah | 3,9 | 3,2 | 3,2 | 3,2 | 3,1 | 3,0 | 2,7 | 2,3 | 2,0 | 1,6 | 1,1 | 0,6 |

A matriz completa (3 cenários × 6 baterias × 10 consumos × 6 horizontes, com Ah retirados, % da reserva usada e dias até a falha) está no arquivo `consumo-bateria-matriz.csv`.

### 11.3 Como ler

- No cenário típico, uma bateria de 50 Ah dura ~12 dias só com o carro; **um adaptador de 50 mA (consumo ativo de um adaptador de marca) reduz isso para ~5 dias**; um clone sem repouso, entre 30 e 100 mA, fica entre ~3 e ~6 dias.
- Um adaptador com repouso de 1-2 mA real tira menos de 5% da autonomia. **É por isso que o repouso verificado é o requisito que separa "pode ficar ligado" de "não pode".**
- Se o tráfego mantiver a rede acordada (V-01), a falha de partida pode vir em 1-2 dias mesmo numa bateria boa.
- Com bateria fraca ou frio (cenário adverso), qualquer consumo extra é relevante: a reserva já é de 2-4 Ah.

---

## 12. Matriz FMEA

Severidade (S): Crítica / Alta / Média / Baixa. Probabilidade (P): qualitativa, com a evidência. Detecção (D): quanto o sistema consegue perceber (Boa / Parcial / Nenhuma).

| # | Modo de falha | Causa | Efeito no veículo | Efeito no usuário | S | P (evidência) | D | Prevenção | Mitigação | Risco residual | Dep. HW | Dep. SW | Evidência necessária | Critério de aprovação |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| F1 | Bateria descarrega estacionado | consumo do adaptador | sem partida | carro não liga | Crítica | provável com o clone (sem repouso declarado) | Nenhuma por SW | hardware com repouso ≤ 1-3 mA | aviso para retirar | Alto com o clone | Sim | Não | medição em bancada | repouso medido ≤ limite em 3 amostras |
| F2 | Rede não dorme | polling com carro desligado (V-01) | consumo alto, módulos acordados | sem partida | Crítica | provável no uso atual | Parcial | `VehicleStateDetector` + encerramento | fechar Bluetooth | Baixo após correção | Não | Sim | medição de repouso do carro com o app aberto | corrente do carro igual com e sem app após 60 min |
| F3 | Erro no barramento CAN | transceptor ruim, contato em um fio só, firmware | códigos U, TCM em modo padrão, "potência reduzida" | tranco, carro limitado | Crítica | possível com clones (GM documenta o efeito; causa no nosso clone não medida) | Parcial (só se o adaptador relatar) | hardware validado | disjuntor (V-03), orientar desconectar | Médio | Sim | Parcial | analisador CAN em bancada e no carro | zero error frames atribuíveis ao adaptador em 1.000 pedidos |
| F4 | Transmissão espontânea | firmware do clone | interferência | comportamento estranho | Alta | desconhecida | Nenhuma por SW | hardware com watchdog e firmware conhecido | — | Alto com o clone | Sim | Não | bancada com celular desligado | zero quadros sem pedido em 1 h |
| F5 | Apagar códigos com carro "pronto" | só rotação = 0 (V-05) | perda de prontidão/adaptações num carro ligado | luz apaga sem conserto | Alta | remota no Cerato, possível em híbridos/Start-Stop | Boa após correção | checagem multissinal | bloquear em híbridos | Baixo | Não | Sim | simulador | 100% dos cenários bloqueados |
| F6 | Apagar airbag com defeito intermitente | `14` no SRS (V-07) | airbag pode não disparar sem aviso | risco à vida | Crítica | latente (sem tela) | Nenhuma | não liberar no produto | só leitura | Baixo se bloqueado | Não | Sim | — | função ausente do build comercial |
| F7 | Tráfego na linha K com endereço errado | `ATSH81xxF1` não confirmado (V-06) | possível interferência na linha K | luz ou falha intermitente | Alta | desconhecida | Nenhuma | remover até homologar | parado e motor off | Baixo se removido | Não | Sim | gravação de ferramenta de referência | endereços confirmados por documento ou gravação |
| F8 | Leitura errada mostrada como real | resposta corrompida, clone, PID de outra central | — | decisão errada | Média | possível | Parcial | validador de faixa e taxa | mostrar origem e central | Baixo | Parcial | Sim | simulador com dados corrompidos | 100% dos valores fora de faixa marcados |
| F9 | Dado antigo como atual | rodada sem resposta | — | decisão errada | Média | baixa (já há STALE) | Boa | manter STALE com hora | — | Baixo | Não | Sim | testes existentes | — |
| F10 | Curto ou sobretensão no adaptador | defeito de fabricação | dano a fusível, conector ou central | carro sem funções | Crítica | remota, sem dados | Nenhuma | hardware com proteções | — | Alto com o clone | Sim | Não | ensaio elétrico | passa ISO 7637-2/16750-2 em laboratório |
| F11 | Superaquecimento | componentes baratos, sol no painel | dano ao conector | risco de queima | Alta | possível, sem dados | Nenhuma | hardware com proteção térmica | retirar no calor | Médio | Sim | Não | ensaio térmico | < limite com 60 °C ambiente |
| F12 | Terceiro conecta no adaptador | PIN fixo (CVE-2019-12797) | comandos arbitrários | apagar códigos, monitorar, ataque | Alta | possível em locais públicos | Nenhuma por SW | hardware com pareamento seguro | retirar ao estacionar | Alto com o clone | Sim | Não | teste de pareamento | sem PIN fixo; pareamento só por botão |
| F13 | Contorno da allowlist por código | `mint*`/transporte alcançáveis (V-04) | escrita fora da política | — | Alta | baixa (exige erro de programação) | Boa após correção | exports + lint + validador nativo | — | Baixo | Não | Sim | teste de arquitetura | lint falha com import proibido |
| F14 | Sessão com perfil errado após reinício | `LV RESET` ignorado (V-16) | leitura sem cabeçalho, ATCRA perdido | dados estranhos | Média | possível na partida | Boa após correção | reconectar | — | Baixo | Não | Sim | simulador | sessão cai para ERROR |
| F15 | Verificação automática com carro andando | quickCheck ligado (V-12) | tráfego durante a condução | distração | Média | possível | Boa | exigir parado | padrão desligado | Baixo | Não | Sim | simulador | não roda com velocidade > 0 |

---

## 13. Matriz de riscos: hardware vs software

| Risco | Prevenir por software | Mitigar parcialmente | Detectar indiretamente | Só alertar | Só hardware |
|---|---|---|---|---|---|
| Curto-circuito físico | | | | ✓ | ✓ |
| Componente defeituoso | | | ✓ (erros, LV RESET) | ✓ | ✓ |
| Transceptor CAN inadequado | | ✓ (disjuntor) | ✓ (só se relatar erro) | | ✓ |
| Falta de isolamento/proteção | | | | ✓ | ✓ |
| Sobretensão | | | ✓ (ATRV alto) | ✓ | ✓ |
| Inversão de polaridade | | | | | ✓ |
| Superaquecimento | | | | ✓ | ✓ |
| Firmware transmitindo sozinho | | | | ✓ | ✓ |
| Consumo residual do adaptador | | | | ✓ | ✓ |
| Rede acordada por tráfego do app | ✓ | | ✓ | | |
| Falha de contato no conector | | ✓ | ✓ (timeouts, erros) | ✓ | ✓ |
| Interferência eletromagnética | | | ✓ (erros) | ✓ | ✓ |
| Defeito de fabricação | | | ✓ | ✓ | ✓ (controle de lote) |
| Comando perigoso do app | ✓ | | | | |
| Dados errados | ✓ (validação) | ✓ | ✓ | | |
| Acesso de terceiros pelo Bluetooth | | | | ✓ | ✓ |

**Software não garante segurança absoluta.** Ele controla o que o app pede e quando para; não controla o que o adaptador faz com a energia nem como ele fala no barramento.

---

## 14. Referências técnicas verificáveis

1. General Motors, boletim 13-08-116-001H, "Aftermarket ALDL or DLC Interface Devices Causing Multiple Issues", set/2022 (via NHTSA): https://static.nhtsa.gov/odi/tsbs/2022/MC-10222776-0001.pdf. Revisão 001K (resumo de terceiros, conferir o PDF): https://dot.report/bulletins/11017244
2. Hyundai, TSB 23-EE-010H, "GDS-M Battery Diagnosis Function", set/2023: código D02 "Current draw from aftermarket electronic component(s) detected": https://static.nhtsa.gov/odi/tsbs/2023/MC-10243340-0001.pdf
3. Kia, TSB ELE399 (BMS, Sportage HEV) e ELE262 (K5, bateria da chave): drenos de bateria de causa interna, úteis para lembrar que nem todo dreno é do adaptador: https://static.oemdtc.com/NHTSA-PDFs/MC-11023102-0001.pdf · https://static.nhtsa.gov/odi/tsbs/2023/MC-10231841-0001.pdf
4. ELM Electronics, datasheet ELM327 (v1.4b): consumo 12 mA / 0,15 mA em LP, `AT LP`, monitoramento silencioso de CAN, `AT RV`, `ATST` 200 ms: https://www.scantool.net/scantool/downloads/103/elm327dsh.pdf
5. OBD Solutions, datasheet STN1110 (repouso 30 µA típico do chip, PWR_CTRL): https://cdn.sparkfun.com/assets/6/4/9/f/6/stn1110-ds.pdf
6. OBDLink MX+ (68 mA ativo, < 2 mA BatterySaver, botão de pareamento, firmware atualizável): https://Scantool.net/obdlink-mxp
7. Vgate vLinker MC+ (51 mA ativo, 3 mA dormindo): https://manuals.plus/asin/B0C2GT4KR3
8. CNX Software, "Beware of fake ELM327 OBD-II Bluetooth adapters", 2022 (clones "v2.1" com um só chip sem marcação): https://www.cnx-software.com/2022/08/27/beware-of-fake-elm327-obd-ii-bluetooth-adapters/
9. Fórum FORScan, "Known problems with china clones of ELM327" (comandos ausentes, travamentos): https://forum.forscan.org/viewtopic.php?p=5601
10. Wikipédia, ELM327 (versões genuínas vs números de clones): https://en.wikipedia.org/wiki/ELM327
11. CVE-2019-12797, ELM327 clone com PIN fixo, "send arbitrary commands to an OBD-II bus": https://dbugs.ptsecurity.com/vulnerability/PT-2019-12948
12. Cheah, M. et al., "Practical Security Analysis of OBD-II Bluetooth Dongles" (SSIV 2017): 5 dongles ELM327; transmitiam com ignição desligada; inundação de mensagens causou de luzes piscando a motor apagando: https://www.lsec.icmc.usp.br/images/SSIV2017-Paper6-MadelineCheah.pdf
13. ISO 15765-4:2005 (texto incorporado por referência): https://law.resource.org/pub/us/cfr/ibr/inc/iso/iso.15765-4.2005.pdf
14. Texas Instruments, CAN com despertar seletivo (TCAN1145/1146): https://ti.com/lit/SSZT186
15. Anatel / gov.br, homologação de produtos de telecomunicações: https://www.gov.br/pt-br/servicos/homologar-produtos-de-telecomunicacoes-anatel
16. Relatos de dreno com dongle (não comprovados, só contexto): https://mazdas247.com/forum/t/battery-drain-on-2018-cx-5-due-to-odbii-device.123877124 · https://mynissanleaf.com/threads/leave-obdii-plugged-in-all-the-time-for-leafspy.31517/

**O que procurei e não encontrei:** boletins oficiais da Kia/Hyundai, Honda, VW, Toyota, Ford, Peugeot ou Renault especificamente sobre adaptadores OBD de pós-venda causando modo de emergência. A GM é a única com um boletim amplo e público sobre isso. A ausência não prova que o problema não existe nessas marcas; muitos boletins não são públicos.

---

## 15. Recomendação sobre o ELM327 atual

**Recomendação: substituir para uso contínuo e comercial; manter só para desenvolvimento supervisionado.**

Fundamentos: (1) o clone se declara "v2.1", número que não corresponde a um firmware genuíno [DOC]; (2) não tem especificação de consumo nem de repouso; (3) não temos como verificar o transceptor, as proteções ou se transmite sozinho sem abrir e medir; (4) tem PIN fixo [DOC: CVE]; (5) a gravação de 19/12 mostrou `ATDP` incompleto ("AUTO," sem o nome do protocolo), sinal de implementação parcial [CÓDIGO/gravação].

**Uso permitido com o clone, até a troca:** carro parado, sessão curta, a pessoa presente, adaptador retirado no fim; sem monitoramento em segundo plano no carro real, sem varredura de linha K, sem apagar módulos.

**Alternativa de R$ 100 a R$ 200 precisa ter (pergunta 15):** chip identificável e documentado (STN11xx/21xx ou equivalente com datasheet público), consumo ativo e de repouso declarados pelo fabricante **e** confirmados na nossa bancada (repouso ≤ 3 mA), dormir automático por tensão, pareamento protegido (botão ou código por unidade, sem PIN fixo), selo da Anatel, firmware atualizável, e passar no Hardware Capability Test sem `CAN ERROR`, sem transmissão espontânea e com `ATCRA`/`ATH1` funcionando de verdade. Na faixa citada existem adaptadores de marca que **declaram** repouso de 2-3 mA (por exemplo, a linha vLinker); a declaração precisa ser medida antes de qualquer recomendação ao cliente.

---

## 16. Backlog priorizado

Complexidade: P (≤ 1 dia), M (2-4 dias), G (1-2 semanas).

### P0: bloqueiam qualquer novo teste em veículo

| ID | Tarefa | Compl. | Depende de | Arquivos | Aceitação | Testes |
|---|---|---|---|---|---|---|
| P0-1 | `VehicleStateDetector` + encerramento automático (para laços e fecha Bluetooth ao detectar carro desligado) | M | — | `obd-core/src/safety/vehicleState.ts`, `ObdSession.ts`, `SessionObdService.ts`, `driveRecorder.ts`, `monitor.ts` | nenhum comando 20 s depois de "carro desligado"; transporte fechado | simulador "carro desligou", diário + monitoramento ligados |
| P0-2 | Disjuntor de erros de barramento e `SAFETY_STOP` | M | — | `obd-core/src/safety/scheduler.ts`, `response.ts`, `ObdSession.ts`, telas de erro | primeira `CAN ERROR`/`LV RESET` → zero escritas até nova conexão; mensagem para desconectar | cada erro do ELM no simulador; propriedade de não escrita |
| P0-3 | Bloquear por padrão varredura (CAN e linha K) e apagar módulos fora do build interno; remover endereços KWP não confirmados | P | — | `commands.ts`, `probe.ts`, `ScannerTestScreen.tsx`, flag de build | build comercial sem esses comandos (teste que lê a allowlist do bundle) | teste da allowlist por build |
| P0-4 | Conferência reforçada antes de 04/14 (rotação, velocidade obrigatória, ATRV < 13 V, confirmação; bloqueio em híbrido/Start-Stop) | P | P0-1 | `clear.ts`, `moduleCodes.ts`, `ClearCodesScreen.tsx`, catálogo | todos os cenários de "pronto para andar" recusados | simulador |
| P0-5 | Desligar por padrão "Conectar sozinho" e "checagem rápida"; checagem só parada | P | — | `autoConnect.ts` | padrão desligado; não roda com velocidade > 0 | unitários |
| P0-6 | Medir em bancada o adaptador atual (repouso, transmissão espontânea) antes de deixá-lo no carro sem supervisão | M | bancada | — | relatório com corrente e captura CAN | fase 3 |

### P1: antes do MVP comercial

| ID | Tarefa | Compl. | Depende | Arquivos | Aceitação | Testes |
|---|---|---|---|---|---|---|
| P1-1 | Scheduler centralizado com teto, prioridades, backpressure e cache | G | P0-2 | `obd-core/src/safety/scheduler.ts`, todos os laços | ≤ teto configurado com todos os laços ligados | contagem no gravador |
| P1-2 | Fechar a allowlist: `exports` no pacote, `mint*` internos, lint de imports, validador no módulo nativo | M | — | `package.json`, `commands.ts`, `eslint.config.js`, `ClassicSerialModule.kt`, BLE | import proibido falha no lint; nativo recusa bytes fora do formato | teste de arquitetura; teste Kotlin |
| P1-3 | Hardware Capability Test + registro de adaptadores + classificação e limites por classe | G | P0-6 | `obd-core/src/adapter/`, tela "Segurança" | adaptador novo entra como "Não validado" com funções limitadas | simulador "clone mentiroso" |
| P1-4 | Área de Segurança no app (seção 17) | M | P1-3 | `src/features/safety/`, `copy/pt-BR.ts` | mostra classe, comunicação, estado estimado, tensão, último evento, botão encerrar | telas |
| P1-5 | `DataIntegrityValidator` (faixa, taxa de variação, central de origem, "estimado") | M | — | `decoder/obd.ts`, `model/types.ts`, telas | valores fora de faixa marcados; consumo como estimado | simulador corrompido |
| P1-6 | Protocolo memorizado por veículo (`ATSPA6`) e telemetria por endereço físico 7E0 | M | ADR | `protocol.ts`, `ObdSession.ts` | segunda conexão sem busca completa | gravação |
| P1-7 | Tratar `LV RESET`, `?` inesperado e reinício como perda de sessão | P | P0-2 | `response.ts`, `protocol.ts` | sessão cai para ERROR | simulador |
| P1-8 | Escolher e homologar o hardware substituto (fornecedor, bancada, Anatel) | G | P0-6 | — | adaptador "Validado" | fases 3 e 4 |
| P1-9 | Log de segurança local (eventos, sem dados pessoais) exportável | P | P0-2 | `obd-core/src/safety/log.ts` | evento gravado a cada parada | unitários |

### P2: segurança e confiabilidade

- Teto de 4 KB no framer (V-15). P.
- Mensagem sobre PIN fixo e recomendação de retirar o adaptador (V-13). P.
- Remover a queda para RFCOMM inseguro quando o adaptador validado suportar conexão segura. P.
- Testes de longa duração (24 h no simulador) do monitoramento. M.
- Captura CAN de referência no Cerato com uma ferramenta de mercado, para comparar com a nossa. M.

### P3: futuras

- Hardware CarCheck próprio (seção 10), com firmware assinado e repouso verificável. G+.
- Reavaliar ler/apagar módulos com homologação por modelo de carro. G.
- Certificações voluntárias (CISPR 25, ISO/SAE 21434) para vender a frotas. G+.

---

## 17. Experiência do usuário: área de Segurança

**Tela "Segurança do scanner"** (pela Garagem e pelo ícone de status na barra):

- **Adaptador:** nome + classe ("Não validado", "Compatibilidade limitada"...), com "o que isso significa".
- **Comunicação:** Estável / Instável / Interrompida, com a taxa de erros da sessão.
- **Carro:** "Motor ligado", "Ignição ligada, motor desligado", "Desligado" ou "Não sei dizer agora".
- **Tensão:** valor do ATRV com a hora, ou "Este adaptador não informa a tensão".
- **Economia de energia:** "Não comprovada para este adaptador" (padrão) ou "Medida pela equipe CarCheck: X mA".
- **Último evento de segurança** com a hora.
- Botão **"Encerrar conexão agora"** (fecha o Bluetooth).
- **"Como retirar o adaptador com segurança"**: carro desligado, puxar reto, sem forçar a trava.

**Mensagens (calmas, sem prometer):**

- *Comunicação instável:* "A conversa com o carro está falhando. Por precaução, o CarCheck parou de enviar pedidos. Quando estiver parado em local seguro, desligue o carro e retire o adaptador."
- *Adaptador incompatível:* "Este adaptador não respondeu como esperado. Para proteger seu carro, o CarCheck não vai usá-lo."
- *Tensão anormal:* "A tensão medida está fora do comum (X V). Pode ser a bateria, o alternador ou o próprio adaptador. Vale conferir com um eletricista."
- *Modo econômico não confirmado:* "Não sabemos quanto este adaptador consome com o carro desligado. Se for deixar o carro parado por mais de um dia, retire o adaptador."
- *Veículo desligado:* "Seu carro foi desligado. O CarCheck encerrou a conexão."
- *Interrupção preventiva:* "Paramos a leitura por precaução. Nada foi alterado no seu carro."
- *Perda de comunicação:* "A conexão com o adaptador caiu. Quando quiser, conecte de novo."
- *Comportamento anormal do carro (em toda tela de erro):* "Se o carro apresentar qualquer comportamento estranho, pare em local seguro, desligue o motor e retire o adaptador. Se continuar, procure uma oficina."

---

## 18. Critérios de aprovação para lançamento comercial

1. Todos os P0 e P1 concluídos, com testes automatizados no CI.
2. Pelo menos um adaptador "Validado" com relatório de bancada (repouso ≤ limite em 3 amostras de lote, zero transmissão espontânea, zero erro CAN atribuível em 1.000 pedidos, ensaio térmico).
3. Adaptador vendido ou recomendado com selo Anatel.
4. Corrente de repouso do carro igual (dentro do erro do instrumento) com e sem o adaptador conectado e com o app fechado, medida em pelo menos 3 carros de protocolos diferentes, depois de 60 min.
5. DTCs de todos os módulos lidos com ferramenta de referência antes e depois de 20 h de uso do app em cada carro de teste: nenhum código U novo.
6. Nenhuma função de serviço (04/14) no build comercial sem homologação por modelo; airbag só leitura.
7. Revisão independente desta auditoria e das ADRs 0011-0021 apresentada pelo Fernando.
8. Textos revisados: nenhuma promessa de "não descarrega", "seguro" ou "certificado".
9. Política de privacidade e LGPD para os dados que saem do celular (IA, FIPE, token de notificação).

---

## 19. Respostas objetivas às 16 perguntas

| # | Pergunta | Resposta | Confiança | Evidência |
|---|---|---|---|---|
| 1 | O ELM327 atual pode causar danos físicos ao veículo? | **Pode, por defeito de hardware** (curto, sobretensão, transceptor ruim), mas não há relato comprovado de dano físico causado por um ELM327 numa central. O app não tem como causar dano físico. | Média | Sem dados de falha do nosso lote; clones sem proteções verificáveis [DOC CNX] |
| 2 | Pode interferir na comunicação entre módulos? | **Sim, é plausível** se o adaptador gerar erros no barramento (ligação ruim, transceptor, firmware). A GM documenta esse efeito em aparelhos ligados ao conector. | Média-alta para o mecanismo; baixa para o nosso exemplar (não medido) | GM 13-08-116-001H; Cheah 2017 |
| 3 | Pode provocar modo de emergência no câmbio? | **Sim, de forma indireta**: se a comunicação CAN entre motor e câmbio falhar, o TCM pode entrar em modo padrão. Não por causa das leituras OBD normais. | Média | GM: "transmission may not shift for one key cycle (TCM in default mode)" |
| 4 | Pode descarregar a bateria com o app fechado? | **Sim.** O adaptador fica alimentado e não tem repouso comprovado. Com o app aberto (ou monitoramento), o nosso polling atual pode piorar ao manter a rede acordada. | Alta | Consumo declarado de adaptadores de marca; V-01 [CÓDIGO] |
| 5 | Podemos impedir isso só por software? | **Não.** O software resolve a parte dele (parar de pedir, fechar a conexão). O consumo do adaptador só se resolve por hardware. | Alta | Datasheets ELM327/STN: o chip não desliga a placa sozinho |
| 6 | Que riscos a arquitetura reduz? | Tráfego com carro desligado, tráfego excessivo, continuar após erros, apagar no momento errado, comandos fora da política, dados inválidos, IA/servidor como vetor. | Alta | Seções 3 a 6 |
| 7 | Que riscos exigem outro hardware? | Consumo residual, repouso verificável, proteção elétrica, transceptor, transmissão espontânea, aquecimento, PIN fixo. | Alta | Seção 13 |
| 8 | Conseguimos verificar se o Sleep funciona? | **Não por software.** Só com amperímetro em bancada. Uma resposta `OK` não prova nada. | Alta | Datasheet ELM327; relatos de clones que respondem OK sem implementar |
| 9 | Conseguimos identificar clones defeituosos? | **Em parte.** Dá para detectar comandos sem efeito, respostas cortadas, erros e reinícios. Defeito elétrico e transmissão espontânea, não. | Média | Seção 8 |
| 10 | Nosso código envia algum comando potencialmente perigoso? | **Sim, sob pedido da pessoa:** `04` (apagar motor), a varredura da linha K com endereços não confirmados, e o `14` para airbag/ABS/câmbio (só no núcleo, sem tela). Nenhum comando de escrita, sessão, reset ou atuador. | Alta | Seção 4 [CÓDIGO] |
| 11 | Nossa frequência de telemetria pode gerar problemas? | **Num carro e adaptador saudáveis, improvável** (< 1% do barramento). **Sim** com o carro desligado (rede acordada) e com adaptador ruim (pedidos colados sem teto). | Média | Cálculo da seção 5; V-01, V-08 |
| 12 | É aceitável deixar o adaptador conectado direto? | **Não, com o adaptador atual.** Talvez com um adaptador "Validado" e o app corrigido. | Alta | Seções 7 e 11 |
| 13 | Que testes antes de permitir isso? | Bancada (repouso, transmissão espontânea, térmico), corrente de repouso do carro com e sem adaptador por 60 min, DTCs antes e depois, 7 dias estacionado com registro de tensão. | Alta | Seção 9 |
| 14 | Devemos continuar com o hardware atual? | **Só para desenvolvimento supervisionado.** Substituir para qualquer uso contínuo ou comercial. | Alta | Seção 15 |
| 15 | Requisitos para um adaptador de R$ 100 a 200? | Chip documentado, consumo e repouso declarados e medidos (≤ 3 mA), dormir por tensão, pareamento seguro, Anatel, firmware atualizável, passar no Capability Test. | Média-alta | Seção 15 |
| 16 | O que impede o lançamento hoje? | Hardware sem validação nem Anatel; nenhum encerramento automático (bateria); sem disjuntor; funções de serviço não homologadas; falta de medição em carros reais; falta de revisão independente. | Alta | Seções 3, 16 e 18 |

---

## 20. Limitações desta auditoria

- Não abri nem medi o adaptador; tudo sobre o nosso exemplar é inferência a partir de fontes públicas e da gravação.
- Não tive acesso às normas ISO pagas na íntegra; cito o que é público.
- Não encontrei boletins públicos da Kia/Hyundai sobre adaptadores OBD causando modo de emergência; isso não prova ausência.
- Os números de bateria dependem de premissas (saúde, temperatura, consumo original do Cerato) que precisam ser medidas.
- Não executei os testes do repositório nesta etapa (não houve mudança de código).
