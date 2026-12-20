// JN-STEP-06-02-UPCOMING-RUNTIME
(() => {
  'use strict';

  const calendar = globalThis.JNCalendarRuntime;
  const engine = globalThis.JNCalendarEngine;
  const panel = document.querySelector('.upcoming-panel');
  const list = panel?.querySelector('.upcoming-list');

  if (!panel || !list || !calendar || !engine) {
    throw new Error('Upcoming dependencies unavailable');
  }

  const reduced = matchMedia(
    '(prefers-reduced-motion: reduce)'
  );

  let frame = 0;
  let visible = true;
  let signature = '';
  let renderedDate = '';

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) {
      node.textContent = text;
      node.lang = /[\u1000-\u109f]/u.test(String(text)) ? 'my' : 'en';
    }
    return node;
  }

  function format(date, options) {
    return new Intl.DateTimeFormat(
      calendar.language() === 'my' ? 'my-MM' : 'en-US',
      options
    ).format(engine.civilDate(date));
  }

  function relativeDay(date) {
    const today = engine.today();
    const mm = calendar.language() === 'my';

    if (date === today) {
      return mm ? 'ယနေ့' : 'Today';
    }

    if (date === engine.addDays(today, 1)) {
      return mm ? 'မနက်ဖြန်' : 'Tomorrow';
    }

    return format(date, { weekday: 'long' });
  }

  function rows() {
    return [...list.querySelectorAll('.upcoming-row')];
  }

  function paint() {
    frame = 0;

    if (document.hidden || !visible) return;

    const items = rows();

    if (
      reduced.matches ||
      !list.classList.contains('jn-scroll-enabled')
    ) {
      items.forEach(row => {
        row.style.removeProperty('transform');
        row.style.removeProperty('opacity');
      });
      return;
    }

    const bounds = list.getBoundingClientRect();
    const center = bounds.top + bounds.height / 2;
    const radius = Math.max(bounds.height / 2, 1);

    // Read geometry first, then update styles.
    const effects = items.map(row => {
      const rect = row.getBoundingClientRect();

      const distance = Math.min(
        1,
        Math.abs(
          rect.top + rect.height / 2 - center
        ) / radius
      );

      return {
        row,
        scale: 1 - distance * 0.08,
        opacity: 1 - distance * 0.42
      };
    });

    effects.forEach(({row, scale, opacity}) => {
      row.style.transform = `scale(${scale})`;
      row.style.opacity = String(opacity);
    });
  }

  function schedule() {
    if (frame || document.hidden || !visible) return;
    frame = requestAnimationFrame(paint);
  }

  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }

  function measure() {
    const items = rows();
    const scroll = items.length > 3;

    list.classList.toggle('jn-scroll-enabled', scroll);

    if (!scroll) {
      [
        '--jn-event-height',
        '--jn-center-space',
        '--jn-center-top',
        '--jn-center-bottom'
      ].forEach(key => list.style.removeProperty(key));

      list.style.removeProperty('padding-bottom');
      schedule();
      return;
    }

    const gap = parseFloat(
      getComputedStyle(list).rowGap
    ) || 0;

    const height = items.slice(0, 3).reduce(
      (total, row) => total + row.offsetHeight,
      gap * 2
    );

    const top = Math.max(
      0, (height - items[0].offsetHeight) / 2
    );

    const bottom = Math.max(
      0, (height - items.at(-1).offsetHeight) / 2
    );

    list.style.setProperty(
      '--jn-event-height', `${height}px`
    );

    list.style.setProperty(
      '--jn-center-space', `${top}px`
    );

    list.style.setProperty(
      '--jn-center-top', `${top}px`
    );

    list.style.setProperty(
      '--jn-center-bottom', `${bottom}px`
    );

    schedule();
  }

  function openCalendar(date) {
    if (date) {calendar.selectDate(date);document.dispatchEvent(new Event('jn-approved-visible-week'));}

    document.querySelector('#agenda')?.scrollIntoView({
      behavior: reduced.matches ? 'instant' : 'smooth',
      block: 'start'
    });
  }

  function render() {
    const today = engine.today();
    const mm = calendar.language() === 'my';
    const events = calendar.store.upcoming(today, 7);

    const nextSignature = JSON.stringify([
      today, calendar.language(), events, calendar.upcomingReady(), calendar.status()
    ]);

    if (signature === nextSignature) return;

    signature = nextSignature;
    renderedDate = today;

    const previousScroll = list.scrollTop;
    const focusedId = document.activeElement
      ?.closest('.upcoming-row')?.dataset.eventId;

    panel.lang = mm ? 'my' : 'en';

    panel.querySelector('.eyebrow').textContent =
      mm ? 'မကြာမီ' : 'COMING UP';

    const heading = panel.querySelector('#upcoming-title');

    if (mm) {
      heading.textContent = 'ရှေ့လာမယ့် အစီအစဉ်များ';
    } else {
      heading.replaceChildren(
        document.createTextNode('Small things '),
        element('em', '', 'ahead')
      );
    }

    panel.querySelector('.jn-upcoming-summary')
      .textContent = mm ? 'လာမည့် ၇ ရက်' : 'Next 7 days';

    panel.querySelector('.jn-calendar-link span')
      .textContent = mm
        ? 'မိသားစုပြက္ခဒိန်'
        : 'View family calendar';

    list.replaceChildren(...events.map(event => {
      const row = element('div', 'upcoming-row');

      row.dataset.eventId = event.id;
      row.dataset.eventDate = event.date;
      row.tabIndex = 0;
      row.setAttribute('role', 'button');

      row.setAttribute(
        'aria-label',
        `${calendar.eventTitle(event)}, ` +
        `${relativeDay(event.date)}, ` +
        calendar.eventTime(event)
      );

      const time = element('time');
      time.dateTime = event.date;

      time.append(
        element('b', '', format(event.date, {
          day: 'numeric'
        })),
        element('span', '', format(event.date, {
          month: 'short'
        }).toUpperCase())
      );

      const copy = element('p');

      copy.append(
        element('strong', '', calendar.eventTitle(event)),
        element('small', '', [
          relativeDay(event.date),
          calendar.eventTime(event),
          calendar.eventLocation(event)
        ].filter(Boolean).join(' · '))
      );

      row.append(
        time,
        element('span', `upcoming-line line-${event.tone}`),
        copy
      );

      return row;
    }));

    if (!events.length) {
      list.append(element('p', 'jn-upcoming-empty',
        !calendar.upcomingReady()
          ? (calendar.status()==='unavailable'
              ? (mm?'ပြက္ခဒိန် ဖတ်၍မရပါ။':'Calendar unavailable.')
              : (mm?'ပြက္ခဒိန် ဖတ်နေပါသည်…':'Loading calendar…'))
          : mm?'လောလောဆယ် အစီအစဉ်မရှိသေးပါ။':'A little room to breathe.'
      ));
    }

    measure();
    list.scrollTop = previousScroll;

    if (focusedId) {
      rows().find(
        row => row.dataset.eventId === focusedId
      )?.focus({preventScroll: true});
    }

    schedule();
  }

  const footer = panel.querySelector('.jn-calendar-link');

  footer.removeAttribute('data-action');
  footer.removeAttribute('data-message');

  footer.addEventListener('click', event => {event.stopPropagation();openCalendar();});

  list.addEventListener('click', event => {
    const row = event.target.closest('.upcoming-row');
    if (row) openCalendar(row.dataset.eventDate);
  });

  list.addEventListener('keydown', event => {
    const row = event.target.closest('.upcoming-row');

    if (row && ['Enter', ' '].includes(event.key)) {
      event.preventDefault();
      openCalendar(row.dataset.eventDate);
    }
  });

  list.addEventListener('scroll', schedule, {
    passive: true
  });

  const resize = new ResizeObserver(measure);
  resize.observe(list);

  const intersection = new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      if (visible) schedule();
      else stop();
    },
    {threshold: 0.1}
  );

  intersection.observe(panel);

  reduced.addEventListener('change', () => {
    measure();
    schedule();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else {
      render();
      schedule();
    }
  });

  window.addEventListener('pagehide', stop);

  window.addEventListener('pageshow', () => {
    render();
    schedule();
  });

  calendar.store.subscribe(render);

  globalThis.JNUpcomingEngine = Object.freeze({
    render,
    status: () => ({
      date: renderedDate,
      eligible: calendar.store.upcoming(
        engine.today(), 7
      ).length,
      rendered: rows().length,
      scrollEnabled: list.classList.contains(
        'jn-scroll-enabled'
      ),
      visible,
      reducedMotion: reduced.matches,
      framePending: Boolean(frame)
    })
  });

  render();
})();
