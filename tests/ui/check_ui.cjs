// Mỗi lần chạy tạo tài khoản và chuyến riêng bằng dữ liệu hư cấu.
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

const root = path.resolve(__dirname, "../..");
const artifacts = process.env.TEST_ARTIFACT_DIR || path.join(root, "docs");
const output = path.join(artifacts, "screenshots");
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
const suffix = require("node:crypto").randomUUID().slice(0, 8);
const riderName = "khach_ui_" + suffix;
const driverName = "taixe_ui_" + suffix;
const testPassword = "UiDemo@12345";

async function signIn(page, username, password = testPassword) {
  await page.getByLabel("Tên đăng nhập", { exact: true }).fill(username);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
}

async function registerAndSignIn(page, username, role) {
  const isDriver = role === "DRIVER";
  await page.getByRole("button", { name: isDriver ? "Đăng ký tài xế" : "Đăng ký khách hàng", exact: true }).click();
  await page.getByLabel("Họ và tên", { exact: true }).fill(isDriver ? "Tài xế kiểm thử" : "Khách kiểm thử");
  await page.getByLabel("Tên đăng nhập", { exact: true }).fill(username);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(testPassword);
  await page.getByRole("button", { name: "Tạo tài khoản", exact: true }).click();
  await visible(page.getByText(/Đã tạo tài khoản/));
  assert.equal(await page.evaluate(() => sessionStorage.getItem("ridecloud-session")), null);
  assert.equal(await page.getByLabel("Tên đăng nhập", { exact: true }).inputValue(), username);
  assert.equal(await page.getByLabel("Mật khẩu", { exact: true }).inputValue(), "");
  await signIn(page, username);
}

async function assertPaymentBlocked(page) {
  const button = payButton(page);
  assert.equal((await button.count()) > 0 && (await button.isEnabled()), false);
  assert.equal(await paymentSummary(page).getByText(/chờ thanh toán/i).count(), 0);
}

async function selectHistoryRide(page, id) {
  await historyButton(page).click();
  await page.getByRole("button", { name: "Xem chuyến " + id, exact: true }).click();
}

