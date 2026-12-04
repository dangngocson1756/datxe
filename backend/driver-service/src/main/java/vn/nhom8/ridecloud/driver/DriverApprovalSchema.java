package vn.nhom8.ridecloud.driver;

import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
@Order(0)
public class DriverApprovalSchema implements CommandLineRunner {
  private final JdbcTemplate db;

  public DriverApprovalSchema(JdbcTemplate db) { this.db = db; }

  @Override
  public void run(String... args) {
    // Hibernate đã thêm cột NOT NULL với default APPROVED cho toàn bộ hồ sơ cũ.
    // Đổi default cho INSERT về sau, không cập nhật lại các quyết định đã lưu.
    db.execute("ALTER TABLE drivers ALTER COLUMN approval_status SET DEFAULT 'PENDING'");
  }
}
