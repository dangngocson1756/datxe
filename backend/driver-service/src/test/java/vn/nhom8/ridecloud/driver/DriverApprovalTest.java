package vn.nhom8.ridecloud.driver;

import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.test.web.servlet.MockMvc;
import vn.nhom8.ridecloud.common.ApiException;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:approval;MODE=MySQL",
    "app.demo-mode=false", "app.jwt-secret=only-for-in-memory-tests-with-32-bytes",
    "app.internal-key=only-for-in-memory-internal-tests"})
@AutoConfigureMockMvc
class DriverApprovalTest {
  @Autowired DriverService drivers;
  @Autowired DriverRepository profiles;
  @Autowired DriverAdminService admin;
  @Autowired MockMvc mvc;
  @Autowired JwtEncoder encoder;
  private final String driverId = UUID.randomUUID().toString();
  private final String adminId = UUID.randomUUID().toString();

  private Jwt as(String id, String role) {
    Instant now = Instant.now();
    var claims = JwtClaimsSet.builder().issuer("ridecloud-user-service").subject(id)
        .issuedAt(now).expiresAt(now.plusSeconds(600)).claim("role", role).claim("name", "Kiểm thử").build();
    Jwt jwt = encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims));
    SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt));
    return jwt;
  }

  @AfterEach void clearActor() { SecurityContextHolder.clearContext(); }

  private void createProfile() {
    as(driverId, "DRIVER");
    assertThat(drivers.profile("Xe mẫu", "DEMO-TEST").approvalStatus()).isEqualTo(ApprovalStatus.PENDING);
    drivers.location(20, 106, "DEMO");
  }

  @Test void pendingCannotGoOnlineAppearNearbyOrBeReserved() {
    createProfile();
    assertThatThrownBy(() -> drivers.availability(true))
        .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.status).isEqualTo(409));
    // Một hồ sơ PENDING bị đánh dấu AVAILABLE nhầm vẫn phải bị loại khi ghép chuyến.
    var inconsistent = profiles.findById(driverId).orElseThrow();
    inconsistent.status = "AVAILABLE";
    profiles.saveAndFlush(inconsistent);
    assertThat(drivers.nearby(20, 106)).isEmpty();
    assertThatThrownBy(() -> drivers.reserve(UUID.randomUUID().toString(), 20, 106))
        .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.status).isEqualTo(409));
  }

  @Test void rejectingOnlineDriverTakesThemOfflineAndRetryAddsNoAuditEntry() {
    createProfile();
    as(adminId, "ADMIN");
    admin.review(driverId, ApprovalStatus.APPROVED, null);
    as(driverId, "DRIVER");
    drivers.availability(true);
    as(adminId, "ADMIN");
    var rejected = admin.review(driverId, ApprovalStatus.REJECTED, "Đối chiếu biển số");
    assertThat(admin.review(driverId, ApprovalStatus.REJECTED, "Lý do khác")).isEqualTo(rejected);
    assertThat(profiles.findById(driverId).orElseThrow().status).isEqualTo("OFFLINE");
    assertThat(admin.recentAudit().stream().filter(e -> driverId.equals(e.targetDriverId)))
        .extracting(e -> e.action).containsExactly("REJECT", "APPROVE");
  }

  @Test void revokeDuringTripKeepsReservationAndReleasesOffline() {
    createProfile();
    as(adminId, "ADMIN");
    admin.review(driverId, ApprovalStatus.APPROVED, null);
    as(driverId, "DRIVER");
    drivers.availability(true);
    var rideId = UUID.randomUUID().toString();
    assertThat(drivers.reserve(rideId, 20, 106).id()).isEqualTo(driverId);
    as(adminId, "ADMIN");
    admin.review(driverId, ApprovalStatus.REJECTED, "Hồ sơ cần kiểm tra");
    assertThat(drivers.reserve(rideId, 20, 106).id()).isEqualTo(driverId);
    assertThat(profiles.findById(driverId).orElseThrow().status).isEqualTo("BUSY");
    drivers.release(rideId);
    var driver = profiles.findById(driverId).orElseThrow();
    assertThat(driver.currentRideId).isNull();
    assertThat(driver.status).isEqualTo("OFFLINE");
  }

  @Test void driverAdminEndpointsRequireSignedAdminToken() throws Exception {
    var url = "/api/drivers/admin/audit";
    mvc.perform(get(url)).andExpect(status().isUnauthorized());
    for (String role : List.of("RIDER", "DRIVER")) {
      String token = as(driverId, role).getTokenValue();
      clearActor();
      mvc.perform(get(url).header("Authorization", "Bearer " + token)).andExpect(status().isForbidden());
    }
  }
}
