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
    var a = calculator.quote(10.7725, 106.698, 10.7771, 106.6953);
    var b = calculator.quote(10.7771, 106.6953, 10.7725, 106.698);
    assertEquals(a.totalVnd(), b.totalVnd());
    assertEquals(a.viaLat(), b.viaLat());
    assertEquals(a.viaLng(), b.viaLng());
    double length = Geo.km(10.7725, 106.698, a.viaLat(), a.viaLng())
        + Geo.km(a.viaLat(), a.viaLng(), 10.7771, 106.6953);
    assertEquals(Math.round(length * 100) / 100.0, a.distanceKm());
    assertEquals(Math.round(a.distanceKm() * 8000), a.totalVnd());
  }

  @Test
  void aLongerTripCostsMoreAndAShortTripHasNoMinimumFare() {
    var shortTrip = calculator.quote(10.77, 106.69, 10.771, 106.69);
    var longerTrip = calculator.quote(10.77, 106.69, 10.78, 106.69);
    assertEquals(880, shortTrip.totalVnd());
    assertTrue(longerTrip.totalVnd() > shortTrip.totalVnd());
  }

  @Test
  void excessiveDistanceIsRejected() {
    assertThrows(ApiException.class, () -> calculator.quote(10.77, 106.69, 21.03, 105.85));
  }
}
