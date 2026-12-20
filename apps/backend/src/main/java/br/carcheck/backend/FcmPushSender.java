package br.carcheck.backend;

import com.google.auth.oauth2.GoogleCredentials;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.messaging.AndroidConfig;
import com.google.firebase.messaging.AndroidNotification;
import com.google.firebase.messaging.BatchResponse;
import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.FirebaseMessagingException;
import com.google.firebase.messaging.MessagingErrorCode;
import com.google.firebase.messaging.MulticastMessage;
import com.google.firebase.messaging.Notification;
import java.io.FileInputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * FCM HTTP v1 pelo Firebase Admin SDK. Sem chave de conta de serviço configurada, só escreve no
 * log (modo simulado), para testar o fluxo sem Firebase.
 */
@Component
public class FcmPushSender implements PushSender {
  private static final Logger log = LoggerFactory.getLogger(FcmPushSender.class);
  private static final int BATCH = 500;
  private final FirebaseMessaging messaging;

  public FcmPushSender(CarCheckProperties props) throws IOException {
    if (props.firebaseCredentials().isEmpty()) {
      messaging = null;
      log.warn("Sem CARCHECK_FIREBASE_CREDENTIALS: avisos só vão para o log (modo simulado).");
      return;
    }
    try (var in = new FileInputStream(props.firebaseCredentials())) {
      FirebaseOptions options =
          FirebaseOptions.builder().setCredentials(GoogleCredentials.fromStream(in)).build();
      FirebaseApp app =
          FirebaseApp.getApps().isEmpty() ? FirebaseApp.initializeApp(options) : FirebaseApp.getInstance();
      messaging = FirebaseMessaging.getInstance(app);
    }
  }

  @Override
  public boolean live() {
    return messaging != null;
  }

  @Override
  public Result send(Notice notice, List<String> tokens) {
    if (tokens.isEmpty()) return new Result(0, 0, List.of());
    if (messaging == null) {
      log.info("[simulado] aviso {} para {} aparelhos: {}", notice.messageId(), tokens.size(), notice.title());
      return new Result(tokens.size(), 0, List.of());
    }
    Map<String, String> data = new HashMap<>();
    data.put("source", "carcheck-remote");
    data.put("messageId", notice.messageId());
    data.put("severity", notice.severity());
    if (notice.url() != null) data.put("url", notice.url());
    int sent = 0;
    int failed = 0;
    List<String> invalid = new ArrayList<>();
    for (int i = 0; i < tokens.size(); i += BATCH) {
      List<String> chunk = tokens.subList(i, Math.min(tokens.size(), i + BATCH));
      MulticastMessage msg =
          MulticastMessage.builder()
              .addAllTokens(chunk)
              .setNotification(Notification.builder().setTitle(notice.title()).setBody(notice.body()).build())
              .putAllData(data)
              .setAndroidConfig(
                  AndroidConfig.builder()
                      .setPriority(AndroidConfig.Priority.NORMAL)
                      .setNotification(
                          AndroidNotification.builder()
                              .setChannelId("avisos")
                              .setTag(notice.messageId())
                              .build())
                      .build())
              .build();
      try {
        BatchResponse res = messaging.sendEachForMulticast(msg);
        sent += res.getSuccessCount();
        failed += res.getFailureCount();
        for (int j = 0; j < res.getResponses().size(); j++) {
          var r = res.getResponses().get(j);
          if (r.isSuccessful()) continue;
          MessagingErrorCode code = r.getException().getMessagingErrorCode();
          if (code == MessagingErrorCode.UNREGISTERED || code == MessagingErrorCode.INVALID_ARGUMENT)
            invalid.add(chunk.get(j));
        }
      } catch (FirebaseMessagingException e) {
        log.error("Falha ao enviar pelo FCM: {}", e.getMessage());
        failed += chunk.size();
      }
    }
    return new Result(sent, failed, invalid);
  }
}
