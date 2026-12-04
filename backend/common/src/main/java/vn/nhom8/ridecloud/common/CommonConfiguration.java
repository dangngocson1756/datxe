package vn.nhom8.ridecloud.common;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nimbusds.jose.jwk.source.ImmutableSecret;
import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;
import java.util.Map;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.*;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.oauth2.server.resource.authentication.*;
import org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationFilter;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.filter.OncePerRequestFilter;

@Configuration
@Import(ApiErrors.class)
public class CommonConfiguration {
  @Bean
  PasswordEncoder passwordEncoder() {
    return new BCryptPasswordEncoder();
  }

  @Bean
  JwtEncoder encoder(@Value("${app.jwt-secret}") String secret) {
    checkSecret(secret);
    return new NimbusJwtEncoder(new ImmutableSecret<>(secret.getBytes(StandardCharsets.UTF_8)));
  }

  @Bean
  JwtDecoder decoder(@Value("${app.jwt-secret}") String secret) {
    checkSecret(secret);
    var decoder =
        NimbusJwtDecoder.withSecretKey(
                new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"))
            .macAlgorithm(MacAlgorithm.HS256)
            .build();
    decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer("ridecloud-user-service"));
    return decoder;
  }

  private static void checkSecret(String s) {
    if (s.getBytes(StandardCharsets.UTF_8).length < 32)
      throw new IllegalStateException("JWT_SECRET phải có ít nhất 32 byte.");
  }

  @Bean
  SecurityFilterChain security(
      HttpSecurity http, ObjectMapper mapper, @Value("${app.internal-key}") String internalKey)
      throws Exception {
    if (internalKey.length() < 24)
      throw new IllegalStateException("INTERNAL_KEY phải có ít nhất 24 ký tự.");
    var authorities = new JwtGrantedAuthoritiesConverter();
    authorities.setAuthoritiesClaimName("role");
    authorities.setAuthorityPrefix("ROLE_");
    var converter = new JwtAuthenticationConverter();
    converter.setJwtGrantedAuthoritiesConverter(authorities);
    http.csrf(c -> c.disable())
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS));
    http.authorizeHttpRequests(
        a ->
            a.requestMatchers("/actuator/health", "/error")
                .permitAll()
                .requestMatchers(HttpMethod.POST, "/api/users/login", "/api/users/register")
                .permitAll()
                .requestMatchers("/internal/**")
                .hasRole("SERVICE")
                .requestMatchers("/api/drivers/admin/**", "/api/rides/admin/**", "/api/payments/admin/**")
                .hasRole("ADMIN")
                .anyRequest()
                .authenticated());
    http.oauth2ResourceServer(
        o ->
            o.jwt(j -> j.jwtAuthenticationConverter(converter))
                .authenticationEntryPoint(
                    (q, r, e) -> reply(mapper, r, 401, "UNAUTHORIZED", "Bạn cần đăng nhập lại.")));
    http.exceptionHandling(
        e ->
            e.authenticationEntryPoint(
                    (q, r, x) -> reply(mapper, r, 401, "UNAUTHORIZED", "Bạn cần đăng nhập."))
                .accessDeniedHandler(
                    (q, r, x) ->
                        reply(mapper, r, 403, "FORBIDDEN", "Bạn không có quyền truy cập.")));
    http.addFilterBefore(
        new OncePerRequestFilter() {
          @Override
          protected void doFilterInternal(
              HttpServletRequest q, HttpServletResponse r, FilterChain chain)
              throws ServletException, IOException {
            if (q.getRequestURI().startsWith("/internal/")) {
              String supplied = q.getHeader("X-Internal-Key");
              if (supplied == null
                  || !MessageDigest.isEqual(
                      internalKey.getBytes(StandardCharsets.UTF_8),
                      supplied.getBytes(StandardCharsets.UTF_8))) {
                reply(mapper, r, 401, "UNAUTHORIZED", "API nội bộ cần khóa dịch vụ.");
                return;
              }
              SecurityContextHolder.getContext()
                  .setAuthentication(
                      new UsernamePasswordAuthenticationToken(
                          "service", null, List.of(new SimpleGrantedAuthority("ROLE_SERVICE"))));
            }
            chain.doFilter(q, r);
          }
        },
        BearerTokenAuthenticationFilter.class);
    return http.build();
  }

  private static void reply(
      ObjectMapper m, HttpServletResponse r, int status, String code, String message)
      throws IOException {
    r.setStatus(status);
    r.setContentType("application/json;charset=UTF-8");
    m.writeValue(r.getOutputStream(), Map.of("code", code, "message", message));
  }
}
