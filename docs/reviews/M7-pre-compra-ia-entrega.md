# M7 — IA na pré-compra

A avaliação de pré-compra oferece uma conversa contextual com a CarCheck AI após a geração do relatório local. A integração utiliza o gateway existente, autenticação e consentimento de envio. O contexto inclui apenas dados estruturados do candidato e evidências reais disponíveis. A consulta não inclui placa, VIN, localização, anotações livres ou dados de outra garagem. O histórico de análises é vinculado ao candidato.

## Validação

- `npm run check` concluído com sucesso (858 testes: 449 mobile, 7 gateway, 186 OBD e 216 simulador).
- APK Android arm64 release compilado, assinado com o mesmo certificado do piloto anterior e instalado via ADB com sucesso. A atividade principal abriu no Galaxy.
- SHA-256 do APK: 3B6ADABEB8B51BF8AB259250EAE7AB8269820CD6E5CD21D950A1C9D89AFE465E.
- A consulta real à OpenAI e a leitura com scanner físico permanecem pendentes de teste pelo usuário. O gateway do piloto usa porta 4317 com ADB reverse e requer a chave no computador.
