package vn.nhom8.ridecloud.ride;

import org.springframework.stereotype.Component;
import vn.nhom8.ridecloud.common.*;

/** Công thức công khai của bản demo, chưa sử dụng dịch vụ tìm đường ngoài. */
@Component
public class FareCalculator {
  public record Quote(
      double distanceKm,
      int durationMinutes,
      long baseFare,
      long distanceFare,
      long timeFare,
      long totalVnd,
      String distanceMethod) {}

  public Quote quote(double lat1, double lng1, double lat2, double lng2) {
    double straight = Geo.km(lat1, lng1, lat2, lng2);
    if (straight < 0.05)
      throw ApiException.bad("Điểm đón và điểm đến phải cách nhau ít nhất 50 m.");
    if (straight > 200) throw ApiException.bad("Bản demo hỗ trợ khoảng cách thẳng tối đa 200 km.");
    double km = Math.round(straight * 1.25 * 100.0) / 100.0;
    int minutes = Math.max(1, (int) Math.ceil(km / 25.0 * 60));
    long base = 12000, distance = Math.round(km * 8000), time = minutes * 500L;
    long total = Math.round((base + distance + time) / 1000.0) * 1000;
    return new Quote(km, minutes, base, distance, time, total, "HAVERSINE_X_1_25");
  }
}
