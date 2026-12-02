const express = require("express");
const router = express.Router();
const { q } = require("../lib/db");
const legal = require("../lib/legal");
const { faq } = require("../lib/faq");
const mailer = require("../lib/mailer");

// Destinataire des notifications (candidatures, messages de contact) : variable d'environnement Render NOTIFY_EMAIL.
const NOTIFY_EMAIL = process.env.NOTIFY_EMAIL || "";
const isEmail = (s) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s);
const clean = (v, max = 200) => String(v || "").trim().slice(0, max);

async function notify(subject, lines) {
  if (!NOTIFY_EMAIL) return console.log("[notify] NOTIFY_EMAIL non défini —", subject);
  try { await mailer.send({ to: NOTIFY_EMAIL, subject, text: lines.filter(Boolean).join("\n") }); }
  catch (e) { console.error("[notify]", e.message); }
}

// ── Anciennes adresses du site WordPress move.immo → nouvelles pages (301) ──
const LEGACY = {
  "/home": "/", "/accueil": "/",
  "/je-suis-proprietaire": "/confier-mon-bien", "/i-am-a-owner": "/confier-mon-bien",
  "/je-suis-locataire": "/logements", "/i-am-a-tenant": "/logements",
  "/qui-sommes-nous": "/a-propos", "/about": "/a-propos",
  "/faq-proprietaires": "/faq#proprietaires", "/faq-owners": "/faq#proprietaires",
  "/faq-locataires": "/faq#locataires", "/faq-tenants": "/faq#locataires",
  "/contact-us": "/contact",
  "/news": "https://france-room.fr/actus/", "/blog": "https://france-room.fr/actus/"
};
router.use((req, res, next) => {
  const p = req.path.replace(/\/+$/, "") || "/";
  if (LEGACY[p]) return res.redirect(301, LEGACY[p]);
  next();
});

router.get("/", (req, res) => res.render("pages/home"));

// ── Confier mon bien (candidature propriétaire → owner_leads) ──
router.get("/confier-mon-bien", (req, res) => {
  res.render("pages/owners", { title: res.locals.t("owners.title"), sent: req.query.ok === "1", errors: null, form: {} });
});

router.post("/confier-mon-bien", async (req, res, next) => {
  try {
    const f = {
      nom: clean(req.body.nom),
      email: clean(req.body.email).toLowerCase(),
      phone: clean(req.body.phone, 40),
      ville: clean(req.body.ville),
      typologie: clean(req.body.typologie, 60),
      surface: clean(req.body.surface, 10),
      disponibilite: clean(req.body.disponibilite, 60),
      adresse: clean(req.body.adresse, 300),
      message: clean(req.body.message, 4000)
    };
    if (req.body.website) return res.redirect("/confier-mon-bien?ok=1#candidater");
    if (!f.nom || !isEmail(f.email)) {
      return res.status(400).render("pages/owners", { title: res.locals.t("owners.title"), sent: false, errors: res.locals.t("owners.form.error"), form: f });
    }
    const details = [
      f.typologie && `Type : ${f.typologie}`,
      f.surface && `Surface : ${f.surface} m²`,
      f.disponibilite && `Disponibilité : ${f.disponibilite}`,
      f.adresse && `Adresse : ${f.adresse}`
    ].filter(Boolean).join(" · ");
    const message = [details, f.message].filter(Boolean).join("\n");
    await q("INSERT INTO owner_leads (nom, email, phone, ville, message, source) VALUES ($1,$2,$3,$4,$5,'proprietaire')",
      [f.nom, f.email, f.phone, f.ville, message]);
    await notify(`MOVE — nouvelle candidature propriétaire : ${f.nom}`,
      [`Nom : ${f.nom}`, `Email : ${f.email}`, f.phone && `Téléphone : ${f.phone}`, f.ville && `Ville : ${f.ville}`, message,
       "", "Voir dans l'admin : /admin/proprietaires"]);
    res.redirect("/confier-mon-bien?ok=1#candidater");
  } catch (e) { next(e); }
});

