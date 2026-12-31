// Emails transactionnels : Brevo (API) si BREVO_API_KEY, sinon journal console (dev).
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Version HTML sobre d'un texte, avec bouton d'action et pied de page facultatifs.
function layout({ text, button, footer, marque }) {
  const paras = text.split(/\n{2,}/).map(p => `<p style="margin:0 0 16px;line-height:1.55">${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
  const btn = button ? `<p style="margin:24px 0"><a href="${esc(button.url)}" style="background:#FECE16;color:#231F20;padding:13px 22px;border-radius:10px;font-weight:700;text-decoration:none;display:inline-block">${esc(button.label)}</a></p>` : "";
  const foot = footer ? `<p style="font-size:12px;color:#6b6b6b;line-height:1.5;margin:24px 0 0">${footer}</p>` : "";
  const logo = marque === "fr" ? '<p style="font-size:18px;font-weight:800;letter-spacing:.06em;margin:0 0 20px"><span style="background:#231F20;color:#fff;padding:7px 11px;display:inline-block"><span style="color:#FECE16">FRANCE</span> ROOM</span></p>'
    : '<p style="font-size:26px;font-weight:800;margin:0 0 20px">move<span style="color:#FECE16">.</span> <span style="font-size:12px;font-weight:600">by France Room</span></p>';
  return `<!DOCTYPE html><html lang="fr"><body style="margin:0;background:#f6f6f4;font-family:Arial,Helvetica,sans-serif;color:#231F20;font-size:16px"><div style="max-width:560px;margin:0 auto;padding:24px 16px"><div style="background:#fff;border-radius:12px;padding:28px 24px">${logo}${paras}${btn}${foot}</div></div></body></html>`;
}

async function send({ to, subject, text, replyTo, button, footer, marque }) {
  const plain = text + (button ? `\n\n${button.label} : ${button.url}` : "") + (footer ? "\n\n" + footer.replace(/<a href="([^"]+)"[^>]*>([^<]*)<\/a>/g, "$2 : $1").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&") : "");
  if (!process.env.BREVO_API_KEY) {
    console.log(`[mail:dev] à=${to} | ${subject} | ${plain.replace(/\n/g, " ⏎ ")}`);
    return { dev: true };
  }
  const resp = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": process.env.BREVO_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      sender: { name: marque === "fr" ? "France Room" : "Move", email: process.env.MAIL_FROM || "no-reply@move.immo" },
      to: [{ email: to }],
      subject, textContent: plain,
      ...(button || footer ? { htmlContent: layout({ text, button, footer, marque }) } : {}),
      ...(replyTo ? { replyTo: { email: replyTo } } : {})
    }),
    signal: AbortSignal.timeout(15000)
  });
  if (!resp.ok) console.error("[mail] échec", resp.status, await resp.text());
  return { ok: resp.ok };
}
module.exports = { send };
