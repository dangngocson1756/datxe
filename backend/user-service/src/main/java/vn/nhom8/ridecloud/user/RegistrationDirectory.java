package vn.nhom8.ridecloud.user;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.springframework.web.bind.annotation.*;
import vn.nhom8.ridecloud.common.Contracts.Registration;

@RestController
public class RegistrationDirectory {
  private final AccountRepository accounts;

  public RegistrationDirectory(AccountRepository accounts) { this.accounts = accounts; }

  @PostMapping("/internal/users/registrations")
  public List<Registration> registrations(@RequestBody @Size(min = 1, max = 200)
      List<@NotBlank @Size(max = 36) String> ids) {
    return accounts.findAllById(ids).stream().filter(a -> "DRIVER".equals(a.role))
        .map(a -> new Registration(a.id, a.username, a.createdAt)).toList();
  }
}
