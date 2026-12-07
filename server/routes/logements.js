const express = require("express");
const router = express.Router();
const L = require("../lib/listings");
const { q } = require("../lib/db");
const cal = require("../lib/calendar");

router.get("/logements", async (req, res, next) => {
  try {
    const budgetMaxCts = req.query.budget ? Math.round(Number(req.query.budget) * 100) : null;
    const filters = {
      ville: req.query.ville || "",
      cat: req.query.cat || "",
      sous: req.query.sous || "",
      budgetMaxCts: Number.isFinite(budgetMaxCts) && budgetMaxCts > 0 ? budgetMaxCts : null,
      q: String(req.query.q || "").slice(0, 100),
      cp: String(req.query.cp || "").replace(/\D/g, "").slice(0, 5),
      dispo: req.query.dispo === "1"
    };
    const results = await L.search(filters);
    const pins = results
      .filter(l => l.lat != null && l.lng != null)
      .map(l => ({ slug: l.slug, lat: l.lat, lng: l.lng, price: L.euros(l.loyer_mensuel_cts) }));
    res.render("pages/search", {
      title: res.locals.t("search.title"),
      results, filters, euros: L.euros,
      pins: JSON.stringify(pins),
      mapboxToken: process.env.MAPBOX_TOKEN || ""
    });
  } catch (e) { next(e); }
});

router.get("/logement/:slug", async (req, res, next) => {
  try {
    const l = await L.bySlug(req.params.slug);
    if (!l || l.status !== "published") return res.status(404).render("pages/404");
    const months = await cal.monthsModel(l.id, 3);
    // Image d'aperçu pour les liens partagés (WhatsApp, Facebook…) : 1re photo, en adresse absolue.
    const p0 = l.photos && l.photos[0];
    const origin = process.env.CANONICAL_HOST ? `https://${process.env.CANONICAL_HOST}` : `${req.protocol}://${req.get("host")}`;
    const ogImage = p0 ? (p0.url ? (/^https?:\/\//.test(p0.url) ? p0.url : origin + p0.url) : `${origin}/photo/${p0.id}`) : "";
    res.render("pages/listing", {
      months, ogImage,
      title: req.locale === "en" && l.title_en ? l.title_en : l.title_fr,
      metaDescription: (req.locale === "en" && l.description_en ? l.description_en : l.description_fr).slice(0, 155),
      l, euros: L.euros,
      mapboxToken: process.env.MAPBOX_TOKEN || ""
    });
  } catch (e) { next(e); }
});

router.get("/photo/:id", async (req, res, next) => {
  try {
    const rows = await q("SELECT data, mime FROM listing_photos WHERE id = $1", [req.params.id]);
    const p = rows[0];
    if (!p || !p.data) return res.status(404).send("Not found");
    res.set("Cache-Control", "public, max-age=31536000, immutable");
    res.type(p.mime || "image/jpeg").send(p.data);
  } catch (e) { next(e); }
});

module.exports = router;
