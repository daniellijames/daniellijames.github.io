// Geometry only. Control coordinates stay within the endpoints' bounds.
export function buildPath(from, to) {
  const cx = (from.x + to.x) / 2;
  const cy = from.y + (to.y - from.y) * 0.2;
  return `M ${from.x} ${from.y} Q ${cx} ${cy} ${to.x} ${to.y}`;
}
export function mountBeams(hero) {
  const svg = hero.querySelector('.hero__beams');
  const race = hero.querySelector('.race');
  if (!svg || !race) return; // v6 hero uses the anatomy figure instead of the beam card
  const grid = race.parentElement;
  const gateway = svg.querySelector('.gateway');
  const radius = Number(gateway.querySelector('circle').getAttribute('r'));
  const draw = () => {
    const box = hero.getBoundingClientRect();
    const w = box.width, h = box.height;
    // Layout offsets keep the trunk anchored while the card translates during its entrance.
    const end = { x: grid.offsetLeft + race.offsetLeft + race.offsetWidth / 2, y: grid.offsetTop + race.offsetTop };
    const ring = { x: end.x, y: end.y - 70 };
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    gateway.setAttribute('transform', `translate(${ring.x} ${ring.y})`);
    svg.querySelectorAll('.beam:not(.beam--trunk)').forEach((g, i) => {
      const from = i < 4 ? { x: w * (.45 + i * .16), y: 0 } : { x: w, y: Math.max(0, ring.y - 180 + (i - 4) * 100) };
      g.querySelectorAll('path').forEach(p => p.setAttribute('d', buildPath(from, ring)));
    });
    svg.querySelectorAll('.beam--trunk path').forEach(p => p.setAttribute('d', buildPath({ x: ring.x, y: ring.y + radius }, end)));
  };
  draw();
  new ResizeObserver(draw).observe(hero);
  new ResizeObserver(draw).observe(race);
  document.fonts.ready.then(draw);
}
