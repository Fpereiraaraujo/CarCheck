# ADR 0104 — Leitura expandida real, só no Cerato de teste

**Status:** Liberada para teste pelo Fernando em 24/12/2026 . Ele escreveu "coloca tudo ja" no chat logo depois do cartão com a opção "Liberar um teste no Cerato parado"; foi lido como essa opção, e ele foi avisado dessa leitura. Aguarda revisão independente e o primeiro teste no carro. Substitui, só para este caso, o bloqueio REAL das ADRs 0101 e 0103.

## Contexto

Os 17 parâmetros do diagnóstico expandido (modo 01, SAE J1979) só rodavam no simulador. O Fernando quer ver os valores no carro dele.

## Decisão

1. Só leitura do modo 01, lista fechada dos 17 PIDs. Nada de escrita, apagar, sessão ou cabeçalho novo.
2. Só no Kia Cerato em uso na garagem (`expandedCar.ts`). A trava vem do cadastro ativo, não do carro conectado: o app não lê o chassi, então depende de a pessoa escolher o carro certo. O núcleo e o Kotlin não sabem qual é o carro. Bloqueado na versão da loja, na inspeção de compra e em gravação (REPLAY).
3. Desligado por padrão no núcleo: a sessão e a fila só aceitam depois de `allowExpandedReal`. Os comandos continuam fora de `isAllowedLine`, e só o objeto criado por `mintExpandedCommand` passa. `CommandGuard.kt` recebe os mesmos 17 textos.
4. Só o que a central do motor (7E8, CAN com cabeçalhos) anunciou no mapa lido ao conectar.
5. A pessoa toca para ler. Cada leitura: velocidade zero, o parâmetro, velocidade zero de novo. "Ler os oferecidos" faz um por vez e para em movimento, velocidade desconhecida, prazo vencido, resposta inválida, cancelamento ou queda.
6. Outra central pode responder junto (câmbio automático). Só vale a resposta da central do motor; se qualquer central informar velocidade acima de zero, a leitura é recusada. Antes a presença de outra central bloqueava tudo, o que poderia impedir o teste em um carro automático.
7. Nada disso entra no Ao vivo, HUD, alertas, segundo plano ou IA.

## Riscos

- Pedidos nunca feitos a este carro, por um adaptador clone. A leitura do modo 01 não muda nada na central, mas o adaptador pode travar a conversa. O `SessionGuard` encerra a sessão em defeito de rede.
- Velocidade zero não prova que o carro está imobilizado: a tela pede câmbio em P e freio de mão.
- Valor anunciado pode ser inferido pela central. Comparar com um scanner de referência antes de confiar.

## Consequências

Ampliar para outros carros ou para clientes exige nova decisão do Fernando, revisão e resultado do teste no Cerato.
