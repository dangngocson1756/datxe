// Chạy trên database kiểm thử trống, không dùng tài khoản/dữ liệu cá nhân.
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

const root = path.resolve(__dirname, "../..");
const output = path.join(root, "docs/screenshots");
const base = process.env.TEST_URL || "http://127.0.0.1:3300";
const checks = [],
  errors = [];
const pass = (name) => {
  checks.push(name);
  console.log("PASS", name);
};
const visible = (loc) => loc.waitFor({ state: "visible", timeout: 20000 });
const payButton = (page) => page.getByRole("button", { name: "Thanh toán thử nghiệm", exact: true });
const historyButton = (page) => page.getByRole("button", { name: /Chuyến của tôi/ });
const paymentSummary = (page) => page.locator(".payment-summary");

async function assertPaymentBlocked(page) {
  const button = payButton(page);
  assert.equal((await button.count()) > 0 && (await button.isEnabled()), false);
  assert.equal(await paymentSummary(page).getByText(/chờ thanh toán/i).count(), 0);
}

async function selectHistoryRide(page, id) {
  await historyButton(page).click();
  await page.getByRole("button", { name: "Xem chuyến " + id, exact: true }).click();
}

// Giữ một lần đọc Payment để kiểm tra giao diện trong lúc chờ phản hồi.
async function holdPayment(page, id) {
  let resume, started, finish, failure;
  const gate = new Promise((resolve) => { resume = resolve; });
  const pending = new Promise((resolve) => { started = resolve; });
  const done = new Promise((resolve) => { finish = resolve; });
  await page.route("**/api/payments/ride/" + id, async (route) => {
    try {
      const response = await route.fetch();
      started();
      await gate;
      await route.fulfill({ response });
    } catch (error) {
      failure = error;
      started();
    } finally {
      finish();
    }
  }, { times: 1 });
  return {
    async waitForRead() {
      let timer;
      try {
        await Promise.race([pending, new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error("Không thấy lần đọc Payment cho " + id)), 20000);
        })]);
      } finally {
        clearTimeout(timer);
      }
    },
    async release({ afterNavigation = false } = {}) {
      resume();
      await done;
      // Khi đổi chuyến hoặc tài khoản, ứng dụng có thể đã hủy lần đọc đang bị giữ.
      const alreadyCancelled = failure && /Route is already handled|ERR_ABORTED/i.test(failure.message);
      if (failure && !(afterNavigation && alreadyCancelled)) throw failure;
    },
  };
}

async function fixtureRequest(page, endpoint, method = "GET", body) {
  const token = await page.evaluate(() => JSON.parse(sessionStorage.getItem("ridecloud-session")).token);
  const response = await page.request.fetch(base + "/api/" + endpoint, {
    method, data: body, headers: { Authorization: "Bearer " + token, "Idempotency-Key": require("node:crypto").randomUUID() },
  });
  assert.equal(response.status(), 200, endpoint);
  return response.json();
}
async function eventually(fn, message, timeout = 18000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await fn()) return;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(message);
}

