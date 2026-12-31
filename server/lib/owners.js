// Dossiers propriétaires : règles métier (statuts, pièces, DPE, mandats, emails).
const { q, pool } = require("./db");
const vault = require("./vault");
const mailer = require("./mailer");

const STATUS = {
  brouillon: "Brouillon", soumis: "En attente de validation", complement: "Documents à compléter",
  valide: "Validé, mandat à signer", mandat_signe: "Mandat signé", cles: "Clés à remettre",
  controle: "Contrôle du logement", en_ligne: "En ligne", refuse: "Refusé", retracte: "Mandat annulé"
};
const TIMELINE = ["brouillon", "soumis", "valide", "mandat_signe", "cles", "controle", "en_ligne"];
const DELAI = "48 h ouvrées";
const HONORAIRES = 15;

// Trois formules, chacune adossée à un type de mandat Sinimo.
const FORMULES = {
  gestion: { titre: "Je vous confie tout", mandat: "Mandat de gestion général", exclusif: true,
    resume: "Nous choisissons les locataires et nous gérons tout, de l'annonce au départ.",
    points: ["Nous sélectionnons les locataires", "Nous encaissons les loyers et vous les reversons", "Nous suivons la maintenance du logement", "Vous n'avez rien à valider au quotidien"], note: "Exclusivité : le logement est confié uniquement à France Room." },
  location_exclusif: { titre: "Je valide mes locataires, avec exclusivité", mandat: "Mandat de location exclusif", exclusif: true,
    resume: "Nous trouvons les locataires, vous acceptez ou refusez chaque dossier.",
    points: ["Vous validez chaque dossier sous 24 h", "Un refus repose sur un motif objectif et non discriminatoire", "Un seul interlocuteur, donc pas de double réservation"], note: "Exclusivité : le logement est loué uniquement par France Room." },
  location_simple: { titre: "Je valide mes locataires, sans exclusivité", mandat: "Mandat de location sans exclusivité", exclusif: false,
    resume: "Vous restez libre de louer aussi par vous-même ou par une autre agence.",
    points: ["Vous validez chaque dossier sous 24 h", "Un refus repose sur un motif objectif et non discriminatoire", "Vous tenez votre calendrier à jour, pour éviter les doubles réservations"], note: "" }
};

// Deux entrées, un seul parcours : MOVE (location au mois) et France Room (location hybride).
// Un dossier hybride porte data.marque = "fr" ; sans marque, c'est un dossier MOVE.
const TARIFS = [
  { k: "coloc", nom: "Colocation", taux: 12, detail: "Un bail par chambre" },
  { k: "mois", nom: "Location au mois", taux: 15, detail: "De 1 à 10 mois" },
  { k: "courte", nom: "Location courte durée", taux: 20, detail: "Si la réglementation l'autorise pour votre bien" },
  { k: "longue", nom: "Location longue durée", taux: 12, detail: "12 % en meublé, 10 % en vide", vide: 10 }
];
const RESIDENCE = { principale: "Ma résidence principale", secondaire: "Une résidence secondaire", investissement: "Un investissement locatif" };
const OCCUPATION = { libre: "Libre", bientot: "Bientôt libre", loue: "Loué avec un bail", tourisme: "Loué en courte durée" };
const USAGE = { oui: "Oui", non: "Non", nsp: "Je ne sais pas" };
const estFR = (f) => Boolean(f && f.data && f.data.marque === "fr");
const nomMarque = (f) => (estFR(f) ? "France Room" : "MOVE");
const formulesDe = (f) => (estFR(f) ? { gestion: FORMULES.gestion } : FORMULES);
const honoraires = (f) => (estFR(f) ? TARIFS.map(t => `${t.nom} ${t.vide ? t.taux + " % en meublé, " + t.vide + " % en vide" : t.taux + " %"}`).join(" ; ") : HONORAIRES + " %");
const modesTxt = (d) => (d.modes || []).map(k => k === "conseil" ? "Souhaite être conseillé" : (TARIFS.find(t => t.k === k) || {}).nom).filter(Boolean).join(", ");

