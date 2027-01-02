const endpoint = 'api/insight-views';
const refreshInterval = 30 * 60 * 1000;
const viewLabels = document.querySelectorAll('[data-insight-views]');
const article = document.querySelector('[data-insight-article]')?.dataset.insightArticle;

async function refreshViews() {
  try {
    const response = await fetch(endpoint);
    if (!response.ok) return;
    const counts = await response.json();
    for (const label of viewLabels) {
      const count = counts[label.dataset.insightViews];
      if (!Number.isSafeInteger(count) || count < 0) continue;
      label.querySelector('span').textContent = `${count.toLocaleString()} ${count === 1 ? 'view' : 'views'}`;
      label.hidden = false;
    }
  } catch { /* Keep the last verified totals if the network is unavailable. */ }
}

async function recordView() {
  if (document.visibilityState !== 'visible') return;
  document.removeEventListener('visibilitychange', recordView);
  try {
    let session = sessionStorage.getItem('zupotsu-insight-session');
    if (!session) {
      session = crypto.randomUUID();
      sessionStorage.setItem('zupotsu-insight-session', session);
    }
    const recorded = `zupotsu-insight-view:${article}`;
    if (sessionStorage.getItem(recorded)) return;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ article, session }),
      keepalive: true
    });
    if (response.ok) sessionStorage.setItem(recorded, '1');
  } catch { /* Analytics should never interrupt reading. */ }
}

if (viewLabels.length) {
  refreshViews();
  setInterval(refreshViews, refreshInterval);
  window.addEventListener('pageshow', event => {
    if (event.persisted) refreshViews();
  });
} else if (article) {
  document.addEventListener('visibilitychange', recordView);
  recordView();
}
