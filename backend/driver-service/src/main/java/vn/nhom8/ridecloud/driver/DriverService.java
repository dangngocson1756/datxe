package vn.nhom8.ridecloud.driver;

import java.time.*;
import java.util.*;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import vn.nhom8.ridecloud.common.*;

@Service
public class DriverService {
  private final DriverRepository drivers;
  private final ReservationRepository reservations;
  private final TransactionTemplate tx;

  public DriverService(
      DriverRepository drivers,
      ReservationRepository reservations,
      PlatformTransactionManager manager) {
    this.drivers = drivers;
    this.reservations = reservations;
    tx = new TransactionTemplate(manager);
  }

  public record View(
      String id,
      String name,
      String vehicle,
      String plate,
      String status,
      double lat,
      double lng,
      String locationSource,
      Instant locationUpdatedAt,
      Double distanceKm,
      String currentRideId,
      ApprovalStatus approvalStatus,
      String rejectReason,
      Instant reviewedAt) {}

  public View view(Driver d, Double distance, boolean own) {
    return new View(
        d.id,
        d.name,
        d.vehicle,
        d.plate,
        d.status,
        d.lat,
        d.lng,
        d.locationSource,
        d.locationUpdatedAt,
        distance,
        own ? d.currentRideId : null,
        d.approvalStatus,
        own ? d.rejectReason : null,
        own ? d.reviewedAt : null);
  }

  private boolean fresh(Driver d) {
    return "DEMO".equals(d.locationSource)
        || d.locationUpdatedAt != null
            && d.locationUpdatedAt.isAfter(Instant.now().minusSeconds(600));
  }

  public List<View> nearby(double lat, double lng) {
    Geo.validate(lat, lng);
    return drivers.findByStatusAndApprovalStatus("AVAILABLE", ApprovalStatus.APPROVED).stream()
        .filter(this::fresh)
        .map(d -> view(d, Math.round(Geo.km(lat, lng, d.lat, d.lng) * 1000.0) / 1000.0, false))
        .filter(d -> d.distanceKm() <= 10)
        .sorted(Comparator.comparing(View::distanceKm)
            .thenComparing(View::locationUpdatedAt, Comparator.nullsLast(Comparator.reverseOrder()))
            .thenComparing(View::id))
        .limit(20)
        .toList();
  }

  public View me() {
    Actor.require("DRIVER");
    return view(
        drivers
            .findById(Actor.id())
            .orElseThrow(() -> ApiException.missing("Bạn cần tạo hồ sơ tài xế.")),
        null,
        true);
  }

  public View get(String id) {
    return view(
        drivers.findById(id).orElseThrow(() -> ApiException.missing("Không tìm thấy tài xế.")),
        null,
        false);
  }

  @Transactional
  public View profile(String vehicle, String plate) {
    Actor.require("DRIVER");
    var d = drivers.locked(Actor.id()).orElseGet(Driver::new);
    if (d.id == null) {
      d.id = Actor.id();
      d.name = Actor.name();
      d.status = "OFFLINE";
      d.locationSource = "DEMO";
      d.lat = 10.7725;
      d.lng = 106.6980;
      d.locationUpdatedAt = Instant.now();
    }
    if ("BUSY".equals(d.status))
      throw ApiException.conflict("Hãy hoàn thành chuyến trước khi sửa hồ sơ.");
    d.vehicle = vehicle.strip();
    d.plate = plate.strip();
    return view(drivers.save(d), null, true);
  }

  @Transactional
  public View location(double lat, double lng, String source) {
    Actor.require("DRIVER");
    Geo.validate(lat, lng);
    if (!Set.of("GPS", "DEMO").contains(source))
      throw ApiException.bad("Nguồn vị trí phải là GPS hoặc DEMO.");
    var d =
        drivers.locked(Actor.id()).orElseThrow(() -> ApiException.missing("Chưa có hồ sơ tài xế."));
    d.lat = lat;
    d.lng = lng;
    d.locationSource = source;
    d.locationUpdatedAt = Instant.now();
    return view(drivers.save(d), null, true);
  }

  @Transactional
  public View availability(boolean online) {
    Actor.require("DRIVER");
    var d =
        drivers.locked(Actor.id()).orElseThrow(() -> ApiException.missing("Chưa có hồ sơ tài xế."));
    if (d.currentRideId != null) throw ApiException.conflict("Bạn đang được phân công một chuyến.");
    if (online && d.approvalStatus != ApprovalStatus.APPROVED)
      throw ApiException.conflict(d.approvalStatus == ApprovalStatus.REJECTED
          ? "Hồ sơ đã bị từ chối. Bạn chưa thể bật sẵn sàng."
          : "Hồ sơ đang chờ admin duyệt. Bạn chưa thể bật sẵn sàng.");
    if (online && !fresh(d))
      throw ApiException.conflict("Chọn lại vị trí đón khách trước khi bật sẵn sàng.");
    d.status = online ? "AVAILABLE" : "OFFLINE";
    return view(drivers.save(d), null, true);
  }

  private void ensureReservation(String rideId) {
    if (!reservations.existsById(rideId)) {
      var r = new Reservation();
      r.id = rideId;
      try {
        reservations.saveAndFlush(r);
      } catch (DataIntegrityViolationException ignored) {
        /* Request khác vừa tạo cùng khóa. */
      }
    }
  }

  public View reserve(String rideId, double lat, double lng) {
    Geo.validate(lat, lng);
    ensureReservation(rideId);
    // Chỉ mang danh sách ứng viên vào giao dịch. Đọc lại hồ sơ dưới khóa trước khi giữ xe.
    var candidates = nearby(lat, lng);
    return tx.execute(
        s -> {
          var guard = reservations.locked(rideId);
          if (guard.cancelled) throw ApiException.conflict("Chuyến đã được hủy giữ xe.");
          if (guard.driverId != null)
            return view(drivers.findById(guard.driverId).orElseThrow(), null, false);
          for (var candidate : candidates) {
            var d = drivers.locked(candidate.id()).orElseThrow();
            if (!"AVAILABLE".equals(d.status)
                || d.approvalStatus != ApprovalStatus.APPROVED
                || d.currentRideId != null
                || !fresh(d)
                || Geo.km(lat, lng, d.lat, d.lng) > 10) continue;
            d.status = "BUSY";
            d.currentRideId = rideId;
            drivers.save(d);
            guard.driverId = d.id;
            reservations.save(guard);
            return view(d, candidate.distanceKm(), false);
          }
          throw ApiException.conflict("Chưa có tài xế rảnh trong bán kính 10 km.");
        });
  }

  public void release(String rideId) {
    ensureReservation(rideId);
    tx.executeWithoutResult(
        s -> {
          var guard = reservations.locked(rideId);
          guard.cancelled = true;
          reservations.save(guard);
          if (guard.driverId != null) {
            var d = drivers.locked(guard.driverId).orElseThrow();
            if (rideId.equals(d.currentRideId)) {
              d.currentRideId = null;
              d.status = d.approvalStatus == ApprovalStatus.APPROVED ? "AVAILABLE" : "OFFLINE";
              drivers.save(d);
            }
          }
        });
  }
}
