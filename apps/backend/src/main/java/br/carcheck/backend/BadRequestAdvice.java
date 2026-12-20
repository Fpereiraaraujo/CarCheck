package br.carcheck.backend;

import jakarta.validation.ConstraintViolationException;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** Parâmetro fora do formato vira 400, sem detalhes internos. */
@RestControllerAdvice
public class BadRequestAdvice {
  @ExceptionHandler(ConstraintViolationException.class)
  public ResponseEntity<Map<String, String>> invalid() {
    return ResponseEntity.badRequest().body(Map.of("error", "invalid_request"));
  }
}
