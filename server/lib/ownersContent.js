// Textes publics du parcours propriétaire. Ne jamais citer ici les plateformes partenaires,
// ni le montant de la garantie financière, ni un revenu garanti.
const faqProprietaires = [
  ["Combien coûte la gestion de mon logement ?", "Nos honoraires sont de 15 % TTC des loyers encaissés, charges comprises. Pas de loyer encaissé, pas d'honoraires de gestion."],
  ["Que comprennent les 15 % TTC ?", "La publication de votre annonce sur move.immo et auprès de notre réseau de partenaires et d'entreprises, les visites si elles sont nécessaires, la sélection des dossiers, la remise des clés, la collecte des paiements, la gestion du dépôt de garantie lorsque le contrat en prévoit un, et l'organisation de la maintenance."],
  ["Qu'est-ce qui n'est pas compris ?", "La préparation du logement avant la première location (ménage initial et photos professionnelles), les diagnostics obligatoires, le coût des réparations, le ménage et le linge si vous nous les confiez, l'assurance loyers impayés en option et les éventuelles commissions de diffusion. Chaque montant vous est indiqué avant la signature du mandat."],
  ["Dois-je vous rencontrer ?", "Non. Vous inscrivez votre logement, déposez vos documents et signez votre mandat en ligne. Pour les clés, vous choisissez : envoi suivi, dépôt à l'agence, remise par un proche, boîte à clés sécurisée, ou rendez-vous si vous le préférez."],
  ["Puis-je choisir mes locataires ?", "Oui. Avec un mandat de location, vous acceptez ou refusez chaque dossier sous 24 h. Un refus doit reposer sur un motif objectif et non discriminatoire. Avec le mandat de gestion, nous choisissons les locataires pour vous."],
  ["Quelle est la différence entre exclusif et sans exclusivité ?", "Avec l'exclusivité, votre logement est confié uniquement à France Room. Sans exclusivité, vous pouvez aussi le louer vous-même ou par une autre agence. Vous devez alors tenir votre calendrier à jour, pour éviter les doubles réservations."],
  ["Quels documents faut-il préparer ?", "Une pièce d'identité, un justificatif de propriété et le DPE suffisent pour envoyer votre dossier. L'attestation d'assurance et le RIB peuvent suivre. Une société ajoute son Kbis et les pouvoirs du signataire, une indivision l'accord des indivisaires."],
  ["Mon logement est classé F ou G, puis-je le louer ?", "Un logement classé G ne peut plus être mis en location. Un logement classé F peut l'être jusqu'au 31 décembre 2027. Si vous êtes chauffé à l'électricité, votre classe a pu changer au 1er janvier 2027 : l'ADEME délivre gratuitement une attestation à partir du numéro de votre DPE."],
  ["Mon logement doit-il être meublé ?", "Oui, pour la location au mois : couchage, cuisine équipée, lave-linge et une bonne connexion internet. Si ce n'est pas encore le cas, inscrivez-le quand même : nous vous dirons ce qu'il manque."],
  ["Puis-je utiliser mon logement entre deux locations ?", "Oui. Vous nous indiquez vos dates et le logement n'est pas proposé pendant cette période."],
  ["Puis-je changer d'avis après la signature ?", "Oui. Vous disposez de 14 jours après la signature du mandat pour y renoncer, sans donner de motif, directement en ligne depuis votre espace."]
];
const VILLES = {
  marseille: { nom: "Marseille", title: "Gestion de location meublée au mois à Marseille", h1: "Votre logement meublé à Marseille, loué au mois et géré pour vous",
    meta: "Confiez votre logement meublé à Marseille à une agence locale. Inscription, mandat et clés sans rendez-vous. Honoraires de 15 % TTC des loyers.",
    titre: "Une agence sur place, boulevard Boisson",
    texte: "France Room est installée au 165 boulevard Boisson, dans le 4e arrondissement. Vous pouvez y déposer vos clés, et notre équipe se déplace pour contrôler le logement, accueillir les locataires et organiser les réparations.",
    faq: ["Où déposer mes clés à Marseille ?", "À notre agence, 165 boulevard Boisson, 13004 Marseille. Vous pouvez aussi les envoyer en suivi, les confier à un proche ou utiliser une boîte à clés sécurisée."] },
  paris: { nom: "Paris", title: "Gestion de location meublée au mois à Paris", h1: "Votre logement meublé à Paris, loué au mois et géré pour vous",
    meta: "Confiez votre logement meublé à Paris pour des locations au mois. Inscription, mandat et clés sans rendez-vous. Honoraires de 15 % TTC des loyers.",
    titre: "À Paris, un loyer fixé dans les règles",
    texte: "L'encadrement des loyers s'applique à Paris jusqu'en novembre 2028. Vous nous indiquez le loyer que vous souhaitez, et nous vérifions avec vous le montant possible selon l'adresse, la surface et le type de contrat avant de publier l'annonce.",
    faq: ["Le loyer est-il plafonné à Paris ?", "Oui, pour les baux concernés par l'encadrement, comme le bail mobilité ou le bail meublé de résidence principale. Nous vérifions le plafond de votre logement avant de fixer le loyer avec vous."] }
};
module.exports = { faqProprietaires, VILLES };
