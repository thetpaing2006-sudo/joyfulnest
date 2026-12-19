const memoryImageUrl = '/manus-storage/public/async-images/h4k9uncwXKhA2Q7sHg9Ebk/image-1.webp';

const data = {
  memories: [
    { reason: 'ON THIS DAY', title: ['First light', 'at Inle Lake'], date: 'June 18, 2024', location: 'Nyaungshwe, Myanmar', credit: 'Shared by Lin', position: 'center' },
    { reason: 'A YEAR AGO', title: ['Rainy afternoon', 'in the garden'], date: 'June 18, 2023', location: 'Home garden', credit: 'Shared by Jo', position: '42% center' },
    { reason: 'RECENT HIGHLIGHT', title: ['Mika’s first', 'stage light'], date: 'June 12, 2026', location: 'Community Hall', credit: 'Shared by Aya', position: '58% center' },
    { reason: 'MEANINGFUL MILESTONE', title: ['Sunday table', 'for seven'], date: 'June 08, 2026', location: 'Dining & Kitchen', credit: 'Shared by Dad', position: 'center' },
    { reason: 'REDISCOVERED', title: ['The long way', 'home'], date: 'May 29, 2021', location: 'Pyin Oo Lwin', credit: 'Shared by Lin', position: '67% center' },
    { reason: 'ON THIS DAY', title: ['A small boat', 'and a big sky'], date: 'June 18, 2019', location: 'Mandalay River', credit: 'Shared by Aya', position: '30% center' }
  ],
  agenda: [
    { time: '08:30', title: 'Tea with Mom', meta: 'Parents’ Room · shared plan', type: 'CARE', tone: 'sage' },
    { time: '10:00', title: 'Lin’s library return', meta: 'Family errand · reminder', type: 'TO DO', tone: 'blue' },
    { time: '12:30', title: 'Lunch together', meta: 'Dining & Kitchen · everyone', type: 'MEAL', tone: 'gold' },
    { time: '15:45', title: 'Piano practice', meta: 'Children’s Rooms · Mika', type: 'FAMILY', tone: 'sage' },
    { time: '18:00', title: 'Dinner is waiting', meta: 'Dining & Kitchen · shared meal', type: 'MEAL', tone: 'gold' }
  ],
  weeks: [
    { day: 'MON', date: 15 }, { day: 'TUE', date: 16 }, { day: 'WED', date: 17 }, { day: 'THU', date: 18 }, { day: 'FRI', date: 19 }, { day: 'SAT', date: 20 }, { day: 'SUN', date: 21 }
  ]
};

const saved = {
  themeMode: localStorage.getItem('joyfulnest-theme-mode') || 'auto',
  motion: localStorage.getItem('joyfulnest-motion') || 'normal',
  language: localStorage.getItem('joyfulnest-language') || 'en',
  simulatedMinutes: Number(localStorage.getItem('joyfulnest-time') ?? 522)
};

