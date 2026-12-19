# ADR 0017 — Uso diário: conectar sozinho, diário de viagens, estilo de direção e desempenho

**Status:** Aprovada pelo Fernando em 19/12/2026 ("gostei das ideias, bora aplicar tudo" para os seis recursos de uso diário; card do GPS: "GPS só no celular"). Falta a revisão independente antes do merge.

## Contexto

O Fernando pediu recursos para o app ser usado todo dia: conectar sozinho ao scanner com checagem rápida, abastecimentos, diário de viagens, estilo de direção, medidor de 0 a 100 e retomada, e widget na tela inicial. Diário, estilo e desempenho só existem com o carro andando. Até aqui, só a medição de consumo (ADR 0016) lia com o carro em movimento. A regra de não coletar localização sem decisão registrada (LGPD) vale para o traçado das viagens.

## Decisão

1. **Nenhum comando novo.** Diário e estilo usam `readTripSample` (ADR 0016). O desempenho usa `readSpeedSample`, que lê só a velocidade (PID 0D, já na allowlist), o mais rápido que o scanner deixar.
2. **Tela sem números com o carro andando.** Diário mostra só "Viagem em andamento"; lista e detalhes ficam escondidos até a viagem terminar. Desempenho mostra só "Medindo" e o tempo só aparece depois que o carro para (2 s parado). A medição de desempenho só começa com o carro parado.
3. **Diário automático**, com o scanner conectado e o app aberto: começa a partir de 8 km/h; termina com o motor desligado por 15 s, 5 min parado, conexão perdida ou toque da pessoa. Cede o scanner a qualquer outra leitura (Ao vivo, verificação, apagar, consumo, desempenho); trecho sem leitura fica de fora. Viagens com menos de 0,3 km não são guardadas.
4. **Estilo de direção em palavras** (suave, moderada, agitada), sem nota numérica: frenagem ou arrancada forte = variação de 11 km/h ou mais em 1 s (leituras com até 3 s de intervalo); rotação alta = acima de 4.000 rpm; marcha lenta longa = mais de 2 min parado com o motor ligado. Pontos por 10 km (mínimo de 5 km para normalizar).
5. **GPS só no celular** (escolha do Fernando): desligado por padrão; ao ligar, pede a localização "com o app em uso" (nunca em segundo plano). Só durante a viagem, pontos a cada 25 m ou mais, arredondados a ~1 m, até 300 por viagem, só nas 30 viagens mais recentes de cada carro. Desenho sem mapa de ruas; nada é enviado. Botão para apagar todos os traçados. Dependência nova: `expo-location`.
6. **Conectar sozinho**: só ao último scanner que já ficou pronto, ao abrir o app ou voltar para ele, nunca com o app fechado. A checagem rápida é a verificação de sempre (só leitura). Tentativas extras: 20 s, 1 min e 3 min.
7. **Widget** (`react-native-android-widget`, MIT): mostra carro, último diagnóstico, próxima manutenção e número de alertas, a partir de um resumo que o app guarda no celular. Tocar abre o app. Não lê o carro.
8. A verificação e o apagar esperam uma leitura avulsa em curso terminar (antes, encontravam a sessão ocupada e desistiam sem aviso).

## Alternativas

- **Gravar em segundo plano** (serviço em primeiro plano do Android): fica para depois; exige permissão e aviso fixo.
- **Mapa de ruas:** rejeitado pelo Fernando (serviço externo, custo e envio de dados).
- **Nota 0–100 de direção:** rejeitada (regra do projeto contra notas sem metodologia).

## Consequências

- Precisão do 0 a 100 depende de quantas leituras por segundo o scanner faz; a tela mostra esse número e avisa abaixo de 4 por segundo.
- Novos módulos nativos (`expo-location`, widget): precisa gerar o build de novo (`npx expo run:android`). Build antigo continua abrindo, sem GPS e sem widget.
- Testes: análise da viagem, estilo, traçado, medições de desempenho, gravação e medidor no simulador (cenário "viagem"), conectar sozinho, abastecimentos e widget.
