package vn.nhom8.ridecloud.ride;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(
    name = "rides",
    uniqueConstraints = @UniqueConstraint(columnNames = {"rider_id", "request_key"}))
public class Ride {
  @Id
  @Column(length = 36)
  public String id;

  @Column(name = "rider_id", nullable = false, length = 36)
  public String riderId;

  @Column(length = 100)
  public String riderName;

  @Column(length = 36)
  public String driverId;

  @Column(length = 100)
  public String driverName;

  @Column(length = 40)
  public String vehicle;

  @Column(length = 20)
  public String plate;

  @Column(nullable = false, length = 160)
  public String pickupLabel;

  @Column(nullable = false, length = 160)
  public String dropoffLabel;

  public double pickupLat;
  public double pickupLng;
  public double dropoffLat;
  public double dropoffLng;
  public double distanceKm;
  // Các chuyến được đặt trước khi đổi biểu cước giữ nguyên số tiền và không có điểm rẽ.
  public Double viaLat;
  public Double viaLng;
  public Long ratePerKm;
  public int durationMinutes;
  public long fareVnd;

  @Column(nullable = false, length = 24)
  public String status;

  @Column(name = "request_key", nullable = false, length = 80)
  public String requestKey;

  @JsonIgnore
  @Column(name = "active_rider", unique = true, length = 36)
  public String activeRider;

  public Instant createdAt;
  public Instant acceptedAt;
  public Instant startedAt;
  public Instant completedAt;
  public boolean releasePending;
  @Version @JsonIgnore public long version;

  public Ride() {}
}
