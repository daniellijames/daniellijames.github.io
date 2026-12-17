import { requestTraceSeconds } from './trace.js';

for (const [id, cached] of [['trace-cold', false], ['trace-cached', true]]) {
  const { prefill, decode } = requestTraceSeconds(cached);
  const row = document.getElementById(id);
  row.style.setProperty('--prefill', `${prefill * 10}%`);
  row.style.setProperty('--decode', `${decode * 10}%`);
  row.style.setProperty('--prefill-share', prefill / 10);
  row.style.setProperty('--decode-share', decode / 10);
}

const cachedRow = document.querySelector('#trace-cached');
const toggle = document.querySelector('#trace-toggle');
toggle.setAttribute('aria-expanded', 'true');
toggle.textContent = 'Hide cached';
toggle.hidden = false;
toggle.addEventListener('click', () => {
  cachedRow.hidden = !cachedRow.hidden;
  toggle.setAttribute('aria-expanded', String(!cachedRow.hidden));
  toggle.textContent = cachedRow.hidden ? 'Show cached' : 'Hide cached';
});
