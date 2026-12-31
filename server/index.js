require("dotenv").config();
const path = require("path");
const express = require("express");
const cookieSession = require("cookie-session");
const { i18nMiddleware } = require("./lib/i18n");
const { hasRole, sessionUser } = require("./routes/auth");
const { q } = require("./lib/db");

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1); // Render est derrière un proxy : requis pour les cookies "secure"
const PORT = process.env.PORT || 3000;

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "..", "views"));
app.use(express.urlencoded({ extended: true }));

// Domaine principal : quand CANONICAL_HOST est défini (ex. move.immo), toute autre adresse
// (move-platform.onrender.com, www.move.immo) est redirigée en 301 vers lui. /sante reste joignable partout.
app.use((req, res, next) => {
  const canon = process.env.CANONICAL_HOST;
  if (canon && req.hostname !== canon && req.path !== "/sante" && !req.path.startsWith("/stripe/") && !req.path.startsWith("/ical/") && !req.path.startsWith("/deposit/")) {
    return res.redirect(301, `https://${canon}${req.originalUrl}`);
  }
  next();
});
app.use((req, res, next) => {
  res.set({ "X-Content-Type-Options": "nosniff", "X-Frame-Options": "SAMEORIGIN", "Referrer-Policy": "strict-origin-when-cross-origin" });
  if (process.env.NODE_ENV === "production") res.set("Strict-Transport-Security", "max-age=31536000");
  next();
});
app.use(express.static(path.join(__dirname, "..", "public")));

app.use(cookieSession({
  name: "move.sess",
  keys: [process.env.SESSION_SECRET || "dev-secret-change-me"],
  maxAge: 30 * 24 * 3600 * 1000,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  httpOnly: true
}));

// Session glissante : on « touche » la session une fois par jour d'utilisation pour que le
// cookie de 30 jours soit renouvelé — un utilisateur régulier reste connecté sans limite.
app.use((req, res, next) => {
  if (req.session && req.session.user) {
    const day = Math.floor(Date.now() / 86400000);
    if (req.session.day !== day) req.session.day = day;
  }
  next();
});

// Droits relus en base à chaque page : un accès retiré à un collaborateur cesse immédiatement.
app.use(async (req, res, next) => {
  if (!req.session.user) return next();
  try {
    const u = (await q("SELECT id, email, first_name, role, staff_roles, is_owner FROM users WHERE id = $1", [req.session.user.id]))[0];
    if (!u) req.session.user = null; else req.session.user = sessionUser(u);
    next();
  } catch (e) { next(e); }
});

app.use(i18nMiddleware);

app.use((req, res, next) => {
  res.locals.photoSrc = (p) => (p && p.url ? p.url : (p ? "/photo/" + p.id : ""));
  res.locals.isoDate = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));
  res.locals.path = req.path;
  res.locals.user = req.session.user || null;
  res.locals.hasRole = (r) => hasRole(req.session.user, r);
  res.locals.googleEnabled = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  res.locals.env = process.env.NODE_ENV || "development";
  // Aucune mesure dans l'administration ni sur les pages dont l'adresse contient un jeton de connexion.
  const jeton = /^\/(connexion\/lien|nouveau-mot-de-passe|invitation)\//.test(req.path);
  if (jeton) res.set("Referrer-Policy", "strict-origin");
  const mesure = !jeton && !req.path.startsWith("/admin");
  const env = (k, d, re) => { const v = process.env[k] === undefined ? d : process.env[k]; return mesure && re.test(v) ? v : ""; };
  res.locals.gtmId = env("GTM_ID", "", /^GTM-[A-Z0-9]+$/);
  res.locals.suivi = JSON.stringify({
    ga4: env("GA4_ID", "G-KMXL0HYF2K", /^G-[A-Z0-9]+$/), ads: env("GOOGLE_ADS_ID", "AW-786636334", /^AW-\d+$/),
    meta: env("META_PIXEL_ID", "1849452401818388", /^\d+$/), labels: { dossier_envoye: env("ADS_LABEL_DOSSIER", "IWMhCIHH_NgdEK68jPcC", /^[\w-]+$/) }
  });
  res.locals.contactEmail = process.env.PUBLIC_CONTACT_EMAIL || "";
  res.locals.canonicalUrl = (process.env.CANONICAL_HOST ? `https://${process.env.CANONICAL_HOST}` : `${req.protocol}://${req.get("host")}`) + req.path;
  const VILLE_LABELS = { "paris": "Paris", "marseille": "Marseille", "la-ciotat": "La Ciotat", "saint-cyr-sur-mer": "Saint-Cyr-sur-Mer", "montpellier": "Montpellier" };
  res.locals.villeLabel = (v) => VILLE_LABELS[v] || (v ? v.charAt(0).toUpperCase() + v.slice(1) : "");
  next();
});

app.get("/sante", (req, res) => res.json({ ok: true, service: "move-platform", env: process.env.NODE_ENV || "dev" }));

const { router: authRouter } = require("./routes/auth");
app.use("/", require("./routes/owners").router);
app.use("/", require("./routes/pages"));
app.use("/", require("./routes/logements"));
app.use("/", authRouter);
app.use("/", require("./routes/demandes").router);
app.use("/", require("./routes/google").router);
app.use("/admin/dossiers", require("./routes/ownersAdmin"));
app.use("/admin", require("./routes/admin"));
app.use("/ical", require("./routes/ical").router);
app.use("/deposit", require("./routes/deposit").router);

app.use((req, res) => res.status(404).render("pages/404"));

app.use((err, req, res, next) => {
  console.error("[erreur]", err);
  res.status(500).send("Erreur interne");
});

require("./lib/reminders").start();
app.listen(PORT, () => console.log(`[move] démarré sur :${PORT}`));
