const button = document.querySelector('[data-share-insight]');
const status = document.querySelector('[data-share-status]');
const canonical = document.querySelector('link[rel="canonical"]');

button.addEventListener('click', async () => {
  const url = canonical.href;
  const title = document.querySelector('.insight h1').textContent.trim();
  status.textContent = '';

  if (navigator.share) {
    try {
      await navigator.share({ title, url });
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }

  try {
    await navigator.clipboard.writeText(url);
    status.textContent = 'Link copied.';
  } catch {
    window.prompt('Copy this article link', url);
  }
});
