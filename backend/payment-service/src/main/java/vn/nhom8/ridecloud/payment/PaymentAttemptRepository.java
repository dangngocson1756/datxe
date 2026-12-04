package vn.nhom8.ridecloud.payment;

import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PaymentAttemptRepository extends JpaRepository<PaymentAttempt, Long> {
  @EntityGraph(attributePaths = "payment")
  List<PaymentAttempt> findAllByOrderByRecordedAtDescIdDesc(Pageable page);

  boolean existsByRequestKey(String requestKey);

  List<PaymentAttempt> findByPaymentRideIdAndNumberLessThanEqualOrderByNumber(
      String rideId, int lastNumber);
}
