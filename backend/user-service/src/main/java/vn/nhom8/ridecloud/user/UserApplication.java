package vn.nhom8.ridecloud.user;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Import;
import org.springframework.scheduling.annotation.EnableScheduling;
import vn.nhom8.ridecloud.common.CommonConfiguration;

@SpringBootApplication
@EnableScheduling
@Import(CommonConfiguration.class)
public class UserApplication {
  public static void main(String[] args) {
    SpringApplication.run(UserApplication.class, args);
  }
}