const state = {
  memoryIndex: 0,
  selectedDate: 3,
  themeMode: saved.themeMode,
  motion: saved.motion,
  language: saved.language,
  simulatedMinutes: saved.simulatedMinutes,
  reacted: false,
  addedPlans: []
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const root = document.documentElement;

function icon(name) {
  const paths = {
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9Z"/><path d="M10 21h4"/>',
    arrowLeft: '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
    arrowRight: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>'
  };
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || ''}</svg>`;
}

function hydrateIcons() {
  $$('[data-icon]').forEach((el) => { el.innerHTML = icon(el.dataset.icon); });
}

function formatTime(minutes) {
  const hours = Math.floor(minutes / 60) % 24;
  const mins = minutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

function themeForTime(minutes) {
  if (minutes < 300 || minutes >= 1140) return 'night';
  if (minutes < 660) return 'morning';
  if (minutes < 960) return 'daylight';
  return 'twilight';
}

function themeDescription(theme) {
  return {
    morning: 'Fresh morning light, quiet and clear.',
    daylight: 'Warm daylight, softened by linen and stone.',
    twilight: 'Gentle twilight, with the day still nearby.',
    night: 'Slate night, for a softer kind of together.'
  }[theme];
}


// JN-STEP-05-04-ASTRONOMICAL-THEME

let jnAstronomicalTheme = null;

function jnResolveAstronomicalTheme(astro) {
  if (!astro.location.supported) {
    return themeForTime(state.simulatedMinutes);
  }

  const altitude = astro.sunAltitude;

  const beforeNoon =
    astro.date.getTime() <
    astro.times.solarNoon.getTime();

  if (altitude < -6) {
    return 'night';
  }

  if (altitude < 10) {
    return beforeNoon
      ? 'morning'
      : 'twilight';
  }

  if (beforeNoon && altitude < 25) {
    return 'morning';
  }

  return 'daylight';
}

// END JN-STEP-05-04-ASTRONOMICAL-THEME


// JN-STEP-05-05-03-WRITE-OPTIMIZATION

function jnStoreIfChanged(key, value) {
  try {
    const next = String(value);

    if (localStorage.getItem(key) !== next) {
      localStorage.setItem(key, next);
    }
  } catch {}
}

function jnSetTextIfChanged(element, value) {
  if (!element) return;

  const next = String(value);

  if (element.textContent !== next) {
    element.textContent = next;
  }
}

function jnSetDataIfChanged(element, key, value) {
  if (!element) return;

  const next = String(value);

  if (element.dataset[key] !== next) {
    element.dataset[key] = next;
  }
}

function applyTheme() {
  const resolved = state.themeMode === 'auto' ? (jnAstronomicalTheme ?? themeForTime(state.simulatedMinutes)) : state.themeMode === 'dark' ? 'night' : 'daylight';
  jnSetDataIfChanged(root, 'theme', resolved);
  jnSetDataIfChanged(root, 'motion', state.motion);
  jnSetTextIfChanged($('#theme-description'), themeDescription(resolved));
  $('#theme-pip').style.background = resolved === 'night' ? 'var(--blue)' : resolved === 'twilight' ? 'var(--champagne-soft)' : 'var(--champagne)';
  syncGlobalSwitches();
  $$('button[data-motion]').forEach((button) => button.classList.toggle('is-active', button.dataset.motion === state.motion));
  jnStoreIfChanged('joyfulnest-theme-mode', state.themeMode);
  jnStoreIfChanged('joyfulnest-motion', state.motion);
}

function renderWeek() {
  JNCalendarRuntime.renderWeek();
}

function renderAgenda() {
  JNCalendarRuntime.renderAgenda();
}

function renderMemoryIndicators() {
  $('#memory-indicators').innerHTML = data.memories.map((_, index) => `<button class="memory-indicator ${index === state.memoryIndex ? 'is-active' : ''}" type="button" aria-label="Show memory ${index + 1}" data-memory-index="${index}"></button>`).join('');
}


// JN-STEP-04-SMART-MEMORY

const jnMemoryPhotos = [
  ['picnic', 'A little time', 'together'],
  ['garden', 'Quiet moments', 'in the garden'],
  ['grandmother', 'A memory', 'to keep close'],
  ['supper', 'Around the', 'family table'],
  ['gathering', 'Together', 'again'],
  ['grandfather', 'The moments', 'we remember']
];

const jnMemoryFrame = document.querySelector('#memory');
const jnOriginalImage = document.querySelector('#memory-image');

const jnMemoryLayers = [0, 1].map(() => {
  const el = document.createElement('div');
  el.className = 'jn-memory-layer';
  el.setAttribute('aria-hidden', 'true');
  jnOriginalImage.after(el);
  return el;
});

let jnActiveLayer = 0;
let jnDisplayedIndex = -1;
let jnMemoryRequest = 0;
let jnCleanupTimer;


// JN-STEP-04-09-MOTION-LIFECYCLE

let jnMotionVisible = false;

const jnMotionPreference = window.matchMedia(
  '(prefers-reduced-motion: reduce)'
);

function jnSyncMemoryMotion() {
  const frame = document.getElementById('memory');
  if (!frame) return;

  const enabled =
    state.motion === 'cinematic' &&
    !jnMotionPreference.matches;

  const visible =
    jnMotionVisible && !document.hidden;

  frame.dataset.motionPaused =
    visible ? 'false' : 'true';

  const layers = frame.querySelectorAll(
    '.jn-memory-lens, .jn-memory-drift'
  );

  layers.forEach(layer => {
    layer.getAnimations().forEach(animation => {
      if (!enabled) {
        animation.cancel();
      } else if (!visible) {
        animation.pause();
      } else if (animation.playState === 'paused') {
        animation.play();
      }
    });
  });
}

function jnInitMemoryMotion() {
  const frame = document.getElementById('memory');

  if (!frame || frame.dataset.motionReady === 'true') {
    return;
  }

  frame.dataset.motionReady = 'true';

  const observer = new IntersectionObserver(entries => {
    const entry = entries[0];

    jnMotionVisible =
      entry.isIntersecting &&
      entry.intersectionRatio >= 0.25;

    jnSyncMemoryMotion();

  }, { threshold: [0, 0.25] });

  observer.observe(frame);

  document.addEventListener(
    'visibilitychange',
    jnSyncMemoryMotion
  );

  jnMotionPreference.addEventListener(
    'change',
    jnSyncMemoryMotion
  );

  const modeObserver = new MutationObserver(
    jnSyncMemoryMotion
  );

  modeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-motion']
  });

  window.addEventListener('pageshow', jnSyncMemoryMotion);

  jnSyncMemoryMotion();
}

// END JN-STEP-04-09-MOTION-LIFECYCLE

async function renderMemory(animate = false) {
  const index = state.memoryIndex;
  const request = ++jnMemoryRequest;
  const photo = jnMemoryPhotos[index];

  if (!photo || index === jnDisplayedIndex) return;

  const url =
    `/assets/images/memories/memory-${photo[0]}.jpg`;

  const image = new Image();
  image.src = url;

  try {
    await image.decode();
  } catch {
    if (request === jnMemoryRequest &&
        jnDisplayedIndex >= 0) {
      state.memoryIndex = jnDisplayedIndex;
      renderMemoryIndicators();
    }
    console.error('Memory photo unavailable:', url);
    return;
  }

  if (request !== jnMemoryRequest) return;

  clearTimeout(jnCleanupTimer);

  const first = jnDisplayedIndex === -1;
  const next = first ? jnActiveLayer : 1 - jnActiveLayer;

  const incoming = jnMemoryLayers[next];
  const outgoing = jnMemoryLayers[jnActiveLayer];

  incoming.style.transition = 'none';
  incoming.style.opacity = first ? '1' : '0';
  incoming.style.zIndex = '0';
  incoming.style.backgroundImage = `url("${url}")`;

  if (!first) {
    outgoing.style.transition = 'none';
    outgoing.style.opacity = '1';
    outgoing.style.zIndex = '-1';
  }

  incoming.getBoundingClientRect();
  incoming.style.transition = '';
  incoming.style.opacity = '1';

  if (!first) {
    jnCleanupTimer = setTimeout(() => {
      outgoing.style.transition = 'none';
      outgoing.style.opacity = '0';
    }, 1250);
  }

  jnActiveLayer = next;
  jnDisplayedIndex = index;

  document.querySelector('#memory-reason')
    .textContent = 'FAMILY MEMORY';

  const title = document.querySelector('#memory-title');
  const emphasis = document.createElement('em');
  emphasis.textContent = photo[2];

  
  
  // JN-STEP-04-08-12-LENS-FOCUS

  title.getAnimations({ subtree: true }).forEach(a => a.cancel());

  title.style.removeProperty('animation');
  title.style.removeProperty('transition');
  title.style.removeProperty('filter');
  title.style.removeProperty('visibility');

  title.classList.remove('jn-soft-focus');

  const lens = document.createElement('span');
  lens.className = 'jn-memory-lens';

  lens.append(
    document.createTextNode(photo[1]),
    document.createElement('br'),
    emphasis
  );

  
  const drift = document.createElement('span');
  drift.className = 'jn-memory-drift';
  drift.style.display = 'inline-block';
  drift.style.transformOrigin = 'left center';
  drift.append(lens);

  title.replaceChildren(drift);
  queueMicrotask(jnSyncMemoryMotion);


  if (
    state.motion === 'cinematic' &&
    !document.hidden &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {

    // JN-STEP-04-08-13-TYPOGRAPHY-DRIFT

    lens.style.transformOrigin = 'left center';

    // Fast cinematic lens focus
    lens.animate(
      [
        { filter: 'blur(12px)', opacity: 0.7 },
        { filter: 'blur(5px)', opacity: 0.9 },
        { filter: 'blur(0px)', opacity: 1 }
      ],
      {
        duration: 2200,
        easing: 'cubic-bezier(.2,.65,.3,1)',
        fill: 'none'
      }
    );

    // Gentle typography pan and zoom
    drift.animate(
      [
        { transform: 'translateX(0px) scale(1)' },
        { transform: 'translate(16px, -6px) scale(1.08)' }
      ],
      {
        duration: 10000,
        easing: 'linear',
        fill: 'forwards'
      }
    );

  }

  document.querySelector('#memory-date')
    .textContent = 'Preview photo';

  document.querySelector('#memory-location')
    .textContent = 'Family album';

  document.querySelector('.memory-credit span:last-child')
    .textContent = 'Sample memory';

  renderMemoryIndicators();
}

function jnRestoreMemoryChevrons() {
  ['prev', 'next'].forEach(direction => {
    const el = jnMemoryFrame.querySelector(
      '[data-action="memory-' +
      direction + '"] [data-icon]'
    );

    if (!el) return;

    const path = direction === 'prev'
      ? 'M15 5L8 12L15 19'
      : 'M9 5L16 12L9 19';

    el.innerHTML = `
      <svg viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true">
        <path d="${path}"/>
      </svg>
    `;
  });
}

// END JN-STEP-04-SMART-MEMORY


// JN-STEP-05-01-CELESTIAL

function jnLunarPhase(date = new Date()) {
  // Mean synodic-month approximation.
  // Reference new moon: 2000-01-06 18:14 UTC.
  const epoch = Date.UTC(2000, 0, 6, 18, 14);
  const cycle = 29.530588853;
  const days = (date.getTime() - epoch) / 86400000;
  const age = ((days % cycle) + cycle) % cycle;
  const phase = age / cycle;
  const angle = phase * 2 * Math.PI;

  return {
    phase,
    illuminated: (1 - Math.cos(angle)) / 2,
    waxing: phase < 0.5,
    name: [
      'New Moon', 'Waxing Crescent',
      'First Quarter', 'Waxing Gibbous',
      'Full Moon', 'Waning Gibbous',
      'Last Quarter', 'Waning Crescent'
    ][Math.round(phase * 8) % 8]
  };
}

function jnMoonPath(phase, radius = 14) {
  const cosine = Math.cos(phase * Math.PI * 2);
  const waxing = phase < 0.5;
  const outer = waxing ? 1 : 0;
  const inner = cosine > 0 ? outer ^ 1 : outer;
  const rx = Math.abs(radius * cosine);

  return [
    `M 0 ${-radius}`,
    `A ${radius} ${radius} 0 0 ${outer} 0 ${radius}`,
    rx < 0.001
      ? `L 0 ${-radius}`
      : `A ${rx} ${radius} 0 0 ${inner} 0 ${-radius}`,
    'Z'
  ].join(' ');
}

function jnInitCelestialArtwork() {
  const ns = 'http://www.w3.org/2000/svg';
  const ticks = $('#jn-arc-ticks');
  const rays = $('#jn-solar-rays');

  if (ticks.childElementCount) return;

  function line(parent, x1, y1, x2, y2) {
    const el = document.createElementNS(ns, 'line');
    for (const [key, value] of Object.entries({
      x1, y1, x2, y2
    })) {
      el.setAttribute(key, value);
    }
    parent.append(el);
  }

  for (let i = 0; i <= 12; i++) {
    const a = i * Math.PI / 12;

    line(ticks,
      160 - 116 * Math.cos(a),
      151 - 116 * Math.sin(a),
      160 - 110 * Math.cos(a),
      151 - 110 * Math.sin(a)
    );
  }

  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;

    line(rays,
      17 * Math.cos(a), 17 * Math.sin(a),
      23 * Math.cos(a), 23 * Math.sin(a)
    );
  }
}


// JN-STEP-05-03-LIVE-ASTRONOMY

let jnLiveTime = true;
let jnClockTimer = null;

function jnClockDate() {
  const date = new Date();

  if (!jnLiveTime) {
    date.setHours(
      Math.floor(state.simulatedMinutes / 60),
      state.simulatedMinutes % 60,
      0, 0
    );
  }

  return date;
}

function updateCelestial() {
  const date = jnClockDate();

  if (jnLiveTime) {
    state.simulatedMinutes =
      date.getHours() * 60 + date.getMinutes();
  }

  const astro = JNAstronomy.calculate(date);

  jnAstronomicalTheme =
    jnResolveAstronomicalTheme(astro);

  jnRenderCelestialBase();
  const sky = $('#jn-sky');

  const sunrise = astro.times.sunrise.getTime();
  const sunset = astro.times.sunset.getTime();
  const now = date.getTime();

  const validDay =
    Number.isFinite(sunrise) &&
    Number.isFinite(sunset) &&
    sunset > sunrise;

  const day = validDay
    ? now >= sunrise && now <= sunset
    : astro.sunAltitude >= -0.833;

  const clamp = v => Math.max(0, Math.min(1, v));

  function position(element, progress, radius = 116) {
    const angle = Math.PI * clamp(progress);
    const x = 160 - radius * Math.cos(angle);
    const y = 151 - radius * Math.sin(angle);

    element.setAttribute(
      'transform',
      `translate(${x} ${y})`
    );
  }

  const sun = $('#jn-solar-position');
  const moon = $('#jn-lunar-position');

  sun.style.display =
    day && astro.location.supported ? '' : 'none';

  if (day && validDay) {
    position(sun, (now - sunrise) / (sunset - sunrise));
  }

  const moonVisible =
    astro.location.supported && astro.moonAltitude > 0;

  moon.style.display = moonVisible ? '' : 'none';

  if (moonVisible) {
    // JN-STEP-05-03-02-LUNAR-CONTINUITY

    const lat = astro.location.lat;
    const lng = astro.location.lng;
    const events = [];

    for (let offset = -2; offset <= 2; offset++) {
      const d = new Date(date);
      d.setDate(d.getDate() + offset);

      const times = JNAstronomy.getCachedMoonTimes(d, lat, lng);

      for (const type of ['rise', 'set']) {
        const value = times[type];

        if (value instanceof Date &&
            Number.isFinite(value.getTime())) {
          events.push({
            type,
            time: value.getTime()
          });
        }
      }
    }

    events.sort((a, b) => a.time - b.time);

    const rise = events.filter(
      e => e.type === 'rise' && e.time <= now
    ).pop();

    const set = events.find(
      e => e.type === 'set' && e.time > now
    );

    if (rise && set && set.time > rise.time) {
      const progress =
        (now - rise.time) / (set.time - rise.time);

      position(moon, progress, 116);
    } else {
      // Continuous fallback for unusual lunar cycles.
      const az = astro.moon.azimuth;
      const progress =
        (1 + Math.sin(az)) / 2;

      position(moon, progress, 116);
    }
  }

  $('#jn-lunar-phase').setAttribute(
    'd',
    jnMoonPath(astro.illumination.phase)
  );

  $('#jn-lunar-phase').style.opacity =
    astro.illumination.fraction < 0.0001 ? '0' : '1';

  // Continuous sky palette based on solar altitude.

  const palettes = [
    [-18, ['#142135','#293e56','#52667c',
           '#354c60','#233747','#f0e9da','#9caec1']],
    [-6,  ['#34486d','#9a90ae','#69758a',
           '#495c70','#344957','#f0e9da','#a4afc1']],
    [0,   ['#9c9db9','#f0b58a','#b2a59c',
           '#8d9388','#647c73','#40394c','#82738b']],
    [6,   ['#a8c5d7','#f6dfb4','#b9c5ad',
           '#91a58a','#6e8b73','#48564e','#9f987f']],
    [25,  ['#9ec6dc','#e8eef0','#a4bba8',
           '#789b83','#527961','#344b50','#718e9c']]
  ];

  function mix(a, b, t) {
    const rgb = [1, 3, 5].map(i =>
      Math.round(
        parseInt(a.slice(i, i + 2), 16) * (1 - t) +
        parseInt(b.slice(i, i + 2), 16) * t
      )
    );

    return `rgb(${rgb.join(',')})`;
  }

  const altitude = astro.sunAltitude;

  let low = palettes[0];
  let high = palettes[0];

  for (let i = 1; i < palettes.length; i++) {
    high = palettes[i];

    if (altitude <= high[0]) break;

    low = high;
  }

  const t = high[0] === low[0]
    ? 0
    : clamp(
        (altitude - low[0]) /
        (high[0] - low[0])
      );

  const colors = low[1].map(
    (color, i) => mix(color, high[1][i], t)
  );

  const targets = [
    ['.jn-sky-top', 'stop-color', 0],
    ['.jn-sky-bottom', 'stop-color', 1],
    ['.jn-mountain-far', 'fill', 2],
    ['.jn-mountain-middle', 'fill', 3],
    ['.jn-mountain-near', 'fill', 4],
    ['#jn-landscape-clock', 'fill', 5],
    ['#jn-landscape-period', 'fill', 5],
    ['.jn-celestial-arc', 'stroke', 6],
    ['#jn-arc-ticks', 'stroke', 6]
  ];

  targets.forEach(([selector, property, index]) => {
    sky.querySelector(selector)?.style.setProperty(
      property, colors[index], 'important'
    );
  });

  sky.querySelector('.jn-stars')?.style.setProperty(
    'opacity',
    String(clamp((-altitude - 4) / 14) * 0.8),
    'important'
  );

  const label = altitude < -6
    ? 'Slate Night'
    : altitude < 0
      ? 'Blue Hour'
      : altitude < 6
        ? 'Golden Hour'
        : now < astro.times.solarNoon.getTime()
          ? 'Fresh Morning'
          : 'Warm Daylight';

  $('#jn-landscape-phase').textContent =
    label.toUpperCase();

  $('#celestial-label').textContent = label;

  $('#celestial-location').textContent =
    astro.location.supported
      ? astro.location.label + ' · Local time'
      : 'Local time · Sky location unavailable';

  if (!astro.location.supported) {
    jnRenderCelestialBase();
    sun.style.display = 'none';
    moon.style.display = 'none';
    $('#celestial-location').textContent =
      'Local time · Sky location unavailable';
  }

  const details = $('#jn-astronomy-details');

  if (details) {
    details.textContent =
      '↑ ' + JNAstronomy.time(astro.times.sunrise) +
      '   ↓ ' + JNAstronomy.time(astro.times.sunset) +
      '   ·   Moon ' +
      Math.round(astro.illumination.fraction * 100) +
      '%';
  }

  const live = $('#jn-live-time');

  if (live) {
    live.textContent = jnLiveTime
      ? 'Live time'
      : 'Return to live';

    live.dataset.live = String(jnLiveTime);
  }
}

// JN-STEP-05-05-06-CLOCK-LIFECYCLE

function jnStopClock() {
  if (jnClockTimer !== null) {
    clearTimeout(jnClockTimer);
    jnClockTimer = null;
  }
}

function jnScheduleClock() {
  jnStopClock();

  if (document.hidden || !jnLiveTime) return;

  jnClockTimer = setTimeout(() => {
    jnClockTimer = null;

    if (document.hidden || !jnLiveTime) return;

    updateCelestial();
    jnScheduleClock();
  }, 60000 - Date.now() % 60000 + 50);
}

function jnInitLiveAstronomy() {
  const simulator = $('#time-simulator');
  const sky = $('#jn-sky');

  if (!simulator || !sky || $('#jn-live-time')) return;

  const controls = document.createElement('div');
  controls.className = 'jn-astronomy-controls';

  const live = document.createElement('button');
  live.id = 'jn-live-time';
  live.type = 'button';
  live.textContent = 'Live time';


  controls.append(live);
  simulator.parentElement.append(controls);

  simulator.addEventListener('input', () => {
    jnLiveTime = false;
    state.simulatedMinutes = Number(simulator.value);
    jnStopClock();
  }, true);

  live.addEventListener('click', () => {
    jnLiveTime = true;
    updateCelestial();
    jnScheduleClock();
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && jnLiveTime) {
      updateCelestial();
    }

    jnScheduleClock();
  });

  window.addEventListener('pagehide', () => {
    jnStopClock();
  });

  window.addEventListener('pageshow', () => {
    if (jnLiveTime) updateCelestial();
    jnScheduleClock();
  });

  updateCelestial();
  jnScheduleClock();
}

// END JN-STEP-05-03-LIVE-ASTRONOMY

function jnRenderCelestialBase() {
  jnInitCelestialArtwork();

  const minutes = state.simulatedMinutes;
  const phase = themeForTime(minutes);
  const isNight = phase === 'night';

  const progress = isNight
    ? ((minutes - 1140 + 1440) % 1440) / 600
    : (minutes - 300) / 840;

  const angle = Math.PI * progress;
  const x = 160 - 116 * Math.cos(angle);
  const y = 151 - 116 * Math.sin(angle);

  const sky = $('#jn-sky');
  sky.dataset.phase = phase;

  // JN-STEP-05-01-04-SKY-COLORS

  const palettes = {
    morning: {
      top: '#e6e8d8',
      bottom: '#f6dfb4',
      far: '#b9c5ad',
      middle: '#91a58a',
      near: '#6e8b73',
      ink: '#48564e',
      arc: '#9f987f'
    },
    daylight: {
      top: '#9ec6dc',
      bottom: '#e8eef0',
      far: '#a4bba8',
      middle: '#789b83',
      near: '#527961',
      ink: '#344b50',
      arc: '#718e9c'
    },
    twilight: {
      top: '#9290b1',
      bottom: '#f6c19a',
      far: '#a498aa',
      middle: '#817b91',
      near: '#5d627b',
      ink: '#40394c',
      arc: '#82738b'
    },
    night: {
      top: '#172337',
      bottom: '#394d65',
      far: '#52667c',
      middle: '#354c60',
      near: '#233747',
      ink: '#f0e9da',
      arc: '#9caec1'
    }
  };

  const palette = palettes[phase];

  const paint = (selector, property, value) => {
    const element = sky.querySelector(selector);
    if (element) {
      element.style.setProperty(
        property, value, 'important'
      );
    }
  };

  paint('.jn-sky-top', 'stop-color', palette.top);
  paint('.jn-sky-bottom', 'stop-color', palette.bottom);

  paint('.jn-mountain-far', 'fill', palette.far);
  paint('.jn-mountain-middle', 'fill', palette.middle);
  paint('.jn-mountain-near', 'fill', palette.near);

  paint('#jn-landscape-clock', 'fill', palette.ink);
  paint('#jn-landscape-period', 'fill', palette.ink);

  paint('.jn-celestial-arc', 'stroke', palette.arc);
  paint('#jn-arc-ticks', 'stroke', palette.arc);

  paint('.jn-stars', 'opacity',
    phase === 'night' ? '0.8' : '0'
  );

  // END JN-STEP-05-01-04-SKY-COLORS


  const sun = $('#jn-solar-position');
  const moon = $('#jn-lunar-position');

  sun.style.display = isNight ? 'none' : '';
  moon.style.display = isNight ? '' : 'none';

  const position = `translate(${x} ${y})`;
  sun.setAttribute('transform', position);
  moon.setAttribute('transform', position);

  const lunar = jnLunarPhase();

  $('#jn-lunar-phase').setAttribute(
    'd', jnMoonPath(lunar.phase)
  );

  $('#jn-lunar-phase').style.opacity =
    lunar.illuminated < 0.0001 ? '0' : '1';

  const labels = {
    morning: 'Fresh Morning',
    daylight: 'Warm Daylight',
    twilight: 'Gentle Twilight',
    night: 'Slate Night'
  };

  const time = formatTime(minutes);

  $('#jn-landscape-clock').textContent =
    String(Math.floor(minutes / 60) % 12 || 12)
      .padStart(2, '0') + ':' +
    String(minutes % 60).padStart(2, '0');

  $('#jn-landscape-period').textContent =
    minutes >= 720 ? 'PM' : 'AM';

  $('#jn-landscape-phase').textContent =
    labels[phase].toUpperCase();

  $('#celestial-time').textContent = time;
  $('#simulator-value').textContent = time;
  $('#time-simulator').value = minutes;
  $('#celestial-label').textContent = labels[phase];

  $('#celestial-location').textContent = isNight
    ? lunar.name + ' · ' +
      Math.round(lunar.illuminated * 100) + '% lit'
    : 'Yangon · preview time';

  const percentage = Math.round(minutes / 1439 * 100);

  $('#time-simulator').style.background =
    `linear-gradient(90deg, var(--champagne) 0 ${percentage}%, var(--line) ${percentage}% 100%)`;

  // JN-STEP-05-05-04-CLOCK-STORAGE
  if (!jnLiveTime) {
    jnStoreIfChanged('joyfulnest-time', String(minutes));
  }

  if (state.themeMode === 'auto') applyTheme();

  renderLivingGreeting();
}

// END JN-STEP-05-01-CELESTIAL

function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('is-visible');
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.remove('is-visible'), 2800);
}

function closePopovers(except = '') {
  $$('.popover').forEach((popover) => { if (popover.id !== except) popover.hidden = true; });
  $$('[data-popover]').forEach((button) => { button.setAttribute('aria-expanded', button.dataset.popover === except ? 'true' : 'false'); });
}

function openPopover(id) {
  const target = $(`#${id}`);
  if (!target) return;
  const willOpen = target.hidden;
  closePopovers(willOpen ? id : '');
  target.hidden = !willOpen;
  $$(`[data-popover='${id}']`).forEach((button) => button.setAttribute('aria-expanded', String(willOpen)));
}

