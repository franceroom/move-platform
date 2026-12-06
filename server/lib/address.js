// Nom de rue public tiré d'une adresse complète : on retire le numéro (12, 12 bis, 12-14…),
// le bâtiment / l'appartement / l'étage, le code postal et la ville. Ex. « 164 bd National, Bât B » → « Bd National ».
function streetName(adresse) {
  let s = String(adresse || "").split(/[,\n]/)[0].trim();
  s = s.replace(/\b\d{5}\b.*$/, "").trim();
  s = s.replace(/^\d+[\s-]*(?:\d+\s*)?(?:bis|ter|quater|[a-d])?\b[\s,]*/i, "").trim();
  s = s.replace(/\s+(?:b[aâ]t(?:iment)?\.?|bloc|r[eé]sidence|appt?\.?|appartement|porte|[eé]tage|esc(?:alier)?\.?)\b.*$/i, "").trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
}

module.exports = { streetName };
