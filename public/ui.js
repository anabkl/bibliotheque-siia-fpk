export const el = (id) => document.getElementById(id);
export function make(tag, text = "", attrs = {}) {
  return Object.assign(
    document.createElement(tag),
    { textContent: text },
    attrs,
  );
}
export function button(text, click) {
  const b = make("button", text, { type: "button" });
  b.onclick = click;
  return b;
}
export function link(text, href) {
  return make("a", text, { href });
}
export const bytes = (n) =>
  n >= 1048576
    ? (n / 1048576).toLocaleString("fr-FR", { maximumFractionDigits: 1 }) +
      " Mo"
    : Math.ceil(n / 1024) + " Ko";
export const sum = (rows) => rows.reduce((n, x) => n + x.size, 0);
export const day = (s) =>
  new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "long",
    timeZone: "Africa/Casablanca",
  }).format(new Date(s.length === 10 ? s + "T12:00:00Z" : s));
export const field = (label, input) => {
  const l = make("label", label);
  l.append(input);
  return l;
};
export async function api(path, body, key) {
  let response;
  try {
    response = await fetch(
      "/api/" + path,
      body
        ? {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: "Bearer " + key,
            },
            body: JSON.stringify(body),
          }
        : { cache: "no-store" },
    );
  } catch {
    throw Error("Connexion interrompue. Veuillez réessayer.");
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || result == null)
    throw Error(result?.error || "Service indisponible. Veuillez réessayer.");
  return result;
}
export function sheet(title, nodes) {
  el("sheet-title").textContent = title;
  el("sheet-body").replaceChildren(...nodes);
  if (!el("sheet").open) el("sheet").showModal();
}
el("sheet-close").onclick = () => el("sheet").close();
let confirmAction;
export function ask(title, fields, run, confirm = "Confirmer") {
  el("action-title").textContent = title;
  el("fields").replaceChildren(...fields);
  el("action-key").value = "";
  el("action-status").textContent = "";
  el("confirm").textContent = confirm;
  confirmAction = run;
  el("action").showModal();
}
el("action-cancel").onclick = () => el("action").close();
el("action").onclose = () => {
  el("action-key").value = "";
  confirmAction = null;
};
el("action-form").onsubmit = async (e) => {
  e.preventDefault();
  if (el("confirm").disabled) return;
  const key = el("action-key").value;
  el("action-key").value = "";
  el("confirm").disabled = el("action-cancel").disabled = true;
  el("action-status").textContent = "Opération en cours…";
  try {
    await confirmAction(key);
    el("action").close();
  } catch (err) {
    el("action-status").textContent = err.message;
  } finally {
    el("confirm").disabled = el("action-cancel").disabled = false;
  }
};
el("action").oncancel = (e) => {
  if (el("confirm").disabled) e.preventDefault();
};
