package vn.nhom8.ridecloud.payment;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(
    name = "payment_attempts",
    uniqueConstraints = {@UniqueConstraint(columnNames = {"ride_id", "attempt_number"})},
    indexes = @Index(name = "idx_payment_attempts_recorded", columnList = "recorded_at, id"))
public class PaymentAttempt {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
  public Long id;

  @ManyToOne(optional = false, fetch = FetchType.LAZY)
  @JoinColumn(name = "ride_id", nullable = false)
  public Payment payment;

  @Column(name = "attempt_number", nullable = false)
  public int number;
  @Column(nullable = false, unique = true, length = 80)
  public String requestKey;
  @Column(nullable = false, length = 12)
  public String outcome;
  @Column(nullable = false)
  public Instant recordedAt;

  protected PaymentAttempt() {}

  PaymentAttempt(Payment payment) {
    this.payment = payment;
    number = payment.attempts;
    requestKey = payment.requestKey;
    outcome = payment.status;
    recordedAt = payment.updatedAt;
  }
}
