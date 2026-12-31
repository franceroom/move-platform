// Parcours propriétaire : pages publiques, inscription, connexion par lien, espace client.
const express = require("express");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const multer = require("multer");
const router = express.Router();
const { q } = require("../lib/db");
const O = require("../lib/owners");
const mailer = require("../lib/mailer");
const vault = require("../lib/vault");
const limit = require("../lib/limit");
const { faqProprietaires, MISSIONS, HORS_VITRINE } = require("../lib/ownersContent");
const { sessionUser, staffHome } = require("./auth");
const { translate } = require("../lib/i18n");

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1024 * 1024, files: 1 } });
const clean = (v, max = 200) => String(v == null ? "" : v).trim().slice(0, max);
const isEmail = (s) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s) && s.length < 200;
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
const PHOTOS_MAX = 12;

// Tout le parcours est rédigé en français, quel que soit la langue choisie sur le reste du site.
const fr = (req, res, next) => { req.locale = "fr"; res.locals.locale = "fr"; res.locals.t = (k, v) => translate("fr", k, v); next(); };
router.use(["/confier-mon-bien", "/proprietaires", "/espace-proprietaire", "/connexion/lien", "/desinscription"], fr, (req, res, next) => { res.locals.marque = req.session.marque || ""; next(); });
const pre = (req) => ({ ...(req.session.pre || {}), ...(req.session.marque === "fr" ? { marque: "fr", formule: "gestion" } : {}) });
const suite = (req) => "/espace-proprietaire/nouveau" + (req.session.marque === "fr" ? "?m=fr" : "");

// ── Provenance publicitaire ──
const UTM = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"];
const IDS = ["gclid", "gbraid", "wbraid", "fbclid"];
const pubOk = (req) => /(?:^|; )move_consent=a[01]p1/.test(req.headers.cookie || "");
function capture(req, src, ids) {
  const got = {};
  for (const k of ids ? UTM.concat(IDS) : UTM) if (typeof src[k] === "string" && src[k]) got[k] = src[k].replace(/[^\w.~%+ -]/g, "").slice(0, k.startsWith("utm") ? 100 : 250);
  if (Object.keys(got).length) req.session.attr = { ...(req.session.attr || {}), ...got, page: clean(src.page || req.path, 80), le: new Date().toISOString().slice(0, 10) };
}
router.use((req, res, next) => { if (req.method === "GET" && /[?&](utm_|gclid|gbraid|wbraid|fbclid)/.test(req.url)) capture(req, req.query, pubOk(req)); next(); });
router.post("/attribution", express.json({ limit: "4kb" }), (req, res) => { if (pubOk(req)) capture(req, req.body || {}, true); res.status(204).end(); });
router.post("/consentement", express.json({ limit: "1kb" }), async (req, res, next) => {
  try {
    const b = req.body || {};
    if (limit.allow("consent:" + limit.ipOf(req), 30, 60) && /^[a-z0-9]{8,40}$/.test(b.visitor || "")) {
      await q("INSERT INTO cookie_consents (visitor, audience, publicite, version) VALUES ($1,$2,$3,'2026-12')", [b.visitor, Boolean(b.audience), Boolean(b.publicite)]);
      if (!b.publicite && req.session.attr) for (const k of IDS) delete req.session.attr[k];
    }
    res.status(204).end();
  } catch (e) { next(e); }
});

