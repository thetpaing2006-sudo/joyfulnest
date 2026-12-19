/* JN-V7.20 — Contextual Back Navigation */

(() => {
  'use strict';

  function init() {
    const feed = document.getElementById('feed');

    const home = document.querySelector(
      '#site-header .top-nav [data-target="top"]'
    );

    const language = document.getElementById(
      'jn-language-toggle'
    );

    if (!feed || !home) {
      console.warn('[V7.20] Navigation targets unavailable');
      return;
    }

    if (document.getElementById('jn-context-back')) {
      return;
    }

    const back = document.createElement('button');

    back.id = 'jn-context-back';
    back.type = 'button';
    back.hidden = true;

    back.innerHTML = `
      <svg width="18" height="18"
           viewBox="0 0 24 24"
           fill="none"
           stroke="currentColor"
           stroke-width="1.5"
           stroke-linecap="round"
           stroke-linejoin="round"
           aria-hidden="true">
        <path d="M19 12H5M12 19l-7-7 7-7"></path>
      </svg>
      <span>Family Home</span>
    `;

    const label = back.querySelector('span');

    function sync() {
      const lang = language?.dataset.current
        || document.documentElement.lang
        || 'en';

      const isMyanmar = /^(my|mm)(-|$)/i.test(lang);

      back.lang = isMyanmar ? 'my' : 'en';

      label.textContent = isMyanmar
        ? 'မိသားစု ပင်မစာမျက်နှာ'
        : 'Family Home';

      back.hidden = !document.querySelector('.home-shell')?.classList.contains('jn-v7-feed-view');
    }

    back.addEventListener('click', () => {
      home.click();
    });

    feed.prepend(back);

    const observer = new MutationObserver(sync);

    observer.observe(document.querySelector('.home-shell'), {
      attributes: true,
      attributeFilter: ['class']
    });

    if (language) {
      observer.observe(language, {
        attributes: true,
        attributeFilter: ['data-current']
      });
    }

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['lang']
    });

    sync();

    console.info('[V7.20] Navigation initialized');
  }

  if (document.readyState === 'loading') {
    document.addEventListener(
      'DOMContentLoaded', init, { once: true }
    );
  } else {
    init();
  }
})();
