package vn.nhom8.ridecloud.user;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

@Component
public class AdminAccount implements CommandLineRunner {
  private final UserService users;
  private final String username, password, name;

  public AdminAccount(UserService users, @Value("${ADMIN_USERNAME:}") String username,
      @Value("${ADMIN_PASSWORD:}") String password, @Value("${ADMIN_NAME:}") String name) {
    this.users = users;
    this.username = username;
    this.password = password;
    this.name = name;
  }

  @Override
  public void run(String... args) {
    users.initializeAdmin(username, password, name);
  }
}
