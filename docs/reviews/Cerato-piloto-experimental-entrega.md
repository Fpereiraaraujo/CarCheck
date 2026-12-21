# Piloto experimental Cerato 2011 — entrega

Autorização explícita de Fernando para retomar as leituras do adaptador ELM327 genérico. ADR 0021 registra a exceção pessoal, com hardware não validado.

- APK dedicado habilita o perfil local Kia Cerato 2011 e liga o Bluetooth após confirmação de veículo parado. Verifica velocidade zero antes de disponibilizar o diagnóstico e antes de leituras avulsas. Ao vivo interrompe ao detectar movimento ou velocidade indisponível. Sessão limitada a 120 s e inatividade a 30 s.
- Permite apenas a allowlist existente de configuração do adaptador e leitura OBD. Comandos de alteração da central, limpeza DTC, descoberta proprietária, escrita livre e viagem continuam bloqueados. A ponte Kotlin rejeita independente da fila todo comando fora da lista e exige a flag nativa de build do piloto.
- `npm run check` passou (884 testes: 454 mobile, 202 núcleo, 221 simulador/replay, 7 gateway). Inclui aceitação de leitura autorizada, revogação, recusa por ausência de velocidade, paridade da allowlist nativa e regressões dos bloqueios.
- APK assinado e compilado com FIPE e o perfil experimental, sem token no bundle. SHA-256 F067F46A06CE5C89F3BBAFBDE48ED6B825BF9D8131A500D434C5758B39266D82. Arquivo `CarCheck-Cerato-Leitura-Experimental.apk` em Downloads.
- O Galaxy não apareceu no ADB nesta etapa. Instalação e teste visual no telefone pendentes. Nenhuma conexão/transmissão foi realizada contra o carro real.

O funcionamento autônomo do ELM327 genérico e sua segurança elétrica permanecem sem validação física. O piloto não representa aprovação G2/G3 nem autorização comercial ou de uso em movimento.
