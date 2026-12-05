import { createHash, timingSafeEqual } from "node:crypto";
const digest = (s) => createHash("sha256").update(s).digest();
export function authorized(req) {
  const key = process.env.LIBRARY_ADMIN_KEY;
  return Boolean(
    key &&
    timingSafeEqual(
      digest(req.headers.authorization || ""),
      digest("Bearer " + key),
    ),
  );
}

const failures = new Map();
export function protect(req, res) {
  const ip = String(
    req.headers["x-vercel-forwarded-for"] ||
      req.socket?.remoteAddress ||
      "local",
  ).split(",")[0];
  const now = Date.now(),
    limit = failures.get(ip);
  if (limit?.until > now && limit.count >= 12) {
    res.setHeader("Retry-After", Math.ceil((limit.until - now) / 1000));
    res
      .status(429)
      .json({ error: "Trop de tentatives. Réessayez dans une minute." });
    return false;
  }
  if (authorized(req)) return true;
  if (failures.size > 5000)
    for (const [k, v] of failures) if (v.until <= now) failures.delete(k);
  failures.set(
    ip,
    limit?.until > now
      ? { ...limit, count: limit.count + 1 }
      : { until: now + 60000, count: 1 },
  );
  res.status(403).json({ error: "Clé administrateur incorrecte." });
  return false;
}
