// Cookies : choix par finalité (audience, publicité), modifiable à tout moment. Rien n'est chargé avant l'accord.
(function () {
  var meta = document.querySelector('meta[name="gtm-id"]'); if (!meta) return;
  var id = meta.content, loaded = false;
  function get(n) { var m = document.cookie.match(new RegExp("(?:^|; )" + n + "=([^;]+)")); return m ? m[1] : null; }
  function put(n, v, days) { document.cookie = n + "=" + v + "; Max-Age=" + days * 86400 + "; Path=/; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : ""); }
  function read() { var m = /^a([01])p([01])$/.exec(get("move_consent") || ""); return m ? { a: m[1] === "1", p: m[2] === "1" } : null; }
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  gtag("consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "denied" });
  function apply(c) {
    var p = c.p ? "granted" : "denied";
    gtag("consent", "update", { ad_storage: p, ad_user_data: p, ad_personalization: p, analytics_storage: c.a ? "granted" : "denied" });
    if (!(c.a || c.p) || loaded) return; loaded = true;
    window.dataLayer.push({ consent_audience: c.a, consent_publicite: c.p });
    var ev = document.querySelector('meta[name="track"]');
    if (ev) ev.content.split(",").forEach(function (n) { if (n) window.dataLayer.push({ event: "move_" + n, etape: n }); });
    window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
    var s = document.createElement("script"); s.async = true; s.src = "https://www.googletagmanager.com/gtm.js?id=" + encodeURIComponent(id); document.head.appendChild(s);
  }
  function post(u, b) { try { fetch(u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b), keepalive: true }); } catch (e) {} }
  function choose(c, box) {
    var had = read(), v = get("move_cid") || (Date.now().toString(36) + Math.random().toString(36).slice(2, 12));
    put("move_cid", v, 180); put("move_consent", "a" + (c.a ? 1 : 0) + "p" + (c.p ? 1 : 0), 180); box.hidden = true;
    post("/consentement", { visitor: v, audience: c.a, publicite: c.p });
    if (c.p) { var q = {}, any = false; new URLSearchParams(location.search).forEach(function (x, k) { if (/^(utm_\w+|gclid|gbraid|wbraid|fbclid)$/.test(k)) { q[k] = x; any = true; } }); if (any) { q.page = location.pathname; post("/attribution", q); } }
    // Retrait d'un accord : on efface les traceurs déposés et on recharge sans eux.
    if (had && ((had.a && !c.a) || (had.p && !c.p))) {
      document.cookie.split("; ").forEach(function (k) { k = k.split("=")[0]; if (/^(_ga|_gid|_gcl|_gac|_fbp|_fbc)/.test(k)) ["", location.hostname, "." + location.hostname].forEach(function (d) { document.cookie = k + "=; Max-Age=0; Path=/" + (d ? "; Domain=" + d : ""); }); });
      return location.reload();
    }
    apply(c);
  }
  function init() {
    var b = document.getElementById("cookie-banner"); if (!b) return;
    var c = read(), more = b.querySelector("[data-more]");
    if (c) apply(c); else b.hidden = false;
    b.addEventListener("click", function (e) {
      var v = e.target.getAttribute && e.target.getAttribute("data-consent"); if (!v) return;
      if (v === "accept") choose({ a: true, p: true }, b);
      if (v === "refuse") choose({ a: false, p: false }, b);
      if (v === "custom") { more.hidden = false; e.target.hidden = true; }
      if (v === "save") choose({ a: b.querySelector("[name=ck_a]").checked, p: b.querySelector("[name=ck_p]").checked }, b);
    });
    var again = document.getElementById("cookie-again");
    if (again) again.addEventListener("click", function () { var k = read() || {}; b.querySelector("[name=ck_a]").checked = !!k.a; b.querySelector("[name=ck_p]").checked = !!k.p; more.hidden = false; b.querySelector("[data-consent=custom]").hidden = true; b.hidden = false; b.querySelector("button").focus(); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
