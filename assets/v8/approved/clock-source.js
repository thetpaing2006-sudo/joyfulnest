/* Approved celestial rendering extracted verbatim from c26de51 app.js. */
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

// JN-UI-001B: use the same astronomical phase as the automatic theme.
function jnRenderSkyHeading(phase) {
  const title = document.getElementById('celestial-title');
  if (!title) return;
  const headings = {
    morning: ['A peaceful ', 'morning', 'သာယာသော ', 'နံနက်ခင်း'],
    daylight: ['A gentle ', 'day', 'သာယာသော ', 'နေ့ခင်း'],
    twilight: ['A golden ', 'evening', 'လှပသော ', 'ညနေခင်း'],
    night: ['A quiet ', 'night', 'အေးချမ်းသော ', 'ညချမ်း']
  };
  const words = headings[phase];
  if (!words) return;
  const my = state.language === 'my', offset = my ? 2 : 0;
  const key = phase + ':' + state.language;
  if (title.dataset.skyHeading === key) return;
  const emphasis = document.createElement('em');
  emphasis.textContent = words[offset + 1];
  title.replaceChildren(document.createTextNode(words[offset]), emphasis);
  title.lang = my ? 'my' : 'en';
  title.dataset.skyHeading = key;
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
  jnRenderSkyHeading(jnAstronomicalTheme);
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

  const isMM = document.documentElement.lang === 'my';
  const localHour = new Date(now).getHours();
  const moonName = astro.illumination?.name || '';
  const nightLabel = moonName === 'Full Moon'
    ? (isMM ? 'လပြည့်ည' : 'Full Moon')
    : moonName === 'New Moon'
      ? (isMM ? 'လကွယ်ည' : 'New Moon')
      : localHour >= 0 && localHour < 4
        ? (isMM ? 'တိတ်ဆိတ်သော ည' : 'Quiet Midnight')
        : localHour >= 4 && localHour < 6
          ? (isMM ? 'အာရုဏ်ဦး' : 'Early Dawn')
          : (isMM ? 'ကြယ်စုံသော ည' : 'Starry Night');

  const label = altitude < -6
    ? nightLabel
    : altitude < 0
      ? (isMM ? 'ညနေဆည်းဆာ' : 'Blue Hour')
      : altitude < 6
        ? (isMM ? 'ရွှေရောင်ချိန်' : 'Golden Hour')
        : now < astro.times.solarNoon.getTime()
          ? (isMM ? 'မနက်ခင်း' : 'Fresh Morning')
          : (isMM ? 'နေ့လယ်ခင်း' : 'Warm Daylight');

  $('#jn-landscape-phase').textContent =
    isMM ? label : label.toUpperCase();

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

  const isMM = document.documentElement.lang === 'my';
  const simHour = Math.floor(minutes / 60);
  const simNight = lunar.name === 'Full Moon'
    ? (isMM ? 'လပြည့်ည' : 'Full Moon')
    : lunar.name === 'New Moon'
      ? (isMM ? 'လကွယ်ည' : 'New Moon')
      : simHour >= 0 && simHour < 4
        ? (isMM ? 'တိတ်ဆိတ်သော ည' : 'Quiet Midnight')
        : simHour >= 4 && simHour < 6
          ? (isMM ? 'အာရုဏ်ဦး' : 'Early Dawn')
          : (isMM ? 'ကြယ်စုံသော ည' : 'Starry Night');
  const labels = {
    morning: isMM ? 'မနက်ခင်း' : 'Fresh Morning',
    daylight: isMM ? 'နေ့လယ်ခင်း' : 'Warm Daylight',
    twilight: isMM ? 'ညနေဆည်းဆာ' : 'Gentle Twilight',
    night: simNight
  };

  const time = formatTime(minutes);

  $('#jn-landscape-clock').textContent =
    String(Math.floor(minutes / 60) % 12 || 12)
      .padStart(2, '0') + ':' +
    String(minutes % 60).padStart(2, '0');

  $('#jn-landscape-period').textContent =
    minutes >= 720 ? 'PM' : 'AM';

  $('#jn-landscape-phase').textContent =
    isMM ? labels[phase] : labels[phase].toUpperCase();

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


// Restored archived Step-05 minute-aligned live clock lifecycle.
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

    tick();
    jnScheduleClock();
  }, 60000 - Date.now() % 60000 + 50);
}

// The prototype simulator remains hidden in production. Bind live time only.
function jnStartApprovedClock(){
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden)tick();
    jnScheduleClock();
  });
  window.addEventListener('pagehide',jnStopClock);
  window.addEventListener('pageshow',()=>{tick();jnScheduleClock()});
  window.addEventListener('jn-location-updated',()=>{tick();jnScheduleClock()});
  new MutationObserver(()=>{if(jnLiveTime)tick();}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  jnScheduleClock();
}
