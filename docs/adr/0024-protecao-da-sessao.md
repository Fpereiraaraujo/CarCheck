# ADR 0024 — Proteção da sessão com o carro

**Status:** Proposta em 22/12/2026, implementada na branch `claude/project-thread-2n9qmh`. Falta o parecer do Fernando e a revisão independente antes do merge. Nenhum comando novo é enviado ao carro.

## Contexto

A auditoria de 20/12 apontou que nada parava a leitura com o carro desligado (V-01), que não havia limite para erros da rede (V-03) e que o reinício do adaptador passava despercebido (V-16). Para medir isso, e procurar o que a auditoria não viu, criamos o **carro virtual**: uma campanha que sorteia carro, defeito e uso, roda a `ObdSession` de verdade e compara tudo o que o app afirma com o que o carro sorteado tem.

Além dos três pontos da auditoria, ela achou falhas novas, todas por perda de caracteres ou de linhas na resposta, comum em ELM327 barato:

- valor errado mostrado como válido (rotação 1997 lida como 1280);
- rotação lida como 0 com o motor ligado, e o comando 04 enviado;
- "nenhum código" quando a linha de uma central se perdia;
- código que o carro não tem;
- "apagado" quando a central do motor recusou e só o câmbio confirmou.

## Decisão

1. **Um ponto só.** `SessionGuard` (`elm327/guard.ts`) olha toda resposta em `Elm327Protocol.request`, depois da conexão. Nenhum laço do app precisa se proteger sozinho.
2. **Resposta estragada não é lida.** O tamanho do quadro CAN precisa fechar (8 bytes, ou exatamente o anunciado). Se a central costuma completar os quadros, um quadro mais curto é recusado. Leitura estragada é pedida mais uma vez; `04` e os comandos de módulo nunca são repetidos. Se a mesma resposta vier idêntica duas vezes, é o jeito da central, e a regra do preenchimento deixa de valer para ela.
3. **Central calada não é central sem código.** Nas consultas de falhas, se uma central que respondeu ao conectar ficou de fora, pergunta mais uma vez. Se for a do motor, a consulta fica parcial. A quantidade de códigos do PID 01 é comparada com a lista. Sem cabeçalhos, a consulta é feita duas vezes e só vale se as duas baterem.
4. **Erro na rede:** dois seguidos (`CAN ERROR`, `BUS ERROR`, `BUS BUSY`, `FB ERROR`) encerram a sessão. A auditoria sugeria parar no primeiro; um erro isolado acontece em leitura boa e encerrar cancelaria a verificação à toa.
5. **Adaptador reiniciado** (`LV RESET`, `ERRnn` ou o nome dele sem ninguém pedir): nada mais vai para o carro até reconectar.
6. **Carro desligado:** 5 leituras do modo 01 sem resposta, por pelo menos 12 s. Só contam leituras que o carro diz ter. Encerra com `VEHICLE_OFF`.
7. **Encerrar é fechar o Bluetooth.** Todo erro da sessão fecha o link, e a próxima conexão espera ele terminar.
8. **No app:** mensagens próprias para os três motivos; o diário fecha a viagem; o monitoramento avisa que o carro parou de responder; com o app na tela, "Conectar sozinho" tenta de novo em 60 s e em 180 s, e desiste. Com a ignição ligada e o motor parado por 2 min, o diário passa a ler a cada ~21 s em vez de 3 s.
9. **Apagar códigos:** a rotação e a velocidade de todas as centrais que informam precisam ser 0. Recusa de uma central vale mais que o "ok" de outra, e sem a confirmação do motor o resultado é "sem confirmação".

## Resultado medido

10.000 situações com sementes que não foram usadas para achar nem corrigir nada (1.000.001 a 1.010.000), 1.000 por tipo de defeito, no commit 50ae6c9 e depois:

| O que o app fez de errado (situações)                       | Antes | Depois |
| ----------------------------------------------------------- | ----: | -----: |
| Mandou apagar com o motor ligado                            |     4 |      0 |
| Disse "nenhum código" num carro com código                  |    65 |      0 |
| Mostrou código que não existe                               |   106 |      0 |
| Mostrou valor errado como válido                            |   611 |      0 |
| Disse que apagou, e a central do motor recusou              |   192 |      0 |
| Deixou código de fora de uma lista                          |   330 |      7 |
| Seguiu perguntando com rede em erro ou adaptador reiniciado | 2.000 |      0 |
| Seguiu perguntando a um carro desligado há mais de 20 s     | 1.000 |      0 |
| Deixou o Bluetooth aberto depois do erro                    | 1.000 |      0 |

Sem defeito, as verificações completas passaram de 8.035 para 8.213, de 8.213.

Os defeitos são provocados de propósito, com 5% a 40% das respostas estragadas nos tipos intermitentes. Os números comparam as duas versões; não são a chance de acontecer num carro real.

## O que continua aberto

- **Perda dupla:** a resposta da mesma central se perde em consultas seguidas, ou a contagem e uma linha da lista se perdem juntas (as 7 acima, com até 40% das respostas estragadas). Em 6 a tela mostra leitura parcial; em 1 ela aparece como completa, com outros códigos na lista e um do câmbio de fora.
- **Caractere trocado** (e não perdido) no CAN: o ELM327 não repassa checksum ao celular. Não há como perceber numa leitura só. A campanha não simula isso.
- **Reconexão:** as duas tentativas depois do carro desligado ainda perguntam algo a ele.
- Consumo do próprio adaptador na tomada (V-02), confirmação reforçada antes do 04 em híbridos (P0-4), bloqueio da varredura no build comercial (P0-3), padrões do "Conectar sozinho" (P0-5) e a allowlist na camada nativa (P1-2) não mudam aqui.
- Tudo foi medido no simulador. Falta conferir no Cerato.

## Como repetir

```
cd packages/obd-sim
npm run campaign -- 1000001 10000
```

`test/chaos.test.ts` roda no CI uma semente de cada falha encontrada e mais 600 sorteadas.
