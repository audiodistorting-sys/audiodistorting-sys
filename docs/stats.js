document.documentElement.classList.add('js');

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

function startThoughts() {
  const thought = document.getElementById('thought');
  const lines = ['Caffeine.', 'Caffeine...', 'Caffeine... caffeine...', 'Caffeine... caffeine... ☕', '...caffeine...?'];
  const portrait = thought.closest('.portrait');
  let i = 1;
  let hovering = false;
  portrait.addEventListener('mouseenter', () => { hovering = true; thought.textContent = '!!! CAFFEINE !!!'; });
  portrait.addEventListener('mouseleave', () => { hovering = false; thought.textContent = lines[i]; });
  if (reduceMotion) return;
  setInterval(() => {
    i = (i + 1) % lines.length;
    if (!hovering) thought.textContent = lines[i];
  }, 1400);
}

function startReveal() {
  const targets = document.querySelectorAll('.reveal, .meters, .to-be');
  if (!('IntersectionObserver' in window)) {
    targets.forEach((el) => el.classList.add('in'));
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('in');
        observer.unobserve(entry.target);
      }
    }
  }, { threshold: 0.15 });
  targets.forEach((el) => observer.observe(el));
}

function startFace() {
  const face = document.querySelector('.face');
  const hint = document.querySelector('.hint');
  face.addEventListener('click', () => {
    const pressed = face.getAttribute('aria-pressed') === 'true';
    face.setAttribute('aria-pressed', String(!pressed));
    hint.textContent = pressed ? 'poke me' : '...ow.';
  });
}

function startCopy() {
  const button = document.querySelector('.copy');
  const tag = button.querySelector('.copy-tag');
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.copy);
      tag.textContent = 'copied!';
    } catch {
      tag.textContent = 'copy failed';
    }
    button.classList.remove('copied');
    void button.offsetWidth;
    button.classList.add('copied');
    setTimeout(() => { tag.textContent = 'click to copy'; }, 1800);
  });
}

function countUp(el, target) {
  if (reduceMotion || target === 0) {
    el.textContent = target.toLocaleString();
    return;
  }
  const start = performance.now();
  const duration = 900;
  const step = (now) => {
    const t = Math.max(0, Math.min((now - start) / duration, 1));
    el.textContent = Math.round(target * (1 - Math.pow(1 - t, 3))).toLocaleString();
    if (t < 1) requestAnimationFrame(step);
    else el.classList.add('bump');
  };
  requestAnimationFrame(step);
}

async function loadStats() {
  const status = document.getElementById('status');
  status.textContent = 'Loading counts from GitHub…';
  try {
    const response = await fetch('https://api.github.com/users/audiodistorting-sys');
    if (!response.ok) throw new Error(`GitHub returned ${response.status}`);
    const profile = await response.json();
    for (const field of ['public_repos', 'followers', 'following']) {
      countUp(document.getElementById(field), profile[field]);
    }
    status.textContent = 'Source: public GitHub profile';
  } catch {
    status.textContent = 'Counts are unavailable right now. You can still visit my GitHub below.';
  }
}

startThoughts();
startReveal();
startFace();
startCopy();
loadStats();
