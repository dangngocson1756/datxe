package vn.nhom8.ridecloud.ride;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;
import vn.nhom8.ridecloud.common.*;

class FareCalculatorTest {
  private final FareCalculator calculator = new FareCalculator();

  @Test
  void samePlaceIsRejected() {
    assertThrows(ApiException.class, () -> calculator.quote(10.77, 106.69, 10.77, 106.69));
  }

  @Test
  void invalidCoordinatesAreRejected() {
    assertThrows(ApiException.class, () -> calculator.quote(91, 0, 10, 10));
    assertThrows(ApiException.class, () -> Geo.km(Double.NaN, 0, 0, 0));
  }

  @Test
  void fareIsPositiveRoundedAndSymmetric() {
    var a = calculator.quote(10.7725, 106.698, 10.7771, 106.6953);
    var b = calculator.quote(10.7771, 106.6953, 10.7725, 106.698);
    assertEquals(a.totalVnd(), b.totalVnd());
    assertEquals(0, a.totalVnd() % 1000);
    assertTrue(a.totalVnd() > 12000);
    assertTrue(a.distanceKm() > 0);
  }

  @Test
  void excessiveDistanceIsRejected() {
    assertThrows(ApiException.class, () -> calculator.quote(10.77, 106.69, 21.03, 105.85));
  }
}
