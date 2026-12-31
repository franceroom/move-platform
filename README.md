# MOVE platform — plateforme maison France Room

Plateforme de location au mois (move.immo), remplace Sharetribe (décision Elhadji 13/07/2026).
Tous les biens sont gérés par France Room : annonces administrées, demandes de réservation modérées,
encaissement France Room (flux B/C), loyers récurrents via ImmobilierLoyer.

## Stack
Node.js 22 + Express + EJS (SSR bilingue FR/EN), PostgreSQL (`pg`), CSS maison (tokens Move),
libs front par CDN (Mapbox GL, flatpickr). Modules portés depuis move-web : caution Stripe (depositRouter), synchro iCal (icalRouter).

## Démarrer
```
npm install
cp .env.example .env   # renseigner DATABASE_URL au minimum
npm run migrate        # applique db/schema.sql (idempotent)
npm run dev            # http://localhost:3000
```

## Arborescence
- `server/index.js` — app Express, sessions cookie, i18n, statique
- `server/routes/` — routes par domaine (pages, logements, résa, admin…)
- `server/lib/` — i18n, db, helpers
- `views/` — EJS (partials head/foot = layout)
- `locales/fr.json`, `locales/en.json` — tous les textes UI
- `db/schema.sql` — schéma PostgreSQL ; `db/migrate.js` — application
- `public/` — css/js/img statiques

## Déploiement (cible)
Render Web Service (repo GitHub franceroom/move-platform) + Render PostgreSQL.
Build: `npm install` — Start: `npm start`. Env vars: voir `.env.example`.

## Lots
M1 socle ✅ (ce dépôt) · M2 annonces/admin/recherche · M3 calendriers+iCal · M4 résa+paiement+caution · M5 contenus/SEO · M6 recette.

## Acquisition de propriétaires (déc. 2026)
- Page d'arrivée des publicités : `/confier-mon-bien` (page unique, sans version par ville). Textes : `server/lib/ownersContent.js`. Ne jamais y citer les plateformes partenaires, le montant de la garantie financière ni un revenu garanti.
- Parcours : `/proprietaires/inscription` → 5 étapes → `/espace-proprietaire/:id`. Règles métier : `server/lib/owners.js`.
- Back-office : `/admin/dossiers` (admin ou rôle « Dossiers propriétaires »). Mandats préparés et signés dans Sinimo, puis PDF signé déposé ici.
- Pièces chiffrées en base (`server/lib/vault.js`). La clé vient de `DOCS_KEY`, sinon de `SESSION_SECRET`. **Ne pas changer cette valeur : les pièces déposées deviendraient illisibles.**
- Relances et suppressions automatiques : `server/lib/reminders.js`, toutes les 10 min.
- `DB_MAX_MB` (850 par défaut) : au-delà, le dépôt de pièces est bloqué et l'équipe est prévenue. À augmenter quand la base est agrandie dans Render.
- Événements `dataLayer` (après consentement) : `move_debut_inscription`, `move_compte_cree`, `move_bien_enregistre`, `move_dossier_envoye`, `move_dossier_valide`, `move_mandat_signe`.
