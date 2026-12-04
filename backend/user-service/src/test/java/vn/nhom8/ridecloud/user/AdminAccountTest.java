package vn.nhom8.ridecloud.user;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import vn.nhom8.ridecloud.common.ApiException;
import static org.assertj.core.api.Assertions.*;

@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:adminaccounts;MODE=MySQL",
    "app.demo-mode=false", "ADMIN_USERNAME=", "ADMIN_PASSWORD=",
    "app.jwt-secret=only-for-in-memory-tests-with-32-bytes",
    "app.internal-key=only-for-in-memory-internal-tests"})
class AdminAccountTest {
  @Autowired UserService users;
  @Autowired AccountRepository accounts;

  @Test void publicRegistrationRejectsAdmin() {
    assertThatThrownBy(() -> users.register("public_admin", "Demo", secret(), "ADMIN"))
        .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.status).isEqualTo(400));
    assertThat(accounts.findByUsername("public_admin")).isEmpty();
  }

  @Test void diagnosticTextOmitsPasswordsAndBearerTokens() {
    String privateValue = secret();
    assertThat(new UserController.Login("admin", privateValue).toString()).doesNotContain(privateValue);
    assertThat(new UserController.Register("user", "Mẫu", privateValue, "DRIVER").toString()).doesNotContain(privateValue);
    assertThat(new UserService.Session(privateValue, null, null).toString()).doesNotContain(privateValue);
  }

  @Test void restartKeepsOriginalAdminAndPassword() {
    String first = secret();
    users.initializeAdmin("ADMIN_DEMO", first, "");
    var original = accounts.findByUsername("admin_demo").orElseThrow();
    users.initializeAdmin("admin_demo", secret(), "Tên mới");
    var saved = accounts.findByUsername("admin_demo").orElseThrow();
    assertThat(saved.id).isEqualTo(original.id);
    assertThat(saved.passwordHash).isEqualTo(original.passwordHash).isNotEqualTo(first);
    assertThat(users.login("admin_demo", first).user().role()).isEqualTo("ADMIN");
  }

  @Test void skipsEmptyConfigAndRefusesInvalidConfigOrExistingRider() {
    long count = accounts.count();
    users.initializeAdmin("", "", "");
    assertThat(accounts.count()).isEqualTo(count);
    assertThatThrownBy(() -> users.initializeAdmin("short_pass", "abc", ""))
        .isInstanceOf(IllegalStateException.class);
    users.register("existing_rider", "Khách mẫu", secret(), "RIDER");
    assertThatThrownBy(() -> users.initializeAdmin("existing_rider", secret(), ""))
        .isInstanceOf(IllegalStateException.class);
    assertThat(accounts.findByUsername("existing_rider").orElseThrow().role).isEqualTo("RIDER");
  }

  private String secret() { return UUID.randomUUID().toString(); }
}
