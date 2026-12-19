package br.carcheck.backend;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.security.MessageDigest;
import java.nio.charset.StandardCharsets;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Chaves simples: X-CarCheck-Key para o app (quando configurada) e X-CarCheck-Admin-Key para o
 * envio de avisos (sempre exigida; sem chave configurada, o envio fica desligado).
 */
@Component
public class ApiKeyFilter extends OncePerRequestFilter {
  private final CarCheckProperties props;

  public ApiKeyFilter(CarCheckProperties props) {
    this.props = props;
  }

  @Override
  protected void doFilterInternal(
      HttpServletRequest req, HttpServletResponse res, FilterChain chain)
      throws ServletException, IOException {
    String path = req.getRequestURI();
    if (path.startsWith("/v1/admin/")) {
      if (props.adminKey().isEmpty() || !same(props.adminKey(), req.getHeader("X-CarCheck-Admin-Key"))) {
        res.sendError(HttpServletResponse.SC_FORBIDDEN);
        return;
      }
    } else if (path.startsWith("/v1/devices/") && !props.apiKey().isEmpty()) {
      if (!same(props.apiKey(), req.getHeader("X-CarCheck-Key"))) {
        res.sendError(HttpServletResponse.SC_UNAUTHORIZED);
        return;
      }
    }
    chain.doFilter(req, res);
  }

  private static boolean same(String expected, String given) {
    if (given == null) return false;
    return MessageDigest.isEqual(
        expected.getBytes(StandardCharsets.UTF_8), given.getBytes(StandardCharsets.UTF_8));
  }
}
