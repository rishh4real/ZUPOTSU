for (const stack of document.querySelectorAll('.section-stack')) {
  const header = document.querySelector('.zp-header');
  const panels = stack.querySelectorAll(':scope > .stack-panel:not(:last-child)');

  // Let taller panels scroll until the bottom of their content is visible.
  const resize = new ResizeObserver(entries => {
    for (const { target } of entries) {
      if (target === header) {
        stack.style.setProperty('--stack-header-height', `${header.offsetHeight}px`);
      } else {
        target.style.setProperty('--stack-content-height', `${target.offsetHeight}px`);
      }
    }
  });

  if (header) resize.observe(header);
  panels.forEach(panel => resize.observe(panel));
}
