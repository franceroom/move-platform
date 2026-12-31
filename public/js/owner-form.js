// Parcours propriétaire : sauvegarde automatique, blocs conditionnels, envoi des pièces.
(function () {
  var root = document.querySelector("[data-file]"); if (!root) return;
  var base = "/espace-proprietaire/" + root.dataset.file, saved = document.getElementById("saved");
  function conds() {
    document.querySelectorAll("[data-if]").forEach(function (el) {
      var p = el.dataset.if.split("="), c = document.querySelector('[name="' + p[0] + '"]:checked');
      el.hidden = !(c && p[1].split("|").indexOf(c.value) >= 0);
    });
  }
  document.querySelectorAll("form[data-auto]").forEach(function (form) {
    var t, last = "";
    function data() {
      var o = {}; new FormData(form).forEach(function (v, k) { if (k === "equipements" || k === "modes") (o[k] = o[k] || []).push(v); else o[k] = v; });
      return JSON.stringify(o);
    }
    last = data();
    function save() {
      var b = data(); if (b === last) return;
      fetch(base + "/auto", { method: "POST", headers: { "Content-Type": "application/json" }, body: b, keepalive: true })
        .then(function (r) { if (!r.ok) throw 0; last = b; if (saved) saved.textContent = "Enregistré"; })
        .catch(function () { if (saved) saved.textContent = "Pas encore enregistré. Vérifiez votre connexion, nous réessayons."; clearTimeout(t); t = setTimeout(save, 5000); });
    }
    form.addEventListener("input", function () { conds(); clearTimeout(t); t = setTimeout(save, 700); });
    form.addEventListener("change", function () { conds(); });
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") save(); });
    form.addEventListener("submit", function () { clearTimeout(t); });
  });
  conds();

  // Les photos lourdes sont réduites sur le téléphone avant l'envoi.
  function shrink(file) {
    if (!/^image\//.test(file.type) || file.size < 1.5e6 || !window.createImageBitmap) return Promise.resolve(file);
    return createImageBitmap(file, { imageOrientation: "from-image" }).then(function (b) {
      var k = Math.min(1, 2200 / Math.max(b.width, b.height)), c = document.createElement("canvas");
      c.width = b.width * k; c.height = b.height * k; c.getContext("2d").drawImage(b, 0, 0, c.width, c.height);
      return new Promise(function (ok) { c.toBlob(function (x) { ok(x || file); }, "image/jpeg", 0.85); });
    }).catch(function () { return file; });
  }
  document.querySelectorAll("[data-up]").forEach(function (box) {
    var kind = box.dataset.up, input = box.querySelector("input[type=file]"), list = box.querySelector("[data-list]"), err = box.querySelector("[data-err]");
    function fail(m) { err.textContent = m; err.hidden = !m; }
    input.addEventListener("change", async function () {
      var files = Array.from(input.files); input.value = ""; fail("");
      for (var i = 0; i < files.length; i++) {
        var f = files[i], li = document.createElement("li"); li.className = "wait"; li.textContent = "Envoi de " + f.name; list.appendChild(li);
        try {
          var body = new FormData(); body.append("kind", kind); body.append("file", await shrink(f), f.name);
          var r = await fetch(base + "/docs", { method: "POST", body: body }), j = await r.json();
          if (!r.ok) throw new Error(j.error);
          li.className = ""; li.textContent = ""; li.dataset.id = j.id;
          var url = base + "/docs/" + j.id, del = document.createElement("button"); del.type = "button"; del.dataset.del = j.id; del.textContent = "Supprimer";
          if (kind === "photo") { var im = document.createElement("img"); im.src = url; im.alt = "Photo du logement"; li.appendChild(im); }
          else { var a = document.createElement("a"); a.href = url; a.target = "_blank"; a.textContent = j.filename || "Document"; li.appendChild(a); box.classList.add("has"); }
          li.appendChild(del);
        } catch (e) { li.remove(); fail(f.name + " : " + (e.message && e.name === "Error" ? e.message : "l'envoi a échoué. Vérifiez votre connexion et réessayez.")); }
      }
    });
    list.addEventListener("click", function (e) {
      var id = e.target.dataset && e.target.dataset.del; if (!id) return;
      fetch(base + "/docs/" + id + "/supprimer", { method: "POST" }).then(function (r) { if (!r.ok) throw 0; e.target.closest("li").remove(); if (!list.children.length) box.classList.remove("has", "ko"); }).catch(function () { fail("La suppression a échoué. Réessayez."); });
    });
  });
})();
