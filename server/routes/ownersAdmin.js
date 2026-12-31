// Back-office des dossiers propriétaires (rôle « Dossiers propriétaires » ou admin).
const express = require("express");
const multer = require("multer");
const router = express.Router();
const { q } = require("../lib/db");
const O = require("../lib/owners");
const { requireRole } = require("./auth");
const { serve } = require("./owners");
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024, files: 1 } });
const clean = (v, max = 2000) => String(v || "").trim().slice(0, max);

router.use(requireRole("proprietaires"), (req, res, next) => { res.set("Cache-Control", "private, no-store"); next(); });
const who = (req) => req.session.user.first_name || req.session.user.email;

router.get("/", async (req, res, next) => {
  try {
    const st = O.STATUS[req.query.statut] ? req.query.statut : "";
    let files = (await q(`${O.SEL} ORDER BY f.status_at DESC LIMIT 1000`)).map(O.parse);
    const og = ["fr", "move"].includes(req.query.origine) ? req.query.origine : "";
    const parOrigine = { fr: files.filter(O.estFR).length }; parOrigine.move = files.length - parOrigine.fr;
    if (og) files = files.filter(f => O.estFR(f) === (og === "fr"));
    const counts = {}; for (const f of files) counts[f.status] = (counts[f.status] || 0) + 1;
    res.render("pages/admin/dossiers", { title: "Dossiers propriétaires", files: st ? files.filter(f => f.status === st) : files, total: files.length, counts, st, og, parOrigine, O });
  } catch (e) { next(e); }
});

