const mobileMenu = document.querySelector('.zp-menu');
const siteHeader = mobileMenu.closest('.zp-header');
const drawer = document.createElement('dialog');
drawer.id = 'mobile-navigation';
drawer.className = 'zp-drawer';
drawer.setAttribute('aria-label', 'Site menu');
drawer.innerHTML = `
  <div class="zp-drawer-top">
    <a href="index.html"><img src="nav-zupotsu.webp" alt="Zupotsu" width="106" height="46"></a>
    <button type="button" aria-label="Close menu" autofocus>×</button>
  </div>
`;
const drawerLinks = siteHeader.querySelector('.zp-links').cloneNode(true);
drawerLinks.removeAttribute('id');
drawerLinks.className = 'zp-drawer-links';
drawer.append(drawerLinks);
document.body.append(drawer);

for (const ask of document.querySelectorAll('.zp-ask')) {
  const close = () => { ask.open = false; };
  document.addEventListener('click', event => {
    if (!ask.contains(event.target)) close();
  });
  ask.addEventListener('focusout', event => {
    if (!ask.contains(event.relatedTarget)) close();
  });
  ask.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !ask.open) return;
    event.preventDefault();
    close();
    ask.querySelector('summary').focus();
  });
}

mobileMenu.setAttribute('aria-controls', drawer.id);
mobileMenu.setAttribute('aria-haspopup', 'dialog');
mobileMenu.hidden = false;
mobileMenu.addEventListener('click', () => {
  drawer.showModal();
  mobileMenu.setAttribute('aria-expanded', 'true');
});
drawer.querySelector('button').addEventListener('click', () => drawer.close());
drawer.addEventListener('click', (event) => {
  if (event.target !== drawer) return;
  const bounds = drawer.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX >= bounds.right) drawer.close();
});
drawer.addEventListener('close', () => {
  mobileMenu.setAttribute('aria-expanded', 'false');
});
window.matchMedia('(max-width: 720px)').addEventListener('change', (event) => {
  if (!event.matches && drawer.open) drawer.close();
});
