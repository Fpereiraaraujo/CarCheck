# ADR 0104 — Leitura expandida real, só nos dois carros de teste

**Status:** Aprovada pelo Fernando em 25/12/2026 ("certo ja libere aqueles 17 testes que o chat desenvolvel"), no alcance do cartão "Liberar no Cerato parado": só leitura, só no Cerato de teste, com o carro parado. **A revisão independente do ChatGPT ainda não aconteceu**, e nada foi testado em carro real. Substitui, só para este caso, o bloqueio REAL das ADRs 0101 e 0103.

**Ampliada em 25/12/2026, 21:43:** com o app na central multimídia de uma Volkswagen Amarok 2012, o Fernando pediu "Ja inclua os 17 testes para testar aqui mesmo". Lido como autorização para a Amarok 2012, com todas as travas desta ADR. A revisão independente também não cobriu esta ampliação, e ela saiu antes do resultado do teste no Cerato.

## Contexto

Os 17 parâmetros do diagnóstico expandido (modo 01, SAE J1979) só rodavam no simulador. O Fernando quer ver os valores no carro dele.

## Decisão

1. Só leitura do modo 01, lista fechada dos 17 PIDs. Nada de escrita, apagar, sessão ou cabeçalho novo.
2. Só no Kia Cerato ou na Volkswagen Amarok ano 2012 em uso na garagem (`expandedCar.ts`). A trava vem do cadastro ativo, não do carro conectado: o app não lê o chassi, então depende de a pessoa escolher o carro certo. O núcleo e o Kotlin não sabem qual é o carro. Bloqueado na versão da loja, na inspeção de compra e em gravação (REPLAY).
3. Desligado por padrão no núcleo: a sessão e a fila só aceitam depois de `allowExpandedReal`. Os comandos continuam fora de `isAllowedLine`, e só o objeto criado por `mintExpandedCommand` passa. `CommandGuard.kt` recebe os mesmos 17 textos.
4. Só o que a central do motor (7E8, CAN com cabeçalhos) anunciou no mapa lido ao conectar.
5. Como o app não sabe em que carro o scanner está, a tela pede uma confirmação antes da primeira leitura de cada conexão: o scanner está no carro escolhido (a tela diz o nome dele), parado, câmbio em P ou ponto morto e freio de mão. Trocar de carro ou reconectar pede de novo. Conferir pelo chassi (VIN, modo 09) continua proibido até ter avaliação própria (CLAUDE.md, LGPD). A pessoa toca para ler. Cada leitura: velocidade zero, o parâmetro, velocidade zero de novo. "Ler os oferecidos" faz um por vez e para em movimento, velocidade desconhecida, prazo vencido, resposta inválida, cancelamento ou queda.
6. Outra central pode responder junto (câmbio automático). Só vale a resposta da central do motor; se qualquer central informar velocidade acima de zero, a leitura é recusada. Antes a presença de outra central bloqueava tudo, o que poderia impedir o teste em um carro automático.
7. Nada disso entra no Ao vivo, HUD, alertas, segundo plano ou IA.

## Riscos

- Pedidos nunca feitos a este carro, por um adaptador clone. A leitura do modo 01 não muda nada na central, mas o adaptador pode travar a conversa. O `SessionGuard` encerra a sessão em defeito de rede.
- Velocidade zero não prova que o carro está imobilizado: a tela pede câmbio em P e freio de mão.
- Valor anunciado pode ser inferido pela central. Comparar com um scanner de referência antes de confiar.

## Bateria do carro

Cada toque lê cada parâmetro oferecido uma vez e termina. Não há repetição nem leitura em segundo plano. O que acontece com a conexão depois está na ADR 0026.

## Consequências

Ampliar para mais carros ou para clientes exige nova decisão do Fernando, revisão e resultado do teste no Cerato.
