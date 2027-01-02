# ADR 0032 — Versão da Google Play

**Status:** Implementada em 27/12/2026, a pedido do Fernando ("vamos atacar a postagem na playstore"). As escolhas abaixo são do Claude e podem mudar até a primeira publicação. Falta a revisão independente. Nenhum comando novo vai ao carro.

## Contexto

O nome mudou para RaioX Motor porque CarCheck é marca de terceiros na classe 9. O identificador do app (`br.carcheck.app`) ainda levava o nome antigo, e a Google Play não deixa trocá-lo depois da primeira publicação. A versão da loja também desligava a IA e a FIPE, que em 22/12 dependiam do notebook e hoje respondem pela internet (ADRs 0029 e 0031).

## Decisão

- **Identificador na loja:** `br.com.raioxmotor.app`, só com `EXPO_PUBLIC_CARCHECK_STORE=1`. Os APKs de teste seguem com `br.carcheck.app`, porque trocar apagaria os dados de quem já usa. Os dois apps podem conviver no mesmo celular; os registros passam de um para o outro pela cópia de segurança.
- **IA e FIPE ligadas**, com o endereço e as opções fixos em `apps/mobile/store/release.json`. O build para se algum valor for diferente ou se houver outra variável de piloto.
- **Continuam fora da loja:** histórico por placa, módulos (airbag, ABS e câmbio), os 17 parâmetros da ADR 0104 e o traçado por GPS. O `expo-location` nem entra no pacote: com ele, o Gradle do Expo apagava o limite "só até o Android 11" da permissão de localização (visto na compilação de 02/01/2027).
- **Denunciar resposta:** a Google Play exige que app com conteúdo gerado por IA permita denunciar sem sair dele. Cada resposta tem o botão, com três motivos. Vão o motivo e o texto da resposta; a pergunta e os dados do carro não. O servidor guarda por 90 dias.

## Alternativas

- Trocar o identificador em todos os builds: apagaria os dados do aparelho de teste.
- Usar o "não ajudou" como denúncia: não diz o motivo nem guarda o texto, então ninguém conseguiria agir.
- Sair sem IA e FIPE: elas são o destaque do Início atual.

## Consequências

- A rota `/v1/report` precisa ser publicada no servidor antes do envio à loja. Até lá, o botão avisa que não deu para enviar.
- A ficha de segurança dos dados passa a declarar conversa, placa, dados do carro e o identificador da instalação.
- Antes de abrir ao público: teto de uso para muitos clientes, prova de app original (ADR 0029), saldo da busca por placa (20 consultas no total por 31 dias, ADR 0031) e autorização da fonte FIPE para uso comercial (ADR 0021).
