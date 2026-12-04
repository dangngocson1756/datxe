package vn.nhom8.ridecloud.driver;

import jakarta.persistence.*;
import java.time.Instant;
import org.hibernate.annotations.ColumnDefault;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(
    name = "drivers",
    indexes = {
      @Index(name = "idx_drivers_status_approval", columnList = "status, approval_status"),
      @Index(name = "idx_drivers_approval_name", columnList = "approval_status, name, id")
    })
public class Driver {
  @Id
  @Column(length = 36)
  public String id;

  @Column(nullable = false, length = 100)
  public String name;

  @Column(nullable = false, length = 40)
  public String vehicle;

  @Column(nullable = false, length = 20)
  public String plate;

  @Column(nullable = false, length = 12)
  public String status;

  // Giá trị mặc định khi thêm cột bảo toàn quyền nhận chuyến của các hồ sơ đã có.
  @Enumerated(EnumType.STRING)
  @JdbcTypeCode(SqlTypes.VARCHAR)
  @Column(nullable = false, length = 12)
  @ColumnDefault("'APPROVED'")
  public ApprovalStatus approvalStatus = ApprovalStatus.PENDING;

  @Column(length = 300)
  public String rejectReason;

  public Instant reviewedAt;

  public double lat;
  public double lng;

  @Column(nullable = false, length = 8)
  public String locationSource;

  public Instant locationUpdatedAt;

  @Column(unique = true, length = 36)
  public String currentRideId;

  @Version public Long version;

  public Driver() {}
}
