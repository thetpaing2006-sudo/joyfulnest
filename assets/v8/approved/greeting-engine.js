
// JN-R04-GREETING
(() => {
  'use strict';

  function select({
    role = 'guest',
    language = 'en',
    minutes,
    date = new Date()
  } = {}) {
    const group =
      role === 'child' ? 'child' :
      ['owner', 'admin', 'adult'].includes(role)
        ? 'adult' : 'guest';

    const time = Number.isFinite(minutes)
      ? ((minutes % 1440) + 1440) % 1440
      : date.getHours() * 60 + date.getMinutes();

    const period =
      time >= 300 && time < 660 ? 'morning' :
      time >= 660 && time < 960 ? 'daylight' :
      time >= 960 && time < 1140 ? 'twilight' :
      'night';

    const day = Math.floor(Date.UTC(
      date.getFullYear(),
      date.getMonth(),
      date.getDate()
    ) / 86400000);

    const pool = globalThis.JNGreetingLibrary[group][period];
    const index = ((day * 7) % pool.length + pool.length)
      % pool.length;

    return {
      group,
      period,
      index,
      text: pool[index][language === 'my' ? 0 : 1]
    };
  }

  function periodHeroSVG(period) {
    if (period === 'night') {
      return '<svg viewBox="0 0 48 48" fill="none" aria-hidden="true">'
        + '<circle cx="11" cy="21" r="1.1" fill="#e5c185" opacity=".45"/>'
        + '<circle cx="15" cy="30" r=".9" fill="#e5c185" opacity=".32"/>'
        + '<circle cx="40" cy="14" r="1.1" fill="#f3dcb0" opacity=".6"/>'
        + '<path d="M33.2 28.4A11.2 11.2 0 0 1 20.6 12.2a11.4 11.4 0 1 0 12.6 16.2Z" fill="#e5c185" stroke="#f6e3b8" stroke-width=".6" stroke-linejoin="round"/>'
        + '</svg>';
    }
    if (period === 'twilight') {
      return '<svg viewBox="0 0 48 48" fill="none" aria-hidden="true">'
        + '<circle cx="24" cy="26" r="8" fill="#e5c185" opacity=".88"/>'
        + '<path d="M8 31h32" stroke="#f3dcb0" stroke-width="1.4" stroke-linecap="round" opacity=".7"/>'
        + '<path d="M14 35.5h20" stroke="#e5c185" stroke-width="1.1" stroke-linecap="round" opacity=".42"/>'
        + '</svg>';
    }
    return '<svg viewBox="0 0 48 48" fill="none" aria-hidden="true">'
      + '<circle cx="24" cy="24" r="8.2" fill="#e5c185"/>'
      + '<path d="M24 8v4M24 36v4M8 24h4M36 24h4M12.7 12.7l2.8 2.8M32.5 32.5l2.8 2.8M35.3 12.7l-2.8 2.8M15.5 32.5l-2.8 2.8" stroke="#f3dcb0" stroke-width="1.6" stroke-linecap="round" opacity=".78"/>'
      + '</svg>';
  }

  function sparkleSVG() {
    return '<svg viewBox="0 0 14 14" fill="currentColor" aria-hidden="true"><path d="M7 1l1.25 4.15L12.4 7l-4.15 1.85L7 13l-1.25-4.15L1.6 7l4.15-1.85L7 1Z"/></svg>';
  }

  function render(options = {}) {
    const panel = document.querySelector('.family-intro');
    if (!panel) return;

    const my = options.language === 'my';
    const lang = my ? 'my' : 'en';
    const nowDate = options.date instanceof Date ? options.date : new Date();
    const result = select({ ...options, date: nowDate });

    const name = String(
      options.name ??
      document.querySelector('.profile-name')
        ?.textContent.trim() ??
      ''
    );

    panel.dataset.jnLang = lang;
    panel.dataset.jnPeriod = result.period;

    const eyebrow = panel.querySelector(
      '[data-copy="welcome-eyebrow"]'
    );

    if (eyebrow) {
      eyebrow.lang = lang;
      eyebrow.textContent = my
        ? 'တို့ရဲ့အိမ်လေး'
        : 'OUR LITTLE HOME';
    }

    const eyebrowRow = panel.querySelector('.eyebrow');
    if (eyebrowRow) {
      let spark = eyebrowRow.querySelector('.jn-greeting-spark');
      if (!spark) {
        spark = document.createElement('span');
        spark.className = 'jn-greeting-spark';
        spark.innerHTML = sparkleSVG();
        eyebrowRow.prepend(spark);
      }
      eyebrowRow.querySelector('.jn-greeting-meta')?.remove();
    }

    let heroIcon = panel.querySelector('.jn-greeting-hero-icon');
    if (!heroIcon) {
      heroIcon = document.createElement('span');
      heroIcon.className = 'jn-greeting-hero-icon';
      heroIcon.setAttribute('aria-hidden', 'true');
      panel.append(heroIcon);
    }
    heroIcon.innerHTML = periodHeroSVG(result.period);

    const title = panel.querySelector(
      '[data-copy="welcome-title"]'
    );

    title.lang = lang;

    const greeting = document.createElement('span');
    greeting.className = 'jn-greeting-hello';
    greeting.textContent = my
      ? 'မင်္ဂလာပါ, '
      : 'Hello, ';

    const nameLine = document.createElement('span');
    nameLine.className = 'jn-greeting-name';

    const emphasis = document.createElement('em');
    emphasis.lang = /[\u1000-\u109f]/u.test(name)
      ? 'my' : 'en';
    emphasis.textContent = name;
    nameLine.appendChild(emphasis);

    if (my && name) {
      const suffix = document.createElement('span');
      suffix.className = 'jn-greeting-suffix';
      suffix.lang = 'my';
      suffix.textContent = ' ရေ';
      nameLine.appendChild(suffix);
    }

    title.replaceChildren(greeting);
    if (name) title.appendChild(nameLine);

    const body = panel.querySelector(
      '[data-copy="welcome-body"]'
    );

    body.lang = lang;
    body.textContent = result.text;

    return result;
  }

  globalThis.JNGreetingEngine = { select, render };
})();
