/** Đợi lần tải trước xong rồi mới hẹn lần kế tiếp. */
export function poll(
  load: (signal: AbortSignal) => Promise<void>,
  delay: number,
  initialDelay = 0,
) {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  async function tick() {
    try {
      await load(controller.signal);
    } finally {
      if (!controller.signal.aborted) timer = setTimeout(tick, delay);
    }
  }
  timer = setTimeout(tick, initialDelay);
  return () => {
    clearTimeout(timer);
    controller.abort();
  };
}
