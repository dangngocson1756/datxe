package vn.nhom8.ridecloud.driver;

import java.util.List;
import org.springframework.data.repository.Repository;

public interface AdminAuditRepository extends Repository<AdminAuditLog, Long> {
  AdminAuditLog save(AdminAuditLog entry);
  List<AdminAuditLog> findTop50ByOrderByCreatedAtDescIdDesc();
}
