package vn.nhom8.ridecloud.common;

import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;

/** Danh tính lấy từ JWT đã được kiểm chữ ký; không nhận userId do frontend tự khai. */
public final class Actor {
  private Actor() {}

  public static Jwt token() {
    return (Jwt) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
  }

  public static String id() {
    return token().getSubject();
  }

  public static String role() {
    return token().getClaimAsString("role");
  }

  public static String name() {
    return token().getClaimAsString("name");
  }

  public static void require(String role) {
    if (!role.equals(role())) throw ApiException.forbidden();
  }
}
