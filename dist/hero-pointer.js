const trail = document.querySelector('.hero-motion-trail');
const motion = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
const context = trail.getContext('2d');

if (context) {
  const hero = trail.parentElement;
  const duration = 190;
  const segments = [];
  let previous;
  let frame = 0;

  function clearTrail() {
    cancelAnimationFrame(frame);
    frame = 0;
    previous = undefined;
    segments.length = 0;
    context.clearRect(0, 0, trail.clientWidth, trail.clientHeight);
  }

  function resizeTrail() {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    trail.width = Math.round(trail.clientWidth * ratio);
    trail.height = Math.round(trail.clientHeight * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.lineCap = 'round';
    clearTrail();
  }

  function draw(now) {
    frame = 0;
    context.clearRect(0, 0, trail.clientWidth, trail.clientHeight);
    while (segments.length && now - segments[0].time >= duration) segments.shift();

    for (const { start, end, time } of segments) {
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
