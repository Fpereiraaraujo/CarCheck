# ADR 0018 — Ler e apagar códigos de airbag, ABS e câmbio

**Status:** Aprovada pelo Fernando em 18/12/2026 ("libera apagar qualquer luz") e reforçada em 19/12/2026 ("a luz do air bag está acesa, não quero só a luz de injeção"). Núcleo implementado no CAN; a tela fica para depois de confirmar pela linha K onde o airbag do Cerato responde. Falta a revisão independente antes do merge.

## Contexto

A ADR 0011 apaga só a luz da injeção (modo 04). A ADR 0012 procurou airbag (7D2), ABS (7D1) e câmbio (7E1) no CAN. No Cerato 2011 (gravação de 19/12/2026), o câmbio respondeu em KWP (`58 00`, sem falhas), mas airbag e ABS não responderam no CAN. A segunda etapa da ADR 0012 procura os dois na linha K (ISO 14230), também só leitura (`ATSP5`, `ATSH8158F1` / `ATSH8128F1`, `ATFI`, `18 00 FF 00` e `18 02 FF 00`, e volta a `ATSP0` com a central do motor respondendo).

## Decisão

1. Ler: `ObdSession.readModuleCodes` troca o cabeçalho para o módulo, pede `19 02 FF` (UDS) e, sem resposta, `18 00 FF 00` (KWP), mostra os códigos e sempre volta cabeçalho e filtro ao padrão.
2. Apagar: `ObdSession.clearModuleCodes`, com os mesmos cuidados da ADR 0011:
   - antes, confere motor desligado (rotação 0) e carro parado (velocidade 0); sem confirmar, nada é enviado;
   - envia só `14 FF FF FF` (UDS) ou `14 FF 00` (KWP), no protocolo em que o módulo respondeu; criados só por `mintModuleServiceCommand` (não exportado), e a fila só aceita o objeto criado;
   - lê de novo na hora: código que volta = defeito presente, e a tela diz que a luz vai continuar acesa;
   - sem sessão de diagnóstico, acesso de segurança, escrita de dados ou rotinas (`10`, `27`, `2E`, `3B`, `31` continuam proibidos).
3. Airbag tem aviso próprio antes de apagar: com a luz acesa o airbag pode não abrir; apagar não conserta; defeitos comuns (conector embaixo do banco, fita do volante) fazem a luz voltar.
4. Linha K: ler e apagar pela linha K entram depois que o teste da ADR 0012 confirmar endereço e resposta no Cerato, como adendo a esta ADR.

## Alternativas

- **Só mostrar o código, sem apagar:** contraria o pedido do Fernando.
- **Apagar sem reler:** a pessoa acharia que resolveu. Rejeitado.

## Consequências

- Testes: política (comandos fora da allowlist de leitura, cópia recusada), simulador (airbag em KWP, ABS em UDS, defeito presente, negativa, motor ligado) e linha K (achar o airbag e voltar ao CAN).
- Endereços KWP da linha K (0x58 airbag, 0x28 ABS) são os usados por Hyundai/Kia, sem confirmação para o Cerato até o teste no carro.
