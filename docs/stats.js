const motion = matchMedia('(prefers-reduced-motion: reduce)');
const screens = [...document.querySelectorAll('[data-screen]')];
const modes = [...document.querySelectorAll('[data-mode]')];
const navLinks = [...document.querySelectorAll('[data-nav]')];
const backButton = document.querySelector('[data-back]');
const wipe = document.querySelector('.wipe');
const wipeTitle = wipe.querySelector('.wipe-band b');
const pageOrder = ['city', 'agent', 'archive', 'signal', 'credits'];
const modeOrder = ['stats', 'skills', 'equipment'];
const labels = {
  city: 'CITY DIRECTORY',
  agent: 'AGENT SELECT',
  archive: 'ARCHIVE ACCESS',
  signal: 'SIGNAL SEARCH',
  credits: 'END OF TAPE',
};

let renderedRoute;
let requestedRoute;
let wipeTimer;
let revealTimer;

function readRoute() {
  const key = location.hash.slice(1);
  if (pageOrder.includes(key) || modeOrder.includes(key)) return key;
  return 'agent';
}

function currentPage(route) {
  return modeOrder.includes(route) ? 'agent' : route;
}

function render(route, { focus = true, animate = true } = {}) {
  const page = currentPage(route);
  const mode = modeOrder.includes(route) ? route : 'stats';
  const previousPage = currentPage(renderedRoute);
  const pageChanged = page !== previousPage;
  const activeScreen = screens.find((screen) => screen.dataset.screen === page);

  for (const screen of screens) {
    screen.hidden = screen !== activeScreen;
    if (pageChanged && screen !== activeScreen) screen.classList.remove('entering');
  }
  if (pageChanged && animate) activeScreen.classList.add('entering');

  for (const panel of modes) {
    panel.hidden = panel.dataset.mode !== mode;
    panel.classList.toggle('changed', !panel.hidden && !pageChanged && animate);
  }
  if (page === 'agent') activeScreen.dataset.activeMode = mode;
  for (const link of navLinks) {
    if (link.dataset.nav === page || (page === 'agent' && link.dataset.nav === mode)) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  }

  if (pageChanged || window.scrollY > activeScreen.offsetHeight / 2) {
    window.scrollTo(0, 0);
  }
  if (focus && pageChanged) activeScreen.querySelector('h1').focus({ preventScroll: true });
  backButton.hidden = false;
  renderedRoute = route;
  if (page === 'archive') loadStats();
}

function clearWipe() {
  clearTimeout(wipeTimer);
  clearTimeout(revealTimer);
  wipe.hidden = true;
  wipe.classList.remove('cover', 'clear');
}

function uncover() {
  wipe.classList.replace('cover', 'clear');
  revealTimer = setTimeout(clearWipe, 270);
}

function showRoute(route) {
  if (route === requestedRoute) return;
  requestedRoute = route;
  clearWipe();

  const page = currentPage(route);
  if (page === currentPage(renderedRoute) || motion.matches) {
    render(route);
    return;
  }

  wipeTitle.textContent = labels[page];
  wipe.hidden = false;
  // Commit the invisible state so a rapidly repeated navigation restarts the wipe.
  void wipe.offsetWidth;
  wipe.classList.add('cover');
  wipeTimer = setTimeout(() => {
    render(route);
    uncover();
  }, 260);
}

function navigate(route) {
  if (route === requestedRoute) return;
  history.pushState({ terminalNavigation: true }, '', `#${route}`);
  showRoute(route);
}

function cycle(routes, current, direction) {
  return routes[(routes.indexOf(current) + direction + routes.length) % routes.length];
}

function goBack() {
  if (history.state?.terminalNavigation) {
    history.back();
    return;
  }
  navigate(currentPage(requestedRoute) === 'city' ? 'agent' : 'city');
}

function selectDetail(button) {
  const mode = button.closest('.mode');
  for (const option of mode.querySelectorAll('[data-detail]')) {
    const selected = option === button;
    option.setAttribute('aria-pressed', String(selected));
    document.getElementById(option.dataset.detail).hidden = !selected;
  }
}

let copyTimer;
async function copyDiscord(button) {
  const tag = button.querySelector('.copy-tag');
  clearTimeout(copyTimer);
  try {
    await navigator.clipboard.writeText(button.dataset.copy);
    tag.textContent = 'Copied!';
  } catch {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(button.closest('.discord').querySelector('code'));
    selection.removeAllRanges();
    selection.addRange(range);
    tag.textContent = 'Selected';
  }
  copyTimer = setTimeout(() => { tag.textContent = 'Copy'; }, 2000);
}

function toggleReaction(button) {
  const pressed = button.getAttribute('aria-pressed') !== 'true';
  button.setAttribute('aria-pressed', String(pressed));
  button.firstChild.textContent = pressed ? '(╥﹏╥) ' : '(・_・;) ';
  button.querySelector('span').textContent = pressed ? '…OW.' : 'POKE ME';
}

document.addEventListener('click', (event) => {
  const link = event.target.closest('a[href^="#"]');
  if (link && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
    event.preventDefault();
    navigate(link.hash.slice(1));
    return;
  }

  const button = event.target.closest('button');
  if (!button) return;
  if (button === backButton) goBack();
  if (button.dataset.pageStep) {
    navigate(cycle(pageOrder, currentPage(requestedRoute), Number(button.dataset.pageStep)));
  }
  if (button.dataset.modeStep) {
    const mode = modeOrder.includes(requestedRoute) ? requestedRoute : 'stats';
    navigate(cycle(modeOrder, mode, Number(button.dataset.modeStep)));
  }
  if (button.dataset.detail) selectDetail(button);
  if (button.hasAttribute('data-poke')) toggleReaction(button);
  if (button.dataset.copy) copyDiscord(button);
});

window.addEventListener('popstate', () => showRoute(readRoute()));
window.addEventListener('hashchange', () => showRoute(readRoute()));
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !event.defaultPrevented) goBack();
});

function countUp(element, target) {
  if (motion.matches || target === 0) {
    element.textContent = target.toLocaleString();
    return;
  }
  const start = performance.now();
  const step = (now) => {
    const progress = Math.min((now - start) / 650, 1);
    const value = Math.round(target * (1 - (1 - progress) ** 3));
    element.textContent = value.toLocaleString();
    if (progress < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

let statsRequested = false;
async function loadStats() {
  if (statsRequested) return;
  statsRequested = true;
  const status = document.getElementById('status');
  status.textContent = 'Loading counts from GitHub…';
  try {
    const response = await fetch('https://api.github.com/users/audiodistorting-sys');
    if (!response.ok) throw new Error(`GitHub returned ${response.status}`);
    const profile = await response.json();
    for (const field of ['public_repos', 'followers', 'following']) {
      if (Number.isFinite(profile[field])) countUp(document.getElementById(field), profile[field]);
    }
    status.textContent = 'Source: public GitHub profile';
  } catch {
    statsRequested = false;
    status.textContent = 'Counts are unavailable. You can still browse the repositories.';
  }
}

for (const button of document.querySelectorAll('[data-detail][aria-pressed="true"]')) {
  selectDetail(button);
}
document.documentElement.classList.add('js');
requestedRoute = readRoute();
render(requestedRoute, { focus: false, animate: false });

if (!motion.matches && !history.state?.terminalNavigation) {
  wipeTitle.textContent = labels[currentPage(requestedRoute)];
  wipe.hidden = false;
  wipe.classList.add('cover');
  wipeTimer = setTimeout(uncover, 400);
}
