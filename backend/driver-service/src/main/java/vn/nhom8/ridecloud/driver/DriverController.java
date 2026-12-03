package vn.nhom8.ridecloud.driver;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.*;
import org.springframework.web.bind.annotation.*;

@RestController
public class DriverController {
  private final DriverService drivers;

  public DriverController(DriverService drivers) {
    this.drivers = drivers;
  }

  public record Profile(
      @NotBlank @Size(max = 40) String vehicle, @NotBlank @Size(max = 20) String plate) {}

  public record Location(@NotNull Double lat, @NotNull Double lng, @NotNull String source) {}

  public record Availability(@NotNull Boolean online) {}

  public record Reserve(
      @NotNull @Size(min = 36, max = 36) String rideId, @NotNull Double lat, @NotNull Double lng) {}

  @GetMapping("/api/drivers/nearby")
  public List<DriverService.View> nearby(@RequestParam double lat, @RequestParam double lng) {
    return drivers.nearby(lat, lng);
  }

  @GetMapping("/api/drivers/me")
  public DriverService.View me() {
    return drivers.me();
  }

  @PutMapping("/api/drivers/me/profile")
  public DriverService.View profile(@Valid @RequestBody Profile p) {
    return drivers.profile(p.vehicle(), p.plate());
  }

  @PutMapping("/api/drivers/me/location")
  public DriverService.View location(@Valid @RequestBody Location p) {
    return drivers.location(p.lat(), p.lng(), p.source());
  }

  @PutMapping("/api/drivers/me/availability")
  public DriverService.View availability(@Valid @RequestBody Availability p) {
    return drivers.availability(p.online());
  }

  @PostMapping("/internal/drivers/reserve")
  public DriverService.View reserve(@Valid @RequestBody Reserve r) {
    return drivers.reserve(r.rideId(), r.lat(), r.lng());
  }

  @PostMapping("/internal/drivers/release/{rideId}")
  public Map<String, Boolean> release(@PathVariable String rideId) {
    drivers.release(rideId);
    return Map.of("ok", true);
  }

  @GetMapping("/internal/drivers/{id}")
  public DriverService.View get(@PathVariable String id) {
    return drivers.get(id);
  }
}