function setMemory(index) {
  state.memoryIndex = (index + data.memories.length) % data.memories.length;
  renderMemory(true);
}

function togglePlanForm() {
  const row = $('#add-plan-row');
  if ($('.plan-form', row)) { $('.plan-form input', row).focus(); return; }
  row.innerHTML = `<form class="plan-form"><input type="text" placeholder="What should we remember?" aria-label="New family plan" autofocus /><button type="submit">Save</button></form>`;
  $('.plan-form', row).addEventListener('submit', (event) => {
    event.preventDefault();
    const input = $('input', event.currentTarget);
    const value = input.value.trim();
    if (!value) return;
    JNCalendarRuntime.addPlan(value);
    renderAgenda();
    row.innerHTML = `<button class="secondary-button" type="button" data-action="toggle-plan">+ Add a plan</button><span>Shared with the family</span>`;
    showToast(state.language === 'my' ? 'အစီအစဉ် သိမ်းပြီးပါပြီ။' : 'Your plan has been added.');
  });
}

// JN-R04-GREETING
function renderLivingGreeting() {
  return globalThis.JNGreetingEngine.render({
    role: 'adult',
    language: state.language,
    minutes: state.simulatedMinutes
  });
}

function updateLanguage(language) {
  state.language = language;
  localStorage.setItem('joyfulnest-language', language);
  syncGlobalSwitches();
  if (language === 'my') {
    JNCalendarRuntime.setLanguage('my');
    globalThis.JNUpcomingEngine?.render();
    $('#feed-title').innerHTML = 'အိမ်က <em>မှတ်စုလေး</em>';
  } else {
    JNCalendarRuntime.setLanguage('en');
    globalThis.JNUpcomingEngine?.render();
    $('#feed-title').innerHTML = 'A note from <em>home</em>';
  }
  renderLivingGreeting();
}


