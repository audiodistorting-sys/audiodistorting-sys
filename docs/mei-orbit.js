const vertexSource = `#version 300 es
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

// The direct image comes from 3D camera rays intersecting the spinning disk.
// Analytic, curved secondary images suggest gravitational lensing around the shadow.
const fragmentSource = `#version 300 es
precision highp float;
out vec4 outputColor;
uniform vec2 resolution;
uniform vec3 view;
uniform float elapsed;

float hash(vec2 point) {
  vec3 p = fract(vec3(point.xyx) * vec3(.1031, .11369, .13787));
  p += dot(p, p.yzx + 19.19);
  return fract((p.x + p.y) * p.z);
}

float noise(vec2 point) {
  vec2 cell = floor(point), f = fract(point);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(cell), hash(cell + vec2(1, 0)), f.x),
             mix(hash(cell + vec2(0, 1)), hash(cell + 1.0), f.x), f.y);
}

float bell(float value, float width) {
  float scaled = value / width;
  return exp(-scaled * scaled);
}

float filaments(float radius, float angle) {
  // The inner gas revolves faster; integer harmonics keep the texture seamless.
  float phase = angle - elapsed * (.11 + .49 / pow(max(radius, 1.0), 1.35));
  float winding = phase + 2.25 * log(max(radius, 1.0));
  vec2 swirl = vec2(cos(winding), sin(winding));
  float strands = .5 + .5 * sin(58.0 * radius + 12.0 * sin(3.0 * winding)
                                              + 4.0 * sin(9.0 * winding));
  float turbulence = .53 * noise(swirl * 5.0 + vec2(radius * 12.0, 0))
                   + .30 * noise(swirl * 13.0 + vec2(radius * 25.0, 4))
                   + .17 * noise(swirl * 31.0 + vec2(radius * 65.0, 9));
  return .29 + .12 * strands + 1.1 * turbulence * turbulence;
}

vec3 diskLight(vec3 point, vec3 eye) {
  float radius = length(point.xz);
  float rim = smoothstep(1.17, 1.46, radius) * (1.0 - smoothstep(3.45, 5.65, radius));
  float angle = atan(point.z, point.x);
  vec3 tangent = normalize(vec3(-point.z, 0, point.x) + vec3(.0001, 0, 0));
  float approach = dot(tangent, normalize(eye - point));
  float brightness = rim * exp(-.32 * max(0.0, radius - 1.45));
  brightness *= filaments(radius, angle) * mix(.63, 1.58, .5 + .5 * approach);
  vec3 gold = vec3(1.0, .53, .36);
  vec3 white = vec3(.90, .89, 1.0);
  return brightness * mix(gold, white, exp(-.36 * max(0.0, radius - 1.65)));
}