// ── Pages d'atterrissage ──
// Titres d'annonces : sans le nom interne du lot placé avant le tiret, ni majuscules criardes.
function joli(t) {
  const parts = t.split(/\s+[–-]\s+|\s+:\s+/);
  let s = parts.length > 1 && parts[0] === parts[0].toUpperCase() ? parts.slice(1).join(", ") : t;
  if (s === s.toUpperCase()) s = s.toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
let homes = { at: 0, rows: [] };
async function vitrine() {
  if (Date.now() - homes.at > 600e3) {
    const rows = await q("SELECT l.id, l.slug, l.title_fr, l.ville, (SELECT p.id FROM listing_photos p WHERE p.listing_id = l.id ORDER BY p.position, p.id LIMIT 1) AS photo FROM listings l WHERE l.status = 'published' ORDER BY l.id");
    homes = { at: Date.now(), rows: rows.filter(r => r.photo && !HORS_VITRINE.includes(r.slug) && !/coloc/i.test(r.title_fr)).map(r => ({ ...r, titre: joli(r.title_fr) })) };
  }
  return homes.rows;
}
// Entrée France Room (location hybride) : même parcours, la marque suit la session puis le dossier.
router.get("/france-room/inscription", (req, res) => { req.session.marque = "fr"; res.redirect(302, "/proprietaires/inscription"); });
router.get("/france-room", (req, res) => res.redirect(302, "https://france-room.fr/location-hybride/"));
router.get("/confier-mon-bien", async (req, res, next) => {
  try {
    if (req.session.marque) req.session.marque = null;
    const biens = (await vitrine().catch(() => [])).slice(0, 8); // la page reste servie même si la base ne répond pas
    res.render("pages/owner/landing", { title: "Confier mon logement en location au mois",
      metaDescription: "Inscrivez votre logement meublé en ligne : dossier, documents et signature du mandat. Honoraires de 15 % TTC des loyers.", O, items: faqProprietaires, missions: MISSIONS, biens });
  } catch (e) { next(e); }
});
router.post("/confier-mon-bien", (req, res) => res.redirect(303, "/proprietaires/inscription"));

// ── Liens par email (connexion et vérification) ──
async function sendLink(user, next, first, marque) {
  const token = crypto.randomBytes(32).toString("hex");
  await q("INSERT INTO login_links (token_hash, user_id, next_path, expires_at) VALUES ($1,$2,$3,$4)",
    [sha(token), user.id, next || "", new Date(Date.now() + (first ? 72 : 1) * 3600e3).toISOString()]);
  await mailer.send({ to: user.email, marque, subject: first ? "Confirmez votre adresse email" : `Votre lien de connexion ${marque === "fr" ? "France Room" : "MOVE"}`,
    text: first ? "Bonjour,\n\nConfirmez votre adresse pour pouvoir envoyer votre dossier. Ce lien est valable 72 heures."
      : `Bonjour,\n\nVoici votre lien pour vous connecter à ${marque === "fr" ? "votre espace France Room" : "MOVE"}. Il est valable 1 heure et ne sert qu'une fois.\n\nVous n'avez rien demandé ? Ignorez cet email.`,
    button: { label: first ? "Confirmer mon adresse" : "Me connecter", url: `${O.siteUrl()}/connexion/lien/${token}` } });
}
router.get("/connexion/lien", (req, res) => res.render("pages/owner/link", { title: "Connexion par email", etat: req.query.envoye ? "envoye" : "form", token: "" }));
router.post("/connexion/lien", async (req, res, next) => {
  try {
    const email = clean(req.body.email).toLowerCase();
    if (isEmail(email) && limit.allow("lien:" + email, 4, 15) && limit.allow("lienip:" + limit.ipOf(req), 30, 60)) {
      const u = (await q("SELECT * FROM users WHERE email = $1", [email]))[0];
      if (u) await sendLink(u, "", false, req.session.marque);
    }
    res.redirect(303, "/connexion/lien?envoye=1");
  } catch (e) { next(e); }
});
// Page intermédiaire : les antivirus ouvrent les liens des emails, seule la confirmation consomme le jeton.
router.get("/connexion/lien/:token", async (req, res, next) => {
  try {
    const r = (await q("SELECT id FROM login_links WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()", [sha(req.params.token)]))[0];
    res.status(r ? 200 : 404).render("pages/owner/link", { title: "Connexion", etat: r ? "confirmer" : "expire", token: req.params.token });
  } catch (e) { next(e); }
});
router.post("/connexion/lien/:token", async (req, res, next) => {
  try {
    const r = (await q("UPDATE login_links SET used_at = now() WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now() RETURNING user_id, next_path", [sha(req.params.token)]))[0];
    if (!r) return res.status(404).render("pages/owner/link", { title: "Connexion", etat: "expire", token: "" });
    await q("UPDATE users SET email_verified_at = COALESCE(email_verified_at, now()) WHERE id = $1", [r.user_id]);
    const u = (await q("SELECT * FROM users WHERE id = $1", [r.user_id]))[0];
    req.session.user = sessionUser(u);
    res.redirect(303, r.next_path || staffHome(req.session.user));
  } catch (e) { next(e); }
});

// ── Inscription ──
router.get("/proprietaires", (req, res) => res.redirect(301, "/confier-mon-bien"));
router.get("/proprietaires/inscription", (req, res) => {
  const deja = lire({ ville: req.query.ville || "", type: req.query.type || "" });
  if (deja.ville || deja.type) req.session.pre = deja;
  if (req.session.user) return res.redirect(suite(req));
  res.render("pages/owner/signup", { title: "Inscrire mon bien", error: null, form: {}, track: ["debut_inscription"] });
});
router.post("/proprietaires/inscription", async (req, res, next) => {
  try {
    if (req.session.user) return res.redirect(303, suite(req));
    const f = { email: clean(req.body.email).toLowerCase(), first_name: clean(req.body.first_name, 80), last_name: clean(req.body.last_name, 80), phone: clean(req.body.phone, 30),
      canal: ["email", "whatsapp", "sms"].includes(req.body.canal) ? req.body.canal : "email" };
    const pw = String(req.body.password || "");
    const bad = (m) => res.status(400).render("pages/owner/signup", { title: "Inscrire mon bien", error: m, form: f });
    if (req.body.website) return res.redirect(303, "/confier-mon-bien");
    if (!f.first_name || !f.last_name) return bad("Indiquez votre prénom et votre nom.");
    if (!isEmail(f.email)) return bad("Cette adresse email n'est pas valide. Vérifiez-la.");
    if (pw && pw.length < 8) return bad("Le mot de passe doit contenir au moins 8 caractères. Vous pouvez aussi le laisser vide.");
    if (f.canal !== "email" && !f.phone) return bad("Ajoutez votre numéro de téléphone pour être contacté par WhatsApp ou SMS.");
    if (!limit.allow("insc:" + limit.ipOf(req), 15, 60)) return bad("Trop d'inscriptions depuis cette connexion. Réessayez dans une heure.");
    const old = (await q("SELECT * FROM users WHERE email = $1", [f.email]))[0];
    if (old) {
      if (limit.allow("lien:" + f.email, 4, 15)) await sendLink(old, suite(req), false, req.session.marque);
      return res.redirect(303, "/connexion/lien?envoye=1");
    }
    const hash = pw ? await bcrypt.hash(pw, 10) : "lien:" + crypto.randomBytes(32).toString("hex");
    const u = (await q("INSERT INTO users (email, password_hash, first_name, last_name, phone, canal, role, locale, is_owner, email_verified_at) VALUES ($1,$2,$3,$4,$5,$6,'tenant','fr',TRUE,NULL) RETURNING *",
      [f.email, hash, f.first_name, f.last_name, f.phone, f.canal]))[0];
    req.session.user = sessionUser(u);
    const id = await O.create(u.id, req.session.attr || {}, pre(req));
    await O.trackOnce(id, "compte_cree", "propriétaire", "Compte créé");
    sendLink(u, `/espace-proprietaire/${id}`, true, req.session.marque).catch(e => console.error("[owners] lien", e.message));
    res.redirect(303, `/espace-proprietaire/${id}/etape/1`);
  } catch (e) { next(e); }
});

// ── Désinscription des rappels ──
router.all("/desinscription/:id/:sig", async (req, res, next) => {
  try {
    if (!/^\d+$/.test(req.params.id) || vault.sign(req.params.id) !== req.params.sig) return res.status(404).render("pages/404");
    if (req.method === "POST") await q("UPDATE owner_files SET no_reminders = TRUE WHERE id = $1", [req.params.id]);
    res.render("pages/owner/link", { title: "Rappels par email", etat: req.method === "POST" ? "desinscrit" : "desinscrire", token: "" });
  } catch (e) { next(e); }
});

// ── Espace client ──
const E = express.Router({ mergeParams: true });
router.use("/espace-proprietaire", (req, res, next) => {
  res.set("Cache-Control", "private, no-store"); res.set("X-Robots-Tag", "noindex");
  if (!req.session.user) return res.redirect("/connexion?next=" + encodeURIComponent(req.originalUrl.split("?")[0]));
  next();
}, E);

E.get("/", async (req, res, next) => {
  try {
    const files = await O.ofUser(req.session.user.id);
    if (!files.length) return res.redirect("/espace-proprietaire/nouveau");
    if (files.length === 1) return res.redirect("/espace-proprietaire/" + files[0].id);
    res.render("pages/owner/list", { title: "Mes logements", files, O });
  } catch (e) { next(e); }
});
// Depuis la publicité ou Google : reprend le brouillon en cours s'il existe.
E.get("/nouveau", async (req, res, next) => {
  try {
    if (req.query.m === "fr") req.session.marque = "fr";
    const files = await O.ofUser(req.session.user.id), draft = files.find(f => f.status === "brouillon");
    if (draft && req.session.marque === "fr" && !O.estFR(draft)) await O.saveData(draft.id, { marque: "fr", formule: "gestion" });
    if (draft) return res.redirect(`/espace-proprietaire/${draft.id}/etape/${O.manqueBien(draft.data).length ? 1 : 2}`);
    if (files.length) return res.redirect("/espace-proprietaire");
    const id = await O.create(req.session.user.id, req.session.attr || {}, pre(req));
    await O.trackOnce(id, "compte_cree", "propriétaire", "Compte créé");
    req.session.user.is_owner = true;
    res.redirect(`/espace-proprietaire/${id}/etape/1`);
  } catch (e) { next(e); }
});
E.post("/nouveau", async (req, res, next) => {
  try {
    const files = await O.ofUser(req.session.user.id), draft = files.find(f => f.status === "brouillon");
    const id = draft ? draft.id : files.length < 50 ? await O.create(req.session.user.id, req.session.attr || {}, req.session.marque === "fr" ? pre(req) : {}) : files[0].id;
    res.redirect(303, `/espace-proprietaire/${id}/etape/1`);
  } catch (e) { next(e); }
});

E.param("id", async (req, res, next, id) => {
  try {
    const f = await O.byId(id);
    if (!f || String(f.user_id) !== String(req.session.user.id)) return res.status(404).render("pages/404");
    req.f = f; res.locals.marque = O.estFR(f) ? "fr" : ""; next();
  } catch (e) { next(e); }
});
// Événements à remonter dans la mesure publicitaire, une seule fois.
async function pending(id) {
  const r = await q("UPDATE owner_events SET tracked_at = now() WHERE file_id = $1 AND track <> '' AND tracked_at IS NULL RETURNING track", [id]);
  return r.map(x => x.track);
}

E.get("/:id", async (req, res, next) => {
  try {
    const f = req.f, docs = await O.docsOf(f.id);
    res.render("pages/owner/dossier", { title: "Mon dossier", f, docs, O, blocages: O.blocages(f, docs), manque: O.manqueDocs(f, docs, { strict: true }), flash: clean(req.query.ok || req.query.err, 40), track: await pending(f.id) });
  } catch (e) { next(e); }
});
E.get("/:id/etape/:n", async (req, res, next) => {
  try {
    const n = Number(req.params.n), f = req.f;
    if (![1, 2, 3, 4, 5].includes(n)) return res.status(404).render("pages/404");
    if (!O.modifiable(f)) return res.redirect("/espace-proprietaire/" + f.id);
    const docs = await O.docsOf(f.id);
    res.render("pages/owner/step", { title: "Inscrire mon bien", f, d: f.data, n, docs, O, blocages: O.blocages(f, docs), err: clean(req.query.err, 200), PHOTOS_MAX, track: await pending(f.id) });
  } catch (e) { next(e); }
});

const CHOIX = {
  type: ["Studio", "Appartement 1 chambre", "Appartement 2 chambres", "Appartement 3 chambres", "Appartement 4 chambres et plus", "Maison", "Immeuble", "Autre"],
  proprietaire: ["seul", "couple", "indivision", "societe"], meuble: ["oui", "non", "partiel"], dpe: ["A", "B", "C", "D", "E", "F", "G", "aucun"],
  chauffage: ["electrique", "gaz", "collectif", "autre"], formule: Object.keys(O.FORMULES), menage: ["moi", "move"],
  residence: Object.keys(O.RESIDENCE), occupation: Object.keys(O.OCCUPATION), usage: Object.keys(O.USAGE), chambres: ["1", "2", "3", "4", "5", "6 et plus"]
};
function lire(b) {
  const p = {};
  for (const [k, v] of Object.entries(CHOIX)) if (b[k] !== undefined) p[k] = v.includes(b[k]) ? b[k] : "";
  for (const [k, max] of [["adresse", 200], ["complement", 120], ["ville", 80], ["etage", 20], ["societe", 120], ["video", 300], ["infos", 2000]]) if (b[k] !== undefined) p[k] = clean(b[k], max);
  if (b.cp !== undefined) p.cp = clean(b.cp, 5).replace(/\D/g, "");
  for (const k of ["surface", "loyer"]) if (b[k] !== undefined) { const n = Math.round(Number(String(b[k]).replace(/\s/g, "").replace(",", "."))); p[k] = n > 0 && n < 100000 ? n : ""; }
  for (const k of ["disponible", "dpe_date"]) if (b[k] !== undefined) p[k] = /^\d{4}-\d{2}-\d{2}$/.test(b[k]) ? b[k] : "";
  if (b._equip !== undefined) p.equipements = [].concat(b.equipements || []).filter(x => O.EQUIPEMENTS.includes(x));
  if (b._modes !== undefined) p.modes = [].concat(b.modes || []).filter(x => x === "conseil" || O.TARIFS.some(t => t.k === x));
  if (p.video && !/^https:\/\/\S+$/.test(p.video)) p.video = "";
  return p;
}
const editable = (req, res, next) => (O.modifiable(req.f) ? next() : req.is("json") ? res.status(409).json({ error: "Dossier déjà envoyé." }) : res.redirect(303, "/espace-proprietaire/" + req.f.id));
E.post("/:id/auto", express.json({ limit: "20kb" }), editable, async (req, res, next) => {
  try { await O.saveData(req.f.id, lire(req.body || {})); res.json({ ok: true }); } catch (e) { next(e); }
});
E.post("/:id/etape/:n", editable, async (req, res, next) => {
  try {
    const n = Number(req.params.n), id = req.f.id;
    await O.saveData(id, lire(req.body));
    if (n === 1) {
      const f = await O.byId(id), m = O.manqueBien(f.data);
      if (m.length) return res.redirect(303, `/espace-proprietaire/${id}/etape/1?err=` + encodeURIComponent("Il manque " + m.join(", ") + "."));
      if (O.dpeEtat(f.data) === "bloque") return res.redirect(303, `/espace-proprietaire/${id}/etape/1#dpe`);
      await O.trackOnce(id, "bien_enregistre", "propriétaire", "Bien enregistré");
    }
    res.redirect(303, `/espace-proprietaire/${id}/etape/${Math.min(n + 1, 5)}`);
  } catch (e) { next(e); }
});

// Pièces et photos : un fichier par envoi.
E.post("/:id/docs", (req, res, next) => upload.single("file")(req, res, (err) => err ? res.status(413).json({ error: "Fichier trop lourd : 12 Mo maximum." }) : next()), async (req, res, next) => {
  try {
    const f = req.f, kind = String(req.body.kind || "");
    if (!O.docsOuverts(f) || !(kind === "photo" ? O.modifiable(f) : O.DOCS[kind])) return res.status(409).json({ error: "Ce document ne peut plus être ajouté." });
    if (!req.file) return res.status(400).json({ error: "Aucun fichier reçu." });
    if (!limit.allow("docs:" + f.user_id, 120, 60)) return res.status(429).json({ error: "Beaucoup d'envois en peu de temps. Réessayez dans une heure." });
    const docs = await O.docsOf(f.id);
    if (kind === "photo" ? docs.filter(x => x.kind === "photo").length >= PHOTOS_MAX : docs.filter(x => x.kind === kind).length >= 6)
      return res.status(409).json({ error: kind === "photo" ? `${PHOTOS_MAX} photos maximum. Supprimez-en une pour la remplacer.` : "6 fichiers maximum pour ce document." });
    const r = await O.addDoc(f.id, kind, req.file, "propriétaire");
    if (r.error) return res.status(400).json(r);
    if (kind !== "photo" && f.status !== "brouillon" && f.status !== "complement") O.notify(`${O.nomMarque(f)}, dossier #${f.id} : document ajouté`, `${f.first_name} ${f.last_name} a ajouté : ${O.DOCS[kind].label}.`, `${O.siteUrl()}/admin/dossiers/${f.id}`);
    res.json(r);
  } catch (e) { next(e); }
});
function serve(res, d) {
  res.set({ "Content-Type": d.mime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent((d.filename || "document").replace(/\.\w+$/, "") + (d.mime === "application/pdf" ? ".pdf" : ".jpg"))}` });
  res.send(d.content);
}
E.get("/:id/docs/:doc", async (req, res, next) => {
  try { const d = await O.readDoc(req.f.id, req.params.doc); if (!d) return res.status(404).render("pages/404"); serve(res, d); } catch (e) { next(e); }
});
E.post("/:id/docs/:doc/supprimer", async (req, res, next) => {
  try {
    if (/^\d+$/.test(req.params.doc)) await q("DELETE FROM owner_docs WHERE id = $1 AND file_id = $2 AND kind <> 'mandat_signe' AND (review = 'ko' OR $3)", [req.params.doc, req.f.id, O.modifiable(req.f)]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

E.post("/:id/envoyer", editable, async (req, res, next) => {
  try {
    const f = req.f, docs = await O.docsOf(f.id), back = (m) => res.redirect(303, `/espace-proprietaire/${f.id}/etape/5?err=` + encodeURIComponent(m));
    if (O.blocages(f, docs).length) return back("Votre dossier n'est pas encore complet.");
    if (!f.email_verified_at) return back("Confirmez d'abord votre adresse email avec le lien que nous vous avons envoyé.");
    if (req.body.exact !== "1" || req.body.donnees !== "1") return back("Cochez les deux confirmations pour envoyer votre dossier.");
    const now = new Date().toISOString(), first = !f.submitted_at;
    await q("UPDATE owner_files SET consents = $1, start_now = $2, submitted_at = COALESCE(submitted_at, now()) WHERE id = $3",
      [JSON.stringify({ exact: now, donnees: now, demarrage: req.body.demarrage === "1" ? now : null }), req.body.demarrage === "1", f.id]);
    await O.setStatus(f.id, "soumis", "propriétaire");
    await O.trackOnce(f.id, "dossier_envoye", "propriétaire", "Dossier envoyé");
    O.notify(`${O.nomMarque(f)} : ${first ? "nouveau dossier" : "dossier complété"} #${f.id}, ${O.titreBien(f)}`,
      `${f.first_name} ${f.last_name} (${f.email}${f.phone ? ", " + f.phone : ""})\n${O.titreBien(f)}, ${f.data.surface} m², DPE ${f.data.dpe}\nFormule : ${O.FORMULES[f.data.formule].titre} (${O.FORMULES[f.data.formule].mandat})\n\nRéponse promise sous ${O.DELAI}.`, `${O.siteUrl()}/admin/dossiers/${f.id}`);
    res.redirect(303, `/espace-proprietaire/${f.id}?ok=envoye`);
  } catch (e) { next(e); }
});
E.post("/:id/renvoyer-email", async (req, res, next) => {
  try {
    if (!req.f.email_verified_at && limit.allow("lien:" + req.f.email, 4, 15)) await sendLink({ id: req.f.user_id, email: req.f.email }, `/espace-proprietaire/${req.f.id}`, true);
    res.redirect(303, `/espace-proprietaire/${req.f.id}?ok=email`);
  } catch (e) { next(e); }
});
E.post("/:id/cles", async (req, res, next) => {
  try {
    const f = req.f, mode = O.CLES[req.body.mode] ? req.body.mode : null;
    if (!mode || !["mandat_signe", "cles"].includes(f.status)) return res.redirect(303, "/espace-proprietaire/" + f.id);
    const k = { mode, details: clean(req.body.details, 500), le: new Date().toISOString() };
    await q("UPDATE owner_files SET keys_choice = $1, updated_at = now() WHERE id = $2", [JSON.stringify(k), f.id]);
    await O.log(f.id, "propriétaire", "Remise des clés choisie", O.CLES[mode]); // le détail (codes) reste hors du journal
    O.notify(`${O.nomMarque(f)}, dossier #${f.id} : clés, ${O.CLES[mode]}`, `${f.first_name} ${f.last_name} a choisi : ${O.CLES[mode]}.\nLes précisions sont dans le dossier.`, `${O.siteUrl()}/admin/dossiers/${f.id}`);
    res.redirect(303, `/espace-proprietaire/${f.id}?ok=cles`);
  } catch (e) { next(e); }
});

