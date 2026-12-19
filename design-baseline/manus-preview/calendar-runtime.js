// JN-STEP-06-02-CALENDAR-RUNTIME
(() => {
  'use strict';

  const engine = globalThis.JNCalendarEngine;
  const today = engine.today();
  let selected = today;

  const fixtures = [
    [0, '18:30', 'Family dinner',
      'မိသားစု ညစာစားပွဲ', 'Home', 'အိမ်', 'sage'],
    [1, '09:00', 'Weekend shopping',
      'ပိတ်ရက် ဈေးဝယ်ရန်', 'Market', 'ဈေး', 'blue'],
    [3, '19:00', 'Family movie night',
      'မိသားစု ရုပ်ရှင်ည', 'Home', 'အိမ်', 'gold'],
    [5, '17:00', 'Tea with Grandma',
      'ဘွားဘွားနှင့် လက်ဖက်ရည်သောက်ရန်',
      'Grandma’s home', 'ဘွားဘွားအိမ်', 'sage'],
    [8, '10:00', 'Family outing',
      'မိသားစု အပြင်ထွက်ရန်', 'Park', 'ပန်းခြံ', 'blue']
  ];

  const store = engine.createStore(
    fixtures.map((item, index) => ({
      id: `preview-${index + 1}`,
      date: engine.addDays(today, item[0]),
      time: item[1],
      title: item[2],
      titleMM: item[3],
      location: item[4],
      locationMM: item[5],
      type: 'FAMILY',
      tone: item[6]
    }))
  );

  let language = 'en';
  let week = engine.weekFor(selected);
  let visibleDate = selected;

  const eventColors = {
    sage: '#73967a',
    blue: '#7298bd',
    gold: '#b69a5e',
    rose: '#c47c77',
    lavender: '#a58bbd',
    terracotta: '#cf9973'
  };

  const isMM = () => language === 'my';
  const locale = () => isMM() ? 'my-MM' : 'en-US';

  function number(value) {
    return new Intl.NumberFormat(locale(), {
      useGrouping: false
    }).format(value);
  }

  function formatDate(key, options) {
    return new Intl.DateTimeFormat(
      locale(), options
    ).format(engine.civilDate(key));
  }

  function eventTitle(event) {
    return isMM()
      ? event.titleMM || event.title
      : event.title;
  }

  function eventLocation(event) {
    return isMM()
      ? event.locationMM || event.location
      : event.location;
  }

  function eventTime(event) {
    if (event.time === 'ALL DAY') {
      return isMM() ? 'တစ်နေ့လုံး' : 'All day';
    }

    return new Intl.DateTimeFormat(locale(), {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    }).format(new Date(
      `${event.date}T${event.time}:00`
    ));
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }


  // JN-MYANMAR-CALENDAR-RENDER

  const lunarEngine = globalThis.JNMyanmarCalendar;

  function lunarCell(date) {
    const mm = lunarEngine.convert(date);
    const lunar = element('span', 'jn-lunar-preview jn-v714-lunar');
    lunar.lang = 'my';

    lunar.append(element(
      'span',
      mm.special
        ? 'jn-lunar-special'
        : 'jn-lunar-phase',
      mm.phaseText
    ));

    if (mm.numberMM) {
      lunar.append(element(
        'span',
        'jn-lunar-number',
        mm.numberMM
      ));
    }

    return lunar;
  }

  function renderMyanmarMonth(heading) {
    document.getElementById(
      'jn-myanmar-month'
    )?.remove();

    const month = element('div');
    month.id = 'jn-myanmar-month';
    month.lang = 'my';

    const dates = week.map(
      date => lunarEngine.convert(date)
    );

    const groups = [...new Map(
      dates.map(d => [
        `${d.year}-${d.month}`, d
      ])
    ).values()];

    groups.forEach((d, i) => {
      if (i) month.append(' · ');

      month.append(
        element(
          'span',
          'jn-myanmar-year',
          d.yearMM
        ),
        ` ခုနှစ်၊ ${d.monthName}လ`
      );
    });

    heading.after(month);
  }

  function renderMyanmarAgenda(title) {
    document.getElementById(
      'jn-myanmar-agenda-date'
    )?.remove();

    const date = element(
      'div',
      '',
      lunarEngine.convert(selected).fullDate
    );

    date.id = 'jn-myanmar-agenda-date';
    date.lang = 'my';

    title.after(date);

    const eyebrow = title.parentElement
      ?.querySelector('.eyebrow');

    if (eyebrow) {
      eyebrow.textContent = isMM()
        ? 'မိသားစု အစီအစဉ်များ'
        : 'FAMILY AGENDA';
    }
  }

  function renderCalmEmptyState() {
    const panel = element(
      'div',
      'jn-calm-empty-state'
    );

    panel.lang = isMM() ? 'my' : 'en';

    panel.innerHTML = `
      <svg viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.3"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true">
        <path d="M20 4C10 3 4 8 5 15
          C6 21 15 20 18 13
          C19 10 19 7 20 4Z"/>
        <path d="M3 21C7 15 11 11 16 8"/>
      </svg>
    `;

    panel.append(
      element(
        'div',
        'jn-calm-empty-title',
        isMM()
          ? 'အေးအေးဆေးဆေး နားနေနိုင်မယ့် အချိန်လေး။'
          : 'A little time to simply be.'
      ),
      element(
        'div',
        'jn-calm-empty-description',
        isMM()
          ? 'ဒီရက်အတွက် အစီအစဉ်မရှိသေးပါ။'
          : 'No plans for this day.'
      )
    );

    return panel;
  }

  function renderWeek() {
    const row = document.querySelector('#week-row');
    if (!row) return;

    week = engine.weekFor(visibleDate);

    const heading = document.querySelector('#calendar-title');

    if (heading) {
      const first = formatDate(week[0], {
        month: 'long', year: 'numeric'
      });

      const last = formatDate(week[6], {
        month: 'long', year: 'numeric'
      });

      heading.textContent = first === last
        ? first
        : `${first} – ${last}`;
      heading.classList.add('jn-v714-month');
      heading.classList.toggle('jn-range', first !== last);
      renderMyanmarMonth(heading);
    }

    const panel = row.closest('.date-panel');

    if (panel) {
      const eyebrow = panel.querySelector('.eyebrow');

      if (eyebrow) {
        eyebrow.textContent = isMM()
          ? 'မိသားစု ပြက္ခဒိန်'
          : 'FAMILY CALENDAR';
      }
    }

    row.replaceChildren(...week.map((date, index) => {
      const button = element(
        'button',
        `week-day${date === selected ? ' is-selected' : ''}`
      );

      button.type = 'button';
      button.dataset.dateIndex = index;
      button.dataset.date = date;

      const weekday = engine.civilDate(date).getDay();

      button.classList.toggle(
        'jn-weekend', weekday === 0 || weekday === 6
      );

      button.classList.toggle(
        'jn-today', date === engine.today()
      );
      button.setAttribute('role', 'tab');
      button.setAttribute(
        'aria-selected', String(date === selected)
      );

      button.append(
        element('small', 'jn-v714-weekday', formatDate(date, {
          weekday: 'short'
        })),
        element('strong', 'jn-v714-number', number(
          engine.civilDate(date).getDate()
        ))
      );

      const dots = element('span', 'jn-calendar-dots jn-v714-dots');
      const events = store.forDate(date);

      events.slice(0, 4).forEach(event => {
        const dot = element('i', 'jn-calendar-event-dot');

        dot.style.background =
          eventColors[event.tone] || eventColors.sage;

        dots.append(dot);
      });

      if (events.length > 4) {
        dots.append(element(
          'span', 'jn-calendar-more',
          `+${events.length - 4}`
        ));
      }

      dots.setAttribute('aria-hidden', 'true');

      button.setAttribute(
        'aria-label',
        formatDate(date, {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
          year: 'numeric'
        }) + (events.length
          ? `, ${number(events.length)} ${isMM() ? 'အစီအစဉ်' : 'plans'}`
          : '')
      );

      button.append(lunarCell(date), dots);

      return button;
    }));
  }

  function renderAgenda() {
    const list = document.querySelector('#agenda-list');
    const title = document.querySelector('#agenda-title');

    if (!list || !title) return;

    title.textContent = formatDate(selected, {
      weekday: 'long',
      month: 'long',
      day: 'numeric'
    });

    renderMyanmarAgenda(title);

    const events = store.forDate(selected);

    list.replaceChildren(...events.map(event => {
      const row = element('div', 'agenda-item');
      const copy = element('p');

      copy.append(
        element('strong', '', eventTitle(event)),
        element('small', '',
          eventLocation(event) || event.meta
        )
      );

      row.append(
        element('span', 'agenda-time', eventTime(event)),
        element('span', `agenda-dot ${event.tone}`),
        copy,
        element('span', 'agenda-type',
          isMM() ? 'အစီအစဉ်' : event.type
        )
      );

      return row;
    }));

    if (!events.length) {
      list.append(renderCalmEmptyState());
    }
  }

  function selectDate(date) {
    if (!engine.validDate(date)) return;
    selected = date;

    if (!week.includes(date)) {
      visibleDate = date;
    }
    renderWeek();
    renderAgenda();
  }

  function render() {
    renderWeek();
    renderAgenda();
  }

  function setLanguage(value) {
    language = value === 'my' ? 'my' : 'en';
    render();
  }

  function addPlan(title) {
    return store.add({
      date: selected,
      time: 'ALL DAY',
      title,
      type: 'PLAN',
      tone: 'blue'
    });
  }

  store.subscribe(render);

  globalThis.JNCalendarRuntime = Object.freeze({
    store,
    render,
    renderWeek,
    renderAgenda,
    selectDate,
    setLanguage,
    addPlan,
    selected: () => selected,
    selectIndex: index => selectDate(week[index]),
    goToday: () => {
      visibleDate = engine.today();
      week = engine.weekFor(visibleDate);
      selectDate(visibleDate);
    },
    moveWeek: direction => {
      if (direction !== -1 && direction !== 1) return;

      visibleDate = engine.addDays(
        visibleDate, direction * 7
      );

      renderWeek();
    },
    visibleWeek: () => [...week],
    language: () => language,
    eventTitle,
    eventLocation,
    eventTime
  });
})();