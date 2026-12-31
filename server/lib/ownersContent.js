// Textes publics du parcours propriétaire. Ne jamais citer ici les plateformes partenaires,
// ni le montant de la garantie financière, ni un revenu garanti.
const faqProprietaires = [
  ["Combien coûte la gestion de mon logement ?", "Nos honoraires sont de 15 % TTC des loyers encaissés, charges comprises. Pas de loyer encaissé, pas d'honoraires de gestion."],
  ["Que comprennent les 15 % TTC ?", "L'administration courante de votre bien, telle que la prévoit le mandat de gestion général : recherche des locataires, baux et états des lieux, encaissement des loyers et compte-rendu mensuel, entretien, suivi des impayés et démarches administratives. Le détail figure dans votre mandat. Avec un mandat de location, nos missions sont celles prévues par ce mandat."],
  ["Qu'est-ce qui n'est pas compris ?", "La préparation du logement avant la première location (ménage initial et photos professionnelles), sur devis, les diagnostics obligatoires, le coût des réparations, le ménage et le linge si vous nous les confiez, l'assurance loyers impayés en option et les éventuelles commissions de diffusion. Chaque montant vous est indiqué avant la signature du mandat."],
  ["Combien coûte la préparation du logement ?", "Elle est établie sur devis, car un studio et un T5 ne demandent pas le même travail. Vous recevez votre devis une fois que nous avons étudié votre logement, avant de signer quoi que ce soit."],
  ["Dans quelles villes travaillez-vous ?", "Nos bureaux sont à Marseille et à Paris, et nous nous développons dans d'autres villes. Où que soit votre logement, inscrivez-le : nous vous disons sous 48 h ouvrées si nous pouvons le prendre en charge."],
  ["Comment vous remettre mes clés ?", "Après la signature du mandat, vous choisissez : envoi suivi, dépôt à l'agence, remise par un proche, boîte à clés sécurisée ou rendez-vous."],
  ["Puis-je choisir mes locataires ?", "Oui. Avec un mandat de location, vous acceptez ou refusez chaque dossier sous 24 h. Un refus doit reposer sur un motif objectif et non discriminatoire. Avec le mandat de gestion, nous choisissons les locataires pour vous."],
  ["Quelle est la différence entre exclusif et sans exclusivité ?", "Avec l'exclusivité, votre logement est confié uniquement à France Room. Sans exclusivité, vous pouvez aussi le louer vous-même ou par une autre agence. Vous devez alors tenir votre calendrier à jour, pour éviter les doubles réservations."],
  ["Quels documents faut-il préparer ?", "Une pièce d'identité, un justificatif de propriété et le DPE suffisent pour envoyer votre dossier. L'attestation d'assurance et le RIB peuvent suivre. Une société ajoute son Kbis et les pouvoirs du signataire, une indivision l'accord des indivisaires."],
  ["Mon logement est classé F ou G, puis-je le louer ?", "Un logement classé G ne peut plus être mis en location. Un logement classé F peut l'être jusqu'au 31 décembre 2027. Si vous êtes chauffé à l'électricité, votre classe a pu changer au 1er janvier 2027 : l'ADEME délivre gratuitement une attestation à partir du numéro de votre DPE."],
  ["Le loyer est-il plafonné ?", "Dans certaines villes, oui, pour les baux concernés par l'encadrement des loyers. Vous nous indiquez le loyer que vous souhaitez, et nous vérifions avec vous le montant possible avant de publier l'annonce."],
  ["Mon logement doit-il être meublé ?", "Oui, pour la location au mois : couchage, cuisine équipée, lave-linge et une bonne connexion internet. Si ce n'est pas encore le cas, inscrivez-le quand même : nous vous dirons ce qu'il manque."],
  ["Puis-je utiliser mon logement entre deux locations ?", "Oui. Vous nous indiquez vos dates et le logement n'est pas proposé pendant cette période."],
  ["Puis-je changer d'avis après la signature ?", "Oui. Vous disposez de 14 jours après la signature du mandat pour y renoncer, sans donner de motif, directement en ligne depuis votre espace."]
];
// Résumé des missions du mandat de gestion général Sinimo (« Étendue des pouvoirs », « Reddition des comptes »).
const MISSIONS = [
  "Rechercher vos locataires et diffuser votre annonce, sur move.immo et auprès de nos partenaires",
  "Signer et renouveler les baux, faire dresser les états des lieux, gérer les congés",
  "Encaisser les loyers, les charges et le dépôt de garantie, puis vous reverser les sommes dues chaque mois avec un compte-rendu",
  "Organiser l'entretien et les réparations, avec votre accord sur devis au-delà du montant fixé au mandat, sauf urgence",
  "Suivre les impayés et engager les démarches nécessaires",
  "Vous représenter auprès des administrations et des fournisseurs d'eau et d'énergie",
  "Vous fournir les éléments de votre déclaration de revenus locatifs"
];
// Annonces à ne pas montrer dans « Des logements déjà confiés » (elles restent en ligne ailleurs).
const HORS_VITRINE = [
  "vauban-petit-studio-meuble-ideal-etudiant-ou-jeune-actif",
  "sablier-colocation-meublee-haut-standing-3-chambres-parking-prive-plage-prado-ma"
];
module.exports = { faqProprietaires, MISSIONS, HORS_VITRINE };
