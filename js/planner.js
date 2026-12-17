import { costBars } from './cost-chart.js';
import {
  apiCostUsdMonth, gpusForMemory, gpusForThroughput, gpus, rentUsdMonth,
  ownUsdMonth, paybackMonths, upfrontUsd, verdict,
} from './plan.js';

const inputs = document.querySelector('#planner-inputs');
const copy = document.querySelector('#plan-copy');
const status = document.querySelector('#plan-status');
const chart = document.querySelector('.cost-chart');
const chartRows = new Map([...chart.querySelectorAll('[data-cost]')].map(row => [row.dataset.cost, row]));
const verdictLine = document.querySelector('.planner__verdict');
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
let summary, statusTimer;

function fillOptions(select, records, selectedId) {
  for (const { id, label } of records) {
    select.add(new Option(label, id, id === selectedId, id === selectedId));
  }
}

async function loadPlanner() {
  const response = await fetch(new URL('../data/planner.json', import.meta.url));
  if (!response.ok) throw new Error('Planner data unavailable');
  const data = await response.json();
  const form = inputs.closest('form');
  const field = (name) => inputs.querySelector(`[name="${name}"]`);
  const number = (name) => Number(field(name).value);

  fillOptions(field('model'), data.models, 'qwen3-30b-a3b');
  fillOptions(field('gpu'), data.gpus, 'rtx6000-ada');

  function update() {
    clearTimeout(statusTimer);
    if (!form.checkValidity()) {
      status.textContent = 'Use whole percentages from 0 to 100, a whole session count of 0 or more, and an engineer cost of 0 or more.';
      copy.disabled = true;
      return;
    }
    const model = data.models.find(({ id }) => id === field('model').value);
    const gpu = data.gpus.find(({ id }) => id === field('gpu').value);
    const tokens = number('tokens');
    const inShare = number('input') / 100;
    const bpp = number('quantisation');
    const memory = gpusForMemory(gpu, model, bpp, number('context'), number('sessions'));
    const throughput = gpusForThroughput(gpu, model, bpp, tokens, inShare);
    const count = gpus(memory, throughput);
    const limit = memory === throughput ? 'Memory and throughput' : memory > throughput ? 'Memory' : 'Throughput';
    const api = apiCostUsdMonth(tokens, inShare, number('cache') / 100);
    const engineer = number('engineer');
    const rent = rentUsdMonth(gpu, count, engineer);
    const own = ownUsdMonth(gpu, count, engineer);
    const payback = paybackMonths(gpu, count, api, engineer);
    const recommendation = verdict(api, rent, own, payback);
    const values = {
      count, limit, upfront: usd.format(upfrontUsd(gpu, count)), api: usd.format(api), rent: usd.format(rent), own: usd.format(own),
      payback: payback === null ? 'No payback' : `${payback.toFixed(1)} months`,
      verdict: recommendation,
    };
    for (const [key, value] of Object.entries(values)) {
      document.querySelector(`#plan-${key}`).textContent = value;
    }
    for (const { key, width, cheapest } of costBars({ api, rent, own })) {
      const row = chartRows.get(key);
      const bar = row.querySelector('rect');
      bar.style.setProperty('--w', width);
      bar.toggleAttribute('data-scaled', true);
      row.querySelector('.cost-chart__value').textContent = values[key];
      row.classList.toggle('is-cheapest', cheapest);
    }
    verdictLine.classList.toggle('is-live', Math.min(rent, own) < api);
    summary = [
      `Modelled sizing: ${count} ${count === 1 ? 'GPU' : 'GPUs'}, ${gpu.label}, for ${model.label}. Limit: ${limit}.`,
      `Monthly estimates: API ${values.api}, rent ${values.rent}, own ${values.own}. Upfront ${values.upfront}. Payback estimate: ${values.payback}. ${recommendation}`,
      "Sized on Daniel Li James's portfolio",
    ].join('\n');
    status.textContent = '';
    copy.disabled = false;
  }

  inputs.disabled = false;
  inputs.addEventListener('input', update);
  update();
}

inputs.closest('form').addEventListener('submit', (event) => event.preventDefault());
copy.addEventListener('click', async () => {
  clearTimeout(statusTimer);
  try {
    await navigator.clipboard.writeText(summary);
    status.textContent = 'Copied';
    statusTimer = setTimeout(() => { status.textContent = ''; }, 2000);
  } catch {
    status.textContent = 'Clipboard unavailable.';
  }
});

loadPlanner().catch(() => { status.textContent = 'Planner data could not load.'; });
