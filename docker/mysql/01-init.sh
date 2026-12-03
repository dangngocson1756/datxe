#!/bin/sh
set -eu
# setup_env.py sinh chuỗi hex; chặn ký tự SQL đặc biệt nếu sửa .env bằng tay.
for secret in "$USER_DB_PASSWORD" "$DRIVER_DB_PASSWORD" "$RIDE_DB_PASSWORD" "$PAYMENT_DB_PASSWORD"; do
  case "$secret" in ''|*[!a-zA-Z0-9_-]*) echo 'Database passwords must use letters, digits, underscore or dash.' >&2; exit 1;; esac
done
MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql --protocol=socket -uroot <<SQL
CREATE DATABASE IF NOT EXISTS ridecloud_user CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS ridecloud_driver CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS ridecloud_ride CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS ridecloud_payment CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'user_app'@'%' IDENTIFIED BY '$USER_DB_PASSWORD';
CREATE USER IF NOT EXISTS 'driver_app'@'%' IDENTIFIED BY '$DRIVER_DB_PASSWORD';
CREATE USER IF NOT EXISTS 'ride_app'@'%' IDENTIFIED BY '$RIDE_DB_PASSWORD';
CREATE USER IF NOT EXISTS 'payment_app'@'%' IDENTIFIED BY '$PAYMENT_DB_PASSWORD';
GRANT ALL PRIVILEGES ON ridecloud_user.* TO 'user_app'@'%';
GRANT ALL PRIVILEGES ON ridecloud_driver.* TO 'driver_app'@'%';
GRANT ALL PRIVILEGES ON ridecloud_ride.* TO 'ride_app'@'%';
GRANT ALL PRIVILEGES ON ridecloud_payment.* TO 'payment_app'@'%';
FLUSH PRIVILEGES;
SQL
