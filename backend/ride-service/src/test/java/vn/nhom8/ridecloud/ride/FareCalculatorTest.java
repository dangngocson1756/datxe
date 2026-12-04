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
  void fareUsesOnlyTheDisplayedRouteLengthInBothDirections() {
    var a = calculator.quote(10.8488, 106.7858, 10.7951, 106.7218);
    var b = calculator.quote(10.7951, 106.7218, 10.8488, 106.7858);
    assertEquals(a.totalVnd(), b.totalVnd());
    assertEquals(a.viaLat(), b.viaLat());
    assertEquals(a.viaLng(), b.viaLng());
    double length = Geo.km(10.8488, 106.7858, a.viaLat(), a.viaLng())
        + Geo.km(a.viaLat(), a.viaLng(), 10.7951, 106.7218);
    assertEquals(Math.round(length * 100) / 100.0, a.distanceKm());
    assertEquals(12.96, a.distanceKm());
    assertEquals(102680, a.totalVnd());
  }

  @Test
  void shortTripsWithinBaseDistancePayBaseFare() {
    var veryShort = calculator.quote(10.77, 106.69, 10.771, 106.69);
    var underTwoKm = calculator.quote(10.7725, 106.698, 10.7798, 106.699);
    assertEquals(15000, veryShort.baseFareVnd());
    assertEquals(2.0, veryShort.baseDistanceKm());
    assertEquals(8000, veryShort.ratePerKm());
    assertEquals(15000, veryShort.totalVnd());
    assertTrue(underTwoKm.distanceKm() <= 2.0);
    assertEquals(15000, underTwoKm.totalVnd());
  }

  @Test
  void tripsBeyondBaseDistanceAddPerKmRate() {
    var overTwoKm = calculator.quote(10.85, 106.82, 10.86, 106.83);
    var longerTrip = calculator.quote(10.8488, 106.7858, 10.7951, 106.7218);
    assertEquals(2.2, overTwoKm.distanceKm());
    assertEquals(16600, overTwoKm.totalVnd());
    assertTrue(longerTrip.totalVnd() > overTwoKm.totalVnd());
  }

  @Test
  void customFareConfigAppliesAndRejectsNegativeValues() {
    var custom = new FareCalculator(12000, 1.5, 9000);
    var q = custom.quote(10.85, 106.82, 10.86, 106.83);
    assertEquals(12000 + Math.round((2.2 - 1.5) * 9000), q.totalVnd());
    assertThrows(IllegalStateException.class, () -> new FareCalculator(-1, 2.0, 8000));
    assertThrows(IllegalStateException.class, () -> new FareCalculator(15000, -0.5, 8000));
    assertThrows(IllegalStateException.class, () -> new FareCalculator(15000, 2.0, -100));
  }

  @Test
  void excessiveDistanceIsRejected() {
    assertThrows(ApiException.class, () -> calculator.quote(10.77, 106.69, 21.03, 105.85));
  }
}
