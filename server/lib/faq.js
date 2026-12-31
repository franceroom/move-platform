// FAQ MOVE — reprise des FAQ de l'ancien site move.immo (WordPress), relue et corrigée (déc. 2026).
// Engagements confirmés par Elhadji le 02/12/2026.
const FAQ = {
  fr: {
    owners: require("./ownersContent").faqProprietaires,
    tenants: [
      ["Pourquoi choisir MOVE ?",
        "MOVE vous facilite l'accès au logement : des logements meublés, tout compris, loués au mois, adaptés à votre durée de séjour et à votre projet."],
      ["Comment sélectionnez-vous vos logements ?",
        "Nos logements sont choisis pour répondre à la demande de nos locataires en termes d'équipement, d'ameublement et d'emplacement. Ils sont contrôlés avec une check-list qualité et respectent les critères de décence de la législation en vigueur."],
      ["Combien de temps puis-je louer ?",
        "À partir d'un mois. Avec le bail mobilité, la durée va de 1 à 10 mois pour un même locataire ; d'autres contrats sont possibles selon votre situation."],
      ["Qu'est-ce qui est compris dans le loyer ?",
        "Le loyer affiché est charges comprises : électricité, eau, internet et assurance. Des services para-hôteliers (ménage régulier, linge, petit-déjeuner) sont proposés en option."],
      ["Qui contacter en cas de problème dans le logement ?",
        "Vous recevez les coordonnées de notre responsable local dès la validation de votre dossier. Vous pouvez aussi joindre nos équipes au 09 80 80 83 86."],
      ["Y a-t-il un préavis pour quitter mon logement ?",
        "Oui. En location meublée, le préavis du locataire est d'un mois à compter de la réception de votre courrier par le bailleur. Pensez à l'envoyer suffisamment tôt pour respecter votre date de départ."],
      ["Mes paiements sont-ils sécurisés ?",
        "Oui. Les paiements en ligne passent par des serveurs sécurisés avec chiffrement de vos coordonnées bancaires. Vous pouvez payer par carte bancaire ou par virement."]
    ]
  },
  en: {
    owners: [
      ["How much does it cost?", "Our fee is 15% (VAT included) of the rent collected, bills included. No rent collected, no management fee."],
      ["What does the 15% cover?", "The day-to-day administration of your property as set out in the general management mandate: finding tenants, leases and inventories, rent collection with a monthly statement, maintenance, arrears follow-up and paperwork. Your mandate gives the details. With a letting mandate, our duties are those set out in that mandate."],
      ["What is not included?", "Preparing the home before its first rental (initial cleaning and professional photos), quoted once we have reviewed your home, mandatory surveys, repair costs, cleaning and linen between stays if you entrust them to us, optional unpaid-rent insurance and any distribution commissions. Every amount is given to you before you sign."],
      ["How do I hand over my keys?", "Once the mandate is signed, you choose: tracked post, drop-off at our office, a relative, a secure key box or an appointment."],
      ["Can I choose my tenants?", "Yes, with a letting mandate you accept or decline each application within 24 hours, on objective and non-discriminatory grounds. With the management mandate, we choose tenants for you."],
      ["Can I change my mind after signing?", "Yes, within 14 days of signing, online and without giving a reason."]
    ],
    tenants: [
      ["Why choose MOVE?",
        "MOVE makes finding a home easy: furnished, all-inclusive homes rented by the month, suited to the length of your stay and your plans."],
      ["How do you select your homes?",
        "Our homes are chosen to meet our tenants' needs in terms of equipment, furniture and location. They are checked against a quality checklist and meet the legal habitability standards."],
      ["How long can I rent for?",
        "From one month. With the French mobility lease, stays range from 1 to 10 months for the same tenant; other contracts are possible depending on your situation."],
      ["What is included in the rent?",
        "The rent shown includes bills: electricity, water, internet and insurance. Hotel-style services (regular cleaning, linen, breakfast) are available as options."],
      ["Who do I contact if there is a problem in the home?",
        "You receive the details of our local manager as soon as your application is approved. You can also reach our team on +33 9 80 80 83 86."],
      ["Is there a notice period to leave?",
        "Yes. For furnished rentals, the tenant's notice is one month from the landlord's receipt of your letter. Send it early enough to keep your departure date."],
      ["Are my payments secure?",
        "Yes. Online payments go through secure servers with encryption of your bank details. You can pay by card or bank transfer."]
    ]
  }
};

module.exports = { faq: (loc) => FAQ[loc] || FAQ.fr };
