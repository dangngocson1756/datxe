package vn.nhom8.ridecloud.ride;

import org.springframework.stereotype.Component;
import vn.nhom8.ridecloud.common.*;

/** Công thức công khai của bản demo, chưa sử dụng dịch vụ tìm đường ngoài. */
@Component
public class FareCalculator {
  private static final long RATE_PER_KM = 8000;

  public record Quote(
      double distanceKm,
      int durationMinutes,
      double viaLat,
      double viaLng,
      long ratePerKm,
      long totalVnd,
      String distanceMethod) {}

  public Quote quote(double lat1, double lng1, double lat2, double lng2) {
    double straight = Geo.km(lat1, lng1, lat2, lng2);
    if (straight < 0.05)
      throw ApiException.bad("Điểm đón và điểm đến phải cách nhau ít nhất 50 m.");
    if (straight > 200) throw ApiException.bad("Bản demo hỗ trợ khoảng cách thẳng tối đa 200 km.");
    // Hai đoạn trên bản đồ mẫu dùng chung một điểm rẽ cho cả chiều đi và chiều về.
    boolean firstIsSouth = lat1 < lat2 || (lat1 == lat2 && lng1 <= lng2);
    double viaLat = firstIsSouth ? lat1 : lat2;
    double viaLng = firstIsSouth ? lng2 : lng1;
    double length = Geo.km(lat1, lng1, viaLat, viaLng) + Geo.km(viaLat, viaLng, lat2, lng2);
    double km = Math.round(length * 100.0) / 100.0;
    int minutes = Math.max(1, (int) Math.ceil(km / 25.0 * 60));
    return new Quote(km, minutes, viaLat, viaLng, RATE_PER_KM, Math.round(km * RATE_PER_KM),
        "DEMO_ROUTE");
  }
}
