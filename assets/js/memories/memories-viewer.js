/* MEM-001: Story & Caption-First Unified Photo & Video Viewer for Memories.
 * Supports Legacy & Photo V2 seamlessly, pinch/double-tap zoom, swipe,
 * keyboard nav, adjacent preloading, Story reading panel & mobile strip,
 * Caption/Story editing, EXIF details, and family conversation.
 */
(()=>{
"use strict";
const isMM = () => /^my/i.test(document.documentElement.lang);
const T = (en, my) => isMM() ? my : en;

let activeViewer = null;

function el(tag, cls, text){
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

function close(){
  if (!activeViewer) return;
  const v = activeViewer;
  activeViewer = null;
  v.cleanup();
}

function icon(path){
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  s.setAttribute("width", "18");
  s.setAttribute("height", "18");
  s.setAttribute("fill", "none");
  s.setAttribute("stroke", "currentColor");
  s.setAttribute("stroke-width", "1.9");
  s.setAttribute("stroke-linecap", "round");
  s.setAttribute("stroke-linejoin", "round");
  s.innerHTML = path;
  return s;
}

function formatKicker(item, album){
  const datePart = item.photoDate
    ? [item.photoDate, item.photoTime].filter(Boolean).join(" · ")
    : (item.createdAt ? item.createdAt.slice(0, 10) : "");
  const locPart = !item.locationHidden && item.photoLocation ? item.photoLocation : "";
  return [datePart, locPart, album?.name].filter(Boolean).join("  ·  ");
}

function open({ items = [], startIndex = 0, album = null, onChanged = null, onClose = null } = {}){
  close();
  if (!Array.isArray(items) || !items.length) return null;
  const restoreScrollY = window.scrollY;
  const restoreFocus = document.activeElement;
  const startIdentity = window.JNMemoriesStore?.currentIdentity?.() || "";
  const isDesktop = () => window.matchMedia("(min-width: 861px)").matches;
  let index = Math.max(0, Math.min(items.length - 1, startIndex));
  let showInfo = isDesktop();
  let scale = 1, tx = 0, ty = 0;
  let lastTap = 0;
  const pointers = new Map();
  let dragStart = null, pinchStart = null;
  let metaSeq = 0;

  const root = el("div", "jn-mem-viewer");
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", T("Memory viewer", "အမှတ်တရ ကြည့်ရန်"));
  root.tabIndex = -1;
  if (showInfo) root.classList.add("has-info");

  const top = el("div", "jn-mem-viewer-top");
  const counter = el("span", "jn-mem-viewer-count");
  const topActions = el("div", "jn-mem-viewer-top-actions");
  const infoBtn = el("button", "jn-mem-icon-btn");
  infoBtn.type = "button";
  infoBtn.title = T("Story & details", "ပုံစာနှင့် ဇာတ်လမ်း");
  infoBtn.setAttribute("aria-label", T("Toggle story and details", "ပုံစာနှင့် ဇာတ်လမ်း အဖွင့်/အပိတ်"));
  infoBtn.setAttribute("aria-pressed", String(showInfo));
  infoBtn.append(icon('<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v16H6.5A2.5 2.5 0 0 0 4 21.5Z"/><path d="M4 5.5v16M8 8h7M8 12h7M8 16h4"/>'));
  const closeBtn = el("button", "jn-mem-icon-btn");
  closeBtn.type = "button";
  closeBtn.title = T("Close", "ပိတ်ရန်");
  closeBtn.setAttribute("aria-label", T("Close viewer", "ပိတ်ရန်"));
  closeBtn.append(icon('<path d="M6 6l12 12M18 6 6 18"/>'));
  topActions.append(infoBtn, closeBtn);
  top.append(counter, topActions);

  const stage = el("div", "jn-mem-viewer-stage");
  const mobileStory = el("button", "jn-mem-mobile-story-strip");
  mobileStory.type = "button";
  mobileStory.setAttribute("aria-label", T("Read full story and details", "ဇာတ်လမ်းနှင့် အချက်အလက် အပြည့်ဖတ်ရန်"));

  const info = el("aside", "jn-mem-viewer-info");
  info.hidden = !showInfo;

  const nav = el("div", "jn-mem-viewer-nav");
  const prevBtn = el("button", "jn-mem-icon-btn");
  prevBtn.type = "button";
  prevBtn.setAttribute("aria-label", T("Previous photo", "ယခင်ပုံ"));
  prevBtn.append(icon('<path d="m15 5-7 7 7 7"/>'));
  const captionBar = el("span", "jn-mem-viewer-caption-bar");
  const nextBtn = el("button", "jn-mem-icon-btn");
  nextBtn.type = "button";
  nextBtn.setAttribute("aria-label", T("Next photo", "နောက်ပုံ"));
  nextBtn.append(icon('<path d="m9 5 7 7-7 7"/>'));
  nav.append(prevBtn, captionBar, nextBtn);

  root.append(top, stage, mobileStory, info, nav);
  document.body.append(root);
  const prevOverflow = document.body.style.overflow;
  document.body.style.overflow = "hidden";

  function applyTransform(){
    const media = stage.querySelector("img");
    if (media) media.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
  }
  function resetZoom(){
    scale = 1; tx = 0; ty = 0; applyTransform();
  }

  function preload(idx){
    const item = items[idx];
    if (!item || item.mediaType === "video") return;
    const src = item.viewerUrl || item.contentUrl || item.thumbnailUrl;
    if (src) { const im = new Image(); im.src = src; }
  }

  function updateMobileStory(item){
    mobileStory.replaceChildren();
    const kickerText = formatKicker(item, album);
    const hasContent = !!(item.caption || item.story || kickerText);
    mobileStory.hidden = !hasContent && !item.canEdit;
    if (mobileStory.hidden) return;
    if (kickerText) mobileStory.append(el("span", "jn-mem-story-kicker", kickerText));
    if (item.caption) mobileStory.append(el("strong", "jn-mem-mobile-story-cap", item.caption));
    if (item.story) mobileStory.append(el("p", "jn-mem-mobile-story-txt", item.story));
    const hint = el("span", "jn-mem-mobile-story-more",
      item.story
        ? T("Read full story ›", "ဇာတ်လမ်း အပြည့်ဖတ်ရန် ›")
        : item.canEdit
          ? T("Add a story or details ›", "ဇာတ်လမ်းနှင့် အချက်အလက် ထည့်ရန် ›")
          : T("View memory details ›", "အမှတ်တရ အချက်အလက် ကြည့်ရန် ›")
    );
    mobileStory.append(hint);
  }

  function openEditForm(item, renderMetaRows){
    const existing = info.querySelector(".jn-mem-viewer-edit-form");
    if (existing) { existing.remove(); return; }
    const form = el("form", "jn-mem-viewer-edit-form");
    const isLegacy = item.storageAdapter === "legacy";
    let capInput = null, storyInput = null;
    if (isLegacy) {
      form.append(el("label", "jn-mem-edit-label", T("Caption", "ပုံစာ")));
      capInput = el("textarea");
      capInput.rows = 2;
      capInput.maxLength = 500;
      capInput.value = item.caption || "";
      capInput.placeholder = T("A short memory title…", "အမှတ်တရ ပုံစာတိုလေး…");
      form.append(capInput);

      form.append(el("label", "jn-mem-edit-label", T("Story", "ဇာတ်လမ်း")));
      storyInput = el("textarea");
      storyInput.rows = 5;
      storyInput.maxLength = 5000;
      storyInput.value = item.story || "";
      storyInput.placeholder = T("Write the moment behind this photo so your family can always remember it…", "ဒီပုံလေးရဲ့ နောက်ကွယ်က အမှတ်တရ ဇာတ်လမ်းကို ရေးထားလိုက်ပါ…");
      form.append(storyInput);
    }

    form.append(el("label", "jn-mem-edit-label", T("Location", "တည်နေရာ")));
    const locInput = el("input");
    locInput.maxLength = 250;
    locInput.value = item.photoLocation || "";
    locInput.placeholder = T("Where was this taken?", "ဘယ်နေရာမှာ ရိုက်ခဲ့တာလဲ?");
    const hideLabel = el("label", "jn-mem-edit-check");
    const hideChk = el("input");
    hideChk.type = "checkbox";
    hideChk.checked = item.locationHidden === true;
    hideLabel.append(hideChk, el("span", "", T("Hide location", "တည်နေရာ ဖျောက်ရန်")));
    const saveMsg = el("small", "");
    saveMsg.setAttribute("role", "status");
    const btnRow = el("div", "jn-mem-edit-btns");
    const saveBtn = el("button", "jn-mem-btn is-primary", T("Save", "သိမ်းရန်"));
    saveBtn.type = "submit";
    const cancelBtn = el("button", "jn-mem-btn is-ghost", T("Cancel", "မလုပ်တော့ပါ"));
    cancelBtn.type = "button";
    cancelBtn.onclick = () => form.remove();
    btnRow.append(saveBtn, cancelBtn);
    form.append(locInput, hideLabel, btnRow, saveMsg);

    form.onsubmit = async (e) => {
      e.preventDefault();
      saveBtn.disabled = true;
      saveMsg.textContent = "";
      try {
        const patch = { photoLocation: locInput.value.trim(), locationHidden: hideChk.checked };
        if (capInput) patch.caption = capInput.value.trim();
        if (storyInput) patch.story = storyInput.value.trim();
        await window.JNMemoriesStore.updatePhotoMetadata(item, patch);
        if (capInput) item.caption = capInput.value.trim();
        if (storyInput) item.story = storyInput.value.trim();
        item.photoLocation = locInput.value.trim();
        item.locationHidden = hideChk.checked;
        captionBar.textContent = item.caption || "";
        updateMobileStory(item);
        renderInfo(item);
        renderMetaRows?.();
        onChanged?.();
      } catch (err) {
        saveMsg.textContent = err?.message || T("Could not save.", "သိမ်း၍မရပါ။");
      } finally {
        saveBtn.disabled = false;
      }
    };
    const anchor = info.querySelector(".jn-mem-viewer-actions");
    if (anchor) anchor.after(form);
    else info.append(form);
    (storyInput && !item.story && item.caption ? storyInput : (capInput || locInput)).focus?.();
  }

  function renderInfo(item){
    info.replaceChildren();
    const myMetaSeq = ++metaSeq;

    // Sheet header with close button for mobile convenience
    const sheetHead = el("div", "jn-mem-sheet-head");
    const kickerText = formatKicker(item, album);
    const kicker = el("p", "jn-mem-story-kicker", kickerText || T("FAMILY MEMORY", "မိသားစု အမှတ်တရ"));
    sheetHead.append(kicker);
    const hideSheetBtn = el("button", "jn-mem-sheet-close", T("Done", "ပြီးပါပြီ"));
    hideSheetBtn.type = "button";
    hideSheetBtn.onclick = () => toggleInfo(false);
    sheetHead.append(hideSheetBtn);
    info.append(sheetHead);

    // Caption heading
    const title = el("h3", "jn-mem-story-title", item.caption || album?.name || T("Untitled memory", "အမည်မဲ့ အမှတ်တရ"));
    info.append(title);

    // Warm nostalgic Story block
    if (item.story) {
      info.append(el("p", "jn-mem-story-text", item.story));
    } else if (item.canEdit && item.storageAdapter === "legacy") {
      const prompt = el("button", "jn-mem-story-prompt", T("+ Write the story behind this photo…", "+ ဒီပုံလေးရဲ့ အမှတ်တရ ဇာတ်လမ်းလေး ရေးထားမလား…"));
      prompt.type = "button";
      prompt.onclick = () => openEditForm(item);
      info.append(prompt);
    } else if (item.storageAdapter === "v2" && !item.canEdit) {
      info.append(el("p", "jn-mem-story-empty", T("Caption & story editing for newer uploaded photos is coming soon.", "ပုံအသစ်များအတွက် ပုံစာနှင့် ဇာတ်လမ်း ပြင်ဆင်မှုကို မကြာမီ ထည့်ပေးပါမည်။")));
    } else {
      info.append(el("p", "jn-mem-story-empty", T("No story written yet for this moment.", "ဒီအမှတ်တရအတွက် ဇာတ်လမ်း မရေးရသေးပါ။")));
    }

    if (item.contributorName) {
      info.append(el("p", "jn-mem-story-byline", T("Shared by ", "မျှဝေသူ · ") + item.contributorName));
    }

    // Actions row
    const actions = el("div", "jn-mem-viewer-actions");
    let renderMetaRowsRef = null;
    if (item.canEdit && window.JNMemoriesStore) {
      const editBtn = el("button", "jn-mem-btn is-ghost",
        item.storageAdapter === "legacy"
          ? (item.story ? T("Edit caption & story", "ပုံစာနှင့် ဇာတ်လမ်း ပြင်ရန်") : T("Write story", "ဇာတ်လမ်း ရေးရန်"))
          : T("Edit location", "တည်နေရာ ပြင်ရန်")
      );
      editBtn.type = "button";
      editBtn.onclick = () => openEditForm(item, () => renderMetaRowsRef?.());
      actions.append(editBtn);
    }
    if (item.canDelete && window.JNMemoriesStore) {
      const delBtn = el("button", "jn-mem-btn is-danger", T("Delete", "ဖျက်ရန်"));
      delBtn.type = "button";
      delBtn.onclick = async () => {
        if (!confirm(T("Delete this memory?", "ဤအမှတ်တရကို ဖျက်မည်လား။"))) return;
        delBtn.disabled = true;
        try {
          await window.JNMemoriesStore.deletePhoto(item);
          items.splice(index, 1);
          onChanged?.();
          if (!items.length) { close(); return; }
          index = Math.min(index, items.length - 1);
          render();
        } catch (err) {
          alert(err?.message || T("Could not delete.", "ဖျက်၍မရပါ။"));
          delBtn.disabled = false;
        }
      };
      actions.append(delBtn);
    }
    if (actions.children.length) info.append(actions);

    // Collapsible EXIF / technical details so Story stays front & center
    const details = document.createElement("details");
    details.className = "jn-mem-meta-details";
    details.append(el("summary", "", T("Photo details", "ဓာတ်ပုံ အချက်အလက်")));
    const list = el("div", "jn-mem-meta-list");
    const addRow = (k, v) => {
      if (!v) return;
      const row = el("div", "jn-mem-meta-row");
      row.append(el("span", "", k), el("span", "", String(v)));
      list.append(row);
    };
    const renderMetaRows = (meta = {}) => {
      list.replaceChildren();
      addRow(T("Album", "အယ်လ်ဘမ်"), album?.name || "");
      addRow(T("Captured", "ရိုက်ကူးရက်"), [meta.photoDate || item.photoDate, meta.photoTime || item.photoTime].filter(Boolean).join(" · "));
      if (!item.photoDate && item.createdAt) addRow(T("Uploaded", "တင်သည့်ရက်"), item.createdAt.slice(0, 10));
      addRow(T("Camera", "ကင်မရာ"), [meta.cameraMake || item.cameraMake, meta.cameraModel || item.cameraModel].filter(Boolean).join(" "));
      addRow("ISO", Number.isInteger(meta.iso || item.iso) ? String(meta.iso || item.iso) : "");
      addRow(T("Location", "တည်နေရာ"), item.locationHidden ? T("Hidden", "ဖျောက်ထားသည်") : (meta.placeName || item.photoLocation || ""));
      addRow(T("By", "တင်သူ"), item.contributorName || "");
      if (meta.placeName && !item.photoLocation) {
        item.photoLocation = meta.placeName;
        kicker.textContent = formatKicker(item, album) || T("FAMILY MEMORY", "မိသားစု အမှတ်တရ");
        updateMobileStory(item);
      }
    };
    renderMetaRowsRef = renderMetaRows;
    renderMetaRows();
    details.append(list);
    info.append(details);

    if (item.storageAdapter === "v2") {
      window.JNMemoriesStore?.fetchPhotoMetadata?.(item).then(meta => {
        if (meta && myMetaSeq === metaSeq && activeViewer) renderMetaRows(meta);
      }).catch(() => {});
    }

    if (item.storageAdapter === "legacy" && typeof window.JoyfulnestMountMemoryConversation === "function") {
      const convoHost = el("div", "jn-memory-conversation");
      info.append(convoHost);
      try { window.JoyfulnestMountMemoryConversation(item, convoHost); } catch {}
    }
  }

  function toggleInfo(next){
    showInfo = typeof next === "boolean" ? next : !showInfo;
    info.hidden = !showInfo;
    root.classList.toggle("has-info", showInfo);
    infoBtn.setAttribute("aria-pressed", String(showInfo));
    if (showInfo) renderInfo(items[index]);
  }

  function render(){
    if (startIdentity && window.JNMemoriesStore?.currentIdentity?.() !== startIdentity) { close(); return; }
    resetZoom();
    const item = items[index];
    counter.textContent = `${index + 1} / ${items.length}`;
    captionBar.textContent = item.caption || album?.name || "";
    prevBtn.disabled = items.length < 2;
    nextBtn.disabled = items.length < 2;
    stage.replaceChildren();
    if (item.mediaType === "video") {
      const v = document.createElement("video");
      v.controls = true;
      v.playsInline = true;
      v.src = item.contentUrl || item.legacyContentUrl || "";
      stage.append(v);
    } else {
      const im = document.createElement("img");
      im.alt = item.caption || T("Family photo", "မိသားစုဓာတ်ပုံ");
      im.decoding = "async";
      im.draggable = false;
      const src = item.viewerUrl || item.contentUrl || item.thumbnailUrl || "";
      im.onerror = () => {
        if (item.thumbnailUrl && im.src !== new URL(item.thumbnailUrl, location.origin).href) {
          im.src = item.thumbnailUrl;
        } else {
          stage.replaceChildren(el("p", "", T("Photo unavailable.", "ဓာတ်ပုံ မရနိုင်ပါ။")));
        }
      };
      im.src = src;
      stage.append(im);
    }
    updateMobileStory(item);
    window.JNMemoriesStore?.saveContinue?.(item.albumId || album?.id, item.id);
    if (showInfo) renderInfo(item);
    preload((index + 1) % items.length);
    preload((index - 1 + items.length) % items.length);
  }

  function step(delta){
    if (items.length < 2) return;
    index = (index + delta + items.length) % items.length;
    render();
  }

  const dist = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  stage.addEventListener("pointerdown", (e) => {
    if (e.target.tagName === "VIDEO") return;
    stage.setPointerCapture?.(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      dragStart = { x: e.clientX, y: e.clientY, tx, ty };
    } else if (pointers.size === 2) {
      pinchStart = { scale, d: dist() };
      dragStart = null;
    }
  });
  stage.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinchStart && pointers.size === 2) {
      scale = Math.max(1, Math.min(4, pinchStart.scale * (dist() / Math.max(1, pinchStart.d))));
      if (scale === 1) { tx = 0; ty = 0; }
      applyTransform();
    } else if (dragStart && scale > 1) {
      tx = dragStart.tx + (e.clientX - dragStart.x);
      ty = dragStart.ty + (e.clientY - dragStart.y);
      applyTransform();
    }
  });
  const endPointer = (e) => {
    if (!pointers.has(e.pointerId)) return;
    if (pointers.size === 1 && dragStart && scale === 1) {
      const dx = e.clientX - dragStart.x;
      const dy = e.clientY - dragStart.y;
      if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        step(dx < 0 ? 1 : -1);
      } else if (Math.abs(dx) < 8 && Math.abs(dy) < 8) {
        const now = Date.now();
        if (now - lastTap < 300) {
          scale = scale > 1 ? 1 : 2.2;
          tx = 0; ty = 0;
          applyTransform();
          lastTap = 0;
        } else {
          lastTap = now;
        }
      }
    }
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchStart = null;
    if (pointers.size === 0) dragStart = null;
  };
  stage.addEventListener("pointerup", endPointer);
  stage.addEventListener("pointercancel", endPointer);

  infoBtn.onclick = () => toggleInfo();
  mobileStory.onclick = () => toggleInfo(true);
  prevBtn.onclick = () => step(-1);
  nextBtn.onclick = () => step(1);
  closeBtn.onclick = () => close();

  const onKey = (e) => {
    if (e.target?.tagName === "INPUT" || e.target?.tagName === "TEXTAREA") return;
    if (e.key === "Escape") close();
    else if (e.key === "ArrowLeft") step(-1);
    else if (e.key === "ArrowRight") step(1);
    else if (e.key === "i" || e.key === "I") toggleInfo();
  };
  const onSessionKill = () => close();
  document.addEventListener("keydown", onKey);
  window.addEventListener("jn-session-change", onSessionKill);
  window.addEventListener("jn-session-expired", onSessionKill);

  const cleanup = () => {
    metaSeq++;
    document.removeEventListener("keydown", onKey);
    window.removeEventListener("jn-session-change", onSessionKill);
    window.removeEventListener("jn-session-expired", onSessionKill);
    root.querySelectorAll("video").forEach(v => { try { v.pause(); v.removeAttribute("src"); v.load(); } catch {} });
    root.remove();
    document.body.style.overflow = prevOverflow;
    try { window.scrollTo({ top: restoreScrollY, behavior: "instant" }); } catch {}
    try { restoreFocus?.focus?.({ preventScroll: true }); } catch {}
    onClose?.();
  };

  activeViewer = { cleanup };
  render();
  root.focus({ preventScroll: true });
  return { close };
}

window.JNMemoriesViewer = { open, close };
})();
