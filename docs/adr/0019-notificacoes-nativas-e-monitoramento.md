# ADR 0019 — Notificações nativas, monitoramento em segundo plano e FCM

**Status:** Pedido pelo Fernando em 19/12/2026 (mensagem "notificações nativas do Android", com serviço em primeiro plano connectedDevice, FCM e testes no celular). Backend escolhido no card de 19/12: "Backend mínimo, só no seu PC". Falta a revisão independente antes do merge.

## Contexto

A central de alertas (ADR 0014, relatório M4) já tinha regras com espera por leituras seguidas, histerese, um alerta por assunto e intervalo mínimo de 30 min, e já mostrava notificações locais num canal único. Mas as leituras paravam quando o app saía da tela: o Android pausa os temporizadores do JavaScript, o Ao vivo para com o carro andando e não havia servidor para avisos remotos.

## Decisão

1. **Canais por categoria** (falhas, combustível, temperatura, elétrica, limites, conexão, manutenção, avisos do CarCheck, monitoramento). Temperatura, falhas e elétrica com importância alta; o canal do serviço fixo é silencioso. O canal único antigo (`alertas`) é apagado. Tela de bloqueio: conteúdo público nos alertas do carro (sem dado pessoal), privado em manutenção e avisos.
2. **Notificações locais, sem internet.** O identificador é a chave do alerta: piorar substitui a notificação em vez de empilhar. Antes da barra, um limite geral de 3 notificações a cada 10 min (crítico sempre passa); o que não passa fica na central. Lido, arquivado ou encerrado na central sai da barra.
3. **POST_NOTIFICATIONS** só é pedida quando a pessoa liga algo que precisa dela (notificações, lembretes, monitoramento, avisos remotos). Negada: tudo continua na central e a tela mostra o botão para as configurações do Android.
4. **Monitoramento em segundo plano** (módulo local `carcheck-monitor`, Kotlin):
   - Serviço em primeiro plano do tipo `connectedDevice`, com notificação fixa, botão "Parar" e wake lock parcial (limite de 6 h). Começa só por um toque na tela, com o scanner pronto (o Android 12+ proíbe começar em segundo plano; o 14+ exige `BLUETOOTH_CONNECT` concedida).
   - Uma tarefa "headless" do React Native fica aberta enquanto o monitoramento dura, para os temporizadores do JavaScript seguirem com o app fora da tela.
   - A tarefa headless não basta na Samsung (visto no S24 FE, Android 16, em 19/12/2026): o React Native dispara os temporizadores pelos quadros da tela (Choreographer), e o One UI para esses quadros cerca de 4 s depois de o app sair da tela. O laço congelava e, ao voltar, encerrava como "carro parou de responder". Por isso, enquanto o monitoramento está ligado, as esperas do laço e os prazos do scanner também são contados pelo Android (`delay`, com `Handler`); vale o que disparar primeiro.
   - Rodadas a cada ~4 s: velocidade e rotação, mais uma leitura em rodízio (temperatura a cada duas rodadas, tensão, combustível e luz de injeção pelo PID 0101). Só modo 01 da allowlist: **nenhum comando novo**.
   - **Lê com o carro andando**, como o consumo e o diário (ADR 0016/0017). A tela de monitoramento não mostra números: com o carro andando, só "Monitorando" e "os alertas chegam por notificação". As notificações não têm botões de ação (só o "Parar" do serviço).
   - Cede o scanner ao Ao vivo (que já alimenta a central), verificação, apagar, consumo e desempenho. O diário de viagens espera a rodada do monitoramento.
   - **Nunca simula:** scanner desconectado encerra e avisa ("nada foi simulado"); 90 s sem nenhuma leitura válida (carro desligado) encerra e avisa. Fechar o app pela lista de recentes encerra. Demonstração só em build de desenvolvimento, com título "demonstração" e alertas no carro de demonstração.
   - Nova regra de alerta: **luz de injeção acesa** (duas leituras seguidas; fecha como "não apareceu mais", nunca como reparado).
5. **FCM para avisos remotos** (`expo-notifications` `getDevicePushTokenAsync`, sem biblioteca nova). O app manda ao servidor só o token, um id aleatório da instalação, a versão e as categorias aceitas (hoje só "service"). Registro ao ligar, renovação semanal ou quando o token muda, remoção ao desligar. **Nenhuma telemetria vai ao servidor; nenhum alerta é gerado por IA.** O push recebido entra na central (histórico único, sem duplicar pelo `messageId`). Rota aberta pelo toque: só caminhos internos (`/...`).
6. **Backend mínimo** (`apps/backend`, Spring Boot 4.2, Java 21): `PUT/DELETE /v1/devices/{id}`, `POST /v1/admin/notices` (chave de administrador) e `GET /v1/health`. Tokens num arquivo JSON local; o FCM HTTP v1 pelo Firebase Admin SDK; tokens que o FCM recusa (UNREGISTERED) saem do registro. Sem chave do Firebase, roda em modo simulado (só log). Sem deploy: roda no PC do Fernando, na rede local.
7. **Firebase fora do git** (repositório público): `apps/mobile/google-services.json` (ou `GOOGLE_SERVICES_JSON`) liga o FCM pelo `app.config.js`; sem o arquivo, o build sai igual ao anterior, com o c2dm bloqueado. A chave de conta de serviço fica só no PC.

## Limitações reais de execução em segundo plano

- **O Android pode matar o app.** Mesmo com serviço em primeiro plano, Samsung (One UI), Xiaomi e outros encerram apps "otimizados" para bateria. A tela avisa e leva às configurações de bateria ("Sem restrições"). Se o processo morrer, o monitoramento não volta sozinho (o serviço não reinicia sem o app).
- **App fechado pela lista de recentes** encerra o monitoramento de propósito.
- **Sem permissão de notificação** (Android 13+), o serviço roda, mas a notificação fixa e os alertas não aparecem na barra; ficam na central.
- **Wake lock de 6 h**: sessões mais longas podem ser adormecidas pelo Android (modo soneca).
- **Bluetooth:** se o scanner perder energia (carro desligado em alguns modelos) ou sair de alcance, o monitoramento encerra; não há reconexão automática em segundo plano.
- **Push com o app fechado:** o Android mostra a notificação do FCM sozinho; ela entra na central quando o app abre ou quando a pessoa toca nela. "Forçar parada" nas configurações bloqueia o FCM até o app ser aberto de novo.
- **Sem internet:** alertas locais e lembretes funcionam; o registro do token tenta de novo na próxima abertura.
- **Lembretes de manutenção** são por data (o app não sabe a quilometragem futura); continuam agendados pelo `expo-notifications`.
- **Teste no carro andando:** proibido pelas regras de teste físico. Os testes no aparelho são com o carro parado (ou simulador em build de desenvolvimento).

## Alternativas

- **Notifee** para o serviço: sem manutenção desde 2024; rejeitado.
- **react-native-background-actions**: genérico (sem tipo connectedDevice controlado por nós) e mais uma dependência; o módulo local tem ~200 linhas.
- **Alertas calculados no servidor:** exigiria enviar telemetria; rejeitado pelo pedido.
- **Expo Push Service:** intermediário externo; o FCM direto usa só o Firebase (plano grátis).

## Consequências

- Módulo nativo novo: precisa gerar o build de novo. Build antigo continua abrindo; o monitoramento só roda com o app na tela.
- A regra "com o carro andando, só consumo, diário e desempenho leem sensores" passa a incluir o monitoramento em segundo plano (CLAUDE.md atualizado).
- Antecipa um pedaço do M5 (backend), sem login: a chave do app é só para a rede local, não é autenticação.
