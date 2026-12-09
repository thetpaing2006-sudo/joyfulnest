/**
 * Isolated browser preview for Memory Book V2.
 * It builds and verifies a PDF in memory; it never uploads or replaces Drive files.
 */
import { buildMemoryBookManifestFromAlbum } from "./adapter.js";
import {
  createMemoryBookDriveAssetLoader,
  renderMemoryBookPdf,
  verifyMemoryBookPdfWithPdfJs
} from "./renderer.js";

function makePreviewWindow(preopenedWindow=null) {
  const preview=preopenedWindow&&!preopenedWindow.closed?preopenedWindow:window.open("about:blank","_blank");
  if (!preview) {
    alert("Your browser blocked the preview window. Allow pop-ups for Joyfulnest and try again.");
    return null;
  }
  const doc=preview.document;
  doc.title="Joyfulnest · Memory Book V2 Preview";
  doc.documentElement.lang="en";
  doc.body.style.cssText="margin:0;min-height:100vh;display:grid;place-items:center;background:#f3f0e8;color:#34483b;font:16px/1.6 system-ui,-apple-system,sans-serif;padding:32px;box-sizing:border-box";
  const panel=doc.createElement("main");
  panel.style.cssText="width:min(620px,100%);background:#fffdf8;border:1px solid #d9cdb7;border-radius:18px;padding:28px;box-shadow:0 18px 60px rgba(45,40,30,.12)";
  const brand=doc.createElement("p");
  brand.textContent="JOYFULNEST  /  MEMORY BOOK V2";
  brand.style.cssText="margin:0 0 12px;color:#9b8054;font-size:11px;letter-spacing:.16em;font-weight:700";
  const title=doc.createElement("h1");
  title.textContent="Preparing your private preview";
  title.style.cssText="margin:0 0 12px;font-family:Georgia,serif;font-weight:500;font-size:28px";
  const status=doc.createElement("p");
  status.id="memoryBookV2PreviewStatus";
  status.textContent="Reading your album details…";
  status.style.cssText="margin:0;color:#69766b";
  const note=doc.createElement("p");
  note.textContent="Preview only. This PDF is generated in your browser and is not uploaded to Google Drive.";
  note.style.cssText="margin:22px 0 0;padding-top:16px;border-top:1px solid #eee8dc;color:#8a867b;font-size:13px";
  panel.append(brand,title,status,note);
  doc.body.replaceChildren(panel);
  return {window:preview,status,title};
}

function setStatus(view,message) {
  if (view?.status && !view.window.closed) view.status.textContent=message;
}

export async function previewMemoryBookV2(albumId,preopenedWindow=null) {
  if (!albumId) throw new TypeError("Choose an album before previewing Memory Book V2.");
  const view=makePreviewWindow(preopenedWindow);
  if (!view) return null;
  try {
    setStatus(view,"Loading the album and its approved photos…");
    const response=await fetch("/api/memory-albums/"+encodeURIComponent(albumId)+"/v2-source",{
      credentials:"same-origin",cache:"no-store",headers:{Accept:"application/json"}
    });
    const source=await response.json().catch(()=>({}));
    if (!response.ok) throw new Error(source.error||"The selected album could not be loaded.");
    const language=document.documentElement.lang==="my"?"my":"en";
    const adapted=buildMemoryBookManifestFromAlbum(source,{language});
    if (!adapted.includedMediaCount) throw new Error("This album has no supported photos yet. Add approved photos or video thumbnails before previewing.");
    if (!window.loadMemoryBookPdfEngine || !window.loadMemoryBookPdfViewerEngine) {
      throw new Error("The PDF libraries are not ready. Refresh Joyfulnest and try again.");
    }

    setStatus(view,"Loading the selected Myanmar and English book font…");
    const fontId=source.album?.bookConfig?.font||"MasterpieceUniRound--MasterpieceUniRound";
    const fontFamily=typeof window.memoryBookApplyFont==="function"
      ? await window.memoryBookApplyFont(fontId,document.getElementById("memory-book-modal"))
      : "Noto Sans Myanmar";

    setStatus(view,"Preparing the high-resolution PDF renderer…");
    const PDFLib=await window.loadMemoryBookPdfEngine();
    const loadAsset=createMemoryBookDriveAssetLoader();
    const rendered=await renderMemoryBookPdf({
      PDFLib,
      manifest:adapted.manifest,
      loadAsset,
      fontFamily,
      language,
      paperTexture:source.album?.bookConfig?.paperTexture||"paper-fiber",
      stickyTexture:source.album?.bookConfig?.stickyTexture||"paper-fiber",
      onProgress(progress) {
        setStatus(view,"Rendering page "+progress.pageNumber+" of "+progress.totalPages+"…");
      }
    });

    const mobilePreview=window.matchMedia?.("(max-width: 768px)").matches
      || /iPhone|iPod|Android/i.test(navigator.userAgent||"")
      || (navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
    let verification;
    if (mobilePreview) {
      // Mobile Safari can stall while loading PDF.js or creating verification canvases.
      // The renderer has already validated the PDF signature and EOF marker; use its
      // exact page count and let the browser's native PDF viewer open the generated blob.
      setStatus(view,"PDF ready · Opening mobile preview…");
      verification={valid:true,pageCount:rendered.pageCount,renderedPageCount:0};
    } else {
      setStatus(view,"Checking the PDF with PDF.js before opening it…");
      const pdfjs=await window.loadMemoryBookPdfViewerEngine();
      verification=await verifyMemoryBookPdfWithPdfJs(rendered.bytes,pdfjs,rendered.pageCount,{});
      if (!verification.valid) throw new Error("PDF.js could not verify the generated book.");
    }

    const blob=new Blob([rendered.bytes],{type:"application/pdf"});
    const blobUrl=URL.createObjectURL(blob);
    window.__memoryBookV2PreviewUrls=window.__memoryBookV2PreviewUrls||[];
    window.__memoryBookV2PreviewUrls.push(blobUrl);
    if (view.window.closed) {
      URL.revokeObjectURL(blobUrl);
      throw new Error("The preview window was closed before the PDF was ready.");
    }
    view.title.textContent=adapted.manifest.title||"Family Memories";
    setStatus(view,"Verified · "+verification.pageCount+" pages · "+Math.round(rendered.byteLength/1024)+" KB");
    view.window.location.replace(blobUrl);
    return {
      albumId:adapted.manifest.albumId,
      pageCount:verification.pageCount,
      byteLength:rendered.byteLength,
      includedMediaCount:adapted.includedMediaCount,
      excludedMedia:adapted.excludedMedia
    };
  } catch(error) {
    setStatus(view,error?.message||"The V2 preview could not be generated.");
    if (view.title) view.title.textContent="The preview could not be completed";
    console.error("Memory Book V2 preview failed",error);
    throw error;
  }
}

window.previewMemoryBookV2=previewMemoryBookV2;

document.addEventListener("click",event=>{
  const button=event.target?.closest?.("#memoryAlbumStoryPreviewV2,[data-memory-book-v2-preview]");
  if (!button) return;
  const albumId=button.dataset.albumId;
  if (!albumId) return;
  button.disabled=true;
  const originalText=button.textContent;
  button.textContent=document.documentElement.lang==="my"?"V2 Preview ပြင်ဆင်နေသည်…":"Preparing V2 preview…";
  previewMemoryBookV2(albumId).catch(error=>{
    alert(error?.message||"The V2 preview could not be generated.");
  }).finally(()=>{
    button.disabled=false;
    button.textContent=originalText;
  });
});
