export function requestTraceSeconds(cached = false) {
  const prefill = cached ? 0.3 : 8.7;
  const decode = 400 / 372;
  return { prefill, decode, total: prefill + decode };
}
