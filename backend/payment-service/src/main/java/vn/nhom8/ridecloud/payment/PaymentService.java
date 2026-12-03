package vn.nhom8.ridecloud.payment;

import java.time.Instant;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import vn.nhom8.ridecloud.common.*;

@Service
public class PaymentService {
  private final PaymentRepository payments;
  private final ServiceClient rides;
  private final TransactionTemplate tx;
  private final boolean demoMode;

  public PaymentService(
      PaymentRepository payments,
      PlatformTransactionManager manager,
      @Value("${app.ride-url}") String url,
      @Value("${app.internal-key}") String key,
      @Value("${app.demo-mode}") boolean demoMode) {
    this.payments = payments;
    this.rides = new ServiceClient(url, key);
    tx = new TransactionTemplate(manager);
    this.demoMode = demoMode;
  }

  public record View(
      String id,
      String rideId,
      long amountVnd,
      String status,
      int attempts,
      Instant updatedAt,
      String receiptCode,
      String mode) {}

  private View view(Payment p) {
    return new View(
        p.id, p.rideId, p.amountVnd, p.status, p.attempts, p.updatedAt, p.receiptCode, "SIMULATED");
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
        .orElse(new View(null, rideId, r.fareVnd(), "UNPAID", 0, null, null, "SIMULATED"));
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
    return tx.execute(
        s -> {
          var p = payments.locked(rideId);
          // Khóa hàng DB + một payment cho mỗi ride: bấm nhiều lần không thu nhiều lần.
          if ("SUCCESS".equals(p.status) || requestKey.equals(p.requestKey)) return view(p);
          p.requestKey = requestKey;
          p.attempts++;
          p.status = outcome;
          p.updatedAt = Instant.now();
          if ("SUCCESS".equals(outcome))
            p.receiptCode = "DEMO-" + p.id.substring(0, 8).toUpperCase(Locale.ROOT);
          return view(payments.saveAndFlush(p));
        });
  }
}
