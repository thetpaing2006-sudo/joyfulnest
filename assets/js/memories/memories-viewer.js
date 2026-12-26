/* MEM-001: Serene Fullscreen Photo & Video Viewer with 5-line Cinematic Overlay.
 * Minimal top bar (count + single Close button only — swipe / keyboard to navigate).
 * Bottom overlay: Caption -> Story -> hairline divider -> Location -> Date -> Time,
 * plus quiet inline Edit sheet for Caption/Story/Location on editable memories.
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
  s.setAttribute("stroke-width", "1.75");
  s.setAttribute("stroke-linecap", "round");
  s.setAttribute("stroke-linejoin", "round");
  s.innerHTML = path;
  return s;
}

function formatDate(ymd){
  if (typeof ymd !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(ymd)) return "";
  try {
    return new Intl.DateTimeFormat(isMM() ? "my-MM" : "en-GB", {
      day: "numeric", month: "long", year: "numeric"
    }).format(new Date(ymd.slice(0, 10) + "T12:00:00"));
  } catch { return ymd.slice(0, 10); }
}

function formatTime(t){
  if (typeof t !== "string" || !/^\d{1,2}:\d{2}/.test(t)) return "";
  const [hh, mm] = t.split(":").map(Number);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return "";
  try {
    const d = new Date(2026, 0, 1, hh, mm);
    return new Intl.DateTimeFormat(isMM() ? "my-MM" : "en-US", {
      hour: "numeric", minute: "2-digit"
    }).format(d);
  } catch { return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`; }
}

function open({ items = [], startIndex = 0, album = null, onChanged = null, onClose = null } = {}){
  close();
  if (!Array.isArray(items) || !items.length) return null;
  const restoreScrollY = window.scrollY;
  const restoreFocus = document.activeElement;
  const startIdentity = window.JNMemoriesStore?.currentIdentity?.() || "";
  let index = Math.max(0, Math.min(items.length - 1, startIndex));
  let scale = 1, tx = 0, ty = 0;
  let lastTap = 0;
  const pointers = new Map();
  let dragStart = null, pinchStart = null;
  let editSheet = null;

  const root = el("div", "jn-mem-viewer");
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", T("Photo viewer", "ဓာတ်ပုံကြည့်ရန်"));
  root.tabIndex = -1;

  // Quiet top bar: subtle count left + single × close button right (no prev/next clutter!)
  const top = el("div", "jn-mem-viewer-top");
  const counter = el("span", "jn-mem-viewer-count");
  const closeBtn = el("button", "jn-mem-icon-btn");
  closeBtn.type = "button";
  closeBtn.title = T("Close", "ပိတ်ရန်");
  closeBtn.setAttribute("aria-label", T("Close viewer", "ပိတ်ရန်"));
  closeBtn.append(icon('<path d="M6 6l12 12M18 6 6 18"/>'));
  top.append(counter, closeBtn);

  const stage = el("div", "jn-mem-viewer-stage");
  const overlay = el("div", "jn-mem-viewer-overlay");
  root.append(top, stage, overlay);
  document.body.append(root);
  const prevOverflow = document.body.style.overflow === "hidden" ? "" : document.body.style.overflow;
  document.body.style.overflow = "hidden";
  document.documentElement.style.overflow = "hidden";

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

  function closeEditSheet(){
    if (editSheet) { editSheet.remove(); editSheet = null; }
  }

  function openEditSheet(item){
    closeEditSheet();
    const isLegacy = item.storageAdapter === "legacy";
    const sheet = el("div", "jn-mem-edit-sheet");
    const form = el("form", "jn-mem-edit-sheet-form");

    const head = el("div", "jn-mem-sheet-head");
    head.append(el("h3", "jn-mem-story-title", T("Edit memory", "အမှတ်တရ ပြင်ရန်")));
    const doneBtn = el("button", "jn-mem-icon-btn");
    doneBtn.type = "button";
    doneBtn.setAttribute("aria-label", T("Close edit", "ပိတ်ရန်"));
    doneBtn.append(icon('<path d="M6 6l12 12M18 6 6 18"/>'));
    doneBtn.onclick = closeEditSheet;
    head.append(doneBtn);
    form.append(head);

    let capInput = null, storyInput = null;
    if (isLegacy) {
      form.append(el("label", "jn-mem-edit-label", T("Caption", "ပုံစာ")));
      capInput = el("input");
      capInput.maxLength = 500;
      capInput.value = item.caption || "";
      capInput.placeholder = T("A short title for this memory…", "ပုံလေးရဲ့ ခေါင်းစဉ်တိုလေး…");
      form.append(capInput);

      form.append(el("label", "jn-mem-edit-label", T("Story", "ဇာတ်လမ်း")));
      storyInput = el("textarea");
      storyInput.rows = 4;
      storyInput.maxLength = 5000;
      storyInput.value = item.story || "";
      storyInput.placeholder = T("Write the moment behind this photo…", "ဒီပုံလေးရဲ့ အမှတ်တရ ဇာတ်လမ်းလေး ရေးထားပါ…");
      form.append(storyInput);
    }

    form.append(el("label", "jn-mem-edit-label", T("Location", "တည်နေရာ")));
    const locInput = el("input");
    locInput.maxLength = 250;
    locInput.value = item.photoLocation || "";
    locInput.placeholder = T("Where was this taken?", "ဘယ်နေရာမှာ ရိုက်ခဲ့တာလဲ?");
    form.append(locInput);

    const hideLabel = el("label", "jn-mem-edit-check");
    const hideChk = el("input");
    hideChk.type = "checkbox";
    hideChk.checked = item.locationHidden === true;
    hideLabel.append(hideChk, el("span", "", T("Hide location", "တည်နေရာ ဖျောက်ရန်")));
    form.append(hideLabel);

    const status = el("small", "jn-mem-edit-status");
    status.setAttribute("role", "status");

    const row = el("div", "jn-mem-edit-btns");
    const saveBtn = el("button", "jn-mem-btn is-primary", T("Save", "သိမ်းရန်"));
    saveBtn.type = "submit";
    const cancelBtn = el("button", "jn-mem-btn is-ghost", T("Cancel", "မလုပ်တော့ပါ"));
    cancelBtn.type = "button";
    cancelBtn.onclick = closeEditSheet;
    row.append(saveBtn, cancelBtn);

    if (item.canDelete && window.JNMemoriesStore) {
      const delBtn = el("button", "jn-mem-btn is-danger", T("Delete", "ဖျက်ရန်"));
      delBtn.type = "button";
      delBtn.style.marginLeft = "auto";
      delBtn.onclick = async () => {
        if (!confirm(T("Delete this memory?", "ဤအမှတ်တရကို ဖျက်မည်လား။"))) return;
        delBtn.disabled = true;
        try {
          await window.JNMemoriesStore.deletePhoto(item);
          items.splice(index, 1);
          closeEditSheet();
          onChanged?.();
          if (!items.length) { close(); return; }
          index = Math.min(index, items.length - 1);
          render();
        } catch (err) {
          status.textContent = err?.message || T("Could not delete.", "ဖျက်၍မရပါ။");
          delBtn.disabled = false;
        }
      };
      row.append(delBtn);
    }

    form.append(row, status);
    form.onsubmit = async (e) => {
      e.preventDefault();
      saveBtn.disabled = true;
      status.textContent = "";
      try {
        const patch = { photoLocation: locInput.value.trim(), locationHidden: hideChk.checked };
        if (capInput) patch.caption = capInput.value.trim();
        if (storyInput) patch.story = storyInput.value.trim();
        await window.JNMemoriesStore.updatePhotoMetadata(item, patch);
        if (capInput) item.caption = capInput.value.trim();
        if (storyInput) item.story = storyInput.value.trim();
        item.photoLocation = locInput.value.trim();
        item.locationHidden = hideChk.checked;
        closeEditSheet();
        renderOverlay(item);
        onChanged?.();
      } catch (err) {
        status.textContent = err?.message || T("Could not save.", "သိမ်း၍မရပါ။");
      } finally {
        saveBtn.disabled = false;
      }
    };

    sheet.append(form);
    sheet.onclick = (e) => { if (e.target === sheet) closeEditSheet(); };
    root.append(sheet);
    editSheet = sheet;
    (storyInput && !item.story && item.caption ? storyInput : (capInput || locInput)).focus?.();
  }

  function renderOverlay(item){
    overlay.replaceChildren();
    const inner = el("div", "jn-mem-viewer-overlay-inner");

    // Line 1: Caption (title)
    if (item.caption) inner.append(el("p", "jn-mem-ov-caption", item.caption));
    // Line 2: Story (if present)
    if (item.story) inner.append(el("p", "jn-mem-ov-story", item.story));

    const locText = !item.locationHidden && item.photoLocation ? item.photoLocation : "";
    const dateText = formatDate(item.photoDate);
    const timeText = formatTime(item.photoTime);
    const hasMeta = !!(locText || dateText || timeText);

    // Subtle hairline divider between Story and Location/Date/Time
    if (hasMeta && (item.caption || item.story)) {
      inner.append(el("div", "jn-mem-ov-divider"));
    }

    const metaRow = el("div", "jn-mem-ov-meta-row");
    const metaLines = el("div", "jn-mem-ov-meta-lines");
    // Line 3: Location
    if (locText) metaLines.append(el("p", "jn-mem-ov-line is-loc", locText));
    // Line 4: Date
    if (dateText) metaLines.append(el("p", "jn-mem-ov-line", dateText));
    // Line 5: Time
    if (timeText) metaLines.append(el("p", "jn-mem-ov-line", timeText));
    metaRow.append(metaLines);

    // Quiet inline Edit trigger right inside the bottom overlay (only when editable)
    if (item.canEdit && window.JNMemoriesStore) {
      const editLink = el("button", "jn-mem-ov-edit", item.story ? T("Edit", "ပြင်ရန်") : T("Write story", "ဇာတ်လမ်း ရေးရန်"));
      editLink.type = "button";
      editLink.onclick = (e) => { e.stopPropagation(); openEditSheet(item); };
      metaRow.append(editLink);
    }

    inner.append(metaRow);
    overlay.append(inner);
  }

  function render(){
    if (startIdentity && window.JNMemoriesStore?.currentIdentity?.() !== startIdentity) { close(); return; }
    closeEditSheet();
    resetZoom();
    const item = items[index];
    counter.textContent = `${index + 1} / ${items.length}`;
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
    renderOverlay(item);
    if (item.storageAdapter === "v2" && (!item.photoDate || !item.photoLocation)) {
      const targetId = item.id;
      window.JNMemoriesStore?.fetchPhotoMetadata?.(item)?.then(meta => {
        if (meta && activeViewer && items[index]?.id === targetId) {
          renderOverlay(items[index]);
        }
      }).catch(() => {});
    }
    window.JNMemoriesStore?.saveContinue?.(item.albumId || album?.id, item.id);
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
    try { stage.setPointerCapture?.(e.pointerId); } catch {}
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) dragStart = { x: e.clientX, y: e.clientY, tx, ty };
    else if (pointers.size === 2) { pinchStart = { scale, d: dist() }; dragStart = null; }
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
          scale = scale > 1 ? 1 : 2.2; tx = 0; ty = 0; applyTransform(); lastTap = 0;
        } else { lastTap = now; }
      }
    }
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchStart = null;
    if (pointers.size === 0) dragStart = null;
  };
  stage.addEventListener("pointerup", endPointer);
  stage.addEventListener("pointercancel", endPointer);

  closeBtn.onclick = () => close();

  const onKey = (e) => {
    if (e.target?.tagName === "INPUT" || e.target?.tagName === "TEXTAREA") return;
    if (e.key === "Escape") { if (editSheet) closeEditSheet(); else close(); }
    else if (e.key === "ArrowLeft") step(-1);
    else if (e.key === "ArrowRight") step(1);
  };
  const onSessionKill = () => close();
  document.addEventListener("keydown", onKey);
  window.addEventListener("jn-session-change", onSessionKill);
  window.addEventListener("jn-session-expired", onSessionKill);

  const cleanup = () => {
    closeEditSheet();
    document.removeEventListener("keydown", onKey);
    window.removeEventListener("jn-session-change", onSessionKill);
    window.removeEventListener("jn-session-expired", onSessionKill);
    root.querySelectorAll("video").forEach(v => { try { v.pause(); v.removeAttribute("src"); v.load(); } catch {} });
    root.remove();
    document.body.style.overflow = prevOverflow;
    document.documentElement.style.overflow = "";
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
