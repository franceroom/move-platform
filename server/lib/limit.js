// Limiteur d'essais en mémoire (une seule instance Render).
const hits = new Map();
function allow(key, max, minutes) {
  const now = Date.now(), t = hits.get(key);
  if (!t || t.until < now) { hits.set(key, { n: 1, until: now + minutes * 60000 }); return true; }
  t.n += 1;
  return t.n <= max;
}
const reset = (key) => hits.delete(key);
setInterval(() => { const n = Date.now(); for (const [k, v] of hits) if (v.until < n) hits.delete(k); }, 600000).unref();
const ipOf = (req) => req.headers["cf-connecting-ip"] || req.ip || "?";
module.exports = { allow, reset, ipOf };
