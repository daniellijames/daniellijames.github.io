// The HTML holds the finished state. Playback uses the measured times in the card.
const root = document.querySelector('[data-race]');
const hero = root.closest('.hero');
const pulse = hero.querySelector('.beam--trunk .beam__pulse');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const bars = [...root.querySelectorAll('[data-bar]')];
const clocks = [...root.querySelectorAll('[data-clock]')];
const btn = root.querySelector('[data-replay]');
const longest = Math.max(...bars.map((bar) => Number(bar.dataset.bar)));

let entering = !reduce.matches;
let pending = entering;
let pulsing = false;
let visible = false;
let halfVisible = false;
let raf = 0;
let start;

hero.classList.toggle('hero-entering', entering);

function paint(t) {
  bars.forEach((bar) => {
    const total = Number(bar.dataset.bar);
    bar.style.transform = `scaleX(${Math.min(1, t / total)})`;
  });
  clocks.forEach((clock) => {
    const total = Number(clock.dataset.clock);
    clock.textContent = Math.min(t, total).toFixed(1);
  });
}

function tick(timestamp) {
  start ??= timestamp;
  const elapsed = (timestamp - start) / 1000;
  paint(elapsed);
  if (elapsed < longest) {
    raf = requestAnimationFrame(tick);
  } else {
    raf = 0;
    btn.disabled = false;
    sync();
  }
}

function replay() {
  cancelAnimationFrame(raf);
  start = undefined;
  btn.disabled = true;
  paint(0);
  raf = requestAnimationFrame(tick);
}

function stop() {
  if (!raf) return;
  cancelAnimationFrame(raf);
  raf = 0;
  paint(longest);
  btn.disabled = pulsing;
}

function sync() {
  const canPulse = halfVisible && !document.hidden && !reduce.matches;
  hero.classList.toggle('hero-pulse-visible', canPulse);
  if (pending && !entering && canPulse && !raf) {
    pending = false;
    pulsing = true;
    btn.disabled = true;
    hero.classList.add('hero-pulsing');
  }
}

root.addEventListener('animationend', (event) => {
  if (event.target !== root || event.animationName !== 'hero-enter') return;
  entering = false;
  hero.classList.remove('hero-entering');
  sync();
});

pulse.addEventListener('animationend', (event) => {
  if (event.animationName !== 'hero-pulse') return;
  pulsing = false;
  hero.classList.remove('hero-pulsing');
  if (!reduce.matches && visible && !document.hidden) replay();
  else btn.disabled = false;
});

reduce.addEventListener('change', () => {
  if (reduce.matches) {
    pending = entering = pulsing = false;
    hero.classList.remove('hero-entering', 'hero-pulsing');
    stop();
    btn.disabled = false;
  }
  btn.hidden = reduce.matches;
  sync();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) stop();
  sync();
});

new IntersectionObserver((entries) => {
  const entry = entries.at(-1);
  visible = entry.isIntersecting;
  halfVisible = entry.intersectionRatio >= 0.5;
  if (!visible) stop();
  sync();
}, { threshold: [0, 0.5] }).observe(root);

btn.hidden = reduce.matches;
btn.addEventListener('click', replay);
