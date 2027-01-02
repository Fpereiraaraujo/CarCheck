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

- O app executa **somente leitura** na central do veículo. Única exceção: apagar os códigos do motor (modo 04), só por `ObdSession.clearTroubleCodes`, com as conferências da ADR 0011. A descoberta de módulos (ADR 0012, CAN e linha K) só lê e sempre volta o cabeçalho e o protocolo ao padrão. Apagar airbag/ABS/câmbio só por `ObdSession.clearModuleCodes` (ADR 0018), com as conferências da ADR 0011. Modos 02 (só quadro 00) e 06 (lista fechada de MIDs, carro parado) são leitura, pela ADR 0013. Com o carro andando, só a medição de consumo (ADR 0016), o diário de viagens e o medidor de desempenho (ADR 0017) e o monitoramento em segundo plano (ADRs 0019 e 0028, só notificações; liga junto com o scanner) leem sensores sem mostrar números na tela. O Ao vivo, o HUD e os números do Raio-X seguem com o carro andando (ADR 0025); girar e abrir peças, a IA e a pré-compra esperam o carro parar. Dez minutos sem sinal de motor ligado nem pedido da pessoa fecham a conexão, também com o app na tela (ADR 0026).
- Todo comando enviado ao scanner vem de uma allowlist explícita (ADR 0004). Não existe API que aceite texto livre.
- Diagnóstico expandido (ADR 0104): os 17 parâmetros só são lidos por `ObdSession.readExpanded`, um por vez, com velocidade zero antes e depois, só no Kia Cerato e na Volkswagen Amarok 2012 de teste, depois de a pessoa confirmar o carro na tela, e nunca na versão da loja nem na inspeção de compra.
- Proibido: modo 04 fora do caminho da ADR 0011, modo 08, modo 09/VIN sem avaliação, serviços UDS/KWP e `ATSH` fora da descoberta da ADR 0012, `ATMA`, `ATPP`, comandos vindos da IA ou do usuário, terminal genérico.
- Toda resposta passa pelo `SessionGuard` (ADR 0024). Mudança no núcleo OBD precisa passar na campanha do carro virtual (`npm run campaign` em `packages/obd-sim`).
- Apagar códigos e procurar módulos exigem rotação 0, velocidade 0 e bateria sem carga (ADR 0026). A allowlist existe também em `CommandGuard.kt` (Android) e `CommandGuard.swift` (iPhone, ADR 0027): mude as três juntas. As 17 leituras expandidas ficam fechadas no iPhone.
- Mudar a allowlist exige ADR, aprovação do Fernando e revisão.
- Nenhum texto pode dizer que o carro está "100% saudável" ou "seguro para dirigir". Nada de nota de saúde 0–100 sem metodologia validada.

## Dados

- Todo dado carrega sua origem (`SIMULATED`, `REPLAY`, `REAL`). Dado simulado nunca é apresentado como real (ADR 0005).
- Valor ausente nunca vira zero. Ausência de resposta não é ausência de falha.
- Não coletar VIN, placa, localização ou nome sem necessidade e sem decisão registrada (LGPD). Única localização: o traçado opcional do diário, só no celular (ADR 0017).
- Telemetria do carro não vai ao servidor. O backend só guarda o token de notificação de cada instalação (ADR 0019).

## Código

- `packages/obd-core` é TypeScript puro: sem React, React Native ou Expo (verificado por lint e teste).
- TypeScript strict, `noUncheckedIndexedAccess` e `exactOptionalPropertyTypes` ligados.
- Textos visíveis ao usuário ficam em `apps/mobile/src/copy/pt-BR.ts`.
- Android e iPhone usam as mesmas telas e componentes. O que muda por sistema passa por `bySystem` (`src/native/platform.ts`), sem duplicar tela.
- Código e identificadores em inglês; textos e documentação em português do Brasil.
- Instale pacotes do app com versões compatíveis com o SDK do Expo (`npx expo install` quando houver acesso; caso contrário, use as versões de `bundledNativeModules.json` do pacote `expo`).
- O Expo muda a cada SDK: consulte a documentação da versão em uso (https://docs.expo.dev/versions/v58.0.0/) antes de usar uma API.

## Qualidade

- `npm run check` precisa passar antes de qualquer entrega.
- Critério de entrega do Fernando (23/12/2026): uma melhoria do app só é considerada entregue após gerar o APK correspondente, instalar ou atualizar o CarCheck no Samsung S24 e confirmar a instalação. Commit, CI verde ou APK gerado, isoladamente, não constituem entrega. Se o dispositivo não estiver disponível ou houver bloqueio de segurança/qualidade, informar a entrega como pendente, sem desinstalar o app ou apagar seus dados.
- Não declare testes executados que não foram executados. Não esconda testes falhando.
- Não adicione dependência sem motivo registrado no README.
- Não crie infraestrutura ou serviço pago, nem faça deploy público, sem autorização.
- Não copie código ou conteúdo sem verificar a licença. O ELM327-emulator (CC BY-NC-SA 4.0) não é usado.
- Nunca commite segredos. O repositório é **público**: o CI roda gitleaks em todo push.

## Testes físicos

- Carro estacionado, freio de mão, câmbio em P; motor ligado só em local aberto e ventilado.
- Nenhum teste com o carro em movimento. Nenhum defeito provocado.
