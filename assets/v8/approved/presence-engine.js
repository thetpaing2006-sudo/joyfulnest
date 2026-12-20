
/* JN-STEP-06-01-PRESENCE-LIFECYCLE */
(() => {
  "use strict";

  function init() {
    const panel = document.querySelector(
      ".home-rail .family-card"
    );

    if (!panel) return;

    let visible = false;
    let suspended = false;

    const reduced = matchMedia(
      "(prefers-reduced-motion: reduce)"
    );

    function sync() {
      const paused = String(
        !visible ||
        suspended ||
        document.hidden ||
        reduced.matches
      );

      if (panel.dataset.auraPaused !== paused) {
        panel.dataset.auraPaused = paused;
      }
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting &&
          entry.intersectionRatio >= 0.25;
        sync();
      },
      { threshold: [0, 0.25] }
    );

    function suspend() {
      suspended = true;
      sync();
    }

    function resume() {
      suspended = false;
      sync();
    }

    observer.observe(panel);

    document.addEventListener(
      "visibilitychange", sync
    );

    reduced.addEventListener("change", sync);

    window.addEventListener("pagehide", suspend);
    window.addEventListener("pageshow", resume);

    window.jnPresenceLifecycle = {
      status() {
        const avatar = panel.querySelector(
          ".member-row:has(.online) .avatar"
        );

        return {
          visible,
          tabVisible: !document.hidden,
          reducedMotion: reduced.matches,
          paused: panel.dataset.auraPaused,
          animation: avatar
            ? getComputedStyle(
                avatar, "::before"
              ).animationPlayState
            : "none"
        };
      }
    };

    sync();
  }

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded", init, { once: true }
    );
  } else {
    init();
  }
})();
