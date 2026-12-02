// Consentement cookies : Google Tag Manager n'est chargé qu'après « Accepter » (choix gardé 6 mois).
(function () {
  var meta = document.querySelector('meta[name="gtm-id"]');
  if (!meta) return;
  var id = meta.content;
  var KEY = "move_consent";
  function read() { var m = document.cookie.match(/(?:^|; )move_consent=(\w+)/); return m ? m[1] : null; }
  function save(v) { document.cookie = KEY + "=" + v + "; Max-Age=" + (180 * 86400) + "; Path=/; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : ""); }
  function loadGtm() {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
    var s = document.createElement("script");
    s.async = true; s.src = "https://www.googletagmanager.com/gtm.js?id=" + encodeURIComponent(id);
    document.head.appendChild(s);
  }
  function init() {
    var choice = read();
    if (choice === "accept") return loadGtm();
    if (choice === "refuse") return;
    var b = document.getElementById("cookie-banner");
    if (!b) return;
    b.hidden = false;
    b.addEventListener("click", function (e) {
      var v = e.target.getAttribute && e.target.getAttribute("data-consent");
      if (!v) return;
      save(v); b.hidden = true;
      if (v === "accept") loadGtm();
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
