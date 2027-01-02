async function copyLink(url, status) {
  try {
    await navigator.clipboard.writeText(url);
    status.textContent = 'Link copied.';
  } catch {
    window.prompt('Copy this article link', url);
  }
}

const shareButton = document.querySelector('[data-share-insight]');
shareButton?.addEventListener('click', async () => {
  const url = document.querySelector('link[rel="canonical"]').href;
  const title = document.querySelector('.insight h1').textContent.trim();
  const status = document.querySelector('[data-share-status]');
  status.textContent = '';

  if (navigator.share) {
    try {
      await navigator.share({ title, url });
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }

  await copyLink(url, status);
});

for (const menu of document.querySelectorAll('.card-share')) {
  const summary = menu.querySelector('summary');
  const status = menu.parentElement.querySelector('[role="status"]');
  const copy = menu.querySelector('[data-copy-insight]');

  copy.addEventListener('click', async () => {
    status.textContent = '';
    await copyLink(copy.dataset.copyInsight, status);
    menu.open = false;
    summary.focus();
  });
  menu.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.open) {
      menu.open = false;
      summary.focus();
    }
  });
}

document.addEventListener('click', event => {
  const menu = document.querySelector('.card-share[open]');
  if (menu && !menu.contains(event.target)) menu.open = false;
});