const DOCS = {
  identite: { label: "Pièce d'identité", aide: "Carte d'identité recto verso, passeport ou titre de séjour.", requis: true },
  propriete: { label: "Justificatif de propriété", aide: "Titre de propriété, attestation du notaire ou dernière taxe foncière.", requis: true },
  dpe: { label: "Diagnostic de performance énergétique (DPE)", aide: "Le rapport complet, et l'attestation ADEME si votre étiquette a changé.", requis: true },
  assurance: { label: "Attestation d'assurance", aide: "Assurance propriétaire non occupant. Peut suivre après l'envoi du dossier.", requis: true, tard: true },
  rib: { label: "RIB", aide: "Pour vous reverser vos loyers. Peut suivre après l'envoi du dossier.", requis: true, tard: true },
  diagnostics: { label: "Autres diagnostics", aide: "Électricité et gaz (installations de plus de 15 ans), plomb (avant 1949), amiante, état des risques.", requis: false },
  copropriete: { label: "Règlement de copropriété", aide: "Si votre logement est en copropriété.", requis: false },
  kbis: { label: "Kbis et pouvoirs du signataire", aide: "Kbis de moins de 3 mois et document qui autorise le signataire.", requis: true, si: (d) => d.proprietaire === "societe" },
  indivision: { label: "Accord des indivisaires", aide: "Accord écrit et pièce d'identité de chaque indivisaire.", requis: true, si: (d) => d.proprietaire === "indivision" }
};
const EQUIPEMENTS = ["Cuisine équipée", "Lave-linge", "Internet", "Télévision", "Lave-vaisselle", "Ascenseur", "Balcon ou terrasse", "Climatisation", "Parking", "Literie complète"];

const CLES = {
  envoi: "Envoi suivi", agence: "Dépôt à l'agence", tiers: "Remise par un proche ou un tiers",
  boite: "Boîte à clés sécurisée", rdv: "Rendez-vous"
};

const docsFor = (d) => Object.entries(DOCS).filter(([, v]) => !v.si || v.si(d || {})).map(([k, v]) => ({ kind: k, ...v }));
const siteUrl = () => (process.env.CANONICAL_HOST ? `https://${process.env.CANONICAL_HOST}` : (process.env.PUBLIC_BASE_URL || "http://localhost:3000"));
const titreBien = (f) => [f.data.type, f.data.ville].filter(Boolean).join(", ") || "Mon logement";

// ── Contrôles ──
function dpeEtat(d) {
  if (d.dpe === "G") return "bloque";
  if (d.dpe === "aucun") return "pause";
  if (d.dpe === "F") return "alerte";
  return d.dpe ? "ok" : "vide";
}
function manqueBien(d) {
  const m = [];
  if (!d.adresse) m.push("l'adresse"); if (!/^\d{5}$/.test(d.cp || "")) m.push("le code postal"); if (!d.ville) m.push("la ville");
  if (!d.type) m.push("le type de logement"); if (!(Number(d.surface) > 0)) m.push("la surface");
  if (!d.proprietaire) m.push("la situation du propriétaire"); if (!d.meuble) m.push("meublé ou non"); if (!d.dpe) m.push("la classe du DPE");
  if (d.marque === "fr") { if (!d.residence) m.push("l'usage actuel du logement"); if (!d.occupation) m.push("s'il est libre ou loué"); if (!(d.modes || []).length) m.push("le mode de location souhaité"); }
  return m;
}
function manqueDocs(f, docs, { strict = false } = {}) {
  const have = new Set(docs.filter(x => x.review !== "ko").map(x => x.kind));
  return docsFor(f.data).filter(x => x.requis && !have.has(x.kind) && (strict || !x.tard));
}
function blocages(f, docs) {
  const out = [], mb = manqueBien(f.data);
  if (mb.length) out.push({ step: 1, txt: "Il manque " + mb.join(", ") + "." });
  const e = dpeEtat(f.data);
  if (e === "bloque") out.push({ step: 1, txt: "Un logement classé G ne peut pas être mis en location." });
  if (e === "pause") out.push({ step: 1, txt: "Votre dossier est en pause : il manque le DPE." });
  for (const x of manqueDocs(f, docs)) if (!(x.kind === "dpe" && e === "pause")) out.push({ step: 3, txt: `Document à ajouter : ${x.label}.` });
  if (!formulesDe(f)[f.data.formule]) out.push({ step: 4, txt: "Choisissez votre formule." });
  if (!f.data.menage) out.push({ step: 4, txt: "Indiquez qui s'occupe du ménage et du linge." });
  return out;
}
const modifiable = (f) => ["brouillon", "complement"].includes(f.status);
const docsOuverts = (f) => ["brouillon", "soumis", "complement", "valide", "mandat_signe", "cles", "controle"].includes(f.status);

// ── Accès base ──
const parse = (r) => { if (r) for (const k of ["data", "consents", "attribution", "keys_choice"]) if (typeof r[k] === "string") r[k] = JSON.parse(r[k]); return r; };
const SEL = "SELECT f.*, u.email, u.first_name, u.last_name, u.phone, u.canal, u.email_verified_at FROM owner_files f JOIN users u ON u.id = f.user_id";
const byId = async (id) => (/^\d{1,15}$/.test(String(id)) ? parse((await q(`${SEL} WHERE f.id = $1`, [id]))[0]) : null) || null;
const ofUser = async (uid) => (await q(`${SEL} WHERE f.user_id = $1 ORDER BY f.id DESC`, [uid])).map(parse);
const docsOf = (id) => q("SELECT id, file_id, kind, filename, mime, size, review, comment, created_at FROM owner_docs WHERE file_id = $1 ORDER BY id", [id]);
const eventsOf = (id) => q("SELECT * FROM owner_events WHERE file_id = $1 ORDER BY id DESC", [id]);
const log = (id, actor, kind, detail = "", track = "") =>
  q("INSERT INTO owner_events (file_id, actor, kind, detail, track) VALUES ($1,$2,$3,$4,$5)", [id, actor, kind, String(detail).slice(0, 2000), track]);

