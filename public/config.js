export const modules = [
  "Administration des bases de données",
  "Apprentissage automatique avancé",
  "Intelligence artificielle par réseaux profonds",
  "Initiatives citoyennes et durabilité universitaire",
  "Statistique et analyse de données",
  "Python for DataScience",
  "Anglais",
];
export const maxBytes = 100 * 1024 * 1024;
export const archiveLimit = 128 * 1024 * 1024;
export const fold = (s) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
export const validTitle = (s) =>
  typeof s === "string" &&
  s.trim().length > 0 &&
  s.length <= 100 &&
  !/[<>/\\\u0000-\u001f\u007f]/.test(s) &&
  !/^\.+$/.test(s.trim());
export const uuid = (s) =>
  typeof s === "string" &&
  /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(s);
export const validDay = (s) =>
  typeof s === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s;

export const uploadPath = (id, filename) =>
  "uploads/" + id + "/" + encodeURIComponent(filename);
