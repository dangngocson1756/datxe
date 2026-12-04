package vn.nhom8.ridecloud.payment;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PaymentAttemptRepository extends JpaRepository<PaymentAttempt, Long> {
  boolean existsByRequestKey(String requestKey);

  List<PaymentAttempt> findByPaymentRideIdAndNumberLessThanEqualOrderByNumber(
      String rideId, int lastNumber);
}