// JN-STEP-02-R01-SLIDING-SWITCH

function syncGlobalSwitches() {
  const language = document.querySelector('#jn-language-toggle');
  const theme = document.querySelector('#jn-theme-toggle');

  if (language) {
    const my = state.language === 'my';
    language.dataset.current = my ? 'my' : 'en';
    language.setAttribute('aria-checked', String(my));
    language.title = my ? 'Switch to English' : 'Switch to Myanmar';
  }

  if (theme) {
    const modes = ['light', 'auto', 'dark'];
    const labels = ['Light', 'Auto', 'Dark'];
    const index = Math.max(0, modes.indexOf(state.themeMode));
    const next = (index + 1) % modes.length;

    theme.dataset.current = modes[index];
    const label = `Theme: ${labels[index]}. Switch to ${labels[next]}`;
    theme.setAttribute('aria-label', label);
    theme.title = label;
  }
}

function bindGlobalSwitches() {
  const language = document.querySelector('#jn-language-toggle');
  const theme = document.querySelector('#jn-theme-toggle');

  language.addEventListener('click', () => {
    updateLanguage(state.language === 'my' ? 'en' : 'my');
  });

  theme.addEventListener('click', () => {
    const modes = ['light', 'auto', 'dark'];
    const index = modes.indexOf(state.themeMode);
    state.themeMode = modes[(index + 1) % modes.length];
    applyTheme();
  });

  syncGlobalSwitches();
}

