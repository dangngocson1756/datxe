package vn.nhom8.ridecloud.driver;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "drivers")
public class Driver {
  @Id
  @Column(length = 36)
  public String id;

  @Column(nullable = false, length = 100)
  public String name;

  @Column(nullable = false, length = 40)
  public String vehicle;

  @Column(nullable = false, length = 20)
  public String plate;

  @Column(nullable = false, length = 12)
  public String status;

  public double lat;
  public double lng;

  @Column(nullable = false, length = 8)
  public String locationSource;

  public Instant locationUpdatedAt;

  @Column(unique = true, length = 36)
  public String currentRideId;

  @Version public Long version;

  public Driver() {}
}