(async () => {
  fs.mkdirSync(output, { recursive: true });
  const proxyUrl =
    process.env.TEST_USE_PROXY === "1" &&
    (process.env.HTTPS_PROXY || process.env.HTTP_PROXY);
  const proxy = proxyUrl ? new URL(proxyUrl) : null;
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.BROWSER_EXECUTABLE || undefined,
    proxy: proxy
      ? {
          server: proxy.protocol + "//" + proxy.host,
          bypass: "127.0.0.1,localhost",
          username: decodeURIComponent(proxy.username),
          password: decodeURIComponent(proxy.password),
        }
      : undefined,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  try {
    // Chỉ bật tùy chọn này trong môi trường kiểm thử có HTTPS proxy riêng.
    const contextOptions = {
      viewport: { width: 1440, height: 1000 },
      ignoreHTTPSErrors: process.env.TEST_IGNORE_HTTPS_ERRORS === "1",
    };
    const customerContext = await browser.newContext(contextOptions);
    const driverContext = await browser.newContext(contextOptions);
    const customer = await customerContext.newPage();
    const driver = await driverContext.newPage();
    for (const page of [customer, driver])
      page.on("pageerror", (e) => errors.push(e.message));
    await customer.goto(base);
    await visible(
      customer.getByRole("button", { name: "Khách demo", exact: true }),
    );
    await customer.screenshot({
      path: path.join(output, "01-login.png"),
      fullPage: true,
    });
    pass("Hiển thị trang đăng nhập và tài khoản demo");

    await customer
      .getByRole("button", { name: "Khách demo", exact: true })
      .click();
    await visible(
      customer.getByRole("heading", { name: "Hôm nay, bạn muốn đi đâu?" }),
    );
    const book = customer
      .getByRole("button", { name: "Đặt chuyến", exact: true })
      .last();
    await eventually(() => book.isEnabled(), "Không tải được báo giá");
    await visible(customer.locator(".map-pin").first());
    pass("Khách đăng nhập, nhận báo giá và thấy điểm đón/đến trên bản đồ");
    const tile = customer.locator(".leaflet-tile-loaded").first();
    const offlineMap = customer.getByText(/Chưa tải được nền bản đồ/);
    await visible(tile.or(offlineMap).first());
    pass(await tile.isVisible() ? "Tải được ảnh nền OpenStreetMap qua mạng"
      : "Ảnh nền không tải được; giao diện cảnh báo và vẫn hiển thị marker");
    await customer.getByLabel("Điểm đến", { exact: true }).selectOption("0");
    await visible(
      customer.getByText("Điểm đón và điểm đến phải cách nhau ít nhất 50 m.", {
        exact: true,
      }),
    );
    assert.equal(await book.isEnabled(), false);
    pass("Giao diện chặn điểm đến trùng điểm đón");
    await customer.getByLabel("Điểm đến", { exact: true }).selectOption("1");
    await eventually(() => book.isEnabled(), "Báo giá không phục hồi");
    await customer
      .getByRole("button", { name: "Chọn điểm đến", exact: true })
      .click();
    await customer.locator(".trip-map").click({ position: { x: 350, y: 190 } });
    await eventually(
      () =>
        customer
          .getByLabel("Điểm đến", { exact: true })
          .inputValue()
          .then((v) => v === "-1"),
      "Không chọn được tọa độ trên bản đồ",
    );
    pass("Chọn điểm đến bằng cách bấm bản đồ");
    await customer.getByLabel("Điểm đến", { exact: true }).selectOption("1");
    await eventually(() => book.isEnabled(), "Không lấy lại được báo giá");
    await customer.screenshot({
      path: path.join(output, "02-booking.png"),
      fullPage: true,
    });
    const bookingReply = customer.waitForResponse((reply) =>
      reply.url().endsWith("/api/rides") && reply.request().method() === "POST");
    await book.click();
    const rideId = (await (await bookingReply).json()).id;
    await visible(customer.getByText("Đã tìm thấy tài xế", { exact: true }));
    pass("Đặt chuyến thành công và hiển thị tài xế được phân");

    await driver.goto(base);
    await driver.getByRole("button", { name: "Tài xế 1", exact: true }).click();
    await visible(
      driver.getByRole("heading", { name: "Sẵn sàng cho chuyến tiếp theo?" }),
    );
    const accept = driver
      .getByRole("button", { name: "Nhận chuyến", exact: true })
      .last();
    await visible(driver.getByText("Đã tìm thấy tài xế", { exact: true }));
    await accept.click();
    await visible(customer.getByText("Tài xế đã nhận", { exact: true }));
    pass("Tài xế nhận chuyến; trình duyệt khách tự cập nhật trạng thái");
    await driver
      .getByRole("button", { name: "Bắt đầu chuyến", exact: true })
      .click();
    await visible(customer.getByText("Đang di chuyển", { exact: true }));
    assert.equal(
      await customer
        .getByRole("button", { name: "Hủy chuyến", exact: true })
        .count(),
      0,
    );
    pass("Bắt đầu chuyến và ẩn thao tác hủy khi đang di chuyển");

    await driverContext.grantPermissions(["geolocation"], { origin: base });
    await driverContext.setGeolocation({ latitude: 10.77241, longitude: 106.69812 });
    await driver.getByRole("button", { name: "Cập nhật GPS của tôi" }).click();
    await visible(driver.locator(".location-info").getByText(/Vị trí từ trình duyệt/));
    const tracking = await fixtureRequest(customer, "rides/" + rideId + "/tracking");
    assert.equal(tracking.driver.locationSource, "GPS");
    assert.equal(tracking.driver.lat, 10.77241);
    pass("Geolocation của trình duyệt thử nghiệm truyền tọa độ đến Driver và khách đọc đúng");
    const before = await driver.locator(".location-info").innerText();
    await driver
      .getByRole("button", { name: "Chạy lộ trình giả lập", exact: true })
      .click();
    await eventually(
      () =>
        driver
          .locator(".location-info")
          .innerText()
          .then((v) => v !== before),
      "Tọa độ tài xế không thay đổi",
    );
    await customer.screenshot({
      path: path.join(output, "03-tracking.png"),
      fullPage: true,
    });
    await driver.screenshot({
      path: path.join(output, "04-driver.png"),
      fullPage: true,
    });
    pass("Lộ trình giả lập cập nhật tọa độ qua Driver Service");
    // Đăng xuất khi bộ hẹn giờ mô phỏng đang chạy. Sau đó đăng nhập lại cùng tài xế để đi hết chuyến.
    let authenticatedCalls = 0;
    const countAuthenticated = (req) => {
      if (req.url().includes("/api/") && req.headers().authorization) authenticatedCalls++;
    };
    await driver.getByRole("button", { name: "Đăng xuất", exact: true }).click();
    await visible(driver.getByRole("button", { name: "Tài xế 1", exact: true }));
    driver.on("request", countAuthenticated);
    await driver.waitForTimeout(3600);
    driver.off("request", countAuthenticated);
    assert.equal(authenticatedCalls, 0);
    await driver.getByRole("button", { name: "Tài xế 1", exact: true }).click();
    await visible(driver.getByRole("button", { name: "Hoàn thành chuyến" }));
    pass("Đăng xuất dừng gửi vị trí và polling của phiên tài xế, đăng nhập lại tiếp tục chuyến");

    const pay = payButton(customer);
    // Chỉ ngắt đường đọc Payment của cửa sổ khách. Bốn service H2 vẫn chạy.
    const paymentUrl = "**/api/payments/ride/" + rideId;
    await customer.route(paymentUrl, (route) => route.abort("connectionrefused"));
    const firstRead = await holdPayment(customer, rideId);
    await driver
      .getByRole("button", { name: "Hoàn thành chuyến", exact: true })
      .click();
    await visible(paymentSummary(customer).getByText(/đang tải.*thanh toán/i));
    await assertPaymentBlocked(customer);
    await firstRead.waitForRead();
    await firstRead.release();
    await eventually(
      () => pay.isEnabled().catch(() => false),
      "Không mở được thanh toán sau khi hoàn thành",
    );
    pass("Hoàn thành chuyến và mở thanh toán cho khách");
    await visible(paymentSummary(customer).getByText(/chờ thanh toán/i));
    pass("Đang tải khóa nút thanh toán; chỉ UNPAID từ Payment mới hiển thị chờ thanh toán");
    // Sau khi đã nhận UNPAID, làm mới và gặp lỗi. Không cho dùng nút cũ.
    await customer.getByRole("button", { name: /làm mới/i }).first().click();
    await visible(paymentSummary(customer).getByText(/Chưa lấy được trạng thái thanh toán/i));
    await assertPaymentBlocked(customer);
    await customer.unroute(paymentUrl);
    await paymentSummary(customer).getByRole("button", { name: /thử lại/i }).click();
    await visible(paymentSummary(customer).getByText(/chờ thanh toán/i));
    pass("Ngắt kết nối đọc Payment, chặn gửi tiền, bấm thử lại khôi phục đúng trạng thái UNPAID");
    await pay.click();
    await customer
      .getByRole("button", { name: "Thử kết quả thất bại", exact: true })
      .click();
    await visible(
      customer.getByText("Giao dịch thử trước chưa thành công.", {
        exact: true,
      }),
    );
    pass("Hiển thị giao dịch mô phỏng thất bại");
    await pay.click();
    await customer
      .getByRole("button", { name: "Xác nhận thanh toán thử", exact: true })
      .click();
    await visible(
      customer.getByText("Đã thanh toán thử nghiệm", { exact: true }),
    );
    await visible(customer.getByText(/DEMO-[A-F0-9]{8}/).first());
    await customer.screenshot({
      path: path.join(output, "05-receipt.png"),
      fullPage: true,
    });
    pass("Thử lại thanh toán thành công và hiển thị biên nhận");
    const receipt = await paymentSummary(customer).locator("b").innerText();
    await customer.route(paymentUrl, (route) => route.abort("connectionrefused"));
    await customer.getByRole("button", { name: "Làm mới dữ liệu" }).click();
    await visible(paymentSummary(customer).getByText("Chưa lấy được trạng thái thanh toán"));
    await assertPaymentBlocked(customer);
    assert.equal(await customer.getByText(receipt, { exact: true }).count(), 0);
    assert.equal(await customer.getByText(/thanh toán thử nghiệm thành công/i).count(), 0);
    await customer.unroute(paymentUrl);
    await paymentSummary(customer).getByRole("button", { name: "Thử lại", exact: true }).click();
    await visible(paymentSummary(customer).getByText(receipt, { exact: true }));
    pass("Mất kết nối sau SUCCESS ẩn biên nhận cũ, phục hồi hiện lại đúng biên nhận");
    await customer.getByRole("button", { name: /Chuyến của tôi/ }).click();
    await visible(customer.locator("tbody tr").first());
    pass("Lịch sử hiển thị chuyến đã hoàn thành");
    await customer
      .getByRole("button", { name: "Hệ thống demo", exact: true })
      .click();
    await eventually(
      () =>
        customer
          .locator(".service-card .badge.success")
          .count()
          .then((n) => n === 4),
      "Không đủ 4 service hoạt động",
    );
    await customer.screenshot({
      path: path.join(output, "06-services.png"),
      fullPage: true,
    });
    pass("Màn hình hệ thống xác nhận cả bốn service hoạt động");
    await customer
      .getByRole("button", { name: "Đặt chuyến", exact: true })
      .first()
      .click();
    await customer
      .getByRole("button", { name: "Đặt chuyến khác", exact: true })
      .click();
    await eventually(
      () =>
        customer
          .getByRole("button", { name: "Đặt chuyến", exact: true })
          .last()
          .isEnabled(),
      "Không tạo được chuyến tiếp theo",
    );
    await customer.setViewportSize({ width: 390, height: 844 });
    if (
      await customer
        .getByRole("button", { name: "Đóng thông báo", exact: true })
        .count()
    )
      await customer
        .getByRole("button", { name: "Đóng thông báo", exact: true })
        .click();
    await customer.waitForTimeout(700);
    await customer.screenshot({
      path: path.join(output, "07-mobile.png"),
      fullPage: true,
    });
    assert(
      await customer.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    pass("Bố cục điện thoại 390 px không tràn ngang");
    await customer
      .getByRole("button", { name: "Đặt chuyến", exact: true })
      .last()
      .click();
    await visible(
      customer.getByRole("button", { name: "Hủy chuyến", exact: true }),
    );
    await customer
      .getByRole("button", { name: "Hủy chuyến", exact: true })
      .click();
    await visible(
      customer.getByRole("heading", { name: "Đặt một chuyến xe", exact: true }),
    );
    pass("Hủy trước khi bắt đầu và trở lại màn hình đặt xe");
    const position = await fixtureRequest(driver, "drivers/me");
    const second = await fixtureRequest(customer, "rides", "POST", {
      pickupLabel: "Điểm đón chuyến kiểm tra lịch sử", pickupLat: position.lat, pickupLng: position.lng,
      dropoffLabel: "Điểm đến thứ hai", dropoffLat: 10.7888, dropoffLng: 106.7002,
    });
    assert.equal(second.driverId, position.id);
    for (const action of ["accept", "start", "complete"]) {
      await fixtureRequest(driver, "rides/" + second.id + "/" + action, "POST", {});
    }
    await customer.setViewportSize(contextOptions.viewport);
    await selectHistoryRide(customer, rideId);
    await visible(paymentSummary(customer).getByText(/DEMO-[A-F0-9]{8}/));
    const delayedOld = await holdPayment(customer, rideId);
    await customer.getByRole("button", { name: /làm mới/i }).first().click();
    await delayedOld.waitForRead();
    const delayedNew = await holdPayment(customer, second.id);
    await selectHistoryRide(customer, second.id);
    await visible(paymentSummary(customer).getByText(/đang tải.*thanh toán/i));
    await assertPaymentBlocked(customer);
    assert.equal(await paymentSummary(customer).getByText(/DEMO-[A-F0-9]{8}/).count(), 0);
    await delayedNew.waitForRead();
    await delayedNew.release();
    await visible(paymentSummary(customer).getByText(/chờ thanh toán/i));
    await delayedOld.release({ afterNavigation: true });
    await customer.waitForTimeout(250);
    assert.equal(await paymentSummary(customer).getByText(/DEMO-[A-F0-9]{8}/).count(), 0);
    assert.equal(await pay.isEnabled(), true);
    pass("Đổi từ chuyến đã trả sang chuyến chưa trả; phản hồi cũ đến muộn không ghi đè");

    const previousAccount = await holdPayment(customer, rideId);
    await selectHistoryRide(customer, rideId);
    await previousAccount.waitForRead();
    await customer.getByRole("button", { name: "Đăng xuất", exact: true }).click();
    await customer.getByLabel("Tên đăng nhập", { exact: true }).fill("taixe3");
    await customer.getByLabel("Mật khẩu", { exact: true }).fill("Demo@12345");
    await customer.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    await visible(customer.getByRole("heading", { name: "Sẵn sàng cho chuyến tiếp theo?" }));
    await historyButton(customer).click();
    await visible(customer.getByText("Chưa có chuyến đi", { exact: true }));
    await previousAccount.release({ afterNavigation: true });
    assert.equal(await customer.getByText(/DEMO-[A-F0-9]{8}/).count(), 0);
    assert.equal(await customer.locator("tbody tr").count(), 0);
    pass("Chuyển tài khoản trong lúc Payment đang trả lời; lịch sử tài khoản mới trống và riêng biệt");
    assert.deepEqual(errors, []);
    pass("Không có lỗi JavaScript pageerror trong luồng kiểm thử");
    fs.writeFileSync(
      path.join(root, "docs/ui-test-results.json"),
      JSON.stringify(
        {
          passed: checks.length,
          failed: 0,
          checks,
          viewport: ["1440×1000", "390×844"],
          browser: await browser.version(),
          note: "Real local backend; demo accounts; simulated location and payment; screenshots use test data.",
        },
        null,
        2,
      ),
    );
    console.log(`ALL ${checks.length} UI CHECKS PASSED`);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
