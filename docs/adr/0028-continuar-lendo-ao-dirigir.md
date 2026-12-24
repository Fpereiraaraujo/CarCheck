# ADR 0028 — Continuar lendo ao dirigir

**Status:** Pedida pelo Fernando em 24/12/2026 ("quero que mesmo o carro andando o sensor ainda colete infos" e "uma melhorada na parte de notificações"). Falta a revisão independente. Nenhum comando novo é enviado ao carro e a allowlist não muda. O número 0027 é da versão para iPhone.

Muda dois pontos da ADR 0019: o monitoramento deixa de depender de um toque a cada viagem e passa a tentar reconectar.

## Contexto

As leituras já eram permitidas com o carro andando (ADRs 0016, 0017, 0019 e 0025), mas na prática paravam:

- Ao abrir o mapa ou apagar a tela, o Android congela os temporizadores do app. Só o monitoramento sobrevive a isso, e ele precisava ser ligado à mão em cada viagem.
- Com o Ao vivo ou o HUD abertos, o diário de viagens não gravava nada.
- Uma queda curta do Bluetooth encerrava o monitoramento e a viagem.
- O diário e o monitoramento disputavam o scanner. Rodadas perdidas nessa disputa contavam como "o carro parou de responder".

## Decisão

1. **"Continuar lendo ao dirigir", ligado por padrão** (Configurar alertas). Quando um scanner real fica pronto com o app na tela, o monitoramento começa sozinho, com a notificação fixa e o botão "Parar". Uma vez por conexão: se a pessoa parar, só volta na próxima. Não vale para dados simulados nem para a pré-compra. Conectar o scanner continua sendo escolha da pessoa (ADR 0026).
2. **O diário grava com o app fora da tela** enquanto o monitoramento estiver ligado, e aproveita as leituras do Ao vivo e do HUD quando estão abertos. Só entra na conta o que foi lido naquela rodada.
3. **Reconexão:** se a conexão Bluetooth cair (`CONNECTION_LOST`) com o motor ligado ou o carro andando, o app tenta voltar ao mesmo scanner três vezes (5, 20 e 60 s). A viagem não é cortada; o trecho sem leitura fica de fora da conta. As paradas da proteção da sessão (carro desligado, falha no barramento, ADR 0024) não são retomadas.
4. **Uma leitura espera a outra** em vez de encontrar o scanner ocupado. Verificação e apagar códigos continuam passando na frente e com as mesmas conferências.
5. **Notificações:**
   - Canal próprio para os alertas críticos, com vibração mais forte.
   - Os canais dos alertas do carro passam a vibrar. Eles nasciam sem vibração, e o Android não deixa mudar um canal já criado, por isso têm id novo (`-v2`).
   - Resumo quando a viagem termina: distância, tempo e consumo estimado. Pode ser desligado.
   - A notificação fixa diz quando a viagem está sendo gravada e quando o app tenta reconectar.
   - Ligado sozinho, o monitoramento só avisa que parou se o scanner caiu com o carro andando. Estacionar e desligar não gera aviso.
   - A permissão de notificação é pedida uma vez, na primeira conexão.

As telas continuam sem números durante a viagem, como na ADR 0019. Os 10 minutos com o motor parado (ADR 0024) seguem encerrando a leitura.

## Consequências

- Mais leituras durante a viagem e mais consumo de bateria do celular.
- A notificação fixa aparece em toda conexão com o scanner real, porque o Android exige.
- O traçado por GPS continua dependendo do app na tela: a permissão de localização em segundo plano não foi pedida.
- A Samsung pode encerrar o app para economizar bateria; a tela Monitoramento leva à configuração.
- Fechar o app pela lista de recentes continua parando tudo.
- Falta observar numa viagem real.
