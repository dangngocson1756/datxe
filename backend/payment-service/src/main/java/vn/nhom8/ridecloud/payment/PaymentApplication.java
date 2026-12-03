package vn.nhom8.ridecloud.payment;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Import;
import org.springframework.scheduling.annotation.EnableScheduling;
import vn.nhom8.ridecloud.common.CommonConfiguration;

@SpringBootApplication
@EnableScheduling
@Import(CommonConfiguration.class)
public class PaymentApplication {
  public static void main(String[] args) {
    SpringApplication.run(PaymentApplication.class, args);
  }
}
