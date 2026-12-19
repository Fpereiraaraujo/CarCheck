package br.carcheck.backend;

import java.util.List;

/** Uma instalação do app: id aleatório gerado no celular, token FCM e categorias ligadas. */
public record Device(
    String installationId,
    String token,
    String platform,
    String appVersion,
    List<String> categories,
    long updatedAt) {}
