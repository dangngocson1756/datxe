package vn.nhom8.ridecloud.payment;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/payments")
public class PaymentController {
  private final PaymentService payments;

  public PaymentController(PaymentService payments) {
    this.payments = payments;
  }

  public record Pay(@NotNull @Size(min = 36, max = 36) String rideId, @NotNull String outcome) {}

  @PostMapping
  public PaymentService.View pay(
      @Valid @RequestBody Pay r, @RequestHeader("Idempotency-Key") String key) {
    return payments.pay(r.rideId(), r.outcome(), key);
  }

  @GetMapping("/ride/{rideId}")
  public PaymentService.View get(@PathVariable String rideId) {
    return payments.get(rideId);
  }
}
