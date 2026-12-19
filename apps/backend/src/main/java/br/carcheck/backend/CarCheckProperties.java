package br.carcheck.backend;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Configuração por variáveis de ambiente (nada de segredo no repositório, que é público).
 *
 * @param dataDir pasta do arquivo de tokens
 * @param apiKey chave simples que o app manda em X-CarCheck-Key (vazia = sem checagem; só para
 *     rede local, não é autenticação de verdade)
 * @param adminKey chave do envio de avisos (vazia = envio desligado)
 * @param firebaseCredentials caminho da chave de conta de serviço do Firebase (vazia = modo
 *     simulado: registra no log em vez de enviar)
 */
@ConfigurationProperties(prefix = "carcheck")
public record CarCheckProperties(
    String dataDir, String apiKey, String adminKey, String firebaseCredentials) {
  public CarCheckProperties {
    dataDir = dataDir == null || dataDir.isBlank() ? "./data" : dataDir;
    apiKey = apiKey == null ? "" : apiKey.trim();
    adminKey = adminKey == null ? "" : adminKey.trim();
    firebaseCredentials = firebaseCredentials == null ? "" : firebaseCredentials.trim();
  }
}
