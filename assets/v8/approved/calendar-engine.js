// JN-STEP-06-02-SHARED-CALENDAR-CORE
(() => {
  'use strict';

  function dateKey(date = new Date()) {
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0')
    ].join('-');
  }

  function civilDate(key) {
    return new Date(`${key}T12:00:00`);
  }

  function addDays(key, amount) {
    const date = civilDate(key);
    date.setDate(date.getDate() + amount);
    return dateKey(date);
  }

  function today() {
    return dateKey();
  }

  function validDate(key) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) {
      return false;
    }

    const date = civilDate(key);

    return !Number.isNaN(date.getTime()) &&
      dateKey(date) === key;
  }

  function normalize(event) {
    if (!event || !validDate(event.date)) {
      throw new Error('Invalid calendar date');
    }

    const title = String(event.title || '').trim();

    if (!title) {
      throw new Error('Event title required');
    }

    const time = event.time || 'ALL DAY';

    if (
      time !== 'ALL DAY' &&
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)
    ) {
      throw new Error('Invalid event time');
    }

    return Object.freeze({
      id: String(event.id || crypto.randomUUID()),
      date: event.date,
      time,
      title,
      titleMM: event.titleMM || '',
      meta: event.meta || '',
      metaMM: event.metaMM || '',
      location: event.location || '',
      locationMM: event.locationMM || '',
      type: event.type || 'PLAN',
      tone: ['sage', 'blue', 'gold'].includes(event.tone)
        ? event.tone : 'gold',
      visibility: event.visibility || 'family'
    });
  }

  function sortEvents(events) {
    return [...events].sort((a, b) => {
      const timeA = a.time === 'ALL DAY' ? '' : a.time;
      const timeB = b.time === 'ALL DAY' ? '' : b.time;

      return a.date.localeCompare(b.date) ||
        timeA.localeCompare(timeB) ||
        a.id.localeCompare(b.id);
    });
  }

  function createStore(initial = []) {
    const events = new Map();
    const subscribers = new Set();

    initial.forEach(event => {
      const item = normalize(event);
      events.set(item.id, item);
    });

    function notify() {
      subscribers.forEach(listener => listener());
    }

    return Object.freeze({
      all() {
        return sortEvents([...events.values()]);
      },

      forDate(date) {
        return sortEvents(
          [...events.values()].filter(
            event => event.date === date
          )
        );
      },

      upcoming(start = today(), days = 7) {
        const end = addDays(start, days);

        return sortEvents(
          [...events.values()].filter(event =>
            event.date >= start &&
            event.date < end
          )
        );
      },

      add(event) {
        const item = normalize(event);

        if (events.has(item.id)) {
          throw new Error('Duplicate event ID');
        }

        events.set(item.id, item);
        notify();
        return item;
      },

      subscribe(listener) {
        subscribers.add(listener);
        return () => subscribers.delete(listener);
      }
    });
  }

  function weekFor(key = today()) {
    const date = civilDate(key);
    const offset = (date.getDay() + 6) % 7;
    const start = addDays(key, -offset);

    return Array.from(
      { length: 7 },
      (_, index) => addDays(start, index)
    );
  }

  globalThis.JNCalendarEngine = Object.freeze({
    dateKey,
    civilDate,
    addDays,
    today,
    validDate,
    weekFor,
    createStore
  });
})();