void main() {
  vec2 pixel = (2.0 * gl_FragCoord.xy - resolution) / resolution.y;
  float yaw = view.x, pitch = view.y, distanceToHole = view.z;
  vec3 eye = distanceToHole * vec3(cos(pitch) * sin(yaw), sin(pitch), cos(pitch) * cos(yaw));
  vec3 forward = normalize(-eye);
  vec3 right = normalize(cross(forward, vec3(0, 1, 0)));
  vec3 up = cross(right, forward);
  vec3 ray = normalize(forward * 2.5 + pixel.x * right + pixel.y * up);
  float closest = dot(-eye, ray);
  float impact = length(eye + closest * ray);
  float planeDistance = abs(ray.y) > .0001 ? -eye.y / ray.y : -1.0;
  float edge = smoothstep(.99, 1.014, impact);
  float sphereHit = closest - sqrt(max(0.0, 1.0 - impact * impact));
  vec3 color = vec3(0);

  if (planeDistance > 0.0 && (impact >= 1.0 || planeDistance < sphereHit)) {
    color += 2.05 * diskLight(eye + planeDistance * ray, eye);
  }

  vec2 image = pixel * distanceToHole / 2.5;
  float rise = abs(sin(pitch));
  float side = smoothstep(-.08, .08, pitch);
  float secondary = mix(1.0, 0.0, side);
  secondary = mix(secondary, 1.0 - secondary, smoothstep(-.10, .10, -image.y));
  float arcHeight = mix(1.08, .86, secondary) + rise * mix(.43, -.39, secondary);
  float arcRadius = length(vec2(image.x, image.y / arcHeight));
  float arcAngle = atan(image.y / arcHeight, image.x);
  float arcCenter = mix(1.42, 1.33, secondary);
  float gasRadius = max(1.25, 1.58 + (arcRadius - arcCenter) * 3.7);
  float gasDetail = filaments(gasRadius, arcAngle + yaw);
  float arc = bell(arcRadius - arcCenter, mix(.21, .16, secondary));
  float radialRidges = .83 + .17 * cos(99.0 * arcRadius + 4.0 * sin(8.0 * arcAngle));
  float lensStrength = mix(1.31, .90, secondary) * (1.0 - .59 * rise);
  float bloom = .105 * bell(arcRadius - 1.49, .54);
  color += edge * (gasDetail * arc * radialRidges * lensStrength * vec3(.98, .88, 1.0)
                  + bloom * vec3(1.0, .60, .58));

  float photonRing = .66 * bell(impact - 1.02, .012) + .21 * bell(impact - 1.04, .050);
  float innerRing = .18 * bell(impact - 1.091, .010);
  color += (photonRing + innerRing) * vec3(.97, .89, 1.0);

  // A thin scattering layer keeps the disk visible even nearly edge-on.
  float diskGlow = .32 * bell(image.y + sin(pitch) * .32, .072) * bell(image.x, 3.66);
  diskGlow *= (1.0 - .86 * rise) * (.76 + .24 * noise(vec2(image.x * 22.0 - elapsed, yaw)));
  color += diskGlow * vec3(1.0, .85, .89) * mix(.24, 1.0, edge);

  vec3 mapped = 1.0 - exp(-1.40 * color);
  float vignette = 1.0 - smoothstep(.67, 1.12, max(abs(pixel.y), abs(pixel.x) * resolution.y / resolution.x));
  outputColor = vec4(max(vec3(0), pow(mapped, vec3(.73)) * vignette - .009), 1);
}`;

function createProgram(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  return program;
}

function setupOrbit(figure) {
  const canvas = figure.querySelector('canvas');
  const poster = figure.querySelector('img');
  const controls = figure.querySelector('.mei-orbit-controls');
  const spinButton = controls.querySelector('[data-orbit-spin]');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
  if (!gl) return;

  const program = createProgram(gl);
  gl.useProgram(program);
  const resolution = gl.getUniformLocation(program, 'resolution');
  const view = gl.getUniformLocation(program, 'view');
  const elapsed = gl.getUniformLocation(program, 'elapsed');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const home = { yaw: .45, pitch: .13, distance: 7.7 };
  let { yaw, pitch, distance } = home;
  let visible = false;
  let available = true;
  let spinning = !motion.matches && !document.documentElement.classList.contains('calm');
  let request = 0;
  let previous = 0;
  let time = 0;
  let drag;

  function schedule() {
    if (!request && available && visible && !document.hidden) {
      request = requestAnimationFrame(draw);
    }
  }

  function draw(now) {
    request = 0;
    if (!available || !visible || document.hidden) {
      previous = 0;
      return;
    }
    const scale = Math.min(devicePixelRatio || 1, 1000 / Math.max(1, canvas.clientWidth));
    const width = Math.max(1, Math.round(canvas.clientWidth * scale));
    const height = Math.max(1, Math.round(canvas.clientHeight * scale));
    if (width !== canvas.width || height !== canvas.height) {
      canvas.width = width;
      canvas.height = height;
    }
    if (spinning && previous) time += Math.min((now - previous) / 1000, .05);
    previous = spinning ? now : 0;
    gl.viewport(0, 0, width, height);
    gl.uniform2f(resolution, width, height);
    gl.uniform3f(view, yaw, pitch, distance);
    gl.uniform1f(elapsed, time);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (spinning) schedule();
  }

  function orbit(horizontal, vertical) {
    yaw = (yaw + horizontal) % (2 * Math.PI);
    pitch = Math.max(-1.43, Math.min(1.43, pitch + vertical));
    schedule();
  }

  function zoom(change) {
    distance = Math.max(3.9, Math.min(13.5, distance * Math.exp(change)));
    schedule();
  }

  function setSpin(enabled) {
    spinning = enabled;
    previous = 0;
    spinButton.setAttribute('aria-pressed', String(spinning));
    schedule();
  }

  function honorMotion() {
    if (motion.matches || document.documentElement.classList.contains('calm')) setSpin(false);
  }

  canvas.addEventListener('pointerdown', event => {
    if (drag || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  canvas.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    orbit((drag.x - event.clientX) * .009, (event.clientY - drag.y) * .008);
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  canvas.addEventListener('lostpointercapture', () => { drag = undefined; });
  canvas.addEventListener('wheel', event => {
    if (event.ctrlKey) return;
    event.preventDefault();
    zoom(Math.sign(event.deltaY) * .085);
  }, { passive: false });
  canvas.addEventListener('keydown', event => {
    switch (event.key) {
      case 'ArrowLeft': orbit(-.13, 0); break;
      case 'ArrowRight': orbit(.13, 0); break;
      case 'ArrowUp': orbit(0, .11); break;
      case 'ArrowDown': orbit(0, -.11); break;
      case '+': case '=': zoom(-.13); break;
      case '-': zoom(.13); break;
      default: return;
    }
    event.preventDefault();
  });
  for (const button of controls.querySelectorAll('[data-orbit-zoom]')) {
    button.addEventListener('click', () => zoom(-Number(button.dataset.orbitZoom) * .16));
  }
  controls.querySelector('[data-orbit-reset]').addEventListener('click', () => {
    ({ yaw, pitch, distance } = home);
    schedule();
  });
  spinButton.addEventListener('click', () => setSpin(!spinning));
  motion.addEventListener('change', honorMotion);
  new MutationObserver(honorMotion).observe(document.documentElement, { attributeFilter: ['class'] });
  new ResizeObserver(schedule).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible) previous = 0;
    schedule();
  }).observe(canvas);
  document.addEventListener('visibilitychange', () => {
    previous = 0;
    schedule();
  });
  canvas.addEventListener('webglcontextlost', () => {
    available = false;
    canvas.hidden = true;
    poster.hidden = false;
    controls.hidden = true;
    figure.classList.remove('is-interactive');
  });

  canvas.hidden = false;
  poster.hidden = true;
  controls.hidden = false;
  figure.classList.add('is-interactive');
  setSpin(spinning);
}

const figure = document.querySelector('.mei-horizon');
const screen = figure.closest('[data-screen]');
const observer = new MutationObserver(start);
function start() {
  if (screen.hidden) return;
  observer.disconnect();
  try {
    setupOrbit(figure);
  } catch (error) {
    console.warn('Interactive black hole unavailable; showing the illustration.', error);
  }
}
observer.observe(screen, { attributeFilter: ['hidden'] });
start();
