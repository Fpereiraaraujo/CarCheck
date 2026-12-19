# ADR 0012 — Descoberta de airbag, ABS e câmbio (Kia/Hyundai), só leitura

**Status:** Aprovada (pedido do Fernando em 18/12/2026, "libera apagar qualquer luz"; teste no carro autorizado em 19/12/2026). Antes: proposta (18/12/2026). Pedido do Fernando: "libera apagar qualquer luz". Implementada só a descoberta, na tela "Testar o scanner", para o teste no Cerato. Precisa da revisão independente antes do merge (ADR 0004). Ler e apagar esses módulos de forma completa vem numa ADR seguinte, com base no que o Cerato responder.

## Contexto

O modo 04 (ADR 0011) só apaga a luz da injeção. Airbag, ABS e câmbio ficam em módulos próprios, endereçados com o cabeçalho de cada um (CAN 11 bits) e com serviços de diagnóstico da montadora (UDS ISO 14229 ou KWP2000 sobre CAN). No teste de 16/12 a luz do airbag estava acesa e o app não viu (o modo 03 só lê motor e emissões).

Nos Hyundai/Kia dessa época os endereços usados por apps de diagnóstico são, em geral: ABS `7D1`→`7D9`, airbag `7D2`→`7DA`, câmbio `7E1`→`7E9`. Não há confirmação para o Cerato 2011 1.6 AT: por isso a primeira etapa é só descobrir.

## Decisão

1. Novos comandos, fora da allowlist de leitura e só criados por `ObdSession.probeModules` (`mintProbeCommand`, não exportado), com a mesma conferência de objeto da ADR 0011:
   - cabeçalho e filtro de resposta: `ATSH7D1`/`ATCRA7D9`, `ATSH7D2`/`ATCRA7DA`, `ATSH7E1`/`ATCRA7E9`;
   - leitura de códigos: `1902FF` (UDS, ler falhas por status) e `1800FF00` (KWP, ler falhas por status);
   - volta ao padrão: `ATCRA` e `ATSH7DF`, sempre no fim, mesmo cancelado.
2. Nenhum comando de escrita: nada de `14` (apagar), `10` (sessão), `27` (segurança), `2E`/`3B` (escrita) ou `31` (rotina).
3. Se não der para voltar ao padrão, a sessão cai para erro e pede reconexão (o `ATZ` da conexão zera tudo).
4. As respostas brutas entram na gravação da conversa, que o Fernando compartilha. A tela mostra só "respondeu / recusou / não respondeu" por módulo; não interpreta códigos ainda.

## Próximo passo (ADR futura)

Com a gravação do Cerato: confirmar endereços e protocolo, decodificar os códigos B/C/U com explicação, e propor o apagar desses módulos (UDS `14FFFFFF` ou KWP `14FF00`) com as mesmas proteções da ADR 0011 e um aviso específico para airbag.

## Consequências

- Testes: política (comandos fora da allowlist de leitura), simulador (cenário `modulos-kia`: airbag em KWP com B0001, ABS em UDS, câmbio mudo) e serviço do app.
- Os demais testes continuam exigindo que toda outra escrita seja da allowlist de leitura.

## Adendo (19/12/2026): linha K

No Cerato 2011 o câmbio respondeu no CAN, mas airbag e ABS não. Segunda etapa, também só leitura e só pela tela "Testar o scanner": `ATSP5` (ISO 14230, inicialização rápida), cabeçalho `ATSH8158F1` (airbag) e `ATSH8128F1` (ABS), `ATFI`, e leitura KWP `18 00 FF 00` e `18 02 FF 00`. No fim, sempre `ATSP0`, filtro e cabeçalho padrão, e `0100` para confirmar que a central do motor responde de novo; se não responder, a sessão pede reconexão.
