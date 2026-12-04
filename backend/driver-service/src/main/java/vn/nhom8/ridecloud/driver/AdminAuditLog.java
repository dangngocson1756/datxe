package vn.nhom8.ridecloud.driver;

import jakarta.persistence.*;
import java.time.Instant;
import org.hibernate.annotations.Immutable;

@Entity
@Immutable
@Table(
    name = "admin_audit_log",
    indexes = @Index(name = "idx_audit_created", columnList = "created_at, id"))
public class AdminAuditLog {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
  public Long id;
  @Column(nullable = false, length = 36)
  public String adminId;
  @Column(nullable = false, length = 8)
  public String action;
  @Column(nullable = false, length = 36)
  public String targetDriverId;
  @Column(length = 300)
  public String reason;
  @Column(nullable = false)
  public Instant createdAt;

  protected AdminAuditLog() {}

  AdminAuditLog(String adminId, String action, Driver driver) {
    this.adminId = adminId;
    this.action = action;
    this.targetDriverId = driver.id;
    this.reason = driver.rejectReason;
    this.createdAt = driver.reviewedAt;
  }
}