const csv = (rows) => "\ufeff" + rows.map(r => r.map(c => { let s = String(c == null ? "" : c); if (/^[=+\-@\t]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; }).join(";")).join("\r\n");
const jour = (d) => (d ? new Date(d).toLocaleString("sv-SE", { timeZone: "Europe/Paris" }).slice(0, 16) : "");
router.get("/export.csv", async (req, res, next) => {
  try {
    const files = (await q(`${O.SEL} ORDER BY f.id`)).map(O.parse);
    const rows = [["Dossier", "Origine", "Statut", "Depuis", "Prénom", "Nom", "Email", "Téléphone", "Canal", "Type", "Adresse", "Code postal", "Ville", "Surface", "DPE", "Loyer souhaité", "Modes souhaités", "Usage", "Occupation", "Formule", "Mandat n°", "Signé le", "Source", "Support", "Campagne", "Annonce", "gclid", "fbclid", "Page d'arrivée", "Créé le", "Envoyé le"]];
    for (const f of files) { const d = f.data, a = f.attribution; rows.push([f.id, O.nomMarque(f), O.STATUS[f.status], jour(f.status_at), f.first_name, f.last_name, f.email, f.phone, f.canal, d.type, d.adresse, d.cp, d.ville, d.surface, d.dpe, d.loyer, O.modesTxt(d), O.RESIDENCE[d.residence], O.OCCUPATION[d.occupation], (O.FORMULES[d.formule] || {}).titre, f.mandate_number, f.mandate_signed_on ? jour(f.mandate_signed_on).slice(0, 10) : "", a.utm_source, a.utm_medium, a.utm_campaign, a.utm_content, a.gclid, a.fbclid, a.page, jour(f.created_at), jour(f.submitted_at)]); }
    res.set({ "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": "attachment; filename=dossiers-proprietaires.csv" }).send(csv(rows));
  } catch (e) { next(e); }
});
// Import « conversions hors connexion » de Google Ads : relie le mandat signé au clic d'origine.
router.get("/conversions-google.csv", async (req, res, next) => {
  try {
    const rows = await q("SELECT e.track, e.created_at, f.attribution->>'gclid' AS gclid FROM owner_events e JOIN owner_files f ON f.id = e.file_id WHERE e.track = 'mandat_signe' AND COALESCE(f.attribution->>'gclid','') <> '' ORDER BY e.id");
    const out = ["Parameters:TimeZone=Europe/Paris", "Google Click ID,Conversion Name,Conversion Time"].concat(rows.map(r => [r.gclid, "Mandat signé", new Date(r.created_at).toLocaleString("sv-SE", { timeZone: "Europe/Paris" })].join(",")));
    res.set({ "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": "attachment; filename=conversions-google-ads.csv" }).send(out.join("\n"));
  } catch (e) { next(e); }
});

router.param("id", async (req, res, next, id) => {
  try { const f = await O.byId(id); if (!f) return res.status(404).render("pages/404"); req.f = f; next(); } catch (e) { next(e); }
});
const back = (req, res, p = "") => res.redirect(303, `/admin/dossiers/${req.f.id}${p}`);

router.get("/:id", async (req, res, next) => {
  try {
    const f = req.f, docs = await O.docsOf(f.id);
    res.render("pages/admin/dossier", { title: `Dossier #${f.id}`, f, d: f.data, docs, events: await O.eventsOf(f.id), O, manque: O.manqueDocs(f, docs, { strict: true }), ok: clean(req.query.ok, 40), err: clean(req.query.err, 200) });
  } catch (e) { next(e); }
});
router.get("/:id/docs/:doc", async (req, res, next) => {
  try {
    const d = await O.readDoc(req.f.id, req.params.doc); if (!d) return res.status(404).render("pages/404");
    if (d.kind !== "photo") await O.log(req.f.id, who(req), "Document consulté", (O.DOCS[d.kind] || {}).label || "Mandat signé");
    serve(res, d);
  } catch (e) { next(e); }
});
router.post("/:id/docs/:doc/controle", async (req, res, next) => {
  try {
    const review = ["ok", "ko", "pending"].includes(req.body.review) ? req.body.review : "pending";
    if (/^\d+$/.test(req.params.doc)) {
      const r = await q("UPDATE owner_docs SET review = $1, comment = $2 WHERE id = $3 AND file_id = $4 RETURNING kind", [review, clean(req.body.comment, 300), req.params.doc, req.f.id]);
      if (r[0]) await O.log(req.f.id, who(req), review === "ok" ? "Document accepté" : review === "ko" ? "Document à refaire" : "Contrôle annulé", (O.DOCS[r[0].kind] || {}).label || r[0].kind);
    }
    back(req, res, "#pieces");
  } catch (e) { next(e); }
});
router.post("/:id/notes", async (req, res, next) => {
  try { await q("UPDATE owner_files SET notes = $1 WHERE id = $2", [clean(req.body.notes, 10000), req.f.id]); await O.log(req.f.id, who(req), "Notes internes modifiées"); back(req, res, "?ok=notes"); } catch (e) { next(e); }
});

// Passages de statut autorisés depuis le back-office.
const FROM = { valide: ["soumis", "complement"], complement: ["soumis", "valide", "controle"], refuse: ["soumis", "complement", "valide", "controle"], cles: ["mandat_signe"], controle: ["mandat_signe", "cles"], en_ligne: ["controle"], soumis: ["refuse"] };
router.post("/:id/statut", async (req, res, next) => {
  try {
    const f = req.f, to = String(req.body.statut || ""), msg = clean(req.body.message);
    if (!FROM[to] || !FROM[to].includes(f.status)) return back(req, res, "?err=" + encodeURIComponent("Ce changement de statut n'est pas possible."));
    if (["complement", "refuse"].includes(to) && !msg) return back(req, res, "?err=" + encodeURIComponent("Écrivez le message à envoyer au propriétaire."));
    if (to === "valide" && O.dpeEtat(f.data) === "bloque") return back(req, res, "?err=" + encodeURIComponent("DPE G : ce logement ne peut pas être validé."));
    await O.setStatus(f.id, to, who(req), { message: msg || undefined, silent: to === "soumis" });
    back(req, res, "?ok=statut");
  } catch (e) { next(e); }
});

// Mandat préparé et signé dans Sinimo : on note l'envoi, puis la signature avec l'exemplaire signé.
router.post("/:id/mandat-envoye", async (req, res, next) => {
  try {
    const f = req.f, num = clean(req.body.number, 40);
    if (f.status !== "valide" || !num) return back(req, res, "?err=" + encodeURIComponent("Indiquez le numéro de mandat Sinimo."));
    await q("UPDATE owner_files SET mandate_number = $1, sinimo_type = $2, mandate_sent_at = now() WHERE id = $3", [num, clean(req.body.type, 80), f.id]);
    await O.log(f.id, who(req), "Mandat envoyé en signature", `Sinimo, n° ${num}`);
    const [s, b] = O.MAILS.mandat_envoye(); await O.mailOwner(f, s, b);
    back(req, res, "?ok=mandat");
  } catch (e) { next(e); }
});
router.post("/:id/mandat-signe", upload.single("file"), async (req, res, next) => {
  try {
    const f = req.f, on = String(req.body.signed_on || "");
    if (f.status !== "valide" || !f.mandate_number) return back(req, res, "?err=" + encodeURIComponent("Enregistrez d'abord l'envoi du mandat."));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(on) || on > O.parisToday()) return back(req, res, "?err=" + encodeURIComponent("Indiquez la date de signature."));
    if (!req.file) return back(req, res, "?err=" + encodeURIComponent("Ajoutez le PDF signé, pour que le propriétaire ait son exemplaire."));
    const r = await O.addDoc(f.id, "mandat_signe", req.file, who(req), true);
    if (r.error) return back(req, res, "?err=" + encodeURIComponent(r.error));
    await q("UPDATE owner_files SET mandate_signed_on = $1 WHERE id = $2", [on, f.id]);
    await O.setStatus(f.id, "mandat_signe", who(req), { silent: f.start_now });
    if (f.start_now) await O.setStatus(f.id, "cles", "système");
    back(req, res, "?ok=signe");
  } catch (e) { next(e); }
});
module.exports = router;
