const trail = document.querySelector('.hero-motion-trail');
const motion = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
const context = trail.getContext('2d');

if (context) {
  const hero = trail.parentElement;
  const duration = 190;
  const segments = [];
  let previous;
  let frame = 0;
  let dirty;

  function clearStrokes() {
    if (!dirty) return;
    context.clearRect(dirty.left, dirty.top, dirty.right - dirty.left, dirty.bottom - dirty.top);
    dirty = undefined;
  }

  function clearTrail() {
    cancelAnimationFrame(frame);
    frame = 0;
    previous = undefined;
    segments.length = 0;
    clearStrokes();
  }

  function resizeTrail() {
    clearTrail();
    if (!motion.matches) {
      trail.width = trail.height = 0;
      return;
    }
    const ratio = Math.min(devicePixelRatio || 1, 2);
    trail.width = Math.round(trail.clientWidth * ratio);
    trail.height = Math.round(trail.clientHeight * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.lineCap = 'round';
  }

  function draw(now) {
    frame = 0;
    clearStrokes();
    while (segments.length && now - segments[0].time >= duration) segments.shift();

    for (const { start, end, time } of segments) {
      // Limit repainting to the area touched by the two strokes.
      dirty ??= { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
      dirty.left = Math.min(dirty.left, start.x - 2, end.x - 2);
      dirty.top = Math.min(dirty.top, start.y - 2, end.y - 2);
      dirty.right = Math.max(dirty.right, start.x + 6, end.x + 6);
      dirty.bottom = Math.max(dirty.bottom, start.y + 7, end.y + 7);
      const life = Math.max(0, 1 - (now - time) / duration);
      context.globalAlpha = life * .82;
      context.lineWidth = 2.5 * life;
      context.strokeStyle = '#f8f5ed';
      context.beginPath();
      context.moveTo(start.x, start.y);
      context.lineTo(end.x, end.y);
      context.stroke();
      context.globalAlpha = life * .72;
      context.lineWidth = 1.5 * life;
      context.strokeStyle = '#f13240';
      context.beginPath();
      context.moveTo(start.x + 3, start.y + 4);
      context.lineTo(end.x + 3, end.y + 4);
      context.stroke();
    }

    if (segments.length) frame = requestAnimationFrame(draw);
  }

  hero.addEventListener('pointermove', event => {
    if (!motion.matches || event.pointerType !== 'mouse') return;
    const rect = trail.getBoundingClientRect();
    const now = performance.now();
    const point = { x: event.clientX - rect.left, y: event.clientY - rect.top, time: now };
    if (previous && now - previous.time < 80) {
      const distance = Math.hypot(point.x - previous.x, point.y - previous.y);
      if (distance < 2) return;
      // Cap the stroke length when the pointer moves a long way in one frame.
      const tail = Math.min(1, 42 / distance);
      const start = {
        x: point.x + (previous.x - point.x) * tail,
        y: point.y + (previous.y - point.y) * tail
      };
      if (segments.length === 24) segments.shift();
      segments.push({ start, end: point, time: now });
      if (!frame) frame = requestAnimationFrame(draw);
    }
    previous = point;
  }, { passive: true });

  hero.addEventListener('pointerleave', () => { previous = undefined; });
  window.addEventListener('blur', clearTrail);
  motion.addEventListener('change', resizeTrail);
  new ResizeObserver(resizeTrail).observe(hero);
}
