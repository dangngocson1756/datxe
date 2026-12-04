package vn.nhom8.ridecloud.common;

import java.time.Instant;

/** DTO cho REST giữa các service; không chia sẻ entity hoặc repository. */
public final class Contracts {
  private Contracts() {}

  public record DriverInfo(
      String id,
      String name,
      String vehicle,
      String plate,
      String status,
      double lat,
      double lng,
      String locationSource,
      Instant locationUpdatedAt) {}

  public record RideInfo(String id, String riderId, String driverId, String status, long fareVnd) {}

  public record Registration(String id, String username, Instant registeredAt) {}
}
