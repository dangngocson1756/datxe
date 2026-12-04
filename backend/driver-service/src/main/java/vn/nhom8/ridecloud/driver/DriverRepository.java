package vn.nhom8.ridecloud.driver;

import jakarta.persistence.LockModeType;
import java.util.*;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

public interface DriverRepository extends JpaRepository<Driver, String> {
  List<Driver> findByStatusAndApprovalStatus(String status, ApprovalStatus approvalStatus);

  List<Driver> findByApprovalStatusOrderByNameAscIdAsc(ApprovalStatus approvalStatus);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select d from Driver d where d.id = :id")
  Optional<Driver> locked(@Param("id") String id);
}
