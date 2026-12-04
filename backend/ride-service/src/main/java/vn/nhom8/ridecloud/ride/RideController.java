package vn.nhom8.ridecloud.ride;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;
import org.springframework.web.bind.annotation.*;

@RestController
public class RideController {
  private final RideService rides;
  private final FareCalculator fares;

  public RideController(RideService rides, FareCalculator fares) {
    this.rides = rides;
    this.fares = fares;
  }

  public record Book(
      @NotBlank @Size(max = 160) String pickupLabel,
      @NotNull Double pickupLat,
      @NotNull Double pickupLng,
      @NotBlank @Size(max = 160) String dropoffLabel,
      @NotNull Double dropoffLat,
      @NotNull Double dropoffLng) {}

  @PostMapping("/api/rides/quote")
  public FareCalculator.Quote quote(@Valid @RequestBody Book r) {
    return fares.quote(r.pickupLat(), r.pickupLng(), r.dropoffLat(), r.dropoffLng());
  }

  @PostMapping("/api/rides")
  public Ride book(@Valid @RequestBody Book r, @RequestHeader("Idempotency-Key") String key) {
    return rides.book(r, key);
  }

  @GetMapping("/api/rides")
  public List<Ride> list() {
    return rides.list();
  }

  @GetMapping("/api/rides/admin/recent")
  public List<RideService.AdminRide> recent(@RequestParam(required = false) String status,
      @RequestParam(defaultValue = "50") int limit) {
    return rides.recent(status, limit);
  }

  @GetMapping("/api/rides/{id}")
  public Ride get(@PathVariable String id) {
    return rides.get(id);
  }

  @GetMapping("/api/rides/{id}/tracking")
  public RideService.Tracking tracking(@PathVariable String id) {
    return rides.tracking(id);
  }

  @PostMapping("/api/rides/{id}/{action}")
  public Ride action(@PathVariable String id, @PathVariable String action) {
    return rides.action(id, action);
  }

  @GetMapping("/internal/rides/{id}")
  public Ride internal(@PathVariable String id) {
    return rides.internal(id);
  }
}
