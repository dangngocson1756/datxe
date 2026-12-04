package vn.nhom8.ridecloud.ride;

import java.time.Instant;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import vn.nhom8.ridecloud.common.*;

@Service
public class RideService {
  private final RideRepository rides;
  private final FareCalculator fares;
  private final TransactionTemplate tx;
  private final ServiceClient drivers;

  public RideService(
      RideRepository rides,
      FareCalculator fares,
      PlatformTransactionManager manager,
      @Value("${app.driver-url}") String url,
      @Value("${app.internal-key}") String key) {
    this.rides = rides;
    this.fares = fares;
    tx = new TransactionTemplate(manager);
    drivers = new ServiceClient(url, key);
  }

  public List<Ride> list() {
    return "DRIVER".equals(Actor.role())
        ? rides.findTop50ByDriverIdOrderByCreatedAtDesc(Actor.id())
        : rides.findTop50ByRiderIdOrderByCreatedAtDesc(Actor.id());
  }

  public record AdminRide(String id, Instant createdAt, String riderName, String driverName,
      String pickupLabel, String dropoffLabel, double distanceKm, long fareVnd, String status) {}

  public List<AdminRide> recent(String status, int limit) {
    Actor.require("ADMIN");
    if (limit < 1) throw ApiException.bad("Số dòng phải lớn hơn 0.");
    var page = PageRequest.of(0, Math.min(limit, 200));
    if (status != null && !Set.of("REQUESTED", "ASSIGNED", "ACCEPTED", "IN_PROGRESS",
        "COMPLETED", "CANCELLED", "FAILED").contains(status))
      throw ApiException.bad("Trạng thái chuyến không hợp lệ.");
    var rows = status == null ? rides.findAllByOrderByCreatedAtDescIdDesc(page)
        : rides.findByStatusOrderByCreatedAtDescIdDesc(status, page);
    return rows.stream().map(r -> new AdminRide(r.id, r.createdAt, r.riderName, r.driverName,
        r.pickupLabel, r.dropoffLabel, r.distanceKm, r.fareVnd, r.status)).toList();
  }

  public Ride internal(String id) {
    return rides.findById(id).orElseThrow(() -> ApiException.missing("Không tìm thấy chuyến."));
  }

  public Ride get(String id) {
    var r = internal(id);
    authorize(r);
    return r;
  }

  private void authorize(Ride r) {
    if (!Actor.id().equals(r.riderId) && !Actor.id().equals(r.driverId))
      throw ApiException.forbidden();
  }

  public record Tracking(String rideId, Contracts.DriverInfo driver) {}

  public Tracking tracking(String id) {
    var r = get(id);
    if (!Set.of("REQUESTED", "ASSIGNED", "ACCEPTED", "IN_PROGRESS").contains(r.status))
      throw ApiException.conflict("Theo dõi vị trí đã kết thúc cùng chuyến đi.");
    return new Tracking(
        id,
        r.driverId == null
            ? null
            : drivers.get("/internal/drivers/" + r.driverId, Contracts.DriverInfo.class));
  }

  public Ride book(RideController.Book b, String requestKey) {
    Actor.require("RIDER");
    if (requestKey == null || !requestKey.matches("[A-Za-z0-9_-]{8,80}"))
      throw ApiException.bad("Idempotency-Key phải có 8–80 ký tự chữ, số, dấu gạch.");
    var old = rides.findByRiderIdAndRequestKey(Actor.id(), requestKey);
    if (old.isPresent()) return replay(old.get(), b);
    var quote = fares.quote(b.pickupLat(), b.pickupLng(), b.dropoffLat(), b.dropoffLng());
    var r = new Ride();
    r.id = UUID.randomUUID().toString();
    r.riderId = Actor.id();
    r.riderName = Actor.name();
    r.activeRider = r.riderId;
    r.requestKey = requestKey;
    r.pickupLabel = b.pickupLabel().strip();
    r.dropoffLabel = b.dropoffLabel().strip();
    r.pickupLat = b.pickupLat();
    r.pickupLng = b.pickupLng();
    r.dropoffLat = b.dropoffLat();
    r.dropoffLng = b.dropoffLng();
    r.distanceKm = quote.distanceKm();
    r.viaLat = quote.viaLat();
    r.viaLng = quote.viaLng();
    r.baseFareVnd = quote.baseFareVnd();
    r.baseDistanceKm = quote.baseDistanceKm();
    r.ratePerKm = quote.ratePerKm();
    r.durationMinutes = quote.durationMinutes();
    r.fareVnd = quote.totalVnd();
    r.createdAt = Instant.now();
    r.status = "REQUESTED";
    try {
      tx.executeWithoutResult(s -> rides.saveAndFlush(r));
    } catch (DataIntegrityViolationException e) {
      var existing = rides.findByRiderIdAndRequestKey(Actor.id(), requestKey);
      if (existing.isPresent()) return replay(existing.get(), b);
      throw ApiException.conflict("Bạn đang có một chuyến chưa kết thúc.");
    }
    try {
      var d =
          drivers.post(
              "/internal/drivers/reserve",
              Map.of("rideId", r.id, "lat", r.pickupLat, "lng", r.pickupLng),
              Contracts.DriverInfo.class);
      return tx.execute(
          s -> {
            var fresh = rides.locked(r.id).orElseThrow();
            if (!"REQUESTED".equals(fresh.status))
              throw ApiException.conflict("Chuyến đã được hủy hoặc hết thời gian ghép tài xế.");
            fresh.driverId = d.id();
            fresh.driverName = d.name();
            fresh.vehicle = d.vehicle();
            fresh.plate = d.plate();
            fresh.status = "ASSIGNED";
            return rides.save(fresh);
          });
    } catch (ApiException e) {
      failRequested(r.id);
      release(r.id);
      throw e;
    }
  }

