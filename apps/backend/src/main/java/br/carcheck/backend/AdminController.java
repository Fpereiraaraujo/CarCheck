package br.carcheck.backend;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Envio de um aviso do CarCheck (categoria "service") para todos os aparelhos que aceitam, ou só
 * para uma instalação (teste). Tokens que o FCM recusou como inválidos saem do registro.
 */
@RestController
public class AdminController {
  private final DeviceRegistry registry;
  private final PushSender sender;

  public AdminController(DeviceRegistry registry, PushSender sender) {
    this.registry = registry;
    this.sender = sender;
  }

  public record NoticeRequest(
      @NotBlank @Size(max = 120) String title,
      @Size(max = 400) String body,
      @Pattern(regexp = "/[\\w\\-/?=&%.]{0,118}") String url,
      @Pattern(regexp = "info|warning|critical|success") String severity,
      @Pattern(regexp = "[a-z0-9-]{8,64}") String installationId) {}

  @PostMapping("/v1/admin/notices")
  public ResponseEntity<Map<String, Object>> send(@Valid @RequestBody NoticeRequest req) {
    List<Device> targets =
        req.installationId() != null
            ? registry.find(req.installationId()).stream().toList()
            : registry.withCategory("service");
    var notice =
        new PushSender.Notice(
            "n-" + UUID.randomUUID().toString().substring(0, 18),
            req.title(),
            req.body() == null ? "" : req.body(),
            req.url(),
            req.severity() == null ? "info" : req.severity());
    var result = sender.send(notice, targets.stream().map(Device::token).toList());
    int removed = result.invalidTokens().isEmpty() ? 0 : registry.removeTokens(result.invalidTokens());
    return ResponseEntity.ok(
        Map.of(
            "messageId", notice.messageId(),
            "targets", targets.size(),
            "sent", result.sent(),
            "failed", result.failed(),
            "removedTokens", removed,
            "live", sender.live()));
  }
}
