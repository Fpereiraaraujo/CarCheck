package br.carcheck.backend;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Registro, atualização e remoção do token de notificação de uma instalação. */
@RestController
@Validated
public class DeviceController {
  static final Set<String> CATEGORIES = Set.of("service");
  private final DeviceRegistry registry;

  public DeviceController(DeviceRegistry registry) {
    this.registry = registry;
  }

  public record RegisterRequest(
      @NotBlank @Size(max = 4096) String token,
      @Pattern(regexp = "android") String platform,
      @Size(max = 32) String appVersion,
      @Size(max = 10) List<@Pattern(regexp = "[a-z]{1,20}") String> categories) {}

  @PutMapping("/v1/devices/{id}")
  public ResponseEntity<Map<String, Object>> register(
      @PathVariable @Pattern(regexp = "[a-z0-9-]{8,64}") String id,
      @Valid @RequestBody RegisterRequest body) {
    List<String> categories =
        body.categories() == null
            ? List.of()
            : body.categories().stream().filter(CATEGORIES::contains).distinct().toList();
    registry.upsert(
        new Device(
            id,
            body.token(),
            body.platform() == null ? "android" : body.platform(),
            body.appVersion() == null ? "" : body.appVersion(),
            categories,
            System.currentTimeMillis()));
    return ResponseEntity.ok(Map.of("installationId", id, "categories", categories));
  }

  @DeleteMapping("/v1/devices/{id}")
  public ResponseEntity<Void> remove(@PathVariable @Pattern(regexp = "[a-z0-9-]{8,64}") String id) {
    return registry.remove(id) ? ResponseEntity.noContent().build() : ResponseEntity.notFound().build();
  }

  @GetMapping("/v1/health")
  public Map<String, Object> health() {
    return Map.of("status", "ok", "devices", registry.size());
  }
}