// END JN-STEP-02-R01-SLIDING-SWITCH


// JN-STEP-02-R03-HOME-DEFAULT

function jnScrollHome(animate = false) {
  const reduced = window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  ).matches;

  window.scrollTo({
    top: 0,
    left: 0,
    behavior: animate && !reduced ? 'smooth' : 'instant'
  });
}

if ('scrollRestoration' in history) {
  history.scrollRestoration = 'manual';
}

window.addEventListener('pageshow', () => {
  if (!location.hash || location.hash === '#top') {
    requestAnimationFrame(() => jnScrollHome(false));
  }
});

// END JN-STEP-02-R03-HOME-DEFAULT

function bindEvents() {

  // JN-STEP-02-R03-LOGO-NAVIGATION
  document.querySelector('#site-header .brand')
    ?.addEventListener('click', event => {
      event.preventDefault();

      if (location.hash === '#top') {
        history.replaceState(
          history.state,
          '',
          location.pathname + location.search
        );
      }

      jnScrollHome(true);

      $$('.nav-link').forEach(link => {
        link.classList.toggle(
          'is-active',
          link.dataset.target === 'top'
        );
      });
    });
  // END JN-STEP-02-R03-LOGO-NAVIGATION

  bindGlobalSwitches();
  document.addEventListener('click', (event) => {
    const actionElement = event.target.closest('[data-action]');
    if (actionElement) {
      const action = actionElement.dataset.action;
      if (action === 'toggle-popover') openPopover(actionElement.dataset.popover);
      if (action === 'toast') showToast(actionElement.dataset.message || 'This action is part of the prototype.');
      if (action === 'memory-next') setMemory(state.memoryIndex + 1);
      if (action === 'memory-prev') setMemory(state.memoryIndex - 1);
      if (action === 'toggle-plan') togglePlanForm();
      if (action === 'today') JNCalendarRuntime.goToday();
      if (action === 'month-prev') JNCalendarRuntime.moveWeek(-1);
      if (action === 'month-next') JNCalendarRuntime.moveWeek(1);
      if (action === 'room-open') showToast(`${actionElement.dataset.room} is ready to open.`);
      if (action === 'scroll-to') { const target = document.getElementById(actionElement.dataset.target); if (actionElement.dataset.target === 'top') {
          jnScrollHome(true);
        } else {
          target?.scrollIntoView({
            behavior: 'smooth',
            block: 'start'
          });
        } $$('.nav-link').forEach((link) => link.classList.toggle('is-active', link === actionElement)); }
      if (action === 'add-photo') showToast('Photo picker is mocked — the note remains local.');
      if (action === 'react') { state.reacted = !state.reacted; $('#reaction-label').textContent = state.reacted ? 'Warmly sent' : 'Warm'; $('#reaction-count').textContent = state.reacted ? '4' : '3'; actionElement.querySelector('span').textContent = state.reacted ? '♥' : '♡'; }
      if (action === 'comment') { $('#comment-row').hidden = !$('#comment-row').hidden; if (!$('#comment-row').hidden) $('#comment-row input').focus(); }
    }
    const dateButton = event.target.closest('[data-date-index]');
    if (dateButton) JNCalendarRuntime.selectIndex(Number(dateButton.dataset.dateIndex));
    const memoryButton = event.target.closest('[data-memory-index]');
    if (memoryButton) setMemory(Number(memoryButton.dataset.memoryIndex));
    if (!event.target.closest('.site-header')) closePopovers();
  });


  $$('button[data-motion]').forEach((button) => button.addEventListener('click', () => { state.motion = button.dataset.motion; applyTheme(); showToast(`${button.textContent} motion profile saved on this device.`); }));

  $('#time-simulator').addEventListener('input', (event) => { state.simulatedMinutes = Number(event.target.value); updateCelestial(); });
  $('#composer-form').addEventListener('submit', (event) => { event.preventDefault(); const input = $('#composer-input'); const value = input.value.trim(); if (!value) { showToast('Write a little note first.'); return; } showToast('Your note is resting in the Living Room.'); input.value = ''; });
}


