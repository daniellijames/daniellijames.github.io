import { mountBeams } from './beams.js';
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const pinned = matchMedia('(min-width: 64rem)');
const fine = matchMedia('(hover: hover) and (pointer: fine)');
const hero = document.querySelector('.hero');
mountBeams(hero);
const roots = [hero, ...document.querySelectorAll('.frame, [data-visual]')];
const visible = new Set();
const orbit = document.querySelector('.orbit');
const agents = [...orbit.querySelectorAll('.orbit__agent')];
let orbitTimer, sending;
let nextAgent = 0;

document.querySelectorAll('.filmstrip__frames > span').forEach((frame, index) => {
  frame.style.setProperty('--check-delay', `${index * 90}ms`);
});

document.querySelectorAll('.meter span').forEach((lane, index) => {
  if (index >= 4) lane.style.setProperty('--lane-delay', `${250 + (index - 4) * 40}ms`);
});

const shots = roots.filter(el => el.matches('.meter, .filmstrip, .globe, .trace'));
const centered = new Set();
const midpoints = new Map();
const centerObserver = new IntersectionObserver(entries => {
  for (const entry of entries) {
    const shot = midpoints.get(entry.target);
    if (entry.isIntersecting) centered.add(shot);
    else centered.delete(shot);
  }
  sync();
}, { rootMargin: '-40% 0px -40% 0px' });

for (const shot of shots) {
  const midpoint = document.createElement('span');
  midpoint.className = 'visual-midpoint';
  midpoint.setAttribute('aria-hidden', 'true');
  shot.append(midpoint);
  midpoints.set(midpoint, shot);
  centerObserver.observe(midpoint);
}

function sync() {
  roots.forEach(el => {
    el.classList.toggle('motion-ready', !reduce.matches);
    el.classList.toggle('is-running', !reduce.matches && !document.hidden && visible.has(el) && (!el.classList.contains('frame') || el.classList.contains('is-on') || !pinned.matches));
  });
  for (const shot of shots) {
    if (!visible.has(shot) || reduce.matches) shot.classList.remove('is-started');
    else if (centered.has(shot) && !document.hidden) shot.classList.add('is-started');
  }
  if (orbit.classList.contains('is-running')) {
    orbitTimer ??= setInterval(() => {
      sending?.classList.remove('is-sending');
      sending = agents[nextAgent];
      sending.classList.add('is-sending');
      nextAgent = (nextAgent + 7) % agents.length;
    }, 1500);
  } else {
    clearInterval(orbitTimer);
    orbitTimer = undefined;
    sending?.classList.remove('is-sending');
  }
}
new MutationObserver(entries => { if (entries.some(e => e.oldValue?.split(' ').includes('is-on') !== e.target.classList.contains('is-on'))) sync(); }).observe(document.querySelector('.story__stage'), { attributes: true, subtree: true, attributeFilter: ['class'], attributeOldValue: true });
const io = new IntersectionObserver(entries => { entries.forEach(e => e.isIntersecting ? visible.add(e.target) : visible.delete(e.target)); sync(); });
roots.forEach(el => io.observe(el));
reduce.addEventListener('change', sync);
pinned.addEventListener('change', sync);
document.addEventListener('visibilitychange', sync);
// Rectangles are cached outside pointermove. One listener per surface.
const surfaces = [hero, ...document.querySelectorAll('.case,.race,.console')];
const cleanups = [];
function pointers() {
  cleanups.splice(0).forEach(fn => fn());
  if (!fine.matches || reduce.matches) return;
  surfaces.forEach(el => {
    let rect;
    const cache = () => { rect = el.getBoundingClientRect(); };
    const move = e => { el.style.setProperty('--mx', `${e.clientX - rect.left}px`); el.style.setProperty('--my', `${e.clientY - rect.top}px`); };
    cache();
    el.addEventListener('pointerenter', cache);
    el.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('resize', cache, { passive: true });
    window.addEventListener('scroll', cache, { passive: true });
    cleanups.push(() => { el.removeEventListener('pointerenter', cache); el.removeEventListener('pointermove', move); window.removeEventListener('resize', cache); window.removeEventListener('scroll', cache); });
  });
}
pointers(); fine.addEventListener('change', pointers); reduce.addEventListener('change', pointers);
const spine = document.querySelector('.progress');
const close = document.querySelector('.close__in');
const nativeProgress = CSS.supports('animation-timeline: scroll(root)');
let queued = false;
function progress() {
  queued = false;
  const total = document.documentElement.scrollHeight - innerHeight;
  if (!nativeProgress || reduce.matches) spine.style.setProperty('--progress', total > 0 ? Math.min(1, scrollY / total) : 1);
  const terminalY = close.getBoundingClientRect().top;
  const top = spine.getBoundingClientRect().top;
  const end = Math.min(innerHeight, Math.max(top, terminalY));
  spine.style.setProperty('--spine-height', `${end - top}px`);
  spine.classList.toggle('has-terminal', terminalY <= innerHeight);
}
window.addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(progress); } }, { passive: true });
window.addEventListener('resize', progress);
reduce.addEventListener('change', progress);
progress();
new IntersectionObserver(entries => spine.classList.toggle('is-close', entries[0].isIntersecting)).observe(document.querySelector('.close'));
