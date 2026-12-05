// Bouton « Partager » d'une annonce : menu natif du téléphone si disponible,
// sinon petit menu WhatsApp / Facebook / e-mail / copier le lien. Aucun script tiers.
(function () {
  var box = document.querySelector(".share");
  if (!box) return;
  var url = box.dataset.url, title = box.dataset.title, text = box.dataset.text;
  var btn = box.querySelector(".share-btn"), menu = box.querySelector(".share-menu");
  var copyBtn = box.querySelector(".share-copy"), copyLabel = copyBtn.textContent;
  var copied = document.documentElement.lang === "en" ? "Link copied ✓" : "Lien copié ✓";
  box.querySelector(".share-wa").href = "https://wa.me/?text=" + encodeURIComponent(text + " " + url);
  box.querySelector(".share-fb").href = "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(url);
  box.querySelector(".share-mail").href = "mailto:?subject=" + encodeURIComponent(title) + "&body=" + encodeURIComponent(text + "\n" + url);
  function toggle(open) { menu.hidden = !open; btn.setAttribute("aria-expanded", open ? "true" : "false"); }
  var mobile = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  btn.addEventListener("click", function () {
    if (navigator.share && mobile) {
      navigator.share({ title: title, text: text, url: url }).catch(function () {});
      return;
    }
    toggle(menu.hidden);
  });
  copyBtn.addEventListener("click", function () {
    function ok() { copyBtn.textContent = copied; setTimeout(function () { copyBtn.textContent = copyLabel; toggle(false); }, 1500); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(ok, function () { window.prompt("", url); });
    } else { window.prompt("", url); }
  });
  document.addEventListener("click", function (e) { if (!box.contains(e.target)) toggle(false); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") toggle(false); });
})();
