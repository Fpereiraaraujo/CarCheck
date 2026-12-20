package br.carcheck.backend;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

/**
 * Backend mínimo do CarCheck (ADR 0019). Guarda só o token de notificação de cada instalação e
 * envia avisos pelo Firebase Cloud Messaging. Não recebe telemetria do carro: os alertas do carro
 * são calculados e notificados no próprio celular, sem internet.
 */
@SpringBootApplication
@ConfigurationPropertiesScan
public class CarCheckBackendApplication {
  public static void main(String[] args) {
    SpringApplication.run(CarCheckBackendApplication.class, args);
  }
}