// Rétractation en ligne : accès direct, puis confirmation, puis accusé de réception.
E.get("/:id/renoncer", (req, res) => O.peutSeRetracter(req.f) ? res.render("pages/owner/retract", { title: "Renoncer au contrat", f: req.f, O }) : res.redirect("/espace-proprietaire/" + req.f.id));
E.post("/:id/renoncer", async (req, res, next) => {
  try {
    const f = req.f;
    if (!O.peutSeRetracter(f)) return res.redirect(303, "/espace-proprietaire/" + f.id);
    await q("UPDATE owner_files SET retracted_at = now() WHERE id = $1", [f.id]);
    await O.setStatus(f.id, "retracte", "propriétaire", { silent: true });
    const quand = new Date().toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "long", timeStyle: "short" });
    await O.mailOwner(f, "Accusé de réception de votre rétractation", `Nous avons bien reçu votre rétractation le ${quand}.\n\nContrat concerné : ${f.sinimo_type || "mandat"} n° ${f.mandate_number}, pour le logement situé ${f.data.adresse}, ${f.data.cp} ${f.data.ville}.\nNom : ${f.first_name} ${f.last_name}\n\nCe mandat est annulé. Conservez cet email.`);
    O.notify(`URGENT, ${O.nomMarque(f)} : rétractation du mandat ${f.mandate_number}`, `${f.first_name} ${f.last_name} a renoncé à son mandat le ${quand}.\nArrêtez toute action sur le logement, retirez l'annonce et organisez le retour des clés.`, `${O.siteUrl()}/admin/dossiers/${f.id}`);
    res.redirect(303, `/espace-proprietaire/${f.id}?ok=retracte`);
  } catch (e) { next(e); }
});
E.post("/:id/supprimer", async (req, res, next) => {
  try {
    if (req.f.status === "brouillon" && !req.f.submitted_at) await q("DELETE FROM owner_files WHERE id = $1", [req.f.id]);
    res.redirect(303, "/confier-mon-bien");
  } catch (e) { next(e); }
});

module.exports = { router, serve };
