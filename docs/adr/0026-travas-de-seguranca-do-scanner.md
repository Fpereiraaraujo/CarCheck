# ADR 0026 — Travas de segurança do scanner

**Status:** Implementada em 24/12/2026 na branch `claude/project-thread-yn3149`, no trabalho autônomo pedido pelo Fernando ("priorize segurança automotiva"). Só restringe: nenhum comando novo é enviado ao carro. Falta a revisão independente e o teste no Cerato.

## Contexto

A auditoria de 20/12 deixou abertos: "motor desligado" decidido só pela rotação (V-05), varredura de módulos sem conferir carro parado (V-06), lista de comandos aplicada só no JavaScript (V-04), checagem automática com o carro andando (V-12), resposta sem limite de tamanho (V-15) e Bluetooth aberto sem uso (regra 2 da proteção de bateria).

## Decisão

1. **Motor desligado = três sinais.** Antes de apagar (motor ou módulos) e antes de procurar ou ler módulos: rotação 0, velocidade 0 e tensão abaixo de 13,2 V. Rotação ou velocidade que o carro não informa conta como "não sei" e recusa. Tensão de carga com rotação 0 (híbrido, Start-Stop) recusa com `CHARGING`. Só a tensão pode faltar, e só em adaptador que não tem `ATRV`. Isso troca o "quando o carro informa" da ADR 0011.
2. **Procura de módulos** (CAN e linha K) fica fora da versão da loja: parte dos endereços ainda não foi confirmada. Nessa versão, o núcleo recusa procurar, ler e apagar airbag, ABS e câmbio (`blockModules`), mesmo que uma tela peça. A lista nativa ainda é a mesma nas duas versões.
3. **Segunda barreira no Android.** `CommandGuard.kt` só escreve na porta serial uma linha idêntica a uma da allowlist. Um teste compara as duas listas. Comando novo passa a exigir build nativo novo. A conexão BLE usa uma biblioteca de terceiros e continua só com a barreira do JavaScript.
4. **Arquivos internos do núcleo** não podem ser importados de fora do pacote (`exports` e lint).
5. **Checagem rápida** automática só com velocidade 0 confirmada, e sem interromper o Ao vivo.
6. **Resposta sem fim:** mais de 4.096 caracteres sem terminar encerra a sessão.
7. **Bluetooth esquecido:** com o app fora da tela há 2 min e nada lendo, o app desconecta. Monitoramento, viagem em andamento, medições e pré-compra seguram a conexão. O Android pode congelar o app antes disso; é um reforço, não uma garantia.
8. **Tela "Segurança do scanner"** (Ajustes): estado do carro, tensão, encerrar conexão, como retirar e as últimas interrupções, guardadas só no celular.
9. **Híbrido, elétrico ou Start-Stop no cadastro:** a tela de apagar fica fechada. Vale o que está escrito no cadastro; as conferências do item 1 continuam para todos.
10. **"Conectar sozinho" e checagem rápida** começam desligados em instalação nova. Quem já usava um scanner fica como estava.
11. **Faixa possível por leitura:** número que não existe na vida real (motor a 215 °C, módulo a 0 V, rotação de 16.383) vira leitura inválida, não medida. As faixas são largas de propósito para não esconder superaquecimento.
12. **Respiro de 250 ms** antes do próximo comando depois de falta de resposta, resposta estragada ou erro da rede do carro.

## Consequências

- Carro que não informa velocidade não consegue mais apagar códigos pelo app.
- Logo depois de desligar o motor, a bateria pode ficar acima de 13,2 V por alguns instantes: a tela pede para esperar um minuto.
- Continuam abertos: consumo do próprio adaptador (depende de medição em bancada), teto central de pedidos e classificação de adaptadores.
