package vn.nhom8.ridecloud.driver;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.nhom8.ridecloud.common.*;
import vn.nhom8.ridecloud.common.Contracts.Registration;

@Service
public class DriverAdminService {
  private final DriverRepository drivers;
  private final AdminAuditRepository audit;
  private final ServiceClient users;

  public DriverAdminService(DriverRepository drivers, AdminAuditRepository audit,
      @Value("${app.user-url}") String url, @Value("${app.internal-key}") String key) {
    this.drivers = drivers;
    this.audit = audit;
    users = new ServiceClient(url, key);
  }

  public record Profile(String id, String name, String username, Instant registeredAt,
      String vehicle, String plate, ApprovalStatus approvalStatus, String rejectReason, Instant reviewedAt) {}
  public record Decision(String id, ApprovalStatus approvalStatus, String rejectReason, Instant reviewedAt) {}

  public List<Profile> list(ApprovalStatus status) {
    Actor.require("ADMIN");
    var profiles = drivers.findByApprovalStatusOrderByNameAscIdAsc(status);
    var registrations = new HashMap<String, Registration>();
    var ids = profiles.stream().map(d -> d.id).toList();
    for (int i = 0; i < ids.size(); i += 200) {
      var group = ids.subList(i, Math.min(i + 200, ids.size()));
      for (var r : users.post("/internal/users/registrations", group, Registration[].class))
        registrations.put(r.id(), r);
    }
    return profiles.stream().map(d -> {
      var r = registrations.get(d.id);
      return new Profile(d.id, d.name, r == null ? null : r.username(),
          r == null ? null : r.registeredAt(), d.vehicle, d.plate, d.approvalStatus, d.rejectReason, d.reviewedAt);
    }).toList();
  }

  @Transactional
  public Decision review(String id, ApprovalStatus target, String reason) {
    Actor.require("ADMIN");
    if (target == ApprovalStatus.REJECTED && (reason == null || reason.isBlank() || reason.length() > 300))
      throw ApiException.bad("Nhập lý do từ chối từ 1 đến 300 ký tự.");
    var d = drivers.locked(id).orElseThrow(() -> ApiException.missing("Không tìm thấy hồ sơ tài xế."));
    if (d.approvalStatus != target) {
      boolean reject = target == ApprovalStatus.REJECTED;
      d.approvalStatus = target;
      d.rejectReason = reject ? reason.strip() : null;
      d.reviewedAt = Instant.now().truncatedTo(ChronoUnit.MICROS);
      if (reject && d.currentRideId == null) d.status = "OFFLINE";
      audit.save(new AdminAuditLog(Actor.id(), reject ? "REJECT" : "APPROVE", d));
    }
    return new Decision(d.id, d.approvalStatus, d.rejectReason, d.reviewedAt);
  }

  public List<AdminAuditLog> recentAudit() {
    Actor.require("ADMIN");
    return audit.findTop50ByOrderByCreatedAtDescIdDesc();
  }
}
