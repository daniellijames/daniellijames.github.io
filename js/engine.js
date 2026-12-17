const A = 0.0021035, C = 0.0005845;          // decode step t(b) = A + C*b  -> 372 tok/s @1, ~1450 @20
const PREFILL = 12300;                         // tokens/s  (107K / 8.7 s)
export const KV_CAP = 22 * 131072;                    // tokens    (22 full 128K sessions)
const MAX_BATCH = 64, STATIC_BATCH = 8, SPEC_K = 4;
const FRONTIER = { in: 2.0, cached: 0.10, out: 10.0 }; // $/M, mid-tier list, 2026-12-12

export function trafficPerSecond(rate, long) {
  return rate * (long ? 0.06 : 1);
}

export function createEngine({ seed: initialSeed = 7, prefix = false, cont = true, spec = false, long = true, rate = 3 } = {}) {
  let seed = initialSeed;
  function rnd() {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());

  const S = { t: 0, next: rate ? 0 : Infinity, queue: [], run: [], done: [], lanes: [], preempt: 0, tokWin: [], inWin: [], id: 0, prefixWarm: false };
  const shareP = () => (long ? 0.7 : 0.3);
  const lambda = trafficPerSecond(rate, long);

  function newReq() {
    const mu = long ? Math.log(60000) : Math.log(2000);
    const prompt = Math.round(Math.min(long ? 131072 : 8000, Math.max(long ? 8000 : 200, Math.exp(mu + 0.45 * gauss()))));
    return { id: S.id++, prompt, out: 150 + Math.floor(rnd() * 450), gen: 0, arrive: S.t, first: null, ps: null, pe: null, end: null };
  }
  const shared = (r) => Math.round(r.prompt * shareP());
  const ownKV = (r) => (prefix ? r.prompt - shared(r) : r.prompt) + Math.ceil(r.gen);
  const sharedKV = () => prefix && S.run.length ? Math.max(...S.run.map(shared)) : 0;
  const kvUsed = () => S.run.reduce((sum, r) => sum + ownKV(r), sharedKV());

  function admit() {
    if (!cont && S.run.length) return;
    const cap = cont ? MAX_BATCH : STATIC_BATCH;
    while (S.queue.length && S.run.length < cap) {
      const r = S.queue[0];
      const need = ownKV(r) + (prefix && !S.run.length ? shared(r) : 0);
      if (kvUsed() + need > KV_CAP) break;
      S.queue.shift();
      const fresh = prefix && S.prefixWarm ? r.prompt - shared(r) : r.prompt;
      r.ps = S.t;
      S.t += fresh / PREFILL;                              // prefill blocks the engine (no chunking in the toy)
      r.pe = S.t;
      S.inWin.push([S.t, r.prompt, r.prompt - fresh]);
      if (prefix) S.prefixWarm = true;
      if (r.first === null) r.first = S.t;
      S.run.push(r);
    }
  }

  function step() {
    while (S.next <= S.t) {
      const r = newReq();
      S.queue.push(r);
      S.lanes.push(r);
      if (S.lanes.length > 40) S.lanes.shift();
      S.next += -Math.log(1 - rnd()) / lambda;
    }
    admit();
    if (!S.run.length) {
      if (lambda) S.t = Math.max(S.t, S.next);
      return;
    }
    const b = S.run.length;
    const alpha = 0.7;
    const per = spec ? (1 - Math.pow(alpha, SPEC_K + 1)) / (1 - alpha) : 1;
    const dt = (A + C * b) * (spec ? 1.15 : 1);
    S.t += dt;
    for (const r of S.run) r.gen += per;
    S.tokWin.push([S.t, b * per]);
    while (kvUsed() > KV_CAP && S.run.length > 1) {        // out of KV: preempt the newest, recompute later
      const request = S.run.pop();
      request.gen = 0;
      S.queue.unshift(request);
      S.preempt++;
    }
    S.run = S.run.filter((r) => {
      if (r.gen < r.out) return true;
      r.end = S.t;
      S.done.push(r.first - r.arrive);
      if (S.done.length > 60) S.done.shift();
      return false;
    });
  }

  function advance(toT) {
    let guard = 0;
    while (S.t < toT && guard++ < 20000) {
      step();
      if (!lambda && !S.run.length && !S.queue.length) S.t = Math.max(S.t, toT);
    }
    S.tokWin = S.tokWin.filter(([time]) => time > S.t - 10);
    S.inWin = S.inWin.filter(([time]) => time > S.t - 10);
  }

  const pct = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
  function readouts() {
    const W = 10, now = S.t;
    const output = S.tokWin.filter(([time]) => time > now - W);
    const input = S.inWin.filter(([time]) => time > now - W);
    const tps = output.reduce((s, x) => s + x[1], 0) / Math.min(W, Math.max(now, 0.001));
    const inTps = input.reduce((s, x) => s + x[1], 0) / Math.min(W, Math.max(now, 0.001));
    const cachedTps = input.reduce((s, x) => s + x[2], 0) / Math.min(W, Math.max(now, 0.001));
    const usdH = 3600 / 1e6 * ((inTps - cachedTps) * FRONTIER.in + cachedTps * FRONTIER.cached + tps * FRONTIER.out);
    return {
      ttftP50: S.done.length ? pct(S.done, 0.5) : null,
      ttftP95: S.done.length ? pct(S.done, 0.95) : null,
      tps, kv: kvUsed() / KV_CAP, queue: S.queue.length, preemptions: S.preempt, usdH,
    };
  }

  return { state: S, newReq, admit, step, advance, kvUsed, sharedKV, ownKV, readouts };
}
