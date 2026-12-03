package vn.nhom8.ridecloud.driver;

import java.time.Instant;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "app.demo-mode", havingValue = "true")
public class DemoDrivers implements CommandLineRunner {
  private final DriverRepository drivers;

  public DemoDrivers(DriverRepository drivers) {
    this.drivers = drivers;
  }

  @Override
  public void run(String... args) {
    seed(
        "00000000-0000-0000-0000-000000000011",
        "Minh An · tài xế mẫu",
        "Toyota Vios",
        "DEMO-001",
        10.7729,
        106.6996);
    seed(
        "00000000-0000-0000-0000-000000000012",
        "Hoàng Nam · tài xế mẫu",
        "Hyundai Accent",
        "DEMO-002",
        10.7790,
        106.7010);
    seed(
        "00000000-0000-0000-0000-000000000013",
        "Thanh Bình · tài xế mẫu",
        "Kia Soluto",
        "DEMO-003",
        10.7668,
        106.6910);
  }

  private void seed(String id, String name, String vehicle, String plate, double lat, double lng) {
    if (drivers.existsById(id)) return;
    var d = new Driver();
    d.id = id;
    d.name = name;
    d.vehicle = vehicle;
    d.plate = plate;
    d.status = "AVAILABLE";
    d.lat = lat;
    d.lng = lng;
    d.locationSource = "DEMO";
    d.locationUpdatedAt = Instant.now();
    drivers.save(d);
  }
}
