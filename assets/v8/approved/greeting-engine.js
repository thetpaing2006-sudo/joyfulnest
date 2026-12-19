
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

  function render(options = {}) {
    const panel = document.querySelector('.family-intro');
    if (!panel) return;

    const my = options.language === 'my';
    const lang = my ? 'my' : 'en';
    const result = select(options);

    const name = String(
      options.name ??
      document.querySelector('.profile-name')
        ?.textContent.trim() ??
      ''
    );

    panel.dataset.jnLang = lang;

    const eyebrow = panel.querySelector(
      '[data-copy="welcome-eyebrow"]'
    );

    eyebrow.lang = lang;
    eyebrow.textContent = my
      ? 'တို့ရဲ့အိမ်လေး'
      : 'OUR LITTLE HOME';

    const title = panel.querySelector(
      '[data-copy="welcome-title"]'
    );

    title.lang = lang;

    const greeting = document.createElement('span');
    greeting.className = 'jn-greeting-hello';
    greeting.textContent = my
      ? 'မင်္ဂလာပါ...'
      : 'Hello...';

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
