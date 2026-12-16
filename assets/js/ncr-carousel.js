{
  const track = document.getElementById('track');
  const slides = [...track.querySelectorAll('.slide')];
  const tabs = [...document.querySelectorAll('#tabs button')];
  let current = 0;
  const step = () => slides[1].offsetLeft - slides[0].offsetLeft;
  const show = i => {
    current = (i + slides.length) % slides.length;
    track.scrollTo({ left: current * step() });
    mark();
  };
  const mark = () => tabs.forEach((t, i) => t.setAttribute('aria-current', i === current ? 'true' : 'false'));
  document.getElementById('prev').addEventListener('click', () => show(current - 1));
  document.getElementById('next').addEventListener('click', () => show(current + 1));
  tabs.forEach((t, i) => t.addEventListener('click', () => show(i)));
  track.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') { e.preventDefault(); show(current + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); show(current - 1); }
  });
  let t;
  track.addEventListener('scroll', () => {
    clearTimeout(t);
    t = setTimeout(() => { current = Math.round(track.scrollLeft / step()); mark(); }, 80);
  });
}
