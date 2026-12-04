package vn.nhom8.ridecloud.ride;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import vn.nhom8.ridecloud.common.*;

/** Công thức công khai của bản demo, chưa sử dụng dịch vụ tìm đường ngoài. */
@Component
public class FareCalculator {
  private static final long DEFAULT_BASE_FARE_VND = 15000;
  private static final double DEFAULT_BASE_DISTANCE_KM = 2.0;
  private static final long DEFAULT_RATE_PER_KM = 8000;

  private final long baseFareVnd;
  private final double baseDistanceKm;
  private final long ratePerKm;

  public FareCalculator() {
    this(DEFAULT_BASE_FARE_VND, DEFAULT_BASE_DISTANCE_KM, DEFAULT_RATE_PER_KM);
  }

  @Autowired
  public FareCalculator(
      @Value("${app.fare.base-vnd:15000}") long baseFareVnd,
      @Value("${app.fare.base-distance-km:2.0}") double baseDistanceKm,
      @Value("${app.fare.rate-per-km:8000}") long ratePerKm) {
    if (baseFareVnd < 0
        || !Double.isFinite(baseDistanceKm)
        || baseDistanceKm < 0
        || ratePerKm < 0)
      throw new IllegalStateException("Cấu hình biểu giá cước không hợp lệ.");
    this.baseFareVnd = baseFareVnd;
    this.baseDistanceKm = baseDistanceKm;
    this.ratePerKm = ratePerKm;
  }

  public record Quote(
      double distanceKm,
      int durationMinutes,
      double viaLat,
      double viaLng,
      long baseFareVnd,
      double baseDistanceKm,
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
    double extraKm = Math.round(Math.max(0.0, km - baseDistanceKm) * 100.0) / 100.0;
    long totalVnd = baseFareVnd + Math.round(extraKm * ratePerKm);
    int minutes = Math.max(1, (int) Math.ceil(km / 25.0 * 60));
    return new Quote(
        km,
        minutes,
        viaLat,
        viaLng,
        baseFareVnd,
        baseDistanceKm,
        ratePerKm,
        totalVnd,
        "DEMO_ROUTE");
  }
}