// ── À propos ──
router.get("/a-propos", (req, res) => res.render("pages/about", { title: res.locals.t("about.title") }));

// ── FAQ ──
router.get("/faq", (req, res) => res.render("pages/faq", {
  title: res.locals.t("faq.title"), metaDescription: res.locals.t("faq.metaDescription"), items: faq(req.locale)
}));

// ── Contact ──
router.get("/contact", (req, res) => {
  res.render("pages/contact", { title: res.locals.t("contact.title"), sent: req.query.ok === "1", errors: null, form: {} });
});

router.post("/contact", async (req, res, next) => {
  try {
    const f = {
      nom: clean(req.body.nom), email: clean(req.body.email).toLowerCase(), phone: clean(req.body.phone, 40),
      profil: clean(req.body.profil, 60), message: clean(req.body.message, 4000)
    };
    // Champ piège anti-robots : rempli = robot, on fait comme si tout allait bien.
    if (req.body.website) return res.redirect("/contact?ok=1");
    if (!f.nom || !isEmail(f.email) || !f.message) {
      return res.status(400).render("pages/contact", { title: res.locals.t("contact.title"), sent: false, errors: res.locals.t("contact.form.error"), form: f });
    }
    await q("INSERT INTO owner_leads (nom, email, phone, ville, message, source) VALUES ($1,$2,$3,'',$4,'contact')",
      [f.nom, f.email, f.phone, [f.profil && `Profil : ${f.profil}`, f.message].filter(Boolean).join("\n")]);
    await notify(`MOVE — nouveau message de contact : ${f.nom}`,
      [`Nom : ${f.nom}`, `Email : ${f.email}`, f.phone && `Téléphone : ${f.phone}`, f.profil && `Profil : ${f.profil}`, "", f.message]);
    res.redirect("/contact?ok=1");
  } catch (e) { next(e); }
});

// ── Pages légales : contenus fournis par France Room / son conseil (jamais rédigés ici). ──
for (const slug of ["mentions-legales", "cgu", "confidentialite"]) {
  router.get("/" + slug, (req, res) => res.render("pages/legal", { title: res.locals.t("legal." + slug), slug, contentHtml: legal.html(slug) }));
}

// ── Référencement : robots.txt et sitemap.xml ──
// Domaine public : CANONICAL_HOST (move.immo) en priorité, pour que le sitemap ne liste jamais l'adresse onrender.com.
const baseUrl = (req) => (process.env.CANONICAL_HOST ? `https://${process.env.CANONICAL_HOST}` : (process.env.PUBLIC_BASE_URL || `${req.protocol}://${req.get("host")}`));

router.get("/robots.txt", (req, res) => {
  res.type("text/plain").send([
    "User-agent: *",
    "Disallow: /admin", "Disallow: /compte", "Disallow: /connexion", "Disallow: /inscription",
    "Disallow: /mot-de-passe-oublie", "Disallow: /invitation", "Disallow: /deposit", "Disallow: /ical", "Disallow: /stripe",
    "",
    `Sitemap: ${baseUrl(req)}/sitemap.xml`, ""
  ].join("\n"));
});

router.get("/sitemap.xml", async (req, res, next) => {
  try {
    const base = baseUrl(req);
    const pages = ["/", "/logements", "/confier-mon-bien", "/a-propos", "/faq", "/contact", "/mentions-legales"];
    const listings = await q("SELECT slug, updated_at FROM listings WHERE status = 'published' ORDER BY updated_at DESC");
    const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const urls = pages.map(p => `<url><loc>${esc(base + p)}</loc></url>`)
      .concat(listings.map(l => `<url><loc>${esc(base + "/logement/" + l.slug)}</loc><lastmod>${new Date(l.updated_at).toISOString().slice(0, 10)}</lastmod></url>`));
    res.type("application/xml").send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`);
  } catch (e) { next(e); }
});

module.exports = router;
