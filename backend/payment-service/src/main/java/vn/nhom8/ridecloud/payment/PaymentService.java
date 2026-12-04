package vn.nhom8.ridecloud.payment;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import vn.nhom8.ridecloud.common.*;

@Service
public class PaymentService {
  private final PaymentRepository payments;
  private final PaymentAttemptRepository journal;
  private final ServiceClient rides;
  private final TransactionTemplate tx;
  private final boolean demoMode;

  public PaymentService(
      PaymentRepository payments,
      PaymentAttemptRepository journal,
      PlatformTransactionManager manager,
      @Value("${app.ride-url}") String url,
      @Value("${app.internal-key}") String key,
      @Value("${app.demo-mode}") boolean demoMode) {
    this.payments = payments;
    this.journal = journal;
    this.rides = new ServiceClient(url, key);
    tx = new TransactionTemplate(manager);
    this.demoMode = demoMode;
  }

  public record AttemptView(int number, String outcome, Instant recordedAt) {}

  public record AdminAttempt(String rideId, int number, Instant recordedAt, String outcome,
      long amountVnd, String paymentStatus, String receiptCode) {}

  public List<AdminAttempt> recent(int limit) {
    Actor.require("ADMIN");
    if (limit < 1) throw ApiException.bad("Số dòng phải lớn hơn 0.");
    return journal.findAllByOrderByRecordedAtDescIdDesc(PageRequest.of(0, Math.min(limit, 200)))
        .stream().map(a -> new AdminAttempt(a.payment.rideId, a.number, a.recordedAt, a.outcome,
            a.payment.amountVnd, a.payment.status, a.payment.receiptCode)).toList();
  }

  public record View(
      String id,
      String rideId,
      long amountVnd,
      String status,
      int attempts,
      Instant updatedAt,
      String receiptCode,
      String mode,
      List<AttemptView> history) {}

  private View view(Payment p) {
    var history = journal.findByPaymentRideIdAndNumberLessThanEqualOrderByNumber(p.rideId, p.attempts)
        .stream().map(a -> new AttemptView(a.number, a.outcome, a.recordedAt)).toList();
    return new View(p.id, p.rideId, p.amountVnd, p.status, p.attempts, p.updatedAt,
        p.receiptCode, "SIMULATED", history);
  }

  private Contracts.RideInfo authorizedRide(String rideId) {
    var r = rides.get("/internal/rides/" + rideId, Contracts.RideInfo.class);
    if (!Actor.id().equals(r.riderId()) && !Actor.id().equals(r.driverId()))
      throw ApiException.forbidden();
    return r;
  }

  public View get(String rideId) {
    var r = authorizedRide(rideId);
    return payments
        .findById(rideId)
        .map(this::view)
        .orElseGet(() -> new View(null, rideId, r.fareVnd(), "UNPAID", 0, null, null,
            "SIMULATED", List.of()));
  }

  public View pay(String rideId, String outcome, String requestKey) {
    Actor.require("RIDER");
    if (!demoMode)
      throw new ApiException(
          503,
          "PAYMENT_NOT_CONFIGURED",
          "Thanh toán thật chưa được tích hợp; chế độ mô phỏng đang tắt.");
    if (!Set.of("SUCCESS", "FAILED").contains(outcome))
      throw ApiException.bad("Kết quả thử nghiệm phải là SUCCESS hoặc FAILED.");
    if (requestKey == null || !requestKey.matches("[A-Za-z0-9_-]{8,80}"))
      throw ApiException.bad("Idempotency-Key không hợp lệ.");
    var r = authorizedRide(rideId);
    if (!Actor.id().equals(r.riderId())) throw ApiException.forbidden();
    if (!"COMPLETED".equals(r.status()))
      throw ApiException.conflict("Chỉ thanh toán sau khi chuyến đã hoàn thành.");
    // Số tiền lấy từ Ride Service; frontend không quyết định số tiền giao dịch.
    if (!payments.existsById(rideId)) {
      var p = new Payment();
      p.rideId = rideId;
      p.id = UUID.randomUUID().toString();
      p.riderId = r.riderId();
      p.amountVnd = r.fareVnd();
      p.status = "UNPAID";
      p.createdAt = Instant.now();
      try {
        tx.executeWithoutResult(s -> payments.saveAndFlush(p));
      } catch (DataIntegrityViolationException ignored) {
        /* Giao dịch khác vừa tạo bản ghi cho cùng chuyến. */
      }
    }
    try {
      return tx.execute(s -> recordAttempt(payments.locked(rideId), outcome, requestKey));
    } catch (DataIntegrityViolationException e) {
      if (journal.existsByRequestKey(requestKey))
        throw ApiException.conflict("Khóa thanh toán đã được dùng cho một giao dịch khác.");
      throw e;
    }
  }

  private View recordAttempt(Payment p, String outcome, String requestKey) {
    if ("SUCCESS".equals(p.status)) return view(p);
    var history = journal.findByPaymentRideIdAndNumberLessThanEqualOrderByNumber(p.rideId, p.attempts);
    for (var previous : history) {
      if (requestKey.equals(previous.requestKey)) {
        if (!outcome.equals(previous.outcome))
          throw ApiException.conflict("Khóa thanh toán đã được dùng với kết quả khác.");
        return view(p);
      }
    }
    // Phiên bản cũ chỉ lưu được lần gần nhất. Giữ lại bản ghi đó trước khi ghi lần mới.
    if (p.requestKey != null && history.isEmpty()) {
      if (requestKey.equals(p.requestKey)) {
        if (!outcome.equals(p.status))
          throw ApiException.conflict("Khóa thanh toán đã được dùng với kết quả khác.");
        return view(p);
      }
      journal.save(new PaymentAttempt(p));
    }
    p.requestKey = requestKey;
    p.attempts++;
    p.status = outcome;
    p.updatedAt = Instant.now().truncatedTo(ChronoUnit.MICROS);
    if ("SUCCESS".equals(outcome))
      p.receiptCode = "DEMO-" + p.id.replace("-", "").toUpperCase(Locale.ROOT);
    journal.saveAndFlush(new PaymentAttempt(p));
    return view(p);
  }
}
