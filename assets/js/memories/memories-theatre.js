/* MEM-001: Cinematic Memory Theatre — lightweight client-side playback engine.
 * Presets: Nostalgia, Adventure, Celebration, Quiet Moments.
 * Non-destructive CSS motion, native video support, user-controlled Web Audio
 * ambient pad (never autoplays), reduced-motion safe, iOS Safari friendly.
 */
(()=>{
"use strict";
const isMM = () => /^my/i.test(document.documentElement.lang);
const T = (en, my) => isMM() ? my : en;

const PRESETS = {
  nostalgia:   { labelEn: "Nostalgia",     labelMy: "အလွမ်းပြေ",    durationMs: 7500 },
  adventure:   { labelEn: "Adventure",     labelMy: "ခရီးသွားမှတ်တမ်း", durationMs: 5500 },
  celebration: { labelEn: "Celebration",   labelMy: "ပျော်ရွှင်ဖွယ်",   durationMs: 4800 },
  quiet:       { labelEn: "Quiet Moments", labelMy: "အေးချမ်းစွာ",   durationMs: 8500 }
};

let activeTheatre = null;

function el(tag, cls, text){
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

function createAmbientAudio(){
  let ctx = null, gain = null, oscs = [];
  function start(){
    if (ctx) { ctx.resume?.(); gain.gain.value = 0.035; return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    gain = ctx.createGain();
    gain.gain.value = 0.035;
    gain.connect(ctx.destination);
    // Gentle warm major-9 chord pad
    for (const freq of [196, 246.94, 293.66, 369.99]) {
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.value = freq;
      o.connect(gain);
      o.start();
      oscs.push(o);
    }
    return true;
  }
  function stop(){
    if (gain) gain.gain.value = 0;
    try { ctx?.suspend?.(); } catch {}
  }
  function dispose(){
    for (const o of oscs) { try { o.stop(); } catch {} }
    oscs = [];
    try { ctx?.close?.(); } catch {}
    ctx = null; gain = null;
  }
  return { start, stop, dispose };
}

function close(){
  if (!activeTheatre) return;
  const t = activeTheatre;
  activeTheatre = null;
  t.cleanup();
}

function open({ title = "", subtitle = "", story = "", items = [], albumId = null, preset = null, startIndex = 0, onClose = null } = {}){
  close();
  if (!Array.isArray(items) || !items.length) return null;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let activePreset = PRESETS[preset] ? preset : (reduced ? "quiet" : "nostalgia");
  let speed = 1;
  let playing = true;
  let showCaptions = true;
  let musicOn = false;
  let timer = null;
  let resumeKey = albumId ? "jn-mem-theatre-pos:" + albumId : null;

  // Build sequence: Intro title -> slides (with optional chapter card on year/month shift) -> Outro
  const slides = [{ kind: "intro", title: title || T("Our Memories", "မိသားစု အမှတ်တရများ"), subtitle: subtitle || story || T("A family keepsake", "မိသားစုအတွက် အမှတ်တရ") }];
  let lastChapter = "";
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const chap = (item.photoDate || item.createdAt || "").slice(0, 7);
    if (chap && lastChapter && chap !== lastChapter) {
      slides.push({ kind: "chapter", title: chap, subtitle: T("Next chapter", "နောက်အခန်း") });
    }
    if (chap) lastChapter = chap;
    slides.push({ kind: "media", item, mediaIndex: i });
  }
  slides.push({ kind: "outro", title: T("Kept close, forever.", "ထာဝရ သိမ်းဆည်းထားမည်။"), subtitle: title || "Joyfulnest" });

  let pos = 0;
  if (startIndex > 0) {
    const found = slides.findIndex(s => s.kind === "media" && s.mediaIndex === startIndex);
    if (found >= 0) pos = found;
  } else if (resumeKey) {
    try {
      const saved = Number(sessionStorage.getItem(resumeKey));
      if (Number.isInteger(saved) && saved > 0 && saved < slides.length - 1) pos = saved;
    } catch {}
  }

  const audio = createAmbientAudio();
  const root = el("div", "jn-mem-theatre");
  root.dataset.preset = activePreset;
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", T("Memory Theatre", "အမှတ်တရ ရုပ်ရှင်"));
  root.tabIndex = -1;

  const stage = el("div", "jn-mem-theatre-stage");
  const topBar = el("div", "jn-mem-theatre-top");
  const topTitle = el("strong", "", title || T("Memory Theatre", "အမှတ်တရ ရုပ်ရှင်"));
  const closeBtn = el("button", "jn-mem-btn is-ghost", T("Close", "ပိတ်ရန်"));
  closeBtn.type = "button";
  closeBtn.style.color = "#F6F0E4";
  topBar.append(topTitle, closeBtn);

  const caption = el("div", "jn-mem-theatre-caption");
  caption.hidden = true;

  const hud = el("div", "jn-mem-theatre-hud");
  const progress = el("div", "jn-mem-theatre-progress");
  const progressFill = el("span");
  progress.append(progressFill);

  const controls = el("div", "jn-mem-theatre-controls");
  const leftGrp = el("div", "jn-mem-theatre-group");
  const prevBtn = el("button", "jn-mem-btn is-ghost", "‹");
  prevBtn.type = "button"; prevBtn.style.color = "#F6F0E4"; prevBtn.setAttribute("aria-label", T("Previous", "ယခင်"));
  const playBtn = el("button", "jn-mem-btn is-primary", T("Pause", "ရပ်ရန်"));
  playBtn.type = "button";
  const nextBtn = el("button", "jn-mem-btn is-ghost", "›");
  nextBtn.type = "button"; nextBtn.style.color = "#F6F0E4"; nextBtn.setAttribute("aria-label", T("Next", "နောက်"));
  leftGrp.append(prevBtn, playBtn, nextBtn);

  const rightGrp = el("div", "jn-mem-theatre-group");
  const presetSel = el("select", "jn-mem-theatre-select");
  presetSel.setAttribute("aria-label", T("Cinematic preset", "ရုပ်ရှင်စတိုင်"));
  for (const [k, p] of Object.entries(PRESETS)) {
    const opt = el("option", "", isMM() ? p.labelMy : p.labelEn);
    opt.value = k;
    if (k === activePreset) opt.selected = true;
    presetSel.append(opt);
  }
  const speedSel = el("select", "jn-mem-theatre-select");
  speedSel.setAttribute("aria-label", T("Playback speed", "အမြန်နှုန်း"));
  for (const [val, label] of [[0.7, T("Slow", "နှေး")], [1, T("Classic", "ပုံမှန်")], [1.4, T("Lively", "သွက်")]]) {
    const opt = el("option", "", label);
    opt.value = String(val);
    if (val === 1) opt.selected = true;
    speedSel.append(opt);
  }
  const capBtn = el("button", "jn-mem-btn is-ghost", T("Captions", "စာတန်း"));
  capBtn.type = "button"; capBtn.style.color = "#F6F0E4";
  const musicBtn = el("button", "jn-mem-btn is-ghost", T("Music Off", "တေးသံ ပိတ်"));
  musicBtn.type = "button"; musicBtn.style.color = "#F6F0E4";
  const fsBtn = el("button", "jn-mem-btn is-ghost", T("Fullscreen", "မျက်နှာပြင်အပြည့်"));
  fsBtn.type = "button"; fsBtn.style.color = "#F6F0E4";
  rightGrp.append(presetSel, speedSel, capBtn, musicBtn, fsBtn);

  controls.append(leftGrp, rightGrp);
  hud.append(progress, controls);
  root.append(stage, topBar, caption, hud);
  document.body.append(root);
  const prevOverflow = document.body.style.overflow;
  document.body.style.overflow = "hidden";

  function clearTimer(){
    if (timer) { clearTimeout(timer); timer = null; }
  }
  function durationFor(slide){
    if (slide.kind === "intro") return 3400;
    if (slide.kind === "chapter") return 2600;
    if (slide.kind === "outro") return 5000;
    return Math.round(PRESETS[activePreset].durationMs / speed);
  }
  function scheduleNext(slide){
    clearTimer();
    if (!playing || slide.item?.mediaType === "video") return;
    if (pos >= slides.length - 1) {
      playing = false;
      playBtn.textContent = T("Replay", "ပြန်ဖွင့်");
      return;
    }
    const ms = durationFor(slide);
    root.style.setProperty("--th-dur", ms + "ms");
    timer = setTimeout(() => go(pos + 1), ms);
  }

  function renderSlide(){
    const slide = slides[pos];
    if (resumeKey && slide.kind === "media") {
      try { sessionStorage.setItem(resumeKey, String(pos)); } catch {}
    }
    progressFill.style.width = `${Math.round(((pos + 1) / slides.length) * 100)}%`;

    // Fade out previous slides cleanly
    for (const old of [...stage.querySelectorAll(".jn-mem-theatre-slide")]) {
      old.classList.remove("is-active");
      old.querySelectorAll("video").forEach(v => { try { v.pause(); } catch {} });
      setTimeout(() => old.remove(), 1200);
    }

    const wrap = el("div", "jn-mem-theatre-slide");
    if (slide.kind === "media") {
      const item = slide.item;
      const src = item.viewerUrl || item.contentUrl || item.thumbnailUrl || "";
      if (item.mediaType === "video") {
        const v = document.createElement("video");
        v.src = item.contentUrl || item.legacyContentUrl || "";
        v.controls = true;
        v.playsInline = true;
        v.onended = () => { if (playing) go(pos + 1); };
        if (playing) v.play?.().catch(() => {});
        wrap.append(v);
      } else {
        const bg = document.createElement("img");
        bg.className = "jn-mem-theatre-bg";
        bg.src = item.thumbnailUrl || src;
        bg.alt = "";
        const im = document.createElement("img");
        im.className = "jn-mem-th-main";
        im.src = src;
        im.alt = item.caption || "";
        wrap.append(bg, im);
      }
      const capText = [item.caption, item.photoDate].filter(Boolean).join(" · ");
      caption.textContent = capText;
      caption.hidden = !showCaptions || !capText;
      // Preload next image slide
      const next = slides.slice(pos + 1).find(s => s.kind === "media" && s.item.mediaType !== "video");
      if (next) { const pre = new Image(); pre.src = next.item.viewerUrl || next.item.contentUrl || next.item.thumbnailUrl || ""; }
    } else {
      const card = el("div", "jn-mem-theatre-card");
      card.append(el("p", "jn-mem-kicker", slide.kind === "intro" ? "JOYFULNEST THEATRE" : slide.kind === "chapter" ? T("CHAPTER", "အခန်း") : "FIN"));
      card.append(el("h2", "", slide.title));
      if (slide.subtitle) card.append(el("p", "", slide.subtitle));
      wrap.append(card);
      caption.hidden = true;
    }
    stage.append(wrap);
    requestAnimationFrame(() => wrap.classList.add("is-active"));
    scheduleNext(slide);
  }

  function go(nextPos){
    pos = Math.max(0, Math.min(slides.length - 1, nextPos));
    renderSlide();
  }

  playBtn.onclick = () => {
    if (pos >= slides.length - 1 && !playing) {
      playing = true;
      playBtn.textContent = T("Pause", "ရပ်ရန်");
      go(0);
      return;
    }
    playing = !playing;
    playBtn.textContent = playing ? T("Pause", "ရပ်ရန်") : T("Play", "ဖွင့်ရန်");
    const vid = stage.querySelector(".is-active video");
    if (vid) { if (playing) vid.play?.().catch(() => {}); else vid.pause?.(); }
    scheduleNext(slides[pos]);
  };
  prevBtn.onclick = () => go(pos - 1);
  nextBtn.onclick = () => go(pos + 1);
  progress.onclick = (e) => {
    const r = progress.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
    go(Math.floor(ratio * (slides.length - 1)));
  };
  presetSel.onchange = () => {
    activePreset = presetSel.value;
    root.dataset.preset = activePreset;
    scheduleNext(slides[pos]);
  };
  speedSel.onchange = () => {
    speed = Number(speedSel.value) || 1;
    scheduleNext(slides[pos]);
  };
  capBtn.onclick = () => {
    showCaptions = !showCaptions;
    const slide = slides[pos];
    caption.hidden = !showCaptions || slide.kind !== "media" || !caption.textContent;
  };
  musicBtn.onclick = () => {
    musicOn = !musicOn;
    if (musicOn) {
      const ok = audio.start();
      if (!ok) { musicOn = false; }
    } else {
      audio.stop();
    }
    musicBtn.textContent = musicOn ? T("Music On", "တေးသံ ဖွင့်") : T("Music Off", "တေးသံ ပိတ်");
  };
  fsBtn.onclick = () => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    else root.requestFullscreen?.().catch(() => {});
  };
  closeBtn.onclick = () => close();

  let touchX = null;
  stage.addEventListener("pointerdown", (e) => { touchX = e.clientX; });
  stage.addEventListener("pointerup", (e) => {
    if (touchX === null) return;
    const dx = e.clientX - touchX;
    touchX = null;
    if (Math.abs(dx) > 54) go(pos + (dx < 0 ? 1 : -1));
  });

  const onKey = (e) => {
    if (e.key === "Escape") close();
    else if (e.key === "ArrowLeft") go(pos - 1);
    else if (e.key === "ArrowRight") go(pos + 1);
    else if (e.key === " ") { e.preventDefault(); playBtn.click(); }
  };
  const onKill = () => close();
  document.addEventListener("keydown", onKey);
  window.addEventListener("jn-session-change", onKill);
  window.addEventListener("jn-session-expired", onKill);
  window.addEventListener("pagehide", onKill);

  const cleanup = () => {
    clearTimer();
    audio.dispose();
    if (document.fullscreenElement === root) document.exitFullscreen?.().catch(() => {});
    document.removeEventListener("keydown", onKey);
    window.removeEventListener("jn-session-change", onKill);
    window.removeEventListener("jn-session-expired", onKill);
    window.removeEventListener("pagehide", onKill);
    root.querySelectorAll("video").forEach(v => { try { v.pause(); v.removeAttribute("src"); v.load(); } catch {} });
    root.remove();
    document.body.style.overflow = prevOverflow;
    onClose?.();
  };

  activeTheatre = { cleanup };
  renderSlide();
  root.focus({ preventScroll: true });
  return { close };
}

window.JNMemoriesTheatre = { open, close, PRESETS };
})();
