package vn.nhom8.ridecloud.ride;

import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.*;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

public interface RideRepository extends JpaRepository<Ride, String> {
  List<Ride> findAllByOrderByCreatedAtDescIdDesc(Pageable page);

  List<Ride> findByStatusOrderByCreatedAtDescIdDesc(String status, Pageable page);

  Optional<Ride> findByRiderIdAndRequestKey(String riderId, String requestKey);

  List<Ride> findTop50ByRiderIdOrderByCreatedAtDesc(String riderId);

  List<Ride> findTop50ByDriverIdOrderByCreatedAtDesc(String driverId);

  List<Ride> findByReleasePendingTrue();

  List<Ride> findByStatusAndCreatedAtBefore(String status, Instant time);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select r from Ride r where r.id=:id")
  Optional<Ride> locked(@Param("id") String id);
}
