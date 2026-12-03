package vn.nhom8.ridecloud.common;

import jakarta.validation.ConstraintViolationException;
import java.time.Instant;
import java.util.Map;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingRequestHeaderException;
import org.springframework.web.bind.annotation.*;

@RestControllerAdvice
public class ApiErrors {
  @ExceptionHandler({
    DataIntegrityViolationException.class,
    OptimisticLockingFailureException.class
  })
  public ResponseEntity<?> conflict(Exception e) {
    return error(409, "CONFLICT", "Dữ liệu vừa thay đổi hoặc yêu cầu bị trùng. Vui lòng tải lại.");
  }

  @ExceptionHandler(ApiException.class)
  public ResponseEntity<?> api(ApiException e) {
    return error(e.status, e.code, e.getMessage());
  }

  @ExceptionHandler(MethodArgumentNotValidException.class)
  public ResponseEntity<?> validation(MethodArgumentNotValidException e) {
    String message =
        e.getBindingResult().getFieldErrors().stream()
            .map(f -> f.getField() + ": " + f.getDefaultMessage())
            .distinct()
            .reduce((a, b) -> a + "; " + b)
            .orElse("Dữ liệu không hợp lệ.");
    return error(400, "VALIDATION_ERROR", message);
  }

  @ExceptionHandler({
    HttpMessageNotReadableException.class,
    MissingRequestHeaderException.class,
    ConstraintViolationException.class,
    IllegalArgumentException.class
  })
  public ResponseEntity<?> malformed(Exception e) {
    return error(400, "INVALID_INPUT", "Dữ liệu hoặc thông tin yêu cầu không hợp lệ.");
  }

  public static ResponseEntity<?> error(int status, String code, String message) {
    return ResponseEntity.status(status)
        .body(Map.of("code", code, "message", message, "timestamp", Instant.now().toString()));
  }
}