async function create(userId, attribution = {}, data = {}) {
  const r = await q("INSERT INTO owner_files (user_id, attribution, data) VALUES ($1,$2,$3) RETURNING id", [userId, JSON.stringify(attribution), JSON.stringify(data || {})]);
  await q("UPDATE users SET is_owner = TRUE WHERE id = $1", [userId]);
  await log(r[0].id, "propriétaire", "Dossier créé");
  return r[0].id;
}
async function saveData(id, patch) {
  await q("UPDATE owner_files SET data = data || $1::jsonb, updated_at = now() WHERE id = $2", [JSON.stringify(patch), id]);
}

// Remontée publicitaire : chaque événement n'est compté qu'une fois par dossier.
async function trackOnce(id, name, actor = "système", detail = "") {
  const r = await q("SELECT 1 FROM owner_events WHERE file_id = $1 AND track = $2", [id, name]);
  if (!r.length) await log(id, actor, detail || "Étape franchie", "", name);
}

// ── Pièces ──
async function dbHasRoom() {
  const max = Number(process.env.DB_MAX_MB || 850);
  const r = await q("SELECT pg_database_size(current_database())::bigint AS n");
  return Number(r[0].n) / 1048576 < max;
}
async function prepare(buf, { photo = false } = {}) {
  if (!photo && buf.subarray(0, 5).toString("latin1") === "%PDF-") return { buf, mime: "application/pdf" };
  try {
    const sharp = require("sharp");
    const s = photo ? 1600 : 2200;
    return { buf: await sharp(buf, { limitInputPixels: 60e6 }).rotate().resize({ width: s, height: s, fit: "inside", withoutEnlargement: true }).jpeg({ quality: photo ? 76 : 80, mozjpeg: true }).toBuffer(), mime: "image/jpeg" };
  } catch { return null; }
}
async function addDoc(fileId, kind, file, actor, raw = false) {
  const p = await prepare(file.buffer, { photo: kind === "photo" });
  if (!p || (raw && p.mime !== "application/pdf")) return { error: raw ? "Le mandat doit être un PDF." : "Format non reconnu. Envoyez une photo (JPG, PNG) ou un PDF." };
  if (!(await dbHasRoom())) {
    console.error("[owners] base presque pleine : dépôt refusé");
    await notify("MOVE : stockage presque plein, dépôt de documents bloqué", `Un propriétaire n'a pas pu déposer un document (dossier #${fileId}). Il faut agrandir la base dans Render.`);
    return { error: "Le dépôt est momentanément indisponible. Notre équipe est prévenue : réessayez un peu plus tard." };
  }
  const name = Buffer.from(String(file.originalname || ""), "latin1").toString("utf8").replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 120);
  const r = await q("INSERT INTO owner_docs (file_id, kind, filename, mime, size, content) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id",
    [fileId, kind, name, p.mime, p.buf.length, vault.seal(p.buf)]);
  await q("UPDATE owner_files SET updated_at = now() WHERE id = $1", [fileId]);
  if (kind !== "photo") await log(fileId, actor, "Document déposé", (DOCS[kind] || {}).label || "Mandat signé");
  return { id: r[0].id, filename: name };
}
async function readDoc(fileId, docId) {
  if (!/^\d{1,15}$/.test(String(docId))) return null;
  const r = (await q("SELECT * FROM owner_docs WHERE id = $1 AND file_id = $2", [docId, fileId]))[0];
  return r ? { ...r, content: vault.open(r.content) } : null;
}

