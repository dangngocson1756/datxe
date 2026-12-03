package vn.nhom8.ridecloud.common;

import java.net.http.HttpClient;
import java.time.Duration;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.*;

/** REST nội bộ có timeout. Không có kết nối trực tiếp đến database của service khác. */
public final class ServiceClient {
  private final RestClient client;

  public ServiceClient(String baseUrl, String internalKey) {
    var factory =
        new JdkClientHttpRequestFactory(
            HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build());
    factory.setReadTimeout(Duration.ofSeconds(6));
    client =
        RestClient.builder()
            .baseUrl(baseUrl)
            .defaultHeader("X-Internal-Key", internalKey)
            .requestFactory(factory)
            .build();
  }

  public <T> T get(String path, Class<T> type) {
    try {
      return client.get().uri(path).retrieve().body(type);
    } catch (RestClientResponseException e) {
      throw translate(e);
    } catch (RestClientException e) {
      throw new ApiException(
          503, "SERVICE_UNAVAILABLE", "Một dịch vụ đang tạm ngừng. Vui lòng thử lại.");
    }
  }

  public <T> T post(String path, Object data, Class<T> type) {
    try {
      return client.post().uri(path).body(data).retrieve().body(type);
    } catch (RestClientResponseException e) {
      throw translate(e);
    } catch (RestClientException e) {
      throw new ApiException(
          503, "SERVICE_UNAVAILABLE", "Một dịch vụ đang tạm ngừng. Vui lòng thử lại.");
    }
  }

  private ApiException translate(RestClientResponseException e) {
    if (e.getStatusCode().value() == 404)
      return ApiException.missing("Không tìm thấy dữ liệu liên quan.");
    if (e.getStatusCode().value() == 409)
      return ApiException.conflict("Không có tài xế phù hợp hoặc tài nguyên đang bận.");
    return new ApiException(
        503, "SERVICE_UNAVAILABLE", "Dịch vụ liên quan chưa xử lý được yêu cầu.");
  }
}
