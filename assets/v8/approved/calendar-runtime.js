// JN-STEP-06-02-CALENDAR-RUNTIME
(() => {
  'use strict';

  const engine = globalThis.JNCalendarEngine;
  const today = engine.today();
  let selected = today;

  // V8-006.5: archived renderer, authoritative authenticated parent snapshot only.
  // The original preview fixtures and local addPlan write path are deliberately absent.
  let records = engine.createStore([]);
  let metadata = new Map();
  let ranges = [], failedRanges = [], status = 'loading', personalLoaded = false;
  let signature = '';
  const listeners = new Set();
  const withMeta = items => items.map(item => ({...item, ...metadata.get(item.id)}));
  const store = Object.freeze({
    all: () => withMeta(records.all()),
    forDate: date => withMeta(records.forDate(date)),
    upcoming: (start, days) => withMeta(records.upcoming(start, days))
      .filter(event => event.visibility === 'family' && event.date > start),
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
  });
  const covered = date => ranges.some(([from, to]) => date >= from && date <= to);
  const failed = date => failedRanges.some(([from, to]) => date >= from && date <= to);
  const upcomingReady = () => Array.from({length:7}, (_,i) => engine.addDays(engine.today(), i)).every(covered);
  const tones = {family:'sage', birthday:'gold', anniversary:'gold', appointment:'blue', school:'blue', work:'blue', travel:'sage', meal:'sage', bill:'gold', task:'blue', milestone:'gold'};
  const typeLabels = {family:['Family','မိသားစု'],birthday:['Birthday','မွေးနေ့'],anniversary:['Anniversary','နှစ်ပတ်လည်'],appointment:['Appointment','ချိန်းဆိုမှု'],school:['School','ကျောင်း'],work:['Work','အလုပ်'],travel:['Travel','ခရီး'],meal:['Meal','စားစရာ'],bill:['Bill','ငွေပေးချေမှု'],task:['Task','လုပ်စရာ'],milestone:['Milestone','မှတ်တိုင်']};
  function setData(snapshot) {
    const next = JSON.stringify([snapshot.events, snapshot.personalTasks, snapshot.calendarMembers,
      snapshot.calendarRanges,snapshot.failedCalendarRanges,snapshot.calendarStatus,snapshot.personalLoaded]);
    if(next === signature) return;
    signature=next;
    ranges=Array.isArray(snapshot.calendarRanges)?snapshot.calendarRanges:[];
    failedRanges=Array.isArray(snapshot.failedCalendarRanges)?snapshot.failedCalendarRanges:[];
    status=snapshot.calendarStatus||'loading';
    personalLoaded=!!snapshot.personalLoaded;
    const memberNames=new Map((snapshot.calendarMembers||[]).map(m=>[m.id,m.displayName]));
    const events=[], extras=new Map();
    for(const event of snapshot.events||[]){
      if(!event?.id||!engine.validDate(event.date)||!String(event.title||'').trim()||
        !['family','private'].includes(event.visibility))continue;
      const id='event:'+event.id;
      const time=/^([01]\d|2[0-3]):[0-5]\d$/.test(event.time||'')?event.time:'ALL DAY';
      events.push({id,date:event.date,time,title:String(event.title),location:event.location||'',
        type:'PLAN',tone:tones[event.type]||'sage',visibility:event.visibility});
      extras.set(id,{eventType:event.type||'family',kind:'calendar',recordId:event.id,
        audience:event.visibility==='private'?'private':event.participantIds?.length?'assigned':'family',
        assignees:(event.participantIds||[]).map(memberId=>memberNames.get(memberId)).filter(Boolean)});
    }
    // Personal tasks are already scoped to this identity by the parent and API.
    // Never include them in the shared Upcoming list.
    for(const task of snapshot.personalTasks||[]){
      if(!task?.id||!engine.validDate(task.dueDate)||!String(task.title||'').trim())continue;
      const id='task:'+task.id;
      events.push({id,date:task.dueDate,time:'ALL DAY',title:String(task.title),type:'PLAN',tone:'blue',visibility:'private'});
      extras.set(id,{kind:'personal',eventType:'task',recordId:task.id,audience:'private'});
    }
    records=engine.createStore(events);metadata=extras;
    listeners.forEach(fn=>fn());
  }
  function typeText(event){
    if(event.kind==='personal')return isMM()?'ကိုယ်ပိုင်လုပ်စရာ':'Private task';
    if(event.visibility==='private')return isMM()?'ကိုယ်ပိုင်':'Private';
    return (typeLabels[event.eventType]||typeLabels.family)[isMM()?1:0];
  }
  function contextText(event){
    const audience=event.visibility==='private'?(isMM()?'မိမိသာ':'Only you'):
      event.assignees?.length?event.assignees.join(', '):(isMM()?'မိသားစု':'Family shared');
    return [eventLocation(event),audience].filter(Boolean).join(' · ');
  }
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
    if (text !== undefined) {
      node.textContent = text;
      node.lang = /[\u1000-\u109f]/u.test(String(text)) ? 'my' : 'en';
    }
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
      eyebrow.lang = isMM()?'my':'en';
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
      heading.lang = /[\u1000-\u109f]/u.test(heading.textContent)?'my':'en';
      heading.classList.add('jn-v714-month');
      heading.classList.toggle('jn-range', first !== last);
      renderMyanmarMonth(heading);
    }

    const panel = row.closest('.date-panel');

    if (panel) {
      const eyebrow = panel.querySelector('.eyebrow');

      if (eyebrow) {
        eyebrow.lang = isMM()?'my':'en';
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

    title.lang = /[\u1000-\u109f]/u.test(title.textContent)?'my':'en';
    renderMyanmarAgenda(title);

    const events = store.forDate(selected);

    list.replaceChildren(...events.map(event => {
      const row = element('button', 'agenda-item');
      row.type='button';
      row.dataset.approvedAction=event.kind==='personal'?'personal':'calendar-date';
      row.dataset.approvedArg=event.date;
      const copy = element('p');

      copy.append(
        element('strong', '', eventTitle(event)),
        element('small', '',
          contextText(event)
        )
      );

      row.append(
        element('span', 'agenda-time', eventTime(event)),
        element('span', `agenda-dot ${event.tone}`),
        copy,
        element('span', 'agenda-type',
          typeText(event)
        )
      );

      return row;
    }));

    if (!covered(selected)) {
      list.append(element('p','jn-preview-empty',
        status==='unavailable'||failed(selected)
          ? (isMM()?'ပြက္ခဒိန် ဖတ်၍မရပါ။':'Calendar unavailable.')
          : (isMM()?'ပြက္ခဒိန် ဖတ်နေပါသည်…':'Loading calendar…')));
    }
    if(!personalLoaded) list.append(element('p','jn-preview-empty',
      isMM()?'ကိုယ်ပိုင်လုပ်စရာများ မရရှိသေးပါ။':'Personal tasks not available yet.'));
    if(!events.length && covered(selected) && personalLoaded) list.append(renderCalmEmptyState());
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
    const next = value === 'my' ? 'my' : 'en';
    if(language===next)return;
    language=next;
    render();
  }

  function dayChanged(previous){
    if(selected===previous && visibleDate===previous) {
      selected=engine.today();visibleDate=selected;
    }
    render();
  }

  store.subscribe(render);

  globalThis.JNCalendarRuntime = Object.freeze({
    store,
    render,
    renderWeek,
    renderAgenda,
    selectDate,
    setLanguage,
    setData,
    covered, failed, upcomingReady,
    status: () => status,
    dayChanged,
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