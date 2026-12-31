// Relances automatiques et durées de conservation. Passage toutes les 10 minutes, dans l'application.
const { q } = require("./db");
const O = require("./owners");
const vault = require("./vault");

const H = 3600e3, J = 24 * H;
const PLAN = {
  abandon: { steps: [1 * H, 1 * J, 3 * J, 7 * J], commercial: true },
  documents: { steps: [1 * J, 3 * J, 7 * J] },
  mandat: { steps: [1 * J, 3 * J, 7 * J] },
  cles: { steps: [2 * J, 5 * J] }
};
const TEXTES = {
  abandon: [
    ["Votre inscription est enregistrée", "Vous avez commencé à inscrire votre logement. Tout ce que vous avez saisi est sauvegardé.\n\nVous pouvez reprendre là où vous vous êtes arrêté, sur votre téléphone ou votre ordinateur."],
    ["Il reste quelques étapes pour votre logement", "Votre dossier n'est pas encore envoyé. Dès que nous le recevons, notre équipe l'étudie et vous répond sous " + O.DELAI + "."],
    ["Un document vous manque ?", "Vous n'avez pas tout sous la main ? Vous pouvez envoyer votre dossier avec la pièce d'identité, le justificatif de propriété et le DPE. L'assurance et le RIB peuvent suivre.\n\nUne question ? Répondez simplement à cet email."],
    ["Souhaitez-vous garder votre dossier ?", "C'est notre dernier rappel. Votre dossier reste disponible dans votre espace. Sans activité pendant 90 jours, il sera supprimé avec ses documents."]
  ],
  documents: [
    ["Il manque un document à votre dossier", null], ["Rappel : votre dossier attend un document", null], ["Dernier rappel : document manquant", null]
  ],
  mandat: [
    ["Votre mandat attend votre signature", "Votre mandat vous a été envoyé par email par Sinimo. Il suffit de l'ouvrir, de le relire et de le signer en ligne.\n\nVous ne le trouvez pas ? Regardez dans vos courriers indésirables ou répondez à cet email, nous vous le renverrons."],
    ["Une question sur votre mandat ?", "Votre mandat n'est pas encore signé. Si un point n'est pas clair, répondez à cet email : nous vous expliquerons."],
    ["Dernier rappel : votre mandat à signer", "Votre mandat est toujours en attente. Sans signature, nous ne pouvons pas préparer la mise en location de votre logement."]
  ],
  cles: [
    ["Comment nous remettre vos clés ?", "Votre mandat est signé. Il ne manque plus que les clés pour contrôler le logement et faire les photos. Choisissez la solution qui vous arrange dans votre espace."],
    ["Vos clés : dernier rappel", "Nous n'avons pas encore reçu vos clés. Si vous avez besoin d'une autre solution, répondez à cet email."]
  ]
};

async function relance(f, kind, since, cycle, extra) {
  const { steps, commercial } = PLAN[kind];
  if (commercial && f.no_reminders) return;
  const age = Date.now() - new Date(since).getTime();
  let due = -1; steps.forEach((s, i) => { if (age >= s) due = i; });
  if (due < 0 || age > steps[steps.length - 1] + 3 * J) return;
  // Les rappels précédents non partis sont marqués, pour n'en envoyer jamais deux d'affilée.
  let sent = false;
  for (let i = 0; i <= due; i++) {
    const r = await q("INSERT INTO owner_reminders (file_id, kind, step, cycle) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id", [f.id, kind, i, cycle]);
    if (i === due && r.length) sent = true;
  }
  if (!sent) return;
  const [subject, body] = TEXTES[kind][due];
  const unsub = `${O.siteUrl()}/desinscription/${f.id}/${vault.sign(f.id)}`;
  await O.mailOwner(f, subject, body || extra, { label: kind === "abandon" ? "Reprendre mon dossier" : "Ouvrir mon espace",
    footer: commercial ? `Vous recevez cet email car vous avez commencé à inscrire un logement avec ${O.nomMarque(f)}. <a href="${unsub}">Ne plus recevoir ces rappels</a>` : "" });
  await O.log(f.id, "système", "Relance envoyée", subject);
}

async function run() {
  const rows = (await q(`${O.SEL} WHERE f.status IN ('brouillon','soumis','complement','valide','mandat_signe','cles')`)).map(O.parse);
  for (const f of rows) {
    try {
      const cycle = new Date(f.status_at).toISOString().slice(0, 16);
      if (f.status === "brouillon" && O.dpeEtat(f.data) !== "bloque") await relance(f, "abandon", f.updated_at, "", null);
      if (["soumis", "complement", "valide", "mandat_signe"].includes(f.status)) {
        const manque = O.manqueDocs(f, await O.docsOf(f.id), { strict: true });
        if (f.status === "complement" || manque.length) {
          const liste = manque.map(x => "• " + x.label).join("\n");
          await relance(f, "documents", f.status === "complement" ? f.status_at : f.submitted_at, f.status === "complement" ? cycle : "envoi",
            f.status === "complement" ? `Pour avancer sur votre dossier, il nous manque :\n\n${f.message}` : `Il manque encore :\n\n${liste}\n\nUne photo nette prise avec votre téléphone suffit.`);
        }
      }
      if (f.status === "valide" && f.mandate_sent_at) await relance(f, "mandat", f.mandate_sent_at, new Date(f.mandate_sent_at).toISOString().slice(0, 16), null);
      if (f.status === "cles" && !f.keys_choice.mode) await relance(f, "cles", f.status_at, cycle, null);
      // Sans demande de démarrage immédiat, on n'agit qu'après le délai de rétractation.
      if (f.status === "mandat_signe" && (f.start_now || O.parisToday() > O.finRetractation(f.mandate_signed_on))) await O.setStatus(f.id, "cles", "système");
    } catch (e) { console.error("[relances] dossier", f.id, e.message); }
  }
  // Conservation : brouillons inactifs 90 jours, pièces des dossiers refusés ou annulés 180 jours.
  await q("DELETE FROM owner_files WHERE status = 'brouillon' AND submitted_at IS NULL AND updated_at < now() - interval '90 days'");
  await q("DELETE FROM owner_docs WHERE kind <> 'mandat_signe' AND file_id IN (SELECT id FROM owner_files WHERE status IN ('refuse','retracte') AND status_at < now() - interval '180 days')");
  await q("DELETE FROM login_links WHERE expires_at < now() - interval '1 day'");
}
let busy = false;
function start() {
  const tick = async () => { if (busy) return; busy = true; try { await run(); } catch (e) { console.error("[relances]", e.message); } finally { busy = false; } };
  setTimeout(tick, 60e3).unref(); setInterval(tick, 600e3).unref();
}
module.exports = { run, start };