// Máy chủ đã xử lý xong, chỉ giữ lại phản hồi gửi về cửa sổ đang thử.
async function holdResponse(page, pattern, method) {
  let resume, started, finish, failure, matched = false;
  const gate = new Promise((resolve) => { resume = resolve; });
  const pending = new Promise((resolve) => { started = resolve; });
  const done = new Promise((resolve) => { finish = resolve; });
  const handler = async (route) => {
    if (matched || route.request().method() !== method) return route.fallback();
    matched = true;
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
  };
  await page.route(pattern, handler);
  return {
    async waitForServer() {
      let timer;
      try {
        await Promise.race([pending, new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error("Chưa thấy phản hồi " + method + " " + pattern)), 20000);
        })]);
      } finally {
        clearTimeout(timer);
      }
    },
    async release({ afterNavigation = false } = {}) {
      resume();
      await done;
      await page.unroute(pattern, handler);
      // Khi đổi chuyến hoặc tài khoản, ứng dụng có thể đã hủy lần đọc đang bị giữ.
      const alreadyCancelled = failure && /Route is already handled|ERR_ABORTED/i.test(failure.message);
      if (failure && !(afterNavigation && alreadyCancelled)) throw failure;
    },
  };
}
const holdPayment = (page, id) => holdResponse(page, "**/api/payments/ride/" + id, "GET");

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
  if (!process.env.TEST_ADMIN_USERNAME || !process.env.TEST_ADMIN_PASSWORD)
    throw new Error("Cần đặt TEST_ADMIN_USERNAME và TEST_ADMIN_PASSWORD cho tài khoản admin của môi trường thử.");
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
    const adminContext = await browser.newContext(contextOptions);
    const customer = await customerContext.newPage();
    const driver = await driverContext.newPage();
    const admin = await adminContext.newPage();
    for (const page of [customer, driver, admin])
      page.on("pageerror", (e) => errors.push(e.stack || e.message));
    await customer.goto(base);
    await visible(
      customer.getByRole("button", { name: "Đăng ký khách hàng", exact: true }),
    );
    await customer.screenshot({
      path: path.join(output, "01-login.png"),
      fullPage: true,
    });
    pass("Trang đăng nhập có lối đăng ký riêng cho khách và tài xế");
    await driver.goto(base);
    await registerAndSignIn(driver, driverName, "DRIVER");
    await driver.getByLabel("Tên xe", { exact: true }).fill("Xe kiểm thử");
    await driver.getByLabel("Biển số", { exact: true }).fill("DEMO-" + suffix);
    await driver.getByRole("button", { name: "Lưu hồ sơ xe" }).click();
    await visible(driver.getByText("Hồ sơ đang chờ admin duyệt", { exact: true }));
    const ready = driver.getByRole("button", { name: "Bật sẵn sàng nhận chuyến" });
    assert.equal(await ready.isDisabled(), true);
    const driverId = (await fixtureRequest(driver, "drivers/me")).id;
    pass("Hồ sơ mới hiện PENDING, tài xế chưa thể bật sẵn sàng");
    await admin.goto(base);
    const pendingUrl = "**/api/drivers/admin/profiles?status=PENDING";
    const heldList = await holdResponse(admin, pendingUrl, "GET");
    await signIn(admin, process.env.TEST_ADMIN_USERNAME, process.env.TEST_ADMIN_PASSWORD);
    await visible(admin.getByRole("heading", { name: "Quản trị RideCloud" }));
    await visible(admin.getByText("Đang tải danh sách…", { exact: true }));
    await heldList.waitForServer();
    await heldList.release();
    const card = admin.getByRole("article", { name: driverName, exact: true });
    await visible(card.getByText("Chờ duyệt", { exact: true }));
    assert.equal(await admin.getByRole("tab").count(), 4);
    await admin.route(pendingUrl, route => route.fulfill({ status: 503, json: { message: "Chưa tải được danh sách hồ sơ." } }));
    await admin.getByRole("button", { name: "Làm mới" }).click();
    await visible(admin.getByRole("alert").filter({ hasText: "Chưa tải được danh sách" }));
    await admin.unroute(pendingUrl);
    await admin.getByRole("button", { name: "Thử lại" }).click();
    await visible(card);
    pass("Màn hình admin có bốn tab, trạng thái đang tải, lỗi kết nối và thử lại thành công");
    await card.getByRole("button", { name: "Duyệt", exact: true }).click();
    await card.getByRole("button", { name: "Quay lại" }).click();
    assert.equal((await fixtureRequest(driver, "drivers/me")).approvalStatus, "PENDING");
    await card.getByRole("button", { name: "Duyệt", exact: true }).click();
    await card.getByRole("button", { name: "Xác nhận duyệt" }).click();
    await visible(admin.getByText("Đã duyệt hồ sơ Tài xế kiểm thử.", { exact: true }));
    await eventually(() => ready.isEnabled(), "Tài xế chưa nhận kết quả duyệt");
    pass("Admin xác nhận duyệt đúng hồ sơ và cửa sổ tài xế tự mở nút sẵn sàng");
    await driver.getByLabel("Vị trí đón khách mô phỏng").selectOption("6");
    await eventually(async () => (await fixtureRequest(driver, "drivers/me")).lat === 10.8488, "Chưa lưu vị trí mô phỏng");
    await driver.getByRole("button", { name: "Bật sẵn sàng nhận chuyến" }).click();
    await visible(driver.getByRole("button", { name: "Tạm ngừng nhận chuyến" }));
    pass("Tài xế tự đăng ký, đăng nhập, lưu hồ sơ xe, chọn vị trí mẫu và bật sẵn sàng");
    await registerAndSignIn(customer, riderName, "RIDER");
    await visible(
      customer.getByRole("heading", { name: "Hôm nay, bạn muốn đi đâu?" }),
    );
    const book = customer
      .getByRole("button", { name: "Đặt chuyến", exact: true })
      .last();
    await eventually(() => book.isEnabled(), "Không tải được báo giá");
    await visible(customer.locator(".map-pin").first());
    pass("Khách tự đăng ký, đăng nhập riêng rồi mới xem báo giá và đặt xe");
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
    const protectedRoutes = [
      ["drivers/admin/profiles", "GET"], ["drivers/admin/audit", "GET"],
      ["rides/admin/recent", "GET"], ["payments/admin/attempts", "GET"],
      ["drivers/admin/profiles/" + driverId + "/approve", "POST"],
      ["drivers/admin/profiles/" + driverId + "/reject", "POST"],
    ];
    for (const page of [null, customer, driver]) {
      const token = page && await page.evaluate(() => JSON.parse(sessionStorage.getItem("ridecloud-session")).token);
      for (const [route, method] of protectedRoutes) {
        const response = await admin.request.fetch(base + "/api/" + route, {
          method, headers: token ? { Authorization: "Bearer " + token } : {},
          data: method === "POST" ? { reason: "Kiểm tra quyền" } : undefined,
        });
        assert.equal(response.status(), token ? 403 : 401);
      }
    }
    pass("Proxy bảo vệ đủ sáu API admin khi thiếu JWT và khi khách hoặc tài xế đăng nhập");
    await customer.getByLabel("Điểm đón", { exact: true }).selectOption("6");
    const quoteReply = customer.waitForResponse(r => r.url().endsWith("/api/rides/quote")
      && r.request().postDataJSON()?.dropoffLabel === "Landmark 81");
    await customer.getByLabel("Điểm đến", { exact: true }).selectOption("5");
    const quote = await (await quoteReply).json();
    await eventually(() => book.isEnabled(), "Không lấy lại được báo giá");
    const extraKm = Math.round(Math.max(0, quote.distanceKm - quote.baseDistanceKm) * 100) / 100;
    assert.equal(quote.baseFareVnd, 15000);
    assert.equal(quote.baseDistanceKm, 2);
    assert.equal(quote.totalVnd, quote.baseFareVnd + Math.round(extraKm * quote.ratePerKm));
    assert.equal(quote.distanceMethod, "DEMO_ROUTE");
    await customer.getByText("Xem cách tính giá").click();
    await visible(customer.locator(".fare-details").getByText(/2 km đầu \(giá mở cửa\)/));
    await visible(customer.locator(".fare-details > div").first().getByText(/15\.000/));
    await visible(customer.locator(".fare-details").getByText(/km tiếp theo × 8\.000.*\/km/));
    pass("Khách xem số km, giá mở cửa, đơn giá và tổng tiền đúng công thức trước khi đặt");
    await customer.screenshot({
      path: path.join(output, "02-booking.png"),
      fullPage: true,
    });
    const bookingReply = customer.waitForResponse((reply) =>
      reply.url().endsWith("/api/rides") && reply.request().method() === "POST");
    await book.click();
    const booked = await (await bookingReply).json();
    const rideId = booked.id;
    assert.equal(booked.fareVnd, quote.totalVnd);
    assert.equal(booked.driverId, (await fixtureRequest(driver, "drivers/me")).id);
    await visible(customer.getByText("Đã tìm thấy tài xế", { exact: true }));
    pass("Đặt chuyến thành công và hiển thị tài xế được phân");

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

    const tracking = await fixtureRequest(customer, "rides/" + rideId + "/tracking");
    assert.equal(tracking.driver.locationSource, "DEMO");
    assert.equal(tracking.driver.lat, 10.8488);
    pass("Khách đọc đúng vị trí tài xế đã chọn, trình duyệt giữ quyền vị trí mặc định");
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
    await visible(driver.getByRole("button", { name: "Đăng nhập", exact: true }));
    driver.on("request", countAuthenticated);
    await driver.waitForTimeout(3600);
    driver.off("request", countAuthenticated);
    assert.equal(authenticatedCalls, 0);
    await signIn(driver, driverName);
    await visible(driver.getByRole("button", { name: "Hoàn thành chuyến" }));
    pass("Đăng xuất dừng gửi vị trí và polling của phiên tài xế, đăng nhập lại tiếp tục chuyến");
    await driver.getByRole("button", { name: "Chạy lộ trình giả lập" }).click();
    await eventually(async () => {
      const state = await fixtureRequest(customer, "rides/" + rideId + "/tracking");
      return state.driver.lat === booked.dropoffLat && state.driver.lng === booked.dropoffLng;
    }, "Tài xế chưa di chuyển hết lộ trình", 30000);
    pass("Mô phỏng tiếp tục sau đăng nhập lại và khách theo dõi được xe đến đúng điểm đến");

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
    await firstRead.waitForServer();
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
    const receipt = await paymentSummary(customer).locator(".receipt-code").innerText();
    const history = customer.getByRole("region", { name: "Lịch sử thanh toán" });
    await visible(history.getByText("Lần 1 · Thất bại", { exact: true }));
    await visible(history.getByText("Lần 2 · Thành công", { exact: true }));
    assert.equal(await history.locator("time[datetime]").count(), 2);
    pass("Chi tiết giao dịch giữ cả hai lần thử cùng thời điểm và một biên nhận");
    await admin.getByRole("tab", { name: "Chuyến đi", exact: true }).click();
    await admin.getByLabel("Trạng thái chuyến").selectOption("REQUESTED");
    await visible(admin.getByText("Chưa có chuyến phù hợp.", { exact: true }));
    await admin.getByLabel("Trạng thái chuyến").selectOption("COMPLETED");
    const adminRide = admin.getByRole("article", { name: rideId, exact: true });
    await visible(adminRide.getByText(/PTIT · Man Thiện → Landmark 81/));
    await visible(adminRide.getByText(/12,96 km.*102\.680/));
    assert.equal(await adminRide.getByRole("button").count(), 0);
    pass("Admin lọc chuyến, thấy trạng thái trống và đúng quãng đường, cước đã chốt");
    await admin.getByRole("tab", { name: "Thanh toán", exact: true }).click();
    const attemptRows = admin.getByRole("article", { name: rideId, exact: true });
    await visible(attemptRows.getByText("Lần 2 · Thành công", { exact: true }));
    await visible(attemptRows.getByText("Lần 1 · Thất bại", { exact: true }));
    assert.equal(await attemptRows.count(), 2);
    assert.equal(await attemptRows.getByText("Biên nhận của chuyến · " + receipt, { exact: true }).count(), 2);
    assert.equal(await attemptRows.getByRole("button").count(), 0);
    pass("Admin xem hai lần thanh toán thất bại rồi thành công, cùng một biên nhận");
    await admin.getByRole("tab", { name: "Nhật ký", exact: true }).click();
    await visible(admin.getByRole("article", { name: driverId }).getByText("Duyệt hồ sơ", { exact: true }));
    await admin.setViewportSize({ width: 390, height: 844 });
    assert(await admin.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await admin.screenshot({path: path.join(output, "08-admin-audit.png"), fullPage: true});
    pass("Nhật ký quản trị hiển thị quyết định duyệt, vừa màn hình điện thoại 390 px");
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
    await driver.getByLabel("Vị trí đón khách mô phỏng").selectOption("6");
    await eventually(async () => (await fixtureRequest(driver, "drivers/me")).lat === 10.8488, "Chưa về điểm đón");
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
    const lateBooking = await holdResponse(customer, "**/api/rides", "POST");
    await customer
      .getByRole("button", { name: "Đặt chuyến", exact: true })
      .last()
      .click();
    await lateBooking.waitForServer();
    await visible(
      customer.getByRole("button", { name: "Hủy chuyến", exact: true }),
    );
    await selectHistoryRide(customer, rideId);
    await visible(paymentSummary(customer).getByText(receipt, { exact: true }));
    await lateBooking.release();
    await visible(customer.getByText("Đã gửi yêu cầu. Tài xế sẽ xác nhận nhận chuyến.", { exact: true }));
    await visible(paymentSummary(customer).getByText(receipt, { exact: true }));
    pass("Phản hồi đặt chuyến đến muộn vẫn giữ biên nhận cũ mà khách đang xem");
    await customer.getByRole("navigation").getByRole("button", { name: "Đặt chuyến" }).click();
    await customer.getByRole("button", { name: "Hủy chuyến", exact: true }).click();
    pass("Xem lại biên nhận chuyến cũ trong lúc có chuyến mới rồi quay về đúng chuyến hiện tại");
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
    for (const action of ["accept", "start"]) {
      await fixtureRequest(driver, "rides/" + second.id + "/" + action, "POST", {});
    }
    await admin.getByRole("tab", { name: "Tài xế chờ duyệt" }).click();
    await admin.getByLabel("Trạng thái duyệt").selectOption("APPROVED");
    await card.getByRole("button", { name: "Thu hồi" }).click();
    const reject = card.getByRole("button", { name: "Xác nhận từ chối" });
    assert.equal(await reject.isDisabled(), true);
    const reason = "Đối chiếu biển số mẫu";
    await card.getByLabel("Lý do từ chối").fill(reason);
    await reject.click();
    await visible(driver.getByText(new RegExp("Hồ sơ đã bị từ chối.*" + reason)));
    assert.equal((await fixtureRequest(driver, "drivers/me")).currentRideId, second.id);
    await fixtureRequest(driver, "rides/" + second.id + "/complete", "POST", {});
    await visible(ready);
    assert.equal(await ready.isDisabled(), true);
    assert.equal((await fixtureRequest(driver, "drivers/me")).status, "OFFLINE");
    await admin.getByRole("tab", { name: "Nhật ký" }).click();
    await visible(admin.getByRole("article", { name: driverId }).getByText("Lý do · " + reason));
    pass("Thu hồi cần lý do, tài xế vẫn hoàn tất chuyến rồi về OFFLINE, nhật ký giữ lý do");
    await customer.setViewportSize(contextOptions.viewport);
    await selectHistoryRide(customer, rideId);
    await visible(paymentSummary(customer).getByText(/DEMO-[A-F0-9]{8}/));
    const delayedOld = await holdPayment(customer, rideId);
    await customer.getByRole("button", { name: /làm mới/i }).first().click();
    await delayedOld.waitForServer();
    const delayedNew = await holdPayment(customer, second.id);
    await selectHistoryRide(customer, second.id);
    await visible(paymentSummary(customer).getByText(/đang tải.*thanh toán/i));
    await assertPaymentBlocked(customer);
    assert.equal(await paymentSummary(customer).getByText(/DEMO-[A-F0-9]{8}/).count(), 0);
    await delayedNew.waitForServer();
    await delayedNew.release();
    await visible(paymentSummary(customer).getByText(/chờ thanh toán/i));
    await delayedOld.release({ afterNavigation: true });
    await customer.waitForTimeout(250);
    assert.equal(await paymentSummary(customer).getByText(/DEMO-[A-F0-9]{8}/).count(), 0);
    assert.equal(await pay.isEnabled(), true);
    pass("Đổi từ chuyến đã trả sang chuyến chưa trả; phản hồi cũ đến muộn không ghi đè");

    const previousAccount = await holdPayment(customer, rideId);
    await selectHistoryRide(customer, rideId);
    await previousAccount.waitForServer();
    await customer.getByRole("button", { name: "Đăng xuất", exact: true }).click();
    await registerAndSignIn(customer, "phu_ui_" + suffix, "DRIVER");
    await visible(customer.getByRole("heading", { name: "Sẵn sàng cho chuyến tiếp theo?" }));
    await historyButton(customer).click();
    await visible(customer.getByText("Chưa có chuyến đi", { exact: true }));
    await previousAccount.release({ afterNavigation: true });
    assert.equal(await customer.getByText(/DEMO-[A-F0-9]{8}/).count(), 0);
    assert.equal(await customer.locator("tbody tr").count(), 0);
    pass("Chuyển tài khoản trong lúc Payment đang trả lời; lịch sử tài khoản mới trống và riêng biệt");
    const approvals = await Promise.all(Array.from({ length: 4 }, () =>
      fixtureRequest(admin, "drivers/admin/profiles/" + driverId + "/approve", "POST")));
    assert.equal(new Set(approvals.map(a => a.reviewedAt)).size, 1);
    assert(approvals.every(a => a.approvalStatus === "APPROVED" && a.rejectReason === null));
    const audit = (await fixtureRequest(admin, "drivers/admin/audit")).filter(a => a.targetDriverId === driverId);
    assert.deepEqual(audit.map(a => a.action), ["APPROVE", "REJECT", "APPROVE"]);
    const approvedAgain = await fixtureRequest(driver, "drivers/me");
    assert.equal(approvedAgain.status, "OFFLINE");
    pass("Bốn yêu cầu duyệt lại đồng thời chỉ thêm một quyết định và giữ tài xế ở OFFLINE");
    assert.deepEqual(errors, []);
    pass("Không có lỗi JavaScript pageerror trong luồng kiểm thử");
    await fixtureRequest(driver, "drivers/me/availability", "PUT", { online: false });
    fs.writeFileSync(
      path.join(artifacts, "ui-test-results.json"),
      JSON.stringify(
        {
          passed: checks.length,
          failed: 0,
          checks,
          viewport: ["1440×1000", "390×844"],
          browser: await browser.version(),
          sample: { rider: riderName, rideId, km: quote.distanceKm, fareVnd: quote.totalVnd, receipt },
          note: "Three independent browser contexts: rider, driver and admin. Simulated location and payment.",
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
  const message = String(e.stack || e);
  const secret = process.env.TEST_ADMIN_PASSWORD;
  console.error(secret ? message.replaceAll(secret, "[ẩn]") : message);
  process.exit(1);
});
