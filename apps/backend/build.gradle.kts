// Backend mínimo do CarCheck (ADR 0019): só tokens de notificação e envio de avisos pelo FCM.
// Roda no PC do Fernando para testes; sem deploy e sem serviço pago.
plugins {
  java
  id("org.springframework.boot") version "4.2.1"
  id("io.spring.dependency-management") version "1.1.7"
}

group = "br.carcheck"
version = "0.1.0"

java {
  toolchain { languageVersion = JavaLanguageVersion.of(21) }
}

repositories { mavenCentral() }

dependencies {
  implementation("org.springframework.boot:spring-boot-starter-webmvc")
  implementation("org.springframework.boot:spring-boot-starter-validation")
  implementation("com.google.firebase:firebase-admin:9.12.0")
  testImplementation("org.springframework.boot:spring-boot-starter-webmvc-test")
  testRuntimeOnly("org.junit.platform:junit-platform-launcher")
}

tasks.withType<Test> { useJUnitPlatform() }
