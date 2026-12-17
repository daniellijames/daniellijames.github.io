// Mid-tier frontier API list prices retrieved 2026-12-12.
const INPUT_USD_PER_M = 2;
const CACHED_INPUT_USD_PER_M = 0.10;
const OUTPUT_USD_PER_M = 10;
const MONTH_HOURS = 730;
const WORK_MONTH_SECONDS = 22 * 10 * 3600;
const GPUS_PER_ENGINEER = 5; // industry rule of thumb: one engineer per 4 to 6 GPUs

export function apiCostUsdMonth(tokens, inShare, cachedShare) {
  const inputPrice = (1 - cachedShare) * INPUT_USD_PER_M + cachedShare * CACHED_INPUT_USD_PER_M;
  return tokens / 1e6 * (inShare * inputPrice + (1 - inShare) * OUTPUT_USD_PER_M);
}

export function kvBytesPerToken(model, kvBytes = 2) {
  return 2 * model.layers * model.kv_heads * model.head_dim * kvBytes;
}

export function memoryGb(model, bpp, ctx, sessions) {
  return model.params_b * bpp * 1.1 + sessions * ctx * kvBytesPerToken(model) / 1e9;
}

export function gpusForMemory(gpu, model, bpp, ctx, sessions) {
  return Math.ceil(memoryGb(model, bpp, ctx, sessions) / (gpu.vram_gb * 0.9));
}

export function decodeTokPerSecPerGpu(gpu, model, bpp) {
  // Bandwidth-bound decode at batch 16, at 12% of the theoretical bound: calibrated against a measured
  // long-context MoE deployment (about 725 tok/s per GPU at 20 concurrent). Real serving loses the rest to
  // KV reads, expert spread and scheduling. Replace with your own measurements when you have them.
  return 0.12 * gpu.mem_bw_gbs / (model.active_b * bpp) * 16;
}

export function outputTokPerSecNeeded(tokens, inShare) {
  return tokens * (1 - inShare) / WORK_MONTH_SECONDS;
}

export function gpusForThroughput(gpu, model, bpp, tokens, inShare) {
  return Math.ceil(outputTokPerSecNeeded(tokens, inShare) / decodeTokPerSecPerGpu(gpu, model, bpp));
}

export function gpus(memoryCount, throughputCount) {
  return Math.max(memoryCount, throughputCount, 1);
}

export function opsUsdMonth(count, engineerUsdMonth) {
  return engineerUsdMonth * count / GPUS_PER_ENGINEER;
}

export function rentUsdMonth(gpu, count, engineerUsdMonth = 0) {
  const meanUsdHour = gpu.rent_usd_h.reduce((sum, price) => sum + price, 0) / gpu.rent_usd_h.length;
  return count * meanUsdHour * MONTH_HOURS + opsUsdMonth(count, engineerUsdMonth);
}

export function powerUsdMonth(gpu, count) {
  return count * gpu.tdp_w * 1.3 / 1000 * MONTH_HOURS * 0.15;
}

export function upfrontUsd(gpu, count) {
  return count * (gpu.buy_usd + (gpu.host_usd ?? 0));
}

export function ownUsdMonth(gpu, count, engineerUsdMonth = 0) {
  return upfrontUsd(gpu, count) / 36 + powerUsdMonth(gpu, count) + opsUsdMonth(count, engineerUsdMonth);
}

export function paybackMonths(gpu, count, apiUsdMonth, engineerUsdMonth = 0) {
  const savingsUsdMonth = apiUsdMonth - powerUsdMonth(gpu, count) - opsUsdMonth(count, engineerUsdMonth);
  return savingsUsdMonth > 0 ? upfrontUsd(gpu, count) / savingsUsdMonth : null;
}

export function verdict(api, rent, own, payback) {
  if (api <= rent && api <= own) return 'Stay on the API. At this volume, GPUs cost more than the tokens.';
  if (rent <= own) return 'Rent GPUs before you buy them.';
  if (payback !== null && payback <= 18) {
    const n = Math.max(1, Math.round(payback));
    return `Owning pays back in about ${n} ${n === 1 ? 'month' : 'months'}, if the GPUs stay busy.`;
  }
  return "It's close. Measure your real traffic before you commit.";
}
