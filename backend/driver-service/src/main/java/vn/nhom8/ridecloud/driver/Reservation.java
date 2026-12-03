package vn.nhom8.ridecloud.driver;

import jakarta.persistence.*;

/**
 * Giữ dấu hủy theo rideId, để một request giữ xe đến muộn không chiếm tài xế sau khi chuyến đã hủy.
 */
@Entity
@Table(name = "reservations")
public class Reservation {
  @Id
  @Column(length = 36)
  public String id;

  @Column(length = 36)
  public String driverId;

  public boolean cancelled;
  @Version public Long version;

  public Reservation() {}
}
