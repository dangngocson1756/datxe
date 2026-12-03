package vn.nhom8.ridecloud.common;

public final class Geo {
  private Geo() {}

  public static void validate(double lat, double lng) {
    if (!Double.isFinite(lat)
        || !Double.isFinite(lng)
        || lat < -90
        || lat > 90
        || lng < -180
        || lng > 180) throw ApiException.bad("Tọa độ không hợp lệ.");
  }

  public static double km(double lat1, double lng1, double lat2, double lng2) {
    validate(lat1, lng1);
    validate(lat2, lng2);
    double dlat = Math.toRadians(lat2 - lat1), dlng = Math.toRadians(lng2 - lng1);
    double a =
        Math.pow(Math.sin(dlat / 2), 2)
            + Math.cos(Math.toRadians(lat1))
                * Math.cos(Math.toRadians(lat2))
                * Math.pow(Math.sin(dlng / 2), 2);
    return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, a)));
  }
}
