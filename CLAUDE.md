# CLAUDE.md — regras permanentes do CarCheck

Estas regras valem para qualquer agente ou pessoa que altere este repositório.

## Papéis e processo

- Fernando é o Product Owner. Claude implementa. ChatGPT revisa de forma independente.
- O trabalho é dividido em marcos (M0, M1, ...). **Nunca avance de marco sem autorização explícita do Fernando.**
- Uma revisão do ChatGPT só conta quando o Fernando apresentar o parecer.
- Ao fim de cada marco, entregue o relatório em `docs/reviews/` usando `docs/reviews/TEMPLATE.md`.
- Problemas P0 (segurança, integridade de dados, segurança automotiva) e P1 (arquitetura ou funcionamento) bloqueiam o avanço.
- Questione decisões técnicas ruins com argumentos; não concorde automaticamente.

## Segurança automotiva (crítico)

- A ADR 0019 (Safety Engine P0) bloqueia a comunicação física nos builds normais. A ADR 0021 autoriza exclusivamente o piloto experimental pessoal Cerato 2011, com veículo parado, sem homologação de hardware. A limpeza de códigos (04) e a descoberta de módulos também estão suspensas na execução offline. Modos 01, 02, 03, 06, 07 e 0A permanecem restritos à allowlist; no piloto Cerato, apenas leitura e configuração do adaptador são permitidas.
- Todo comando enviado ao scanner vem de uma allowlist explícita (ADR 0004). Não existe API que aceite texto livre.
- Proibido: modo 04, modo 08, modo 09/VIN, serviços UDS/KWP e comandos de endereçamento proprietários, ATMA, ATPP, ações vindas da IA ou do usuário e terminal genérico. Fora da exceção experimental da ADR 0021, a retomada física depende de validação dos gates correspondentes.
- Mudar a allowlist exige ADR, aprovação do Fernando e revisão.
- Nenhum texto pode dizer que o carro está "100% saudável" ou "seguro para dirigir". Nada de nota de saúde 0–100 sem metodologia validada.

## Dados

- Todo dado carrega sua origem (`SIMULATED`, `REPLAY`, `REAL`). Dado simulado nunca é apresentado como real (ADR 0005).
- Valor ausente nunca vira zero. Ausência de resposta não é ausência de falha.
- Não coletar VIN, placa, localização ou nome sem necessidade e sem decisão registrada (LGPD).

## Código

- `packages/obd-core` é TypeScript puro: sem React, React Native ou Expo (verificado por lint e teste).
- TypeScript strict, `noUncheckedIndexedAccess` e `exactOptionalPropertyTypes` ligados.
- Textos visíveis ao usuário ficam em `apps/mobile/src/copy/pt-BR.ts`.
- Código e identificadores em inglês; textos e documentação em português do Brasil.
- Instale pacotes do app com versões compatíveis com o SDK do Expo (`npx expo install` quando houver acesso; caso contrário, use as versões de `bundledNativeModules.json` do pacote `expo`).
- O Expo muda a cada SDK: consulte a documentação da versão em uso (https://docs.expo.dev/versions/v58.0.0/) antes de usar uma API.

## Qualidade

- `npm run check` precisa passar antes de qualquer entrega.
- Não declare testes executados que não foram executados. Não esconda testes falhando.
- Não adicione dependência sem motivo registrado no README.
- Não crie infraestrutura ou serviço pago, nem faça deploy público, sem autorização.
- Não copie código ou conteúdo sem verificar a licença. O ELM327-emulator (CC BY-NC-SA 4.0) não é usado.
- Nunca commite segredos. O repositório é **público**: o CI roda gitleaks em todo push.

## Testes físicos

- Carro estacionado, freio de mão, câmbio em P; motor ligado só em local aberto e ventilado.
- Nenhum teste com o carro em movimento. Nenhum defeito provocado.
