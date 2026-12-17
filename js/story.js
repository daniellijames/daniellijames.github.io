// Pinned panel shows the frame for the step in the middle of the screen. Without JS every frame and step shows.
(() => {
  const steps = [...document.querySelectorAll('.steps .step')];
  const frames = [...document.querySelectorAll('.story__stage .frame')];
  if (!steps.length || !('IntersectionObserver' in window)) return;
  document.querySelector('.story').classList.add('is-live'); // hide inactive frames only once the script runs
  const pinned = matchMedia('(min-width: 64rem)');
  let active = 0;
  const show = (index) => {
    active = index;
    frames.forEach((frame, index) => {
      frame.classList.toggle('is-on', active === index);
      frame.inert = pinned.matches && active !== index;
    });
  };
  pinned.addEventListener('change', () => show(active));
  show(active);
  fitDiagramText();
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) show(steps.indexOf(e.target)); });
  }, { rootMargin: '-45% 0px -45% 0px' });
  steps.forEach((s) => io.observe(s));
})();

// The diagram boxes were sized for draft copy, so some labels overflow their box or sit off-centre.
// Once the fonts are ready, measure every label and its box in the group's own coordinate space
// (screen rects cut through group transforms, so translated groups work too), centre the label,
// and resize the box around it. Wires end at fixed edges (x=115 and x=400), so side nodes keep
// their outer edge and only grow inward.
function fitDiagramText() {
  const fit = (svg) => {
    svg.querySelectorAll('g').forEach((g) => {
      const rect = g.querySelector(':scope > rect');
      const texts = [...g.children].filter((c) => c.tagName === 'text');
      if (!rect || !texts.length) return;
      const icon = g.querySelector('.diagram__warning');
      const gInv = g.getScreenCTM().inverse();
      const pt = (x, y) => {
        const a = svg.createSVGPoint(); a.x = x; a.y = y;
        return a.matrixTransform(gInv);
      };
      const localBox = (el) => {
        const r = el.getBoundingClientRect();
        const tl = pt(r.left, r.top);
        const br = pt(r.right, r.bottom);
        return { x: tl.x, y: tl.y, width: br.x - tl.x, height: br.y - tl.y };
      };
      const boxes = texts.map(localBox);
      const iconBox = icon ? localBox(icon) : null;
      // union of the text runs and the warning icon, kept as one unit so the icon
      // stays at its original offset from the label
      const x = Math.min(...boxes.map((b) => b.x), iconBox ? iconBox.x : Infinity);
      const right = Math.max(...boxes.map((b) => b.x + b.width));
      const y = Math.min(...boxes.map((b) => b.y));
      const bottom = Math.max(...boxes.map((b) => b.y + b.height));
      const padX = 16;
      const padY = 9;
      const w = right - x + padX * 2;
      const h = bottom - y + padY * 2;
      const midX = (x + right) / 2;
      // the wires connect at fixed edges: left column ends at x=115, right column starts at x=400
      const side = g.classList.contains('diagram__node') && !g.classList.contains('diagram__gateway')
        ? (midX < 200 ? 115 : 400)
        : null;
      // keep the box where it already sits; the anchor is the group-space centre of the old rect
      const rr = rect.getBoundingClientRect();
      const tl = pt(rr.left, rr.top);
      const br = pt(rr.right, rr.bottom);
      const boxX = side === null ? (tl.x + br.x) / 2 - w / 2 : side === 115 ? side - w : side;
      const boxY = (tl.y + br.y) / 2 - h / 2;
      rect.setAttribute('x', boxX.toFixed(1));
      rect.setAttribute('y', boxY.toFixed(1));
      rect.setAttribute('width', w.toFixed(1));
      rect.setAttribute('height', h.toFixed(1));
      // centre the whole label block on the box: one shared shift keeps multi-line
      // labels (title + sub-lines) stacked instead of collapsing onto each other
      const cx = boxX + w / 2;
      const cy = boxY + h / 2;
      const dx = cx - midX;
      const dy = cy - (y + bottom) / 2;
      texts.forEach((t) => {
        const cur = t.transform.baseVal.consolidate();
        const ex = cur ? cur.matrix.e : 0;
        const ey = cur ? cur.matrix.f : 0;
        t.setAttribute('transform', `translate(${(ex + dx).toFixed(1)} ${(ey + dy).toFixed(1)})`);
      });
      if (iconBox) {
        // icon sits at the box's left padding, vertically centred on the label block
        const ix = boxX + padX - iconBox.x;
        const iy = cy - iconBox.height / 2 - iconBox.y;
        const cur = icon.transform.baseVal.consolidate();
        const ex = cur ? cur.matrix.e : 0;
        const ey = cur ? cur.matrix.f : 0;
        icon.setAttribute('transform', `translate(${(ex + ix).toFixed(1)} ${(ey + iy).toFixed(1)})`);
      }
    });
  };
  const svgs = [...document.querySelectorAll('svg.diagram')];
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => svgs.forEach(fit));
}
