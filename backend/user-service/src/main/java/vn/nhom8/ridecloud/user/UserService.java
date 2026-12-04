package vn.nhom8.ridecloud.user;

import java.time.*;
import java.util.*;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.stereotype.Service;
import vn.nhom8.ridecloud.common.*;

@Service
public class UserService {
  private final AccountRepository accounts;
  private final PasswordEncoder passwords;
  private final JwtEncoder encoder;

  public UserService(AccountRepository accounts, PasswordEncoder passwords, JwtEncoder encoder) {
    this.accounts = accounts;
    this.passwords = passwords;
    this.encoder = encoder;
  }

  public record UserView(String id, String username, String name, String role) {}

  public record Session(String token, UserView user, Instant expiresAt) {
    @Override public String toString() { return "Session"; }
  }

  public UserView view(Account a) {
    return new UserView(a.id, a.username, a.name, a.role);
  }

  public UserView register(String username, String name, String password, String role) {
    if (!Set.of("RIDER", "DRIVER").contains(role))
      throw ApiException.bad("Vai trò phải là RIDER hoặc DRIVER.");
    return view(createAccount(username, name, password, role));
  }

  private Account createAccount(String username, String name, String password, String role) {
    var a = new Account();
    a.id = UUID.randomUUID().toString();
    a.username = username.toLowerCase(Locale.ROOT);
    a.name = name.strip();
    a.passwordHash = passwords.encode(password);
    a.role = role;
    a.createdAt = Instant.now();
    try {
      accounts.saveAndFlush(a);
    } catch (DataIntegrityViolationException e) {
      throw ApiException.conflict("Tên đăng nhập đã được sử dụng.");
    }
    return a;
  }

  public void initializeAdmin(String username, String password, String name) {
    if (username.isBlank() && password.isEmpty()) return;
    if (!username.matches("[A-Za-z0-9_]{3,30}") || password.isBlank() || password.length() < 8
        || password.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72 || name.strip().length() > 100)
      throw new IllegalStateException("Kiểm tra cấu hình ADMIN_USERNAME (3–30 ký tự), ADMIN_PASSWORD "
          + "(ít nhất 8 ký tự, tối đa 72 byte) và ADMIN_NAME (tối đa 100 ký tự).");
    String login = username.toLowerCase(Locale.ROOT);
    var account = accounts.findByUsername(login);
    if (account.isEmpty()) {
      try {
        createAccount(login, name.isBlank() ? "Quản trị viên" : name, password, "ADMIN");
        return;
      } catch (ApiException e) {
        if (e.status != 409) throw e;
        account = accounts.findByUsername(login);
      }
    }
    if (account.isEmpty() || !"ADMIN".equals(account.get().role))
      throw new IllegalStateException("ADMIN_USERNAME trùng tài khoản đã có. Hãy chọn tên quản trị khác.");
  }

  public Session login(String username, String password) {
    var a =
        accounts
            .findByUsername(username.toLowerCase(Locale.ROOT))
            .orElseThrow(
                () ->
                    new ApiException(
                        401, "LOGIN_FAILED", "Tên đăng nhập hoặc mật khẩu chưa đúng."));
    if (!passwords.matches(password, a.passwordHash))
      throw new ApiException(401, "LOGIN_FAILED", "Tên đăng nhập hoặc mật khẩu chưa đúng.");
    return session(a);
  }

  public UserView me() {
    return view(
        accounts
            .findById(Actor.id())
            .orElseThrow(() -> ApiException.missing("Không tìm thấy tài khoản.")));
  }

  private Session session(Account a) {
    Instant now = Instant.now(), expires = now.plus(Duration.ofHours(2));
    var claims =
        JwtClaimsSet.builder()
            .issuer("ridecloud-user-service")
            .subject(a.id)
            .issuedAt(now)
            .expiresAt(expires)
            .claim("role", a.role)
            .claim("name", a.name)
            .claim("username", a.username)
            .build();
    String token =
        encoder
            .encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
            .getTokenValue();
    return new Session(token, view(a), expires);
  }
}