  private Ride replay(Ride r, RideController.Book b) {
    if (r.pickupLat != b.pickupLat()
        || r.pickupLng != b.pickupLng()
        || r.dropoffLat != b.dropoffLat()
        || r.dropoffLng != b.dropoffLng()
        || !r.pickupLabel.equals(b.pickupLabel().strip())
        || !r.dropoffLabel.equals(b.dropoffLabel().strip()))
      throw ApiException.conflict("Khóa yêu cầu này đã dùng cho một nội dung khác.");
    return r;
  }

  private void failRequested(String id) {
    tx.executeWithoutResult(
        s -> {
          var r = rides.locked(id).orElseThrow();
          if ("REQUESTED".equals(r.status)) {
            r.status = "FAILED";
            queueDriverRelease(r);
            rides.save(r);
          }
        });
  }

  public Ride action(String id, String action) {
    var ride =
        tx.execute(
            s -> {
              var current = rides.locked(id)
                  .orElseThrow(() -> ApiException.missing("Không tìm thấy chuyến."));
              if ("cancel".equals(action)) {
                cancelByRider(current);
              } else {
                updateByDriver(current, action);
              }
              return rides.save(current);
            });
    if (ride.releasePending) release(ride.id);
    return internal(id);
  }

  private void cancelByRider(Ride ride) {
    Actor.require("RIDER");
    if (!Actor.id().equals(ride.riderId)) throw ApiException.forbidden();
    if ("CANCELLED".equals(ride.status)) return;
    if (!Set.of("REQUESTED", "ASSIGNED", "ACCEPTED").contains(ride.status))
      throw ApiException.conflict("Chỉ được hủy trước khi chuyến bắt đầu.");
    ride.status = "CANCELLED";
    queueDriverRelease(ride);
  }

  private void updateByDriver(Ride ride, String action) {
    Actor.require("DRIVER");
    if (!Actor.id().equals(ride.driverId)) throw ApiException.forbidden();
    switch (action) {
      case "accept" -> {
        if (advance(ride, "ASSIGNED", "ACCEPTED")) ride.acceptedAt = Instant.now();
      }
      case "start" -> {
        if (advance(ride, "ACCEPTED", "IN_PROGRESS")) ride.startedAt = Instant.now();
      }
      case "complete" -> {
        if (advance(ride, "IN_PROGRESS", "COMPLETED")) {
          ride.completedAt = Instant.now();
          queueDriverRelease(ride);
        }
      }
      default -> throw ApiException.bad("Thao tác không hợp lệ.");
    }
  }

  private boolean advance(Ride ride, String expected, String target) {
    if (target.equals(ride.status)) return false;
    if (!expected.equals(ride.status))
      throw ApiException.conflict("Trạng thái chuyến không cho phép thao tác này.");
    ride.status = target;
    return true;
  }

  private void queueDriverRelease(Ride ride) {
    ride.activeRider = null;
    ride.releasePending = true;
  }

  /** Bù trừ qua API. Nếu Driver Service đang tắt, cờ releasePending được giữ để thử lại. */
  private void release(String id) {
    try {
      drivers.post("/internal/drivers/release/" + id, Map.of(), Map.class);
      tx.executeWithoutResult(
          s -> {
            var r = rides.locked(id).orElseThrow();
            if (r.releasePending) {
              r.releasePending = false;
              rides.save(r);
            }
          });
    } catch (ApiException ignored) {
      /* Scheduled reconciliation xử lý lại sau. */
    }
  }

  @Scheduled(fixedDelay = 10000, initialDelay = 10000)
  public void reconcile() {
    for (var r : rides.findByStatusAndCreatedAtBefore("REQUESTED", Instant.now().minusSeconds(60)))
      failRequested(r.id);
    for (var r : rides.findByReleasePendingTrue()) release(r.id);
  }
}
