/* MEM-001: Unified Fullscreen Photo & Video Viewer for Memories.
 * Supports Legacy & Photo V2 seamlessly, pinch/double-tap zoom, swipe,
 * keyboard nav, adjacent preloading, metadata sheet, conversation & edit.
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

function open({ items = [], startIndex = 0, album = null, onChanged = null, onClose = null } = {}){
  close();
  if (!Array.isArray(items) || !items.length) return null;
  const restoreScrollY = window.scrollY;
  const restoreFocus = document.activeElement;
  const startIdentity = window.JNMemoriesStore?.currentIdentity?.() || "";
  let index = Math.max(0, Math.min(items.length - 1, startIndex));
  let showInfo = false;
  let scale = 1, tx = 0, ty = 0;
  let lastTap = 0;
  const pointers = new Map();
  let dragStart = null, pinchStart = null;
  let metaSeq = 0;

  const root = el("div", "jn-mem-viewer");
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", T("Photo viewer", "ဓာတ်ပုံကြည့်ရန်"));
  root.tabIndex = -1;

  const top = el("div", "jn-mem-viewer-top");
  const counter = el("span", "jn-mem-viewer-count");
  const topActions = el("div", "jn-mem-viewer-top-actions");
  const infoBtn = el("button", "jn-mem-icon-btn");
  infoBtn.type = "button";
  infoBtn.title = T("Details", "အချက်အလက်");
  infoBtn.setAttribute("aria-label", T("Photo details", "ဓာတ်ပုံအချက်အလက်"));
  infoBtn.append(icon('<circle cx="12" cy="12" r="9"/><path d="M12 10v6M12 7h.01"/>'));
  const closeBtn = el("button", "jn-mem-icon-btn");
  closeBtn.type = "button";
  closeBtn.title = T("Close", "ပိတ်ရန်");
  closeBtn.setAttribute("aria-label", T("Close viewer", "ပိတ်ရန်"));
  closeBtn.append(icon('<path d="M6 6l12 12M18 6 6 18"/>'));
  topActions.append(infoBtn, closeBtn);
  top.append(counter, topActions);

  const stage = el("div", "jn-mem-viewer-stage");
  const info = el("aside", "jn-mem-viewer-info");
  info.hidden = true;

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

  root.append(top, stage, info, nav);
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

  function renderInfo(item){
    info.replaceChildren();
    const myMetaSeq = ++metaSeq;
    const title = el("h3", "", item.caption || album?.name || T("Family memory", "မိသားစုအမှတ်တရ"));
    info.append(title);
    if (item.story) info.append(el("p", "", item.story));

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
    };
    renderMetaRows();
    info.append(list);

    if (item.storageAdapter === "v2") {
      window.JNMemoriesStore?.fetchPhotoMetadata?.(item).then(meta => {
        if (meta && myMetaSeq === metaSeq && activeViewer) renderMetaRows(meta);
      }).catch(() => {});
    }

    const actions = el("div", "");
    actions.style.cssText = "display:flex;gap:8px;flex-wrap:wrap";
    if (item.canEdit && window.JNMemoriesStore) {
      const editBtn = el("button", "jn-mem-btn is-ghost", T("Edit details", "အချက်အလက် ပြင်ရန်"));
      editBtn.type = "button";
      editBtn.onclick = () => {
        const existing = info.querySelector(".jn-mem-viewer-edit-form");
        if (existing) { existing.remove(); return; }
        const form = el("form", "jn-mem-viewer-edit-form");
        const capInput = item.storageAdapter === "legacy" ? el("textarea") : null;
        if (capInput) { capInput.rows = 2; capInput.maxLength = 500; capInput.value = item.caption || ""; capInput.placeholder = T("Caption", "ပုံစာ"); form.append(capInput); }
        const locInput = el("input");
        locInput.maxLength = 250;
        locInput.value = item.photoLocation || "";
        locInput.placeholder = T("Location", "တည်နေရာ");
        const hideLabel = el("label", "");
        hideLabel.style.cssText = "display:flex;gap:8px;align-items:center;font-size:12.5px";
        const hideChk = el("input");
        hideChk.type = "checkbox";
        hideChk.checked = item.locationHidden === true;
        hideLabel.append(hideChk, el("span", "", T("Hide location", "တည်နေရာ ဖျောက်ရန်")));
        const saveMsg = el("small", "");
        saveMsg.setAttribute("role", "status");
        const saveBtn = el("button", "jn-mem-btn is-primary", T("Save", "သိမ်းရန်"));
        saveBtn.type = "submit";
        form.append(locInput, hideLabel, saveBtn, saveMsg);
        form.onsubmit = async (e) => {
          e.preventDefault();
          saveBtn.disabled = true;
          try {
            const patch = { photoLocation: locInput.value.trim(), locationHidden: hideChk.checked };
            if (capInput) patch.caption = capInput.value.trim();
            await window.JNMemoriesStore.updatePhotoMetadata(item, patch);
            if (capInput) item.caption = capInput.value.trim();
            item.photoLocation = locInput.value.trim();
            item.locationHidden = hideChk.checked;
            saveMsg.textContent = T("Saved.", "သိမ်းပြီးပါပြီ။");
            captionBar.textContent = item.caption || "";
            renderMetaRows();
            onChanged?.();
          } catch (err) {
            saveMsg.textContent = err?.message || T("Could not save.", "သိမ်း၍မရပါ။");
          } finally {
            saveBtn.disabled = false;
          }
        };
        info.append(form);
      };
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

    if (item.storageAdapter === "legacy" && typeof window.JoyfulnestMountMemoryConversation === "function") {
      const convoHost = el("div", "jn-memory-conversation");
      info.append(convoHost);
      try { window.JoyfulnestMountMemoryConversation(item, convoHost); } catch {}
    }
  }

  function render(){
    if (startIdentity && window.JNMemoriesStore?.currentIdentity?.() !== startIdentity) { close(); return; }
    resetZoom();
    const item = items[index];
    counter.textContent = `${index + 1} / ${items.length}`;
    captionBar.textContent = item.caption || "";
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

  infoBtn.onclick = () => {
    showInfo = !showInfo;
    info.hidden = !showInfo;
    root.classList.toggle("has-info", showInfo);
    if (showInfo) renderInfo(items[index]);
  };
  prevBtn.onclick = () => step(-1);
  nextBtn.onclick = () => step(1);
  closeBtn.onclick = () => close();

  const onKey = (e) => {
    if (e.target?.tagName === "INPUT" || e.target?.tagName === "TEXTAREA") return;
    if (e.key === "Escape") close();
    else if (e.key === "ArrowLeft") step(-1);
    else if (e.key === "ArrowRight") step(1);
    else if (e.key === "i" || e.key === "I") infoBtn.click();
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
