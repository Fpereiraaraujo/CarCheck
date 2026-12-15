# ADR 0008 — Módulo próprio de Bluetooth clássico (SPP) no Android

**Status:** Proposta (pedida no parecer independente do M2–M4, 15/12/2026). Complementa a ADR 0002 (development build) e a ADR 0004 (allowlist).

## Contexto

Boa parte dos ELM327 vendidos no Brasil não é BLE: são Bluetooth clássico com o perfil de porta serial (SPP/RFCOMM), pareados com senha (1234 ou 0000) nas configurações do Android. O `react-native-ble-manager` (M3) só fala BLE, então esses scanners não aparecem no app. O modelo do scanner do Fernando ainda é desconhecido, e o app precisa funcionar com os dois tipos.

Restrições do Android que pesam na decisão:

- Android 12+ (API 31): conectar exige `BLUETOOTH_CONNECT`; descobrir aparelhos ou chamar `cancelDiscovery()`/`isDiscovering` exige `BLUETOOTH_SCAN`. Antes do 12, `BLUETOOTH` e `BLUETOOTH_ADMIN` são concedidas na instalação.
- Descobrir aparelhos clássicos (`startDiscovery`) exige permissão de localização até o Android 11, o que o app não quer pedir (LGPD, ADR 0005).
- `BluetoothSocket.connect()` bloqueia a thread e não tem prazo configurável: o próprio Android desiste depois de alguns segundos (cerca de 12 s por tentativa nos aparelhos testados pela comunidade).

## Decisão

1. **Módulo Expo local em Kotlin** (`apps/mobile/modules/classic-serial`, ~170 linhas), sem dependência de terceiros. Ele só transporta bytes: não conhece comandos. O que é escrito continua decidido pelo núcleo TypeScript, que confere cada linha contra a allowlist (ADR 0004) antes de chamar `write`.
2. **Só aparelhos já pareados** (`bondedDevices`, sem os do tipo LE). Não faz descoberta, então não pede localização nem `BLUETOOTH_SCAN`. O usuário pareia o scanner nas configurações do Android, como já faz com os apps concorrentes.
3. **Permissões:** o app pede só `BLUETOOTH_CONNECT` (Android 12+). As declarações no manifesto vêm do `react-native-ble-manager` (com `neverForLocation`); o módulo não declara de novo para não gerar conflito no merge do manifesto.
4. **`cancelDiscovery()` protegido:** o Android recomenda cancelar uma descoberta em andamento (de qualquer app) antes de abrir o RFCOMM, porque ela deixa a conexão lenta. Como isso exige `BLUETOOTH_SCAN` no Android 12+ (`BLUETOOTH_ADMIN` antes), o módulo só cancela quando a permissão já foi concedida (por exemplo, pela busca BLE) e captura `SecurityException`. Sem a permissão, conecta sem cancelar. Corrige o P2 do parecer: antes a chamada era direta e podia lançar `SecurityException` no meio da conexão.
5. **Conexão segura primeiro, insegura como reserva:** tenta `createRfcommSocketToServiceRecord` (link criptografado). Só se essa tentativa falhar com `IOException`, tenta `createInsecureRfcommSocketToServiceRecord` no mesmo aparelho pareado e no mesmo UUID SPP. Motivo: vários clones baratos só aceitam a conexão insegura.
6. **Identificação:** aparelhos clássicos têm id `classic:<MAC>`; o `DualTransport` encaminha para o transporte certo pelo prefixo. A origem dos dados continua `REAL` (ADR 0005).
7. **Leitura em thread própria** (`carcheck-classic-reader`, daemon) que emite `onData`; fim de fluxo ou `IOException` fecha o socket e emite `onDisconnect`, que vira `DISCONNECTED` no transporte e `CONNECTION_LOST` na sessão. Falha de escrita faz o mesmo, e a fila de comandos do núcleo se encerra (P1-04).

## Cancelamento e prazo

- **Durante a conexão:** não há cancelamento no meio de `socket.connect()`. Se o usuário cancela, a sessão espera a tentativa terminar e então desconecta (`ObdSession.connect` confere o token logo depois de `transport.connect`). No pior caso, com as duas tentativas (segura e insegura) falhando pelo prazo do Android, são cerca de 25 s até a mensagem de erro.
- **Depois de conectado:** o prazo de cada comando é da fila do núcleo (ADR 0004 e P1-04), igual ao BLE. `disconnect()` fecha o socket, o que encerra a thread de leitura.
- **Pendência registrada:** guardar o socket "em conexão" para que `disconnect()` possa fechá-lo e interromper a espera. Fica para depois do primeiro teste com scanner real, para medir o tempo de fato.

## Riscos da conexão insegura

- Sem criptografia no link, alguém muito perto (alcance do Bluetooth) poderia, em tese, ler o tráfego ou injetar respostas falsas. Não há como mandar comandos ao carro por esse caminho: o que o app escreve continua limitado pela allowlist, e o scanner só repassa à central o que recebe do app.
- O risco que sobra é leitura adulterada. Ele é aceito no MVP porque o tráfego não tem dado pessoal (sem VIN, placa ou localização) e porque a alternativa é não funcionar com esses clones. Se o app passar a gerar laudo com valor de prova (por exemplo, o laudo de compra de usado), o perfil do adaptador deve registrar que a conexão foi insegura e o laudo deve dizer isso.

## Alternativas consideradas

- **`react-native-bluetooth-classic`:** só em versão RC e sem suporte claro à nova arquitetura do RN 0.88 (TurboModules). Rejeitada.
- **Descoberta de aparelhos não pareados:** exigiria `BLUETOOTH_SCAN` e, até o Android 11, localização. Rejeitada pela LGPD e porque o pareamento com senha acontece nas configurações do Android de qualquer jeito.
- **Só BLE:** deixaria de fora a maioria dos ELM327 baratos. Rejeitada.
- **Pedir `BLUETOOTH_SCAN` só para cancelar a descoberta:** um pedido de permissão a mais, sem ganho para quem não usa BLE. Rejeitada em favor do cancelamento protegido.

## Consequências

- Exige development build (código nativo). Mudanças no Kotlin só valem depois de rebuild no PC; a nuvem não compila Android.
- Manutenção: o módulo é nosso. A cada SDK do Expo, conferir a API de módulos (`expo-modules-core`) e as regras de permissão do Android da versão-alvo.
- Testes: o transporte e o driver TypeScript têm testes com driver falso (`__tests__/obd/classic`). Uma checagem estática garante que `cancelDiscovery()` só aparece dentro do guarda de permissão e que o módulo não inicia descoberta. O Kotlin em si só é validado no build nativo e no teste com o scanner.
- iOS: não se aplica (o iOS não expõe SPP para apps comuns). O driver devolve `null` fora do Android e o app segue só com BLE.
