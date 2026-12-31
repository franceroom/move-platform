// Coffre : chiffrement des pièces propriétaires (AES-256-GCM) avant écriture en base.
// Clé : DOCS_KEY si définie, sinon dérivée de SESSION_SECRET.
// ATTENTION : changer cette clé rend illisibles les pièces déjà déposées.
const crypto = require("crypto");

function key() {
  const secret = process.env.DOCS_KEY || process.env.SESSION_SECRET;
  if (!secret && process.env.NODE_ENV === "production") throw new Error("DOCS_KEY ou SESSION_SECRET manquant : dépôt de pièces refusé");
  return Buffer.from(crypto.hkdfSync("sha256", secret || "dev-secret-change-me", "move-docs", "v1", 32));
}
function seal(buf) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([Buffer.from([1]), iv, c.getAuthTag(), body]);
}
function open(buf) {
  if (buf[0] !== 1) throw new Error("format de pièce inconnu");
  const d = crypto.createDecipheriv("aes-256-gcm", key(), buf.subarray(1, 13));
  d.setAuthTag(buf.subarray(13, 29));
  return Buffer.concat([d.update(buf.subarray(29)), d.final()]);
}
// Signature courte pour les liens de désinscription.
const sign = (s) => crypto.createHmac("sha256", key()).update("unsub:" + s).digest("hex").slice(0, 32);
module.exports = { seal, open, sign };
