export const easeOutCubic = t => 1 - (1 - Math.max(0, Math.min(1, t))) ** 3;
export function formatCount(value, decimals = 0) {
  return new Intl.NumberFormat('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value);
}
if (typeof document !== 'undefined') {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const active = new Map();
  let scheduled = false;
  const finish = el => { el.textContent = formatCount(Number(el.dataset.countTo), Number(el.dataset.countDecimals || 0)); active.delete(el); };
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) { if (active.has(e.target)) finish(e.target); return; }
    const el = e.target;
    if (el.dataset.counted) return;
    el.dataset.counted = 'true';
    if (reduce.matches || document.hidden) return;
    active.set(el, performance.now());
    el.textContent = formatCount(0, Number(el.dataset.countDecimals || 0));
    if (!scheduled) { scheduled = true; requestAnimationFrame(tick); }
  }), { threshold: .3 });
  function tick(now) {
    scheduled = false;
    active.forEach((start, el) => {
      const t = Math.min(1, (now - start) / 1200);
      el.textContent = formatCount(Number(el.dataset.countTo) * easeOutCubic(t), Number(el.dataset.countDecimals || 0));
      if (t === 1) active.delete(el);
    });
    if (active.size) { scheduled = true; requestAnimationFrame(tick); }
  }
  document.querySelectorAll('[data-count-to]').forEach(el => io.observe(el));
  const stop = () => { if (reduce.matches || document.hidden) [...active.keys()].forEach(finish); };
  reduce.addEventListener('change', stop);
  document.addEventListener('visibilitychange', stop);
}