// ── Emails ──
async function notify(subject, text, url) {
  const list = [...new Set([process.env.NOTIFY_EMAIL || "contact@france-room.fr", process.env.RESERVATION_EMAIL || "hello@france-room.fr"])];
  for (const to of list) {
    try { await mailer.send({ to, subject, text, ...(url ? { button: { label: "Ouvrir le dossier", url } } : {}) }); } catch (e) { console.error("[owners] notif", e.message); }
  }
}
async function mailOwner(f, subject, body, { label = "Ouvrir mon espace", path = "", footer = "" } = {}) {
  try {
    await mailer.send({ to: f.email, subject, replyTo: process.env.NOTIFY_EMAIL || undefined,
      text: `Bonjour${f.first_name ? " " + f.first_name : ""},\n\n${body}\n\n${estFR(f) ? "L'équipe FRANCE ROOM" : "L'équipe MOVE by France Room"}`, marque: f.data && f.data.marque,
      button: { label, url: `${siteUrl()}/espace-proprietaire/${f.id}${path}` }, footer });
  } catch (e) { console.error("[owners] email", e.message); }
}
const MAILS = {
  soumis: () => ["Votre dossier est bien envoyé", `Nous avons bien reçu votre dossier. Un membre de notre équipe le vérifie et vous répond sous ${DELAI}.\n\nVous n'avez rien d'autre à faire pour le moment.`],
  complement: (f) => ["Votre dossier : un complément est nécessaire", `Votre dossier avance. Pour le valider, il nous manque :\n\n${f.message}\n\nVous pouvez répondre directement dans votre espace.`],
  valide: (f) => ["Votre dossier est validé", `Bonne nouvelle : votre logement est accepté.\n\nNous préparons votre mandat (${(FORMULES[f.data.formule] || {}).mandat || "mandat"}). Vous le recevrez par email, envoyé par notre outil de signature Sinimo, et vous le signerez en ligne en quelques minutes.`],
  mandat_envoye: () => ["Votre mandat est prêt à signer", "Votre mandat vient de vous être envoyé par email par Sinimo, notre outil de signature électronique.\n\nOuvrez cet email, relisez le mandat, puis signez-le en ligne. Pensez à regarder dans vos courriers indésirables."],
  mandat_signe: (f) => ["Votre mandat est signé", `Merci pour votre confiance. Votre exemplaire signé est disponible dans votre espace.\n\nVous disposez de 14 jours pour changer d'avis, directement en ligne depuis votre espace.${f.start_now ? "" : "\n\nVous n'avez pas demandé de démarrage immédiat : nous vous demanderons les clés à la fin de ce délai."}`],
  cles: () => ["Comment souhaitez-vous nous remettre les clés ?", "Dernière étape de votre côté : choisissez comment nous remettre les clés. Envoi suivi, dépôt à l'agence, proche, boîte à clés ou rendez-vous, c'est vous qui décidez."],
  controle: () => ["Nous contrôlons votre logement", "Nous avons bien reçu vos clés. Notre équipe vérifie le logement et réalise les photos, sans que vous ayez à vous déplacer.\n\nVotre annonce sera publiée après ce contrôle."],
  en_ligne: () => ["Votre logement est en ligne", "Votre annonce est publiée. Notre équipe s'occupe maintenant de la suite et vous tient informé."],
  refuse: (f) => ["Votre dossier n'a pas été retenu", `Après étude, nous ne pouvons pas prendre votre logement en charge.\n\nMotif : ${f.message}\n\nSi votre situation change, répondez à cet email : nous réexaminerons votre dossier.`]
};
async function setStatus(id, status, actor, { message, silent = false } = {}) {
  if (!STATUS[status]) throw new Error("statut inconnu");
  await q("UPDATE owner_files SET status = $1, status_at = now(), updated_at = now(), message = COALESCE($2, message) WHERE id = $3",
    [status, message === undefined ? (["complement", "refuse"].includes(status) ? null : "") : message, id]);
  await log(id, actor, "Statut : " + STATUS[status], message || "");
  if (status === "valide") await trackOnce(id, "dossier_valide");
  if (status === "mandat_signe") await trackOnce(id, "mandat_signe");
  const f = await byId(id);
  if (!silent && MAILS[status]) { const [s, b] = MAILS[status](f); await mailOwner(f, s, b); }
  return f;
}

// ── Rétractation : 14 jours après la signature, reportés au lundi si l'échéance tombe un week-end ──
function finRetractation(signedOn) {
  if (!signedOn) return null;
  const d = new Date((signedOn instanceof Date ? new Date(signedOn.getTime() - signedOn.getTimezoneOffset() * 60000) : new Date(signedOn)).toISOString().slice(0, 10) + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + 14);
  while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
const parisToday = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
function peutSeRetracter(f) {
  const fin = finRetractation(f.mandate_signed_on);
  return Boolean(fin && !f.retracted_at && parisToday() <= fin && ["mandat_signe", "cles", "controle", "en_ligne"].includes(f.status));
}

module.exports = { STATUS, TIMELINE, DELAI, HONORAIRES, FORMULES, TARIFS, RESIDENCE, OCCUPATION, USAGE, estFR, nomMarque, formulesDe, honoraires, modesTxt, DOCS, EQUIPEMENTS, CLES, MAILS, docsFor, siteUrl, titreBien, dpeEtat, manqueBien, manqueDocs,
  blocages, modifiable, docsOuverts, byId, ofUser, docsOf, eventsOf, log, create, saveData, trackOnce, addDoc, readDoc, notify, mailOwner, setStatus,
  finRetractation, peutSeRetracter, parisToday, parse, SEL };
