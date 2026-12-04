package vn.nhom8.ridecloud.user;

import java.time.Instant;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/** Tài khoản giả để demo lớp học. Tắt DEMO_MODE để không tự tạo dữ liệu mẫu. */
@Component
@Order(0)
@ConditionalOnProperty(name = "app.demo-mode", havingValue = "true")
public class DemoAccounts implements CommandLineRunner {
  private final AccountRepository accounts;
  private final PasswordEncoder passwords;

  public DemoAccounts(AccountRepository accounts, PasswordEncoder passwords) {
    this.accounts = accounts;
    this.passwords = passwords;
  }

  @Override
  public void run(String... args) {
    seed("00000000-0000-0000-0000-000000000001", "khach", "Khách trải nghiệm", "RIDER");
    seed("00000000-0000-0000-0000-000000000011", "taixe1", "Minh An · tài xế mẫu", "DRIVER");
    seed("00000000-0000-0000-0000-000000000012", "taixe2", "Hoàng Nam · tài xế mẫu", "DRIVER");
    seed("00000000-0000-0000-0000-000000000013", "taixe3", "Thanh Bình · tài xế mẫu", "DRIVER");
  }

  private void seed(String id, String username, String name, String role) {
    if (accounts.findByUsername(username).isPresent()) return;
    var a = new Account();
    a.id = id;
    a.username = username;
    a.name = name;
    a.role = role;
    a.createdAt = Instant.now();
    a.passwordHash = passwords.encode("Demo@12345");
    accounts.save(a);
  }
}
