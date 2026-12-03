package vn.nhom8.ridecloud.payment;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "payments")
public class Payment {
  @Id
  @Column(length = 36)
  public String rideId;

  @Column(nullable = false, unique = true, length = 36)
  public String id;

  @Column(nullable = false, length = 36)
  public String riderId;

  public long amountVnd;

  @Column(nullable = false, length = 12)
  public String status;

  @Column(length = 80, unique = true)
  public String requestKey;

  public int attempts;
  public Instant createdAt;
  public Instant updatedAt;

  @Column(length = 40)
  public String receiptCode;

  @Version public Long version;

  public Payment() {}
}
