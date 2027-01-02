# ADR 0033 — Momento da falha em 3D e prova do conserto

**Status:** Implementada a pedido do Fernando em 30/12/2026 ("Manda bala"), aguarda revisão.

## Contexto

O Fernando pediu diferenciais. O carro em 3D não aparece nos oito concorrentes comparados em 24/12, e o app já lê a foto da falha (modo 02, ADR 0013), mas só mostrava uma lista de números. Também faltava uma resposta para "a oficina resolveu?".

## Decisão

1. **Nenhum comando novo.** A allowlist, o `CommandGuard.kt` e o núcleo OBD não mudam. A foto continua lida só no toque, na conexão que fez a verificação, nunca na inspeção de compra.
2. **Momento da falha:** velocidade, giro, temperatura e código viram cenas no Raio-X, com os valores da foto. O que a central não guardou não vira cena nem zero. As peças acendem como região para investigar. Com o carro andando, a cena não abre (ADR 0025).
3. A foto lida fica em `freeze.frames`, ligada à verificação, e só entra se tiver o mesmo código e a mesma origem. Sai quando a verificação ou o carro é apagado.
4. **Prova do conserto:** a pessoa guarda o antes, marca quando o conserto foi feito e verifica de novo. "O código não voltou" exige: verificação que leu os códigos, nenhum código de antes (nem permanente), luz da injeção apagada e lida, e todos os autotestes informados completos. Fora disso, "ainda não dá para dizer".
5. Os textos não dizem que o defeito acabou, que o carro está bom ou qual peça foi trocada. O PDF avisa que o serviço foi informado pelo dono e marca dado simulado.
6. Tudo fica no celular e entra na cópia de segurança; nada vai ao servidor.

## Alternativas

- Ler a foto sozinho ao fim de toda verificação: rejeitada por enquanto, porque muda a decisão da ADR 0013 (leitura por botão).
- Comparar só a verificação anterior com a atual: já existe, mas não separa "antes" e "depois" do conserto nem olha os autotestes.

## Consequências

- Carro que não guarda foto ou não responde ao modo 02 não tem a cena; a tela diz o motivo.
- Limites de "frio" (abaixo de 60 °C) e "quente" (a partir de 80 °C) só escolhem a palavra da frase.
- Falta testar com o scanner real: a foto da falha só foi vista no simulador.
