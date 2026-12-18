# ADR 0011 — Apagar os códigos do motor (modo 04) com proteções

**Status:** Aprovada pelo Fernando em 18/12/2026 (card "Liberar com proteções" e mensagem "libera apagar qualquer luz"). Implementada na branch `claude/project-thread-grh75c`. Falta a revisão independente antes do merge (ADR 0004).

## Contexto

Na análise de concorrentes de 18/12, apagar a luz da injeção aparece em todos os apps (Car Scanner, FIXD, Carly, BlueDriver, ChatOBD2). No teste do Cerato, o Fernando pediu para o app "apagar as luzes". Até aqui o modo 04 era proibido (ADR 0004, CLAUDE.md): é o único comando do SAE J1979 que muda algo na central.

O que o modo 04 faz (SAE J1979, serviço 04): apaga códigos guardados e pendentes, apaga a luz da injeção, zera o freeze frame, os contadores 0x21/0x31/0x4E e o estado dos monitores de prontidão. Não apaga códigos permanentes (modo 0A), que só a central apaga depois de confirmar o conserto. Não atua em airbag, ABS ou outros módulos.

Riscos: esconder um defeito (a luz volta se ele continua), "maquiar" carro à venda, e a central recusar com o motor ligado (negativa 22).

## Decisão

1. O `04` não entra na allowlist de leitura (`ECU_REQUESTS`, `allowedTexts()`, `isAllowedLine`). Fica em `SERVICE_REQUESTS`. O comando só é criado por `mintServiceCommand`, que não é exportado pelo pacote e só é chamado por `ObdSession.clearTroubleCodes`.
2. A fila (`CommandQueue`) confere com `assertSendable`: leitura da allowlist, ou o mesmo objeto criado por `mintServiceCommand` (um `WeakSet`). Uma cópia `{ text: '04' }` é recusada sem escrever nada.
3. Antes de enviar, o núcleo lê a rotação (`010C`) e a velocidade (`010D`), já na allowlist:
   - rotação precisa responder e ser 0. Sem resposta = "não sei" (nunca zero, ADR 0005): nada é enviado;
   - velocidade, quando o carro informa, precisa ser 0;
   - só então envia `04`, com prazo de 5 s.
4. Resposta 44 = apagado. Negativa `7F 04 xx` = recusado. Sem resposta, prazo vencido ou cancelado depois de escrito = "sem confirmação": o app pede nova verificação, sem dizer que apagou.
5. Na tela, só com a verificação desta conexão (a pessoa vê o que vai sumir), duas marcações ("ignição ligada e motor desligado" e "entendi que apagar não conserta") e uma confirmação. Os textos avisam que a luz volta se o defeito continua, que os autotestes zeram e que airbag/ABS não são apagados aqui.
6. Cada apagar confirmado fica registrado só no celular (`dtc.clears`: horário, códigos, origem, carro ativo; sem VIN ou placa). A verificação seguinte explica os autotestes zerados ("você apagou às 14:02"). No laudo de compra, apagar durante a avaliação vira achado grave, para o próprio app não servir de maquiagem.
7. O simulador responde ao modo 04 (cenário `apagar-codigos`, motor a 0 rpm) e permite testar negativa e silêncio.

## Fora desta ADR

Airbag, ABS, câmbio e outros módulos (pedido "libera apagar qualquer luz"). Exigem endereços e serviços de cada montadora (UDS/KWP, `ATSH`), que continuam proibidos. Próximo passo: ADR própria, começando por descobrir, só lendo, os endereços do Kia Cerato 2011 num teste no carro. Ler e apagar esses módulos vêm depois dessa ADR, com aprovação e revisão.

## Alternativas

- Manter só leitura: recusada pelo Fernando (card de 18/12).
- Colocar `04` direto na allowlist: qualquer chamador poderia enviar, sem as conferências. Recusada.
- Aceitar rotação sem resposta como motor desligado: violaria "valor ausente nunca vira zero". Recusada; em carro que não informa rotação com o motor parado, o apagar fica indisponível.

## Consequências

- CLAUDE.md e ADR 0004 passam a citar esta exceção.
- Testes: política (04 fora da allowlist, cópia recusada), núcleo/simulador (apaga, motor ligado, andando, rotação sem resposta, negativa, silêncio) e app (serviço, registro, laudo e fluxo da tela).
- Os testes de integração continuam conferindo que toda outra escrita é da allowlist de leitura.
