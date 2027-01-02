# ADR 0027 — App para iPhone no mesmo repositório

**Status:** Pedida pelo Fernando em 24/12/2026. Código pronto na branch `claude/project-thread-kyakry`; falta testar em um iPhone com scanner BLE e a revisão independente.

## Contexto

O app nasceu só para Android. O iPhone não abre Bluetooth clássico (SPP) para acessórios sem certificação da Apple, então o scanner usado no Cerato não serve; é preciso um ELM327 BLE. O Fernando tem um Mac para testar, não para desenvolver, e trabalha no Windows.

## Decisão

1. **Um repositório e um app.** Telas, textos, núcleo OBD e regras de segurança são os mesmos. O que muda por sistema passa por `bySystem` (`src/native/platform.ts`) ou por um módulo nativo local. Nenhuma tela é duplicada.
2. **Bluetooth do iPhone em módulo próprio** (`apps/mobile/modules/ble-serial`, Swift com CoreBluetooth), atrás da mesma interface `BleDriver`. O `react-native-ble-manager` fica só no Android, porque não oferece onde pôr a trava de comandos.
3. **Mesma segunda barreira do Android.** `CommandGuard.swift` só escreve uma linha idêntica a uma da allowlist, terminada em CR. O teste `nativeAllowlist` compara núcleo, Kotlin e Swift: **comando novo muda os três juntos.** Exceção: as 17 leituras expandidas (ADR 0104), aprovadas para os carros de teste no Android, ficam fechadas no iPhone, no app e no Swift, até decisão do Fernando.
4. **Prazo em toda operação.** O iOS não desiste sozinho de conectar. Sem retorno no prazo, a conexão é encerrada.
5. **Sem leitura em segundo plano.** O iOS congela o app fora da tela, e congelado ele não consegue mais encerrar a conexão. Por isso o módulo solta o scanner 20 s depois de o app sair da tela (regra "Bluetooth esquecido" da ADR 0026). O monitoramento e o diário só leem com o app aberto, e os textos do iPhone dizem isso.
6. **Sem avisos pela internet e sem widget** nesta etapa. Alertas e lembretes locais funcionam. Sem o recurso de push, o app também pode ser assinado com um Apple ID comum para teste.
7. **Conferência na nuvem.** O workflow `iPhone` compila para o simulador e confere que o app abre. Também gera um `.ipa` de teste sem assinatura, sem direitos especiais e sem segredos, para instalar com um Apple ID comum. Só roda com o repositório público, quando a máquina com macOS é grátis.

## Alternativas

- **Repositório separado:** duplicaria telas e, pior, as travas de segurança.
- **`react-native-ble-manager` também no iPhone:** menos código, mas só com a barreira do JavaScript.
- **Telas montadas pelo servidor:** descartada pelo Fernando em 24/12.

## Consequências

- O scanner vendido precisa ser BLE para servir nos dois sistemas.
- O BLE do Android continua só com a barreira do JavaScript (ADR 0026, item 3).
- O backup do iPhone pode incluir os registros do app, ao contrário do Android; a tela de privacidade informa.
- O simulador do iPhone não tem Bluetooth: conexão, prazos e a soltura aos 20 s só se confirmam em um aparelho.
