package vn.nhom8.ridecloud.user;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "accounts")
public class Account {
  @Id
  @Column(length = 36)
  public String id;

  @Column(nullable = false, unique = true, length = 30)
  public String username;

  @Column(nullable = false, length = 100)
  public String name;

  @Column(nullable = false)
  public String passwordHash;

  @Column(nullable = false, length = 12)
  public String role;

  @Column(nullable = false)
  public Instant createdAt;

  public Account() {}
}
