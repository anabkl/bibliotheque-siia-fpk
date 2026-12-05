import { el } from "./ui.js";
let session = 0,
  doc,
  task,
  renderTask,
  page = 1,
  zoom = 1,
  revision = 0;
async function draw() {
  const rev = ++revision;
  renderTask?.cancel();
  if (!doc) return;
  try {
    const pdfPage = await doc.getPage(page);
    if (rev !== revision || !doc) return;
    const base = pdfPage.getViewport({ scale: 1 });
    const ratio = Math.min(2, devicePixelRatio || 1);
    const viewport = pdfPage.getViewport({
      scale: Math.min(3, (el("paper").clientWidth || 320) / base.width) * zoom,
    });
    const canvas = el("page");
    canvas.width = Math.ceil(viewport.width * ratio);
    canvas.height = Math.ceil(viewport.height * ratio);
    canvas.style.width = viewport.width + "px";
    canvas.style.height = viewport.height + "px";
    el("pages").textContent = page + " / " + doc.numPages;
    el("prev").disabled = page === 1;
    el("next").disabled = page === doc.numPages;
    renderTask = pdfPage.render({
      canvasContext: canvas.getContext("2d"),
      viewport,
      transform: [ratio, 0, 0, ratio, 0, 0],
    });
    await renderTask.promise;
    if (rev === revision) el("pdf-state").textContent = "";
  } catch (err) {
    if (rev === revision && err.name !== "RenderingCancelledException")
      el("pdf-state").textContent =
        "Aperçu indisponible. Ouvrez le PDF dans un onglet.";
  }
}
export async function preview(row) {
  const current = ++session;
  el("viewer-title").textContent = row.title;
  el("original").href = row.url;
  el("viewer-download").href = row.downloadUrl;
  el("pages").textContent = "";
  el("pdf-state").textContent = "Chargement du PDF…";
  el("viewer").showModal();
  try {
    const pdfjs = await import("/vendor/pdf.min.mjs");
    if (session !== current) return;
    pdfjs.GlobalWorkerOptions.workerSrc = "/vendor/pdf.worker.min.mjs";
    task = pdfjs.getDocument({
      url: row.url,
      isEvalSupported: false,
      disableAutoFetch: true,
      disableStream: true,
    });
    const loaded = await task.promise;
    if (current !== session) return;
    doc = loaded;
    page = 1;
    zoom = 1;
    await draw();
  } catch {
    if (current === session)
      el("pdf-state").textContent =
        "Aperçu indisponible. Ouvrez le PDF dans un onglet.";
  }
}
el("prev").onclick = () => {
  if (doc && page > 1) {
    page--;
    draw();
  }
};
el("next").onclick = () => {
  if (doc && page < doc.numPages) {
    page++;
    draw();
  }
};
el("larger").onclick = () => {
  zoom = Math.min(2.5, zoom + 0.25);
  draw();
};
el("smaller").onclick = () => {
  zoom = Math.max(0.5, zoom - 0.25);
  draw();
};
el("fit").onclick = () => {
  zoom = 1;
  draw();
};
el("full").hidden = !document.fullscreenEnabled;
el("full").onclick = () => {
  (document.fullscreenElement
    ? document.exitFullscreen()
    : el("viewer").requestFullscreen()
  ).catch(() => {});
};
el("viewer-close").onclick = () => el("viewer").close();
el("viewer").onclose = () => {
  session++;
  revision++;
  renderTask?.cancel();
  task?.destroy();
  doc = task = renderTask = null;
  el("page").width = 0;
};
