package br.carcheck.backend;

import java.util.List;

/** Envio de um aviso para vários tokens. Devolve os tokens que o FCM disse que não valem mais. */
public interface PushSender {
  record Notice(String messageId, String title, String body, String url, String severity) {}

  record Result(int sent, int failed, List<String> invalidTokens) {}

  Result send(Notice notice, List<String> tokens);

  boolean live();
}
