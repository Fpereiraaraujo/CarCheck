package br.carcheck.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class BackendTest {
  static final List<PushSender.Notice> sent = new ArrayList<>();
  static final List<String> invalid = new ArrayList<>();

  @DynamicPropertySource
  static void props(DynamicPropertyRegistry r) throws Exception {
    Path dir = Files.createTempDirectory("carcheck-backend");
    r.add("carcheck.data-dir", dir::toString);
    r.add("carcheck.api-key", () -> "app-key");
    r.add("carcheck.admin-key", () -> "admin-key");
  }

  @TestConfiguration
  static class FakeSender {
    @Bean
    @Primary
    PushSender fake() {
      return new PushSender() {
        public Result send(Notice n, List<String> tokens) {
          sent.add(n);
          return new Result(tokens.size() - invalid.size(), invalid.size(), List.copyOf(invalid));
        }

        public boolean live() {
          return false;
        }
      };
    }
  }

  @Autowired MockMvc mvc;
  @Autowired DeviceRegistry registry;

  String body(String token) {
    return "{\"token\":\"" + token + "\",\"platform\":\"android\",\"appVersion\":\"0.1.0\",\"categories\":[\"service\",\"x\"]}";
  }

  @Test
  void registraAtualizaERemoveToken() throws Exception {
    mvc.perform(put("/v1/devices/inst-abc12345").header("X-CarCheck-Key", "app-key")
            .contentType(MediaType.APPLICATION_JSON).content(body("tok-1")))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.categories[0]").value("service"))
        .andExpect(jsonPath("$.categories.length()").value(1));
    mvc.perform(put("/v1/devices/inst-abc12345").header("X-CarCheck-Key", "app-key")
            .contentType(MediaType.APPLICATION_JSON).content(body("tok-2")))
        .andExpect(status().isOk());
    assertThat(registry.find("inst-abc12345").orElseThrow().token()).isEqualTo("tok-2");
    mvc.perform(delete("/v1/devices/inst-abc12345").header("X-CarCheck-Key", "app-key"))
        .andExpect(status().isNoContent());
    assertThat(registry.find("inst-abc12345")).isEmpty();
  }

  @Test
  void recusaSemChaveOuComIdInvalido() throws Exception {
    mvc.perform(put("/v1/devices/inst-abc12345").contentType(MediaType.APPLICATION_JSON).content(body("t")))
        .andExpect(status().isUnauthorized());
    mvc.perform(put("/v1/devices/INVALIDO!").header("X-CarCheck-Key", "app-key")
            .contentType(MediaType.APPLICATION_JSON).content(body("t")))
        .andExpect(status().is4xxClientError());
    mvc.perform(post("/v1/admin/notices").header("X-CarCheck-Admin-Key", "errada")
            .contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"Oi\"}"))
        .andExpect(status().isForbidden());
  }

  @Test
  void enviaAvisoERemoveTokensInvalidos() throws Exception {
    for (String id : List.of("inst-aaaa1111", "inst-bbbb2222"))
      mvc.perform(put("/v1/devices/" + id).header("X-CarCheck-Key", "app-key")
              .contentType(MediaType.APPLICATION_JSON).content(body("tok-" + id)))
          .andExpect(status().isOk());
    invalid.add("tok-inst-bbbb2222");
    mvc.perform(post("/v1/admin/notices").header("X-CarCheck-Admin-Key", "admin-key")
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"title\":\"Novidade\",\"body\":\"Teste\",\"url\":\"/alertas\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.targets").value(2))
        .andExpect(jsonPath("$.removedTokens").value(1));
    invalid.clear();
    assertThat(registry.find("inst-bbbb2222")).isEmpty();
    assertThat(sent.getLast().url()).isEqualTo("/alertas");
    mvc.perform(post("/v1/admin/notices").header("X-CarCheck-Admin-Key", "admin-key")
            .contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"x\",\"url\":\"https://mal\"}"))
        .andExpect(status().isBadRequest());
  }
}
