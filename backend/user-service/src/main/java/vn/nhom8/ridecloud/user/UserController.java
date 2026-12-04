package vn.nhom8.ridecloud.user;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/users")
public class UserController {
  private final UserService users;

  public UserController(UserService users) {
    this.users = users;
  }

  public record Login(
      @NotBlank @Size(max = 30) String username, @NotBlank @Size(max = 72) String password) {
    @Override public String toString() { return "Login"; }
  }

  public record Register(
      @Pattern(regexp = "[A-Za-z0-9_]{3,30}") @NotNull String username,
      @NotBlank @Size(max = 100) String name,
      @NotBlank @Size(min = 8, max = 72) String password,
      @NotNull String role) {
    @Override public String toString() { return "Register"; }
  }

  @PostMapping("/login")
  public UserService.Session login(@Valid @RequestBody Login r) {
    return users.login(r.username(), r.password());
  }

  @PostMapping("/register")
  public UserService.UserView register(@Valid @RequestBody Register r) {
    return users.register(r.username(), r.name(), r.password(), r.role());
  }

  @GetMapping("/me")
  public UserService.UserView me() {
    return users.me();
  }
}
