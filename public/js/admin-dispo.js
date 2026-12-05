// Interrupteur « Disponible / Indisponible » : enregistre immédiatement, sans recharger la page.
(function () {
  document.querySelectorAll(".toggle-dispo").forEach(function (box) {
    box.addEventListener("change", function () {
      var label = box.closest(".switch-dispo");
      var txt = label.querySelector(".switch-label");
      var row = box.closest(".annonce-row");
      var wanted = box.checked;
      label.classList.add("saving");
      fetch("/admin/annonces/" + box.dataset.id + "/disponible", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ disponible: wanted })
      }).then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      }).then(function (d) {
        box.checked = d.disponible;
        txt.textContent = d.disponible ? "Disponible" : "Indisponible";
        if (row) {
          var f = (row.getAttribute("data-filtre") || "").replace(/\b(in)?disponible\b/g, "").trim();
          row.setAttribute("data-filtre", f + " " + (d.disponible ? "disponible" : "indisponible"));
        }
      }).catch(function () {
        box.checked = !wanted;
        alert("La disponibilité n'a pas pu être enregistrée. Vérifiez votre connexion et réessayez.");
      }).finally(function () {
        label.classList.remove("saving");
      });
    });
  });
})();
