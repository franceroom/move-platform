// Import des biens de properties.france-room.fr (relevé du 02/12/2026, db/import/properties-2026-12-02.json).
// Idempotent : chaque bien porte source_ref = "properties:<id WordPress>" ; un bien déjà importé est ignoré.
// Les photos sont téléchargées côté serveur, redimensionnées (1600 px max, JPEG) et stockées en base.
const fs = require("fs");
const path = require("path");
const { q } = require("./db");

const FILE = path.join(__dirname, "..", "..", "db", "import", "properties-2026-12-02.json");
const MAX_PHOTOS = 15;
const state = { running: false, done: 0, total: 0, created: 0, skipped: 0, photos: 0, errors: [], startedAt: null, finishedAt: null };

function slugify(s) {
  return s.toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
}
const stripEmoji = (s) => String(s || "").replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "").replace(/\s{2,}/g, " ").trim();

function ville(v) {
  const s = String(v || "").toLowerCase();
  if (s.includes("paris")) return "paris";
  if (s.includes("cyr")) return "saint-cyr-sur-mer";
  if (s.includes("ciotat")) return "la-ciotat";
  return "marseille";
}
function quartier(title, v) {
  const t = String(title);
  let m = t.match(/\b13(0\d\d)\b/) || t.match(/\b75(0\d\d)\b/);
  if (m) return `${Number(m[1])}e`;
  m = t.match(/(?:Marseille|Paris)\s*(\d{1,2})\s*(?:e|ᵉ|ème)?\b/i) || String(v || "").match(/\b(\d{1,2})\b/);
  return m ? `${Number(m[1])}e` : "";
}
function subcategory(title) {
  if (/villa|maison/i.test(title)) return "maison";
  if (/studio/i.test(title)) return "studio";
  return "appartement";
}

async function fetchPhoto(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return resize(Buffer.from(await r.arrayBuffer()));
}
function resize(buf) {
  const sharp = require("sharp");
  return sharp(buf).rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 78, mozjpeg: true }).toBuffer();
}

async function importOne(p) {
  const ref = `properties:${p.wp_id}`;
  const exists = await q("SELECT id FROM listings WHERE source_ref = $1", [ref]);
  if (exists.length) { state.skipped++; return; }
  const title = stripEmoji(p.title).replace(/\s*[|]\s*/g, " – ");
  let slug = slugify(title) || `logement-${p.wp_id}`;
  if ((await q("SELECT 1 FROM listings WHERE slug = $1", [slug])).length) slug = `${slug}-${p.wp_id}`;
  const desc = [stripEmoji(p.desc), p.quartier ? `Le quartier : ${stripEmoji(p.quartier)}` : ""].filter(Boolean).join("\n\n");
  const rows = await q(
    `INSERT INTO listings (slug, status, title_fr, description_fr, category, subcategory, ville, quartier, surface_m2,
       meuble, charges_comprises, type_de_bail, loyer_mensuel_cts, min_months, source_ref)
     VALUES ($1,'published',$2,$3,'appartement_maison',$4,$5,$6,$7,TRUE,TRUE,'selon_situation',$8,1,$9) RETURNING id`,
    [slug, title, desc, subcategory(title), ville(p.ville), quartier(p.title, p.ville),
     p.surface ? Number(p.surface) : null, Math.round(Number(String(p.loyer).replace(/\s/g, "")) * 100), ref]);
  const id = rows[0].id;
  state.created++;
  let pos = 0;
  for (const url of (p.imgs || []).slice(0, MAX_PHOTOS)) {
    try {
      const data = await fetchPhoto(url);
      await q("INSERT INTO listing_photos (listing_id, url, alt, position, data, mime) VALUES ($1,'',$2,$3,$4,'image/jpeg')",
        [id, `${title} — photo ${pos + 1}`, pos, data]);
      pos++; state.photos++;
    } catch (e) { state.errors.push(`#${p.wp_id} photo ${url.split("/").pop()} : ${e.message}`); }
  }
  // Pas de photo récupérée : l'annonce reste en brouillon plutôt que d'être publiée vide.
  if (pos === 0) await q("UPDATE listings SET status = 'draft' WHERE id = $1", [id]);
}

function start() {
  if (state.running) return false;
  const items = JSON.parse(fs.readFileSync(FILE, "utf8"));
  Object.assign(state, { running: true, done: 0, total: items.length, created: 0, skipped: 0, photos: 0, errors: [], startedAt: new Date(), finishedAt: null });
  (async () => {
    for (const p of items) {
      try { await importOne(p); } catch (e) { state.errors.push(`#${p.wp_id} : ${e.message}`); }
      state.done++;
    }
    state.running = false; state.finishedAt = new Date();
    console.log("[import-properties] terminé", JSON.stringify({ ...state, errors: state.errors.length }));
  })();
  return true;
}

module.exports = { start, state, resize, slugify, ville, quartier, subcategory };
