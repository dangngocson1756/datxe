package vn.nhom8.ridecloud.driver;

import java.util.List;
import org.springframework.web.bind.annotation.*;
import vn.nhom8.ridecloud.common.ApiException;

@RestController
@RequestMapping("/api/drivers/admin")
public class DriverAdminController {
  private final DriverAdminService admin;
  public DriverAdminController(DriverAdminService admin) { this.admin = admin; }

  public record Rejection(String reason) {}

  @GetMapping("/profiles")
  public List<DriverAdminService.Profile> profiles(@RequestParam(defaultValue = "PENDING") String status) {
    ApprovalStatus filter;
    try {
      filter = ApprovalStatus.valueOf(status);
    } catch (IllegalArgumentException e) {
      throw ApiException.bad("Trạng thái duyệt tài xế không hợp lệ.");
    }
    return admin.list(filter);
  }

  @PostMapping("/profiles/{id}/approve")
  public DriverAdminService.Decision approve(@PathVariable String id) {
    return admin.review(id, ApprovalStatus.APPROVED, null);
  }

  @PostMapping("/profiles/{id}/reject")
  public DriverAdminService.Decision reject(@PathVariable String id, @RequestBody Rejection body) {
    return admin.review(id, ApprovalStatus.REJECTED, body.reason());
  }

  @GetMapping("/audit")
  public List<AdminAuditLog> audit() { return admin.recentAudit(); }
}
