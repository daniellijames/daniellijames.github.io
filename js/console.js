import { createEngine, KV_CAP, trafficPerSecond } from './engine.js';

const $ = (s) => document.querySelector(s);
const canvas = $('#con-chart'), ctx = canvas.getContext('2d');
const kvbar = $('#con-kv');
const read = {
  ttft: $('#r-ttft'), tps: $('#r-tps'), kv: $('#r-kv'), q: $('#r-queue'), pre: $('#r-pre'), usd: $('#r-usd'),
};
const sw = { prefix: $('#s-prefix'), cont: $('#s-cont'), spec: $('#s-spec'), long: $('#s-long') };
const rate = $('#s-rate'), rateOut = $('#s-rate-out');

let engine;
const lambda = () => trafficPerSecond(Number(rate.value), sw.long.checked);
const fmtS = (x) => (x < 10 ? x.toFixed(2) : x.toFixed(1)) + ' s';

function readouts() {
  const { ttftP50, ttftP95, tps, kv, queue, preemptions, usdH } = engine.readouts();
  const values = {
    ttft: ttftP50 === null ? '…' : `${ttftP50.toFixed(2)} / ${fmtS(ttftP95)}`,
    tps: Math.round(tps).toLocaleString(),
    kv: Math.round(kv * 100) + '%',
    q: String(queue),
    pre: String(preemptions),
    usd: '$' + usdH.toFixed(usdH < 10 ? 2 : 0) + '/h',
  };
  for (const [key, value] of Object.entries(values)) {
    if (read[key].textContent !== value) read[key].textContent = value;
  }
  drawKV();
}

function drawKV() {
  const cells = 66, used = engine.kvUsed() / KV_CAP;
  let html = '';
  // shared prefix block first, then each running request's own KV, in proportion
  const parts = [];
  if (engine.sharedKV()) parts.push({ w: engine.sharedKV() / KV_CAP, cls: 'kv-shared' });
  for (const r of engine.state.run) parts.push({ w: engine.ownKV(r) / KV_CAP, cls: 'kv-req' });
  let pi = 0, pacc = parts[0] ? parts[0].w : 0;
  for (let i = 0; i < cells; i++) {
    const mid = (i + 0.5) / cells;
    while (parts[pi] && mid > pacc) { pi++; pacc += parts[pi] ? parts[pi].w : 0; }
    const cls = mid <= used && parts[pi] ? parts[pi].cls + (pi % 2 ? ' kv-alt' : '') : 'kv-free';
    html += `<i class="${cls}"></i>`;
  }
  kvbar.innerHTML = html;
}

function draw() {
  const dpr = window.devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
  const width = Math.round(w * dpr), height = Math.round(h * dpr);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const css = getComputedStyle(document.documentElement);
  const col = (v) => css.getPropertyValue(v).trim();
  const now = engine.state.t, span = 40;
  ctx.strokeStyle = col('--color-rule'); ctx.lineWidth = 1;
  for (let gx = 0; gx <= 4; gx++) { const x = (gx / 4) * w; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  const X = (t) => w - ((now - t) / span) * w;
  // request lanes, newest at the bottom: waiting, prefill (accent), decode (green)
  const laneCount = w < 480 ? 8 : 14;
  const lanes = engine.state.lanes.filter((r) => (r.end ?? now) > now - span).slice(-laneCount);
  const rowH = (h - 8) / laneCount, barH = Math.max(4, rowH - 5);
  lanes.forEach((r, i) => {
    const y = 4 + i * rowH;
    const waitEnd = r.ps ?? now;
    ctx.fillStyle = col('--lane-wait'); ctx.fillRect(X(r.arrive), y, Math.max(1, X(waitEnd) - X(r.arrive)), barH);
    if (r.ps != null) { ctx.fillStyle = col('--color-accent'); ctx.fillRect(X(r.ps), y, Math.max(2, X(r.pe) - X(r.ps)), barH); }
    if (r.pe != null) { ctx.fillStyle = col('--lane-decode'); ctx.fillRect(X(r.pe), y, Math.max(1, X(r.end ?? now) - X(r.pe)), barH); }
  });
}

let last = null, speed = 1;
function frame(ts) {
  if (last === null) last = ts;
  const dt = Math.min(0.1, (ts - last) / 1000); last = ts;
  if (!document.hidden) { engine.advance(engine.state.t + dt * speed); readouts(); draw(); }
  if (running) raf = requestAnimationFrame(frame);
}

const motion = matchMedia('(prefers-reduced-motion: reduce)');
let running = false, raf = 0, onScreen = false;
function syncMotion() {
  running = onScreen && !document.hidden && !motion.matches;
  canvas.closest('.console').classList.toggle('is-running', running);
  cancelAnimationFrame(raf); last = null;
  $('#s-speed').hidden = motion.matches; $('#s-run').hidden = !motion.matches;
  if (running) raf = requestAnimationFrame(frame);
}
new IntersectionObserver(entries => { onScreen = entries[0].isIntersecting; syncMotion(); }).observe(canvas);
motion.addEventListener('change', syncMotion);
document.addEventListener('visibilitychange', syncMotion);
// flipping a switch restarts the run and fast-forwards 40 simulated seconds, so the readouts show the new steady state at once
function warm() {
  const switches = Object.fromEntries(Object.entries(sw).map(([key, el]) => [key, el.checked]));
  engine = createEngine({ ...switches, rate: Number(rate.value) });
  for (let i = 0; i < 80; i++) engine.advance(engine.state.t + 0.5);
  readouts();
  draw();
}
Object.values(sw).forEach((el) => el.addEventListener('change', warm));
rate.addEventListener('change', warm);
rate.addEventListener('input', () => { rateOut.textContent = lambda().toFixed(lambda() < 1 ? 2 : 1) + ' req/s'; });
rate.dispatchEvent(new Event('input'));
sw.long.addEventListener('change', () => rate.dispatchEvent(new Event('input')));
$('#s-reset').addEventListener('click', warm);
$('#s-speed').addEventListener('click', (e) => { speed = speed === 1 ? 4 : 1; e.currentTarget.setAttribute('aria-pressed', speed === 4); e.currentTarget.textContent = `Speed ${speed}x`; });

warm();
new ResizeObserver(draw).observe(canvas);
$('#s-run').addEventListener('click', () => { engine.advance(engine.state.t + 10); readouts(); draw(); });
syncMotion();