// JN-STEP-04-08-MEMORY-LIFECYCLE

function startMemoryRotation() {
  const frame = document.getElementById('memory');

  if (!frame || frame.dataset.rotationReady === 'true') {
    return;
  }

  frame.dataset.rotationReady = 'true';

  const reduced = window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  );

  let timer = null;
  let visible = false;

  const stop = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const eligible = () =>
    visible &&
    !document.hidden &&
    !reduced.matches;

  const schedule = () => {
    stop();

    if (!eligible()) return;

    const delay =
      state.motion === 'cinematic' ? 10000 : 8000;

    timer = setTimeout(() => {
      timer = null;

      if (!eligible()) return;

      setMemory(state.memoryIndex + 1);
      schedule();
    }, delay);
  };

  const observer = new IntersectionObserver(
    entries => {
      const entry = entries[0];

      visible =
        entry.isIntersecting &&
        entry.intersectionRatio >= 0.25;

      schedule();
    },
    { threshold: [0, 0.25] }
  );

  observer.observe(frame);

  document.addEventListener(
    'visibilitychange',
    schedule
  );

  reduced.addEventListener('change', schedule);

  const motionObserver = new MutationObserver(schedule);

  motionObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-motion']
  });

  frame.addEventListener('click', event => {
    if (event.target.closest(
      '[data-memory-index], ' +
      '[data-action="memory-prev"], ' +
      '[data-action="memory-next"]'
    )) {
      schedule();
    }
  });

  window.addEventListener('pagehide', stop);
  window.addEventListener('pageshow', schedule);
}

// END JN-STEP-04-08-MEMORY-LIFECYCLE


hydrateIcons();
jnRestoreMemoryChevrons();
renderWeek();
renderAgenda();
renderMemory();
applyTheme();
updateCelestial();
updateLanguage(state.language);
bindEvents();
jnInitMemoryMotion();
startMemoryRotation();
jnInitLiveAstronomy();

// JN-STEP-05-03-04-LOCATION-REFRESH
window.addEventListener(
  'jn-location-updated',
  () => updateCelestial()
);


// JN-STEP-05-05-02-LUNAR-CACHE
