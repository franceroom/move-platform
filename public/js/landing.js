// Bouton fixe sur mobile, visible dès que le formulaire du haut sort de l'écran.
(function () {
  var bar = document.querySelector(".ow-stick"), start = document.getElementById("start"), end = document.querySelector(".ow-end");
  if (!bar || !start || !window.IntersectionObserver) return;
  var seen = { start: true, end: false };
  var io = new IntersectionObserver(function (es) { es.forEach(function (e) { seen[e.target === start ? "start" : "end"] = e.isIntersecting; }); bar.hidden = seen.start || seen.end; });
  io.observe(start); io.observe(end);
})();
